package workspaces

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/sonixxks/Mentor/backend/internal/platform/authctx"
)

// $1 — пользователь, $2 — его роль в паре.
const memberWorkspaces = `
	WITH mine AS (
		SELECT w.id, w.status::text AS status, w.created_at, w.jitsi_link, r.student_id, r.service_package_id,
		       CASE WHEN $2 = 'student' THEN r.mentor_id ELSE r.student_id END AS partner_id
		FROM workspaces w
		JOIN requests r ON r.id = w.request_id
		WHERE ($2 = 'student' AND r.student_id = $1) OR ($2 = 'mentor' AND r.mentor_id = $1)
	)
`

const summarySelect = `SELECT m.id, m.status, m.created_at, m.partner_id,
	       COALESCE(pp.first_name, ''), COALESCE(pp.last_name, ''), pp.avatar_url,
	       t.total, t.completed, t.on_review,
	       (SELECT count(*) FROM messages msg
	        WHERE msg.workspace_id = m.id AND NOT msg.is_read AND msg.sender_id IS DISTINCT FROM $1)::int,
	       GREATEST(m.created_at, COALESCE(act.last_activity, m.created_at)) AS last_activity`

const summaryFrom = ` FROM mine m
	LEFT JOIN profiles pp ON pp.user_id = m.partner_id
	LEFT JOIN LATERAL (
		SELECT count(*)::int AS total,
		       count(*) FILTER (WHERE status = 'completed')::int AS completed,
		       count(*) FILTER (WHERE status = 'on_review')::int AS on_review
		FROM tasks WHERE workspace_id = m.id
	) t ON TRUE
	LEFT JOIN LATERAL (
		SELECT max(ts) AS last_activity FROM (
			SELECT max(created_at) AS ts FROM messages WHERE workspace_id = m.id AND type = 'text'
			UNION ALL SELECT max(updated_at) FROM tasks WHERE workspace_id = m.id
			UNION ALL SELECT max(tc.created_at) FROM task_comments tc
			          JOIN tasks tt ON tt.id = tc.task_id WHERE tt.workspace_id = m.id
			UNION ALL SELECT max(start_time) FROM meetings WHERE workspace_id = m.id AND start_time <= now()
			UNION ALL SELECT max(updated_at) FROM meeting_notes WHERE workspace_id = m.id
			UNION ALL SELECT max(created_at) FROM knowledge_base WHERE workspace_id = m.id
		) a
	) act ON TRUE`

const listSQL = memberWorkspaces + summarySelect + ", count(*) OVER ()" + summaryFrom + `
	ORDER BY last_activity DESC, m.id
	LIMIT $3 OFFSET $4`

const countSQL = memberWorkspaces + `SELECT count(*) FROM mine`

const detailSQL = memberWorkspaces + summarySelect + `,
    sp.success_metric, pkg.title, m.jitsi_link, pkg.session_count,
    (SELECT count(*) FROM meetings WHERE workspace_id = m.id AND start_time <= now()),
    (SELECT jsonb_build_object(
        'id', mt.id, 'workspace_id', mt.workspace_id, 'title', mt.title,
        'start_time', mt.start_time, 'end_time', mt.end_time,
        'jitsi_link', m.jitsi_link, 'my_review_rating', sr.rating)
     FROM meetings mt
     LEFT JOIN session_reviews sr ON sr.meeting_id = mt.id AND sr.author_id = $1
     WHERE mt.workspace_id = m.id AND mt.start_time > now()
     ORDER BY mt.start_time, mt.id
     LIMIT 1)
` + summaryFrom + `
    LEFT JOIN profiles sp ON sp.user_id = m.student_id
    LEFT JOIN service_packages pkg ON pkg.id = m.service_package_id
    WHERE m.id = $3`

type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) List(ctx context.Context, actor authctx.Principal, limit, offset int) ([]WorkspaceRecord, int, error) {
	rows, err := r.pool.Query(ctx, listSQL, actor.UserID, actor.Role, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("list workspaces: %w", err)
	}

	var total int
	records, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (WorkspaceRecord, error) {
		var record WorkspaceRecord
		err := row.Scan(append(summaryDestinations(&record), &total)...)
		return record, err
	})
	if err != nil {
		return nil, 0, fmt.Errorf("scan workspaces: %w", err)
	}
	// На пустой странице нет строки со значением count(*) OVER ().
	if len(records) == 0 && offset > 0 {
		if err := r.pool.QueryRow(ctx, countSQL, actor.UserID, actor.Role).Scan(&total); err != nil {
			return nil, 0, fmt.Errorf("count workspaces: %w", err)
		}
	}
	return records, total, nil
}

func (r *PostgresRepository) Get(ctx context.Context, actor authctx.Principal, id uuid.UUID) (DetailRecord, error) {
	var d DetailRecord
	fields := append(summaryDestinations(&d.WorkspaceRecord),
		&d.Goal, &d.ServicePackageTitle, &d.JitsiLink, &d.SessionsTotal, &d.SessionsDone, &d.NextMeeting)
	err := r.pool.QueryRow(ctx, detailSQL, actor.UserID, actor.Role, id).Scan(fields...)
	if errors.Is(err, pgx.ErrNoRows) {
		var exists bool
		if err := r.pool.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM workspaces WHERE id = $1)", id).Scan(&exists); err != nil {
			return DetailRecord{}, fmt.Errorf("check workspace existence: %w", err)
		}
		if exists {
			return DetailRecord{}, ErrForbidden
		}
		return DetailRecord{}, ErrNotFound
	}
	if err != nil {
		return DetailRecord{}, fmt.Errorf("get workspace: %w", err)
	}
	return d, nil
}

// Порядок полей соответствует общему SELECT для списка и дашборда.
func summaryDestinations(w *WorkspaceRecord) []any {
	return []any{
		&w.ID, &w.Status, &w.StartedAt, &w.Partner.ID,
		&w.Partner.FirstName, &w.Partner.LastName, &w.Partner.AvatarURL,
		&w.TasksTotal, &w.TasksCompleted, &w.TasksOnReview, &w.UnreadMessages, &w.LastActivity,
	}
}
