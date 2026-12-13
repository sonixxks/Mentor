package admin

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/auth"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres/pgtest"
	"github.com/sonixxks/Mentor/backend/internal/platform/validation"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

func statuses(items []UserItem) map[string]string {
	out := map[string]string{}
	for _, it := range items {
		out[it.FirstName] = it.Status
	}
	return out
}

func TestUsersRepository(t *testing.T) {
	pool := pgtest.Pool(t)
	fx := pgtest.NewFixtures(t, pool)
	repo := NewUsersRepository(pool)
	ctx := context.Background()

	anna := fx.Student("Анна", "Петрова")
	fx.Exec(`UPDATE profiles SET needs_curator_help = TRUE WHERE user_id = $1`, anna)
	boris := fx.Student("Борис", "Иванов")
	ivan := fx.Mentor("Иван", "Смирнов", pgtest.MentorOpts{})
	fx.Mentor("Олег", "Котов", pgtest.MentorOpts{Unpublished: true})
	fx.Curator("Елена", "Куратор")
	invited := fx.Curator("Вера", "Новая")
	fx.Exec(`UPDATE users SET password_hash = NULL WHERE id = $1`, invited)
	admin := uuid.New()
	fx.Exec(`INSERT INTO users (id, email, password_hash, role) VALUES ($1, 'admin@t.local', 'x', 'admin')`, admin)
	fx.Workspace(boris, ivan, "active")

	items, total, counts, err := repo.List(ctx, UsersFilter{Limit: 20})
	if err != nil {
		t.Fatal(err)
	}
	if total != 6 || len(items) != 6 {
		t.Fatalf("total = %d, items = %d", total, len(items))
	}
	want := map[string]string{"Анна": "awaiting_match", "Борис": "active", "Иван": "active", "Олег": "hidden", "Елена": "active", "Вера": "invited"}
	got := statuses(items)
	for name, st := range want {
		if got[name] != st {
			t.Fatalf("%s status = %q, want %q (all: %v)", name, got[name], st, got)
		}
	}
	if counts != (Counts{Students: 2, Mentors: 2, Curators: 2, ActivePairs: 1}) {
		t.Fatalf("counts = %+v", counts)
	}

	tests := []struct {
		name   string
		filter UsersFilter
		want   int
	}{
		{"role", UsersFilter{Role: "mentor"}, 2},
		{"status", UsersFilter{Status: "invited"}, 1},
		{"search by surname first", UsersFilter{Query: "смирнов иван"}, 1},
		{"search by email", UsersFilter{Query: "ADMIN@"}, 0},
		{"search escapes LIKE", UsersFilter{Query: "%"}, 0},
	}
	for _, tt := range tests {
		tt.filter.Limit = 20
		items, total, _, err := repo.List(ctx, tt.filter)
		if err != nil || total != tt.want || len(items) != tt.want {
			t.Fatalf("%s: total = %d, err = %v", tt.name, total, err)
		}
	}

	items, total, _, err = repo.List(ctx, UsersFilter{Limit: 2, Offset: 2})
	if err != nil || total != 6 || len(items) != 2 {
		t.Fatalf("pagination: %d items of %d, %v", len(items), total, err)
	}
}

func TestListUsersHandler(t *testing.T) {
	pool := pgtest.Pool(t)
	fx := pgtest.NewFixtures(t, pool)
	fx.Student("Анна", "Петрова")

	tokens, err := auth.NewTokenManager("0123456789abcdef0123456789abcdef", time.Minute, "test")
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	NewHandler(nil, NewUsersRepository(pool), validation.NewValidator(), middleware.NewAuth(tokens),
		slog.New(slog.NewTextHandler(io.Discard, nil))).Register(mux)

	get := func(role user.Role, target string) *httptest.ResponseRecorder {
		token, _, _ := tokens.IssueAccessToken(uuid.New(), role)
		req := httptest.NewRequest(http.MethodGet, target, nil)
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}

	rec := get(user.Admin, "/admin/users?role=student&q=анна&page=1&limit=20")
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"counts":{"students":1`) || !strings.Contains(rec.Body.String(), `"status":"active"`) {
		t.Fatalf("list: %d %s", rec.Code, rec.Body)
	}
	if rec := get(user.Curator, "/admin/users"); rec.Code != http.StatusForbidden {
		t.Fatalf("curator: %d", rec.Code)
	}
	if rec := get(user.Admin, "/admin/users?role=admin&limit=500"); rec.Code != http.StatusBadRequest {
		t.Fatalf("validation: %d %s", rec.Code, rec.Body)
	}
}
