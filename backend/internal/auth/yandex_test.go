package auth_test

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/sonixxks/Mentor/backend/internal/auth"
	"github.com/sonixxks/Mentor/backend/internal/platform/validation"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

// fakeYandex отдаёт заранее заданного пользователя на любой код, кроме "bad".
type fakeYandex struct{ user auth.YandexUser }

func (f fakeYandex) Exchange(_ context.Context, code string) (auth.YandexUser, error) {
	if code == "bad" {
		return auth.YandexUser{}, auth.ErrYandexCode
	}
	return f.user, nil
}

func withYandex(yu auth.YandexUser) func(*auth.ServiceDeps) {
	return func(d *auth.ServiceDeps) {
		d.Yandex = fakeYandex{user: yu}
		d.YandexUsers = d.Users.(*memUsers)
	}
}

func yandexEnv(t *testing.T, yu auth.YandexUser) env {
	t.Helper()
	return newEnv(t, withYandex(yu))
}

func TestYandexNewAccount(t *testing.T) {
	yu := auth.YandexUser{ID: "ya-1", Email: "Anna@Yandex.ru", FirstName: "Анна", LastName: "Петрова"}
	e := yandexEnv(t, yu)
	ctx := context.Background()
	req := auth.YandexLoginRequest{Code: "ok", RedirectURI: "http://front.test/yandex"}

	// Первый вход без роли — 409 ROLE_REQUIRED.
	if _, _, err := e.svc.LoginWithYandex(ctx, req); !errors.Is(err, auth.ErrRoleRequired) {
		t.Fatalf("no role: %v", err)
	}
	req.Role, req.TermsAccepted = user.Student, false
	if _, _, err := e.svc.LoginWithYandex(ctx, req); !errors.Is(err, auth.ErrRoleRequired) {
		t.Fatalf("no terms: %v", err)
	}

	req.TermsAccepted = true
	pair, created, err := e.svc.LoginWithYandex(ctx, req)
	if err != nil || !created || pair.AccessToken == "" {
		t.Fatalf("create: %+v, created = %v, err = %v", pair, created, err)
	}
	rec, err := e.users.FindByEmail(ctx, "anna@yandex.ru")
	if err != nil || rec.Hash != nil || rec.User.YandexID == nil || *rec.User.YandexID != "ya-1" || rec.User.ConsentAt == nil {
		t.Fatalf("created user = %+v, %v", rec, err)
	}

	// Повторный вход — по yandex_id, роль больше не нужна.
	_, created, err = e.svc.LoginWithYandex(ctx, auth.YandexLoginRequest{Code: "ok", RedirectURI: "http://front.test/yandex"})
	if err != nil || created {
		t.Fatalf("second login: created = %v, err = %v", created, err)
	}

	if _, _, err := e.svc.LoginWithYandex(ctx, auth.YandexLoginRequest{Code: "bad"}); !errors.Is(err, auth.ErrYandexCode) {
		t.Fatalf("bad code: %v", err)
	}
}

func TestYandexLinksExistingAccount(t *testing.T) {
	yu := auth.YandexUser{ID: "ya-2", Email: "anna@example.com"}
	e := yandexEnv(t, yu)
	ctx := context.Background()
	register(t, e, "anna@example.com")

	// Аккаунт с паролем находится по почте и привязывается к Яндексу.
	_, created, err := e.svc.LoginWithYandex(ctx, auth.YandexLoginRequest{Code: "ok"})
	if err != nil || created {
		t.Fatalf("link: created = %v, err = %v", created, err)
	}
	rec, _ := e.users.FindByEmail(ctx, "anna@example.com")
	if rec.User.YandexID == nil || *rec.User.YandexID != "ya-2" || rec.Hash == nil {
		t.Fatalf("linked user = %+v", rec)
	}

	// Та же почта у другого аккаунта Яндекса — не перепривязываем.
	other := newEnv(t, withYandex(auth.YandexUser{ID: "ya-3", Email: "anna@example.com"}))
	register(t, other, "anna@example.com")
	if _, _, err := other.svc.LoginWithYandex(ctx, auth.YandexLoginRequest{Code: "ok"}); err != nil {
		t.Fatal(err)
	}
	otherUser, _ := other.users.FindByEmail(ctx, "anna@example.com")
	stranger := "ya-other"
	_ = other.users.SetYandexID(ctx, otherUser.User.ID, stranger)
	if _, _, err := other.svc.LoginWithYandex(ctx, auth.YandexLoginRequest{Code: "ok"}); !errors.Is(err, user.ErrEmailTaken) {
		t.Fatalf("email linked to another yandex account: %v", err)
	}
}

func TestYandexEdgeCases(t *testing.T) {
	ctx := context.Background()

	noEmail := yandexEnv(t, auth.YandexUser{ID: "ya-4"})
	if _, _, err := noEmail.svc.LoginWithYandex(ctx, auth.YandexLoginRequest{Code: "ok", Role: user.Mentor, TermsAccepted: true}); !errors.Is(err, auth.ErrYandexNoEmail) {
		t.Fatalf("no email: %v", err)
	}

	disabled := newEnv(t)
	if _, _, err := disabled.svc.LoginWithYandex(ctx, auth.YandexLoginRequest{Code: "ok"}); !errors.Is(err, auth.ErrYandexDisabled) {
		t.Fatalf("disabled: %v", err)
	}
}

func TestYandexHandler(t *testing.T) {
	e := yandexEnv(t, auth.YandexUser{ID: "ya-5", Email: "ivan@yandex.ru", FirstName: "Иван"})
	mux := http.NewServeMux()
	auth.NewHandler(validation.NewValidator(), slog.New(slog.NewTextHandler(io.Discard, nil)), e.svc).Register(mux)

	post := func(body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/auth/yandex", strings.NewReader(body)))
		return rec
	}

	rec := post(`{"code":"ok","redirect_uri":"http://front.test/yandex"}`)
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), `"ROLE_REQUIRED"`) {
		t.Fatalf("no role: %d %s", rec.Code, rec.Body)
	}
	rec = post(`{"code":"ok","redirect_uri":"http://front.test/yandex","role":"mentor","terms_accepted":true}`)
	if rec.Code != http.StatusCreated || !strings.Contains(rec.Body.String(), `"refresh_token"`) {
		t.Fatalf("create: %d %s", rec.Code, rec.Body)
	}
	if rec := post(`{"code":"ok","redirect_uri":"http://front.test/yandex"}`); rec.Code != http.StatusOK {
		t.Fatalf("login: %d %s", rec.Code, rec.Body)
	}
	if rec := post(`{"code":"bad","redirect_uri":"http://front.test/yandex"}`); rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), `"INVALID_CODE"`) {
		t.Fatalf("bad code: %d %s", rec.Code, rec.Body)
	}
	if rec := post(`{"code":"ok","redirect_uri":"not a url","role":"admin"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("validation: %d %s", rec.Code, rec.Body)
	}
}
