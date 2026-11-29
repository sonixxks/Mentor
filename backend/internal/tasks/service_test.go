package tasks

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/notifications"
	"github.com/sonixxks/Mentor/backend/internal/platform/authctx"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres/pgtest"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

func TestAllowedTransition(t *testing.T) {
	type transition struct {
		role     user.Role
		from, to string
	}
	valid := map[transition]bool{
		{user.Student, "todo", "in_progress"}:         true,
		{user.Student, "in_progress", "on_review"}:    true,
		{user.Student, "needs_revision", "on_review"}: true,
		{user.Mentor, "on_review", "needs_revision"}:  true,
		{user.Mentor, "on_review", "completed"}:       true,
	}
	statuses := []string{"todo", "in_progress", "on_review", "needs_revision", "completed"}
	for _, role := range []user.Role{user.Student, user.Mentor, user.Curator, user.Admin} {
		for _, from := range statuses {
			for _, to := range statuses {
				if got := allowedTransition(role, from, to); got != valid[transition{role, from, to}] {
					t.Errorf("%s: %s -> %s: got %v", role, from, to, got)
				}
			}
		}
	}
}

type failingNotificationRepo struct {
	Repository
	err error
}

func (r failingNotificationRepo) notify(context.Context, notifications.Notification) error {
	return r.err
}

func TestNotificationFailureRollsBackStatus(t *testing.T) {
	pool := pgtest.Pool(t)
	fx := pgtest.NewFixtures(t, pool)
	mentor := fx.Mentor("Иван", "Смирнов", pgtest.MentorOpts{})
	student := fx.Student("Анна", "Иванова")
	workspace := fx.Workspace(student, mentor, "active")
	ctx := t.Context()
	var id uuid.UUID
	err := pool.QueryRow(ctx, `INSERT INTO tasks(workspace_id,title,deadline_at,status)
 VALUES ($1,'Задача',now(),'on_review') RETURNING id`, workspace).Scan(&id)
	if err != nil {
		t.Fatal(err)
	}
	tx := postgres.NewTransactionManager(pool)
	repo := NewRepository(tx)
	failure := errors.New("notification failed")
	service := NewService(failingNotificationRepo{Repository: repo, err: failure}, tx)
	_, err = service.changeStatus(ctx, id, authctx.Principal{UserID: mentor, Role: user.Mentor}, statusInput{Status: "completed"})
	if !errors.Is(err, failure) {
		t.Fatalf("changeStatus: got %v, want %v", err, failure)
	}
	state, err := repo.state(ctx, id, false)
	if err != nil || state.status != "on_review" {
		t.Fatalf("after rollback: status=%q err=%v", state.status, err)
	}
}
