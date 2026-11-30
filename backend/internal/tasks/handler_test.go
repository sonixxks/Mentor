package tasks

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
	"github.com/sonixxks/Mentor/backend/internal/platform/authctx"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres/pgtest"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
	"github.com/sonixxks/Mentor/backend/internal/workspaces"
)

func TestTasksHTTP(t *testing.T) {
	pool := pgtest.Pool(t)
	fx := pgtest.NewFixtures(t, pool)
	mentor := fx.Mentor("Иван", "Смирнов", pgtest.MentorOpts{MaxStudents: 5})
	student := fx.Student("Анна", "Иванова")
	workspace := fx.Workspace(student, mentor, "active")
	tokens, err := auth.NewTokenManager(strings.Repeat("a", 32), time.Minute, "test")
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	tx := postgres.NewTransactionManager(pool)
	NewHandler(NewService(NewRepository(tx), tx), middleware.NewAuth(tokens), slog.Default()).Register(mux)
	token := func(id uuid.UUID, role user.Role) string {
		t.Helper()
		s, _, err := tokens.IssueAccessToken(id, role)
		if err != nil {
			t.Fatal(err)
		}
		return s
	}
	owner := token(mentor, user.Mentor)
	pupil := token(student, user.Student)
	stranger := token(uuid.New(), user.Mentor)
	call := func(method, path, bearer, body string, status int) string {
		t.Helper()
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		if bearer != "" {
			r.Header.Set("Authorization", "Bearer "+bearer)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s %s: got %d want %d: %s", method, path, w.Code, status, w.Body)
		}
		return strings.TrimSpace(w.Body.String())
	}
	path := "/workspaces/" + workspace.String() + "/tasks"
	input := `{"title":"План","deadline_at":"2026-12-10T12:00:00+05:00","description":"описание"}`
	call("GET", path, "", "", 401)
	if got := call("GET", path, pupil, "", 200); got != "[]" {
		t.Fatal(got)
	}
	call("GET", path, stranger, "", 403)
	call("POST", path, stranger, input, 403)
	call("POST", path, pupil, input, 403)
	call("POST", path, owner, `{"title":"План"}`, 400)
	var created task
	if err := json.Unmarshal([]byte(call("POST", path, owner, input, 201)), &created); err != nil || created.Status != "todo" || created.ID == uuid.Nil {
		t.Fatal(created, err)
	}
	target := "/tasks/" + created.ID.String()
	if got := call("GET", path, pupil, "", 200); !strings.Contains(got, created.ID.String()) {
		t.Fatal(got)
	}
	call("PATCH", target, stranger, `{"title":"чужая"}`, 403)
	call("DELETE", target, pupil, "", 403)
	if got := call("PATCH", target, owner, `{"title":"Новая"}`, 200); !strings.Contains(got, "описание") || !strings.Contains(got, "Новая") {
		t.Fatal(got)
	}

	call("GET", target+"/comments", stranger, "", 403)
	call("POST", target+"/comments", stranger, `{"text":"чужой"}`, 403)
	call("GET", "/tasks/"+uuid.NewString()+"/comments", owner, "", 404)
	if got := call("GET", target+"/comments", pupil, "", 200); got != "[]" {
		t.Fatal(got)
	}
	call("POST", target+"/comments", owner, `{"text":" "}`, 400)
	call("POST", target+"/comments", owner, `{"text":"`+strings.Repeat("я", 2001)+`"}`, 400)
	call("POST", target+"/comments", pupil, `{"text":"Первый"}`, 201)
	call("POST", target+"/comments", owner, `{"text":"Второй"}`, 201)
	var comments []comment
	if err := json.Unmarshal([]byte(call("GET", target+"/comments", pupil, "", 200)), &comments); err != nil {
		t.Fatal(err)
	}
	if len(comments) != 2 || comments[0].Text != "Первый" || comments[0].Author.ID != student || comments[1].Author.FirstName != "Иван" || comments[1].TaskID != created.ID {
		t.Fatal(comments)
	}

	call("POST", path, owner, input, 201)
	workspaceService := workspaces.NewService(workspaces.NewRepository(pool))
	assertProgress := func(want int) {
		t.Helper()
		pairs, _, err := workspaceService.List(t.Context(), authctx.Principal{UserID: student, Role: user.Student}, 10, 0)
		if err != nil || len(pairs) != 1 || pairs[0].ProgressPercent != want {
			t.Fatalf("progress want %d: %+v, %v", want, pairs, err)
		}
	}
	change := func(token, body string, status int) string {
		return call("PATCH", target+"/status", token, body, status)
	}
	invalid := `{"status":"unknown"}`
	change(pupil, invalid, 400)
	change(stranger, `{"status":"in_progress"}`, 403)
	change(owner, `{"status":"in_progress"}`, 409)
	change(pupil, `{"status":"in_progress"}`, 200)
	change(pupil, `{"status":"on_review","artifacts_url":"bad"}`, 400)
	change(pupil, `{"status":"on_review","mentor_comment":"тест"}`, 400)
	change(pupil, `{"status":"on_review","artifacts_url":"https://example.com/review"}`, 200)
	assertProgress(0)
	assertLocked := func() {
		for _, method := range []string{"PATCH", "DELETE"} {
			if got := call(method, target, owner, `{"title":"test"}`, 409); !strings.Contains(got, "INVALID_TRANSITION") {
				t.Fatal(got)
			}
		}
	}
	assertLocked()
	change(pupil, `{"status":"completed"}`, 409)
	change(owner, `{"status":"needs_revision","mentor_comment":"Добавь тест"}`, 200)
	if got := change(pupil, `{"status":"on_review"}`, 200); !strings.Contains(got, "https://example.com/review") {
		t.Fatal(got)
	}

	// Two simultaneous decisions can commit only once.
	decisions := make(chan *httptest.ResponseRecorder, 2)
	for range 2 {
		go func() {
			req := httptest.NewRequest("PATCH", target+"/status", strings.NewReader(`{"status":"completed","mentor_comment":"Принято"}`))
			req.Header.Set("Authorization", "Bearer "+owner)
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, req)
			decisions <- w
		}()
	}
	a, b := <-decisions, <-decisions
	if a.Code == 409 {
		a, b = b, a
	}
	if a.Code != 200 || b.Code != 409 {
		t.Fatal(a.Code, b.Code)
	}
	var completed task
	if err := json.Unmarshal(a.Body.Bytes(), &completed); err != nil || completed.Completed == nil || completed.CommentsCount != 2 || completed.MentorComment == nil || *completed.MentorComment != "Принято" {
		t.Fatal(completed, err)
	}
	assertLocked()
	assertProgress(50)
	var mentorNotices, studentNotices, total int
	err = pool.QueryRow(t.Context(), `SELECT count(*) FILTER(WHERE user_id=$2),count(*) FILTER(WHERE user_id=$3),count(*)
 FROM notifications WHERE entity_id=$1 AND type='task_review'`, created.ID, mentor, student).Scan(&mentorNotices, &studentNotices, &total)
	if err != nil || mentorNotices != 2 || studentNotices != 2 || total != 4 {
		t.Fatal(mentorNotices, studentNotices, total, err)
	}

	var all []task
	if err := json.Unmarshal([]byte(call("GET", path, pupil, "", 200)), &all); err != nil || len(all) != 2 {
		t.Fatal(all, err)
	}
	for _, other := range all {
		if other.ID != created.ID {
			url := "/tasks/" + other.ID.String()
			call("DELETE", url, owner, "", 204)
			call("DELETE", url, owner, "", 404)
		}
	}
	assertProgress(100)
}
