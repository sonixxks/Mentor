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
	"github.com/sonixxks/Mentor/backend/internal/platform/validation"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

type fakeInviter struct {
	resent bool
	err    error
	got    auth.InviteCuratorRequest
}

func (f *fakeInviter) InviteCurator(_ context.Context, req auth.InviteCuratorRequest) (auth.CuratorInvite, error) {
	f.got = req
	return auth.CuratorInvite{User: user.User{ID: uuid.New(), Email: req.Email, Role: user.Curator}, FirstName: req.FirstName, LastName: req.LastName, Resent: f.resent}, f.err
}

func TestCreateCurator(t *testing.T) {
	tokens, err := auth.NewTokenManager("0123456789abcdef0123456789abcdef", time.Minute, "test")
	if err != nil {
		t.Fatal(err)
	}

	do := func(inv *fakeInviter, role user.Role, body string) *httptest.ResponseRecorder {
		mux := http.NewServeMux()
		NewHandler(inv, nil, validation.NewValidator(), middleware.NewAuth(tokens), slog.New(slog.NewTextHandler(io.Discard, nil))).Register(mux)
		token, _, _ := tokens.IssueAccessToken(uuid.New(), role)
		req := httptest.NewRequest(http.MethodPost, "/admin/curators", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}
	body := `{"first_name":"Елена","last_name":"Куратор","email":"elena@curator.ru"}`

	if rec := do(&fakeInviter{}, user.Curator, body); rec.Code != http.StatusForbidden {
		t.Fatalf("curator creates curator: %d", rec.Code)
	}
	rec := do(&fakeInviter{}, user.Admin, body)
	if rec.Code != http.StatusCreated || !strings.Contains(rec.Body.String(), `"status":"invited"`) || !strings.Contains(rec.Body.String(), `"role":"curator"`) {
		t.Fatalf("create: %d %s", rec.Code, rec.Body)
	}
	if rec := do(&fakeInviter{resent: true}, user.Admin, body); rec.Code != http.StatusOK {
		t.Fatalf("resend: %d", rec.Code)
	}
	if rec := do(&fakeInviter{err: user.ErrEmailTaken}, user.Admin, body); rec.Code != http.StatusConflict {
		t.Fatalf("taken: %d", rec.Code)
	}
	if rec := do(&fakeInviter{}, user.Admin, `{"first_name":"","email":"bad"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("validation: %d %s", rec.Code, rec.Body)
	}
}
