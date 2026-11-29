package tasks

import (
	"testing"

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
