package app

import (
	"bytes"
	"encoding/json"
	"image"
	"image/png"
	"log/slog"
	"mime/multipart"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/auth"
	"github.com/sonixxks/Mentor/backend/internal/config"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres/pgtest"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

func TestFrontendAPI(t *testing.T) {
	pool := pgtest.Pool(t)
	fixtures := pgtest.NewFixtures(t, pool)
	mentor := fixtures.Mentor("Иван", "Тест", pgtest.MentorOpts{})
	student := fixtures.Student("Анна", "Тест")
	workspace := fixtures.Workspace(student, mentor, "active")
	cfg := config.Config{JWT: config.JWT{Secret: strings.Repeat("x", 32), Issuer: "test", AccessTTL: time.Hour}, Uploads: config.Uploads{Dir: t.TempDir(), BaseURL: "/uploads"},
		ConfirmationCode: config.ConfirmationCode{ExpiresInSeconds: time.Minute, ResendAfterSeconds: time.Minute, OTPSecret: "testing", MaxAttempts: 3}}
	var logs bytes.Buffer
	mux, err := newRouter(pool, slog.New(slog.NewJSONHandler(&logs, nil)), &cfg)
	if err != nil {
		t.Fatal(err)
	}
	tokens, err := auth.NewTokenManager(cfg.JWT.Secret, cfg.JWT.AccessTTL, cfg.JWT.Issuer)
	if err != nil {
		t.Fatal(err)
	}
	token := func(id uuid.UUID, role user.Role) string {
		t.Helper()
		s, _, err := tokens.IssueAccessToken(id, role)
		if err != nil {
			t.Fatal(err)
		}
		return s
	}
	owner, pupil := token(mentor, user.Mentor), token(student, user.Student)
	call := func(method, path, bearer, content, body string, status int) []byte {
		t.Helper()
		r := httptest.NewRequest(method, "/api/v1"+path, strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer "+bearer)
		r.Header.Set("Content-Type", content)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s %s: %d want %d %s", method, path, w.Code, status, w.Body)
		}
		return w.Body.Bytes()
	}
	api := func(method, path, bearer, body string, status int) []byte {
		t.Helper()
		return call(method, path, bearer, "application/json", body, status)
	}
	getID := func(data []byte) string {
		t.Helper()
		var v struct{ ID uuid.UUID }
		if err := json.Unmarshal(data, &v); err != nil || v.ID == uuid.Nil {
			t.Fatalf("missing ID in %s", data)
		}
		return v.ID.String()
	}
	upload := func(path, name string, data []byte, status int) {
		t.Helper()
		var b bytes.Buffer
		form := multipart.NewWriter(&b)
		f, err := form.CreateFormFile("file", name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = f.Write(data); err != nil {
			t.Fatal(err)
		}
		if err = form.Close(); err != nil {
			t.Fatal(err)
		}
		call("POST", path, owner, form.FormDataContentType(), b.String(), status)
	}
	cfgCurator := token(fixtures.Curator("Елена", "Тест"), user.Curator)
	var studentProfile uuid.UUID
	if err := pool.QueryRow(t.Context(), "SELECT id FROM profiles WHERE user_id=$1", student).Scan(&studentProfile); err != nil {
		t.Fatal(err)
	}
	api("GET", "/curator/profiles/"+studentProfile.String()+"/candidates", cfgCurator, "", 200)
	pair := "/workspaces/" + workspace.String()
	api("GET", "/mentors/recommendations", pupil, "", 200)
	api("GET", "/mentors/recommendations", owner, "", 403)
	fixtures.Exec("UPDATE profiles SET onboarding_completed=false WHERE user_id=$1", student)
	api("GET", "/mentors/recommendations", pupil, "", 409)
	api("GET", "/mentors/me/stats", owner, "", 200)
	api("GET", "/calendar?from=2026-12-01&to=2026-12-31", pupil, "", 200)
	mt := getID(api("POST", pair+"/meetings", owner, `{"start_time":"2020-01-01T10:00:00Z"}`, 201))
	api("PATCH", "/meetings/"+mt, pupil, `{"start_time":"2020-02-01T10:00:00Z"}`, 200)
	api("POST", "/meetings/"+mt+"/reviews", pupil, `{"rating":2}`, 201)
	if !bytes.Contains(api("GET", "/curator/workspaces?has_signals=true", cfgCurator, "", 200), []byte("bad_reviews")) {
		t.Fatal("missing low rating signal")
	}
	api("GET", pair+"/meetings", owner, "", 200)
	note := getID(api("POST", pair+"/notes", pupil, `{"title":"Разбор","content":"Go","meeting_date":"2020-01-01T00:00:00Z"}`, 201))
	api("PATCH", "/notes/"+note, owner, `{"content":"Итог"}`, 200)
	api("GET", pair+"/notes", owner, "", 200)
	api("DELETE", "/notes/"+note, pupil, "", 204)
	upload(pair+"/files", "plan.txt", []byte("plan"), 201)
	api("POST", pair+"/links", pupil, `{"title":"Go","url":"https://go.dev"}`, 201)
	var files []json.RawMessage
	if err := json.Unmarshal(api("GET", pair+"/files", owner, "", 200), &files); err != nil || len(files) != 2 {
		t.Fatal(files, err)
	}
	var avatar bytes.Buffer
	if err := png.Encode(&avatar, image.NewRGBA(image.Rect(0, 0, 2, 2))); err != nil {
		t.Fatal(err)
	}
	upload("/profiles/me/avatar", "avatar.png", avatar.Bytes(), 200)
	upload("/profiles/me/avatar", "avatar.png", []byte("not an image"), 400)
	prog := getID(api("POST", "/profiles/me/packages", owner, `{"title":"Go"}`, 201))
	api("PATCH", "/packages/"+prog, owner, `{"status":"published"}`, 400)
	api("PATCH", "/packages/"+prog, owner, `{"price":0,"session_count":2,"skills":["Go"],"status":"published"}`, 200)
	api("GET", "/profiles/me/packages", owner, "", 200)
	api("DELETE", "/packages/"+prog, owner, "", 204)
	var page struct {
		Items []struct{ ID string }
		Total int
	}
	if err := json.Unmarshal(api("GET", "/notifications?category=tasks", pupil, "", 200), &page); err != nil || page.Total != 1 || len(page.Items) != 1 {
		t.Fatal(page, err)
	}
	api("PATCH", "/notifications/"+page.Items[0].ID+"/read", owner, "", 404)
	api("POST", "/notifications/"+page.Items[0].ID+"/read", pupil, "", 204)
	api("PATCH", "/notifications/read-all", pupil, "", 204)
	api("GET", "/notifications/unread-count", pupil, "", 200)
	hasher, _ := auth.NewPasswordHasher(4)
	hash, err := hasher.GenerateHash("original123")
	if err != nil {
		t.Fatal(err)
	}
	fixtures.Exec("UPDATE users SET password_hash=$2 WHERE id=$1", student, hash)
	const change = `{"new_email":"new@example.org","password":"original123"}`
	api("POST", "/users/me/email/change-request", pupil, change, 200)
	api("POST", "/users/me/email/change-request", pupil, change, 429)
	var mail struct{ Code string }
	for _, line := range strings.Split(strings.TrimSpace(logs.String()), "\n") {
		var entry struct{ Code string }
		if json.Unmarshal([]byte(line), &entry) == nil && entry.Code != "" {
			mail = entry
		}
	}
	if len(mail.Code) != 6 {
		t.Fatal("missing verification mail")
	}
	confirm := `{"new_email":"new@example.org","code":"` + mail.Code + `"}`
	api("POST", "/users/me/email/confirm", pupil, confirm, 200)
	api("POST", "/users/me/email/confirm", pupil, confirm, 400)
}
