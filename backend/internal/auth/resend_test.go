package auth_test

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/synctest"
	"time"

	"github.com/sonixxks/Mentor/backend/internal/auth"
	"github.com/sonixxks/Mentor/backend/internal/platform/memory"
	"github.com/sonixxks/Mentor/backend/internal/platform/validation"
)

type resendMailer struct {
	codes []string
	err   error
}

func (m *resendMailer) SendVerificationCode(_ context.Context, _ string, code string) error {
	if m.err != nil {
		return m.err
	}
	m.codes = append(m.codes, code)
	return nil
}

func TestResendCodeHTTP(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx := context.Background()
		store := memory.NewRegistrationStore()
		limiter := memory.NewResendLimiter()
		mail := &resendMailer{}
		svc := auth.NewService(auth.ServiceDeps{Registrations: store, ResendLimiter: limiter, Mailer: mail, Codes: auth.RandomCodeGenerator{}}, auth.Settings{CodeSettings: auth.CodeSettings{HashSecret: []byte("test"), TTL: 10 * time.Minute, ResendInterval: time.Minute, MaxAttempts: 3}})
		mux := http.NewServeMux()
		auth.NewHandler(validation.NewValidator(), slog.Default(), svc).Register(mux)
		post := func(email string) *httptest.ResponseRecorder {
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, httptest.NewRequest("POST", "/auth/resend-code", strings.NewReader(`{"email":"`+email+`"}`)))
			return w
		}
		if w := post("missing@example.org"); w.Code != 200 || len(mail.codes) != 0 {
			t.Fatal(w.Code, mail.codes)
		}
		const email = "student@example.org"
		p := auth.PendingRegistration{Email: email, FirstName: "Иван", PasswordHash: "bcrypt-hash", CodeHash: "old"}
		if err := store.Save(ctx, p, time.Minute); err != nil {
			t.Fatal(err)
		}
		if _, err := store.IncrementAttempts(ctx, email); err != nil {
			t.Fatal(err)
		}
		mail.err = errors.New("delivery failed")
		if w := post(email); w.Code != 500 {
			t.Fatal(w.Code)
		}
		mail.err = nil
		replies := make(chan *httptest.ResponseRecorder, 2)
		for range 2 {
			go func() { replies <- post(" Student@Example.Org ") }()
		}
		first, second := <-replies, <-replies
		if first.Code == 429 {
			first, second = second, first
		}
		if first.Code != 200 || second.Code != 429 || second.Header().Get("Retry-After") != "60" || len(mail.codes) != 1 {
			t.Fatal(first.Code, second.Code, mail.codes)
		}
		sent := mail.codes[0]
		time.Sleep(time.Minute)
		if w := post(email); w.Code != 200 || len(mail.codes) != 2 || mail.codes[1] == sent {
			t.Fatal(w.Code, mail.codes)
		}
		saved, err := store.Get(ctx, email)
		if err != nil || saved.FirstName != p.FirstName || saved.PasswordHash != p.PasswordHash || saved.Attempts != 0 {
			t.Fatal(saved, err)
		}
		if _, err := svc.VerifyEmail(ctx, auth.VerifyEmailRequest{Email: email, Code: sent}); !errors.Is(err, auth.ErrInvalidCode) {
			t.Fatal(err)
		}
		time.Sleep(10 * time.Minute)
		if w := post(email); w.Code != 200 || len(mail.codes) != 2 {
			t.Fatal(w.Code, mail.codes)
		}
	})
}
