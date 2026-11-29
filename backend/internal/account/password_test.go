package account

import (
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/auth"
	"github.com/sonixxks/Mentor/backend/internal/platform/memory"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres/pgtest"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

func TestChangePasswordHTTP(t *testing.T) {
	pool := pgtest.Pool(t)
	ctx := t.Context()
	tx := postgres.NewTransactionManager(pool)
	users := user.NewRepository(tx)
	hasher, err := auth.NewPasswordHasher(4)
	if err != nil {
		t.Fatal(err)
	}
	tokens, err := auth.NewTokenManager(strings.Repeat("s", 32), time.Minute, "test")
	if err != nil {
		t.Fatal(err)
	}
	sessions := memory.NewRefreshTokenStore()
	loginService := auth.NewService(auth.ServiceDeps{Users: users, Tokens: tokens, RefreshTokens: sessions, Hasher: hasher}, auth.Settings{RefreshTokenSettings: auth.NewRefreshTokenSettings(time.Hour, time.Hour)})
	mux := http.NewServeMux()
	NewHandler(users, NewPasswordService(users, hasher, sessions, tx), middleware.NewAuth(tokens), slog.Default()).Register(mux)
	post := func(bearer, body string, want int) {
		t.Helper()
		r := httptest.NewRequest("POST", "/users/me/password", strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer "+bearer)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("want %d got %d: %s", want, w.Code, w.Body)
		}
	}
	newOnly := `{"new_password":"updated123"}`
	post("", newOnly, 401)
	hash, err := hasher.GenerateHash("original123")
	if err != nil {
		t.Fatal(err)
	}
	email := "account@example.org"
	u, err := users.Create(ctx, user.UserRecord{User: user.User{Role: user.Student, Email: email}, Hash: &hash})
	if err != nil {
		t.Fatal(err)
	}
	login := func(password string) (auth.TokenPair, error) {
		return loginService.Login(ctx, auth.LoginRequest{Email: email, Password: password})
	}
	old, err := login("original123")
	if err != nil {
		t.Fatal(err)
	}
	post(old.AccessToken, newOnly, 400)
	post(old.AccessToken, `{"current_password":"wrong","new_password":"updated123"}`, 400)
	post(old.AccessToken, `{"current_password":"original123","new_password":"short"}`, 400)
	post(old.AccessToken, `{"current_password":"original123","new_password":"updated123"}`, 204)
	rec, err := users.FindByID(ctx, u.ID)
	if err != nil || rec.User.PasswordChangedAt == nil {
		t.Fatal("missing timestamp", err)
	}
	if _, err := loginService.Refresh(ctx, auth.RefreshRequest{RefreshToken: old.RefreshToken}); !errors.Is(err, auth.ErrRefreshTokenNotFound) {
		t.Fatal("old refresh", err)
	}
	if _, err := login("original123"); !errors.Is(err, auth.ErrInvalidCredentials) {
		t.Fatal("old password", err)
	}
	fresh, err := login("updated123")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := loginService.Refresh(ctx, auth.RefreshRequest{RefreshToken: fresh.RefreshToken}); err != nil {
		t.Fatal(err)
	}
	var oauthID uuid.UUID
	err = pool.QueryRow(ctx, `INSERT INTO users(email,role,yandex_id) VALUES ('oauth@example.org','student','ext-id') RETURNING id`).Scan(&oauthID)
	if err != nil {
		t.Fatal(err)
	}
	access, _, err := tokens.IssueAccessToken(oauthID, user.Student)
	if err != nil {
		t.Fatal(err)
	}
	post(access, newOnly, 204)
	post(access, newOnly, 400)
}
