package tasks

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/sonixxks/Mentor/backend/internal/notifications"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres"
)

var errForbidden = errors.New("доступ к задачам этой пары запрещён")
var errLocked = errors.New("задачу на проверке или после завершения нельзя изменить или удалить")

type PostgresRepository struct{ tx *postgres.TransactionManager }

func NewRepository(tx *postgres.TransactionManager) *PostgresRepository {
	return &PostgresRepository{tx: tx}
}

const fields = `t.id,t.title,t.description,t.status,t.deadline_at,t.created_at,t.updated_at,t.completed_at,
 t.artifacts_url,t.mentor_comment,(SELECT count(*) FROM task_comments c WHERE c.task_id=t.id)`

func scanTask(row pgx.Row) (task, error) {
	var t task
	err := row.Scan(&t.ID, &t.Title, &t.Description, &t.Status, &t.Deadline, &t.Created, &t.Updated, &t.Completed, &t.Artifacts, &t.MentorComment, &t.CommentsCount)
	return t, err
}

const workspaceMembers = ` FROM workspaces w JOIN requests r ON r.id=w.request_id WHERE w.id=$1`

func (r *PostgresRepository) list(ctx context.Context, workspace, actor uuid.UUID) ([]task, error) {
	var member bool
	err := r.tx.Executor(ctx).QueryRow(ctx, "SELECT $2 IN (r.mentor_id,r.student_id)"+workspaceMembers, workspace, actor).Scan(&member)
	if err != nil {
		return nil, err
	}
	if !member {
		return nil, errForbidden
	}
	rows, err := r.tx.Executor(ctx).Query(ctx, "SELECT "+fields+" FROM tasks t WHERE t.workspace_id=$1 ORDER BY t.created_at,t.id", workspace)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (task, error) { return scanTask(row) })
}

func (r *PostgresRepository) create(ctx context.Context, workspace, mentor uuid.UUID, in taskInput) (task, error) {
	row := r.tx.Executor(ctx).QueryRow(ctx, `INSERT INTO tasks AS t(workspace_id,title,description,deadline_at)
 SELECT w.id,$3,$4,$5`+workspaceMembers+" AND r.mentor_id=$2 RETURNING "+fields, workspace, mentor, in.Title, in.Description, in.Deadline)
	t, err := scanTask(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return task{}, errForbidden
	}
	return t, err
}

type taskState struct {
	student, mentor uuid.UUID
	status          string
}

const taskMembers = ` FROM tasks t JOIN workspaces w ON w.id=t.workspace_id
 JOIN requests r ON r.id=w.request_id WHERE t.id=$1`

func (r *PostgresRepository) state(ctx context.Context, id uuid.UUID, lock bool) (taskState, error) {
	query := "SELECT r.student_id,r.mentor_id,t.status" + taskMembers
	if lock {
		query += " FOR UPDATE OF t"
	}
	var state taskState
	err := r.tx.Executor(ctx).QueryRow(ctx, query, id).Scan(&state.student, &state.mentor, &state.status)
	return state, err
}

func (r *PostgresRepository) update(ctx context.Context, id uuid.UUID, in taskInput) (task, error) {
	return scanTask(r.tx.Executor(ctx).QueryRow(ctx, `UPDATE tasks AS t SET title=COALESCE($2,title),description=COALESCE($3,description),
 deadline_at=COALESCE($4,deadline_at),updated_at=now() WHERE id=$1 RETURNING `+fields, id, in.Title, in.Description, in.Deadline))
}

func (r *PostgresRepository) remove(ctx context.Context, id uuid.UUID) error {
	_, err := r.tx.Executor(ctx).Exec(ctx, "DELETE FROM tasks WHERE id=$1", id)
	return err
}

func (r *PostgresRepository) changeStatus(ctx context.Context, id uuid.UUID, in statusInput) (task, error) {
	return scanTask(r.tx.Executor(ctx).QueryRow(ctx, `UPDATE tasks AS t SET status=$2::task_status,
 artifacts_url=COALESCE($3,artifacts_url),mentor_comment=COALESCE($4,mentor_comment),
 completed_at=CASE WHEN $2::task_status='completed' THEN now() ELSE NULL END,
 updated_at=now() WHERE id=$1 RETURNING `+fields, id, in.Status, in.Artifacts, in.MentorComment))
}

const commentFields = `SELECT c.id,c.task_id,c.author_id,COALESCE(p.first_name,''),COALESCE(p.last_name,''),p.avatar_url,c.text,c.created_at`
const authorProfile = ` LEFT JOIN profiles p ON p.user_id=c.author_id`

func scanComment(row pgx.Row) (comment, error) {
	var c comment
	err := row.Scan(&c.ID, &c.TaskID, &c.Author.ID, &c.Author.FirstName, &c.Author.LastName, &c.Author.AvatarURL, &c.Text, &c.Created)
	return c, err
}

func (r *PostgresRepository) comments(ctx context.Context, id uuid.UUID) ([]comment, error) {
	rows, err := r.tx.Executor(ctx).Query(ctx, commentFields+" FROM task_comments c"+authorProfile+" WHERE c.task_id=$1 ORDER BY c.created_at,c.id", id)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (comment, error) { return scanComment(row) })
}

func (r *PostgresRepository) addComment(ctx context.Context, id, author uuid.UUID, text string) (comment, error) {
	return scanComment(r.tx.Executor(ctx).QueryRow(ctx, `WITH added AS (
 INSERT INTO task_comments(task_id,author_id,text) VALUES($1,$2,$3) RETURNING *)
 `+commentFields+" FROM added c"+authorProfile, id, author, text))
}

func (r *PostgresRepository) notify(ctx context.Context, notice notifications.Notification) error {
	return notifications.Insert(ctx, r.tx.Executor(ctx), notice)
}
