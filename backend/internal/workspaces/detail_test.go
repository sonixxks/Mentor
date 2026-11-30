package workspaces

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/auth"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres/pgtest"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

func TestWorkspaceDetailHTTP(t *testing.T) {
	pool := pgtest.Pool(t)
	fx := pgtest.NewFixtures(t, pool)
	mentor := fx.Mentor("Иван", "Смирнов", pgtest.MentorOpts{})
	student := fx.Student("Анна", "Петрова")
	other := fx.Student("Борис", "Иванов")
	pair := fx.Workspace(student, mentor, "active")
	open := fx.Workspace(other, mentor, "active")
	pkg := fx.Package(mentor, "Основы Go", 8)
	fx.Exec(`UPDATE requests SET service_package_id=$2 WHERE id=(SELECT request_id FROM workspaces WHERE id=$1)`, pair, pkg)
	fx.Exec(`INSERT INTO tasks (workspace_id,title,status,deadline_at) VALUES
		($1,'А','completed',now()), ($1,'Б','on_review',now())`, pair)
	next := uuid.New()
	fx.Exec(`INSERT INTO meetings (id,workspace_id,title,start_time) VALUES
		(gen_random_uuid(),$1,'Прошла',now()-interval '1 day'),
		($2,$1,'Ближайшая',now()+interval '3 days'),
		(gen_random_uuid(),$1,'Позже',now()+interval '4 days'),
		(gen_random_uuid(),$3,'В другой паре',now()-interval '2 days')`, pair, next, open)

	tokens, err := auth.NewTokenManager(strings.Repeat("a", 32), time.Minute, "test")
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	NewHandler(NewService(NewRepository(pool)), middleware.NewAuth(tokens), slog.Default()).Register(mux)
	get := func(id string, caller uuid.UUID, role user.Role, status int) Detail {
		t.Helper()
		req := httptest.NewRequest(http.MethodGet, "/workspaces/"+id, nil)
		if caller != uuid.Nil {
			token, _, err := tokens.IssueAccessToken(caller, role)
			if err != nil {
				t.Fatal(err)
			}
			req.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)
		if w.Code != status {
			t.Fatalf("GET %s as %s: got %d, want %d: %s", id, role, w.Code, status, w.Body)
		}
		var detail Detail
		if status == http.StatusOK {
			if err := json.Unmarshal(w.Body.Bytes(), &detail); err != nil {
				t.Fatal(err)
			}
		}
		return detail
	}
	get(pair.String(), uuid.Nil, "", 401)
	get(pair.String(), other, user.Student, 403)
	get(pair.String(), uuid.New(), user.Curator, 403)
	get(uuid.NewString(), mentor, user.Mentor, 404)
	get("invalid", mentor, user.Mentor, 400)

	d := get(pair.String(), mentor, user.Mentor, 200)
	if d.ID != pair || d.Partner.ID != student || d.Goal == nil || *d.Goal != "Найти стажировку" ||
		d.ServicePackageTitle == nil || *d.ServicePackageTitle != "Основы Go" ||
		d.SessionsTotal == nil || *d.SessionsTotal != 8 || d.SessionsDone != 1 ||
		d.TasksTotal != 2 || d.TasksCompleted != 1 || d.ProgressPercent != 50 || d.TasksOnReview == nil || *d.TasksOnReview != 1 {
		t.Fatalf("dashboard: %+v", d)
	}
	m := d.NextMeeting
	if m == nil || m.ID != next || m.WorkspaceID != pair || m.Title != "Ближайшая" ||
		m.Start.IsZero() || m.JitsiLink != d.JitsiLink || d.JitsiLink != "https://meet.jit.si/test" {
		t.Fatalf("next meeting: %+v", m)
	}
	s := get(pair.String(), student, user.Student, 200)
	if s.Partner.ID != mentor || s.TasksOnReview != nil || s.Goal == nil || *s.Goal != *d.Goal {
		t.Fatalf("student dashboard: %+v", s)
	}
	o := get(open.String(), other, user.Student, 200)
	if o.NextMeeting != nil || o.ServicePackageTitle != nil || o.SessionsTotal != nil ||
		o.SessionsDone != 1 || o.TasksTotal != 0 || o.ProgressPercent != 0 {
		t.Fatalf("open request: %+v", o)
	}
}
