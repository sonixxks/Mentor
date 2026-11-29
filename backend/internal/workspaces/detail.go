package workspaces

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

var ErrNotFound = errors.New("пространство пары не найдено")

type Meeting struct {
	ID             uuid.UUID  `json:"id"`
	WorkspaceID    uuid.UUID  `json:"workspace_id"`
	Title          string     `json:"title"`
	Start          time.Time  `json:"start_time"`
	End            *time.Time `json:"end_time,omitempty"`
	JitsiLink      string     `json:"jitsi_link"`
	MyReviewRating *int       `json:"my_review_rating"`
}

type Detail struct {
	Summary
	Goal                *string  `json:"goal,omitempty"`
	ServicePackageTitle *string  `json:"service_package_title,omitempty"`
	JitsiLink           string   `json:"jitsi_link"`
	SessionsDone        int      `json:"sessions_done"`
	SessionsTotal       *int     `json:"sessions_total"`
	TasksTotal          int      `json:"tasks_total"`
	TasksCompleted      int      `json:"tasks_completed"`
	NextMeeting         *Meeting `json:"next_meeting,omitempty"`
}

const detailSQL = memberWorkspaces + summarySelect + `,
 sp.success_metric, pkg.title, m.jitsi_link, pkg.session_count,
 (SELECT count(*) FROM meetings WHERE workspace_id=m.id AND start_time<=now()),
 (SELECT jsonb_build_object('id',mt.id,'workspace_id',mt.workspace_id,'title',mt.title,
  'start_time',mt.start_time,'end_time',mt.end_time,'jitsi_link',m.jitsi_link,'my_review_rating',sr.rating)
  FROM meetings mt LEFT JOIN session_reviews sr ON sr.meeting_id=mt.id AND sr.author_id=$1
  WHERE mt.workspace_id=m.id AND mt.start_time>now() ORDER BY mt.start_time,mt.id LIMIT 1)
 ` + summaryFrom + `
 LEFT JOIN profiles sp ON sp.user_id=m.student_id
 LEFT JOIN service_packages pkg ON pkg.id=m.service_package_id
 WHERE m.id=$3`

func (r *Repository) Get(ctx context.Context, id, userID uuid.UUID, role user.Role) (Detail, error) {
	if role != user.Student && role != user.Mentor {
		return Detail{}, ErrForbidden
	}
	var data summaryRow
	var d Detail
	fields := append(data.destinations(), &d.Goal, &d.ServicePackageTitle, &d.JitsiLink, &d.SessionsTotal, &d.SessionsDone, &d.NextMeeting)
	err := r.pool.QueryRow(ctx, detailSQL, userID, string(role), id).Scan(fields...)
	if errors.Is(err, pgx.ErrNoRows) {
		var exists bool
		if err := r.pool.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM workspaces WHERE id=$1)", id).Scan(&exists); err != nil {
			return Detail{}, err
		}
		if exists {
			return Detail{}, ErrForbidden
		}
		return Detail{}, ErrNotFound
	}
	if err != nil {
		return Detail{}, err
	}
	d.Summary = data.summary(role, r.now())
	d.TasksTotal = data.tasksTotal
	d.TasksCompleted = data.tasksCompleted
	return d, nil
}
