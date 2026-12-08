package auth_test

import (
	"context"
	"errors"
	"net/url"
	"strings"
	"testing"

	"github.com/sonixxks/Mentor/backend/internal/auth"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

func tokenFromLink(t *testing.T, link string) string {
	t.Helper()
	if !strings.HasPrefix(link, "http://front.test/invitation?token=") {
		t.Fatalf("link = %q", link)
	}
	u, err := url.Parse(link)
	if err != nil {
		t.Fatal(err)
	}
	return u.Query().Get("token")
}

func TestCuratorInvitation(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	req := auth.InviteCuratorRequest{FirstName: "Елена", LastName: "Куратор", Email: " Elena@Curator.ru "}

	invite, err := e.svc.InviteCurator(ctx, req)
	if err != nil {
		t.Fatal(err)
	}
	if invite.Resent || invite.User.Role != user.Curator || invite.User.Email != "elena@curator.ru" {
		t.Fatalf("invite = %+v", invite)
	}
	first := tokenFromLink(t, e.mail.links["elena@curator.ru"])

	// Повторное приглашение: старая ссылка перестаёт работать.
	again, err := e.svc.InviteCurator(ctx, req)
	if err != nil || !again.Resent || again.User.ID != invite.User.ID {
		t.Fatalf("resend = %+v, %v", again, err)
	}
	second := tokenFromLink(t, e.mail.links["elena@curator.ru"])
	if _, err := e.svc.AcceptInvitation(ctx, auth.AcceptInvitationRequest{Token: first, NewPassword: "curator-pass"}); !errors.Is(err, auth.ErrInvitationInvalid) {
		t.Fatalf("old link: %v", err)
	}

	pair, err := e.svc.AcceptInvitation(ctx, auth.AcceptInvitationRequest{Token: second, NewPassword: "curator-pass"})
	if err != nil || pair.AccessToken == "" || pair.RefreshToken == "" {
		t.Fatalf("accept: %+v, %v", pair, err)
	}
	if _, err := e.svc.AcceptInvitation(ctx, auth.AcceptInvitationRequest{Token: second, NewPassword: "other-pass"}); !errors.Is(err, auth.ErrInvitationInvalid) {
		t.Fatalf("link is one-time: %v", err)
	}
	if _, err := e.svc.Login(ctx, auth.LoginRequest{Email: "elena@curator.ru", Password: "curator-pass"}); err != nil {
		t.Fatalf("curator login: %v", err)
	}

	// Куратор уже задал пароль — новое приглашение на эту почту невозможно.
	if _, err := e.svc.InviteCurator(ctx, req); !errors.Is(err, user.ErrEmailTaken) {
		t.Fatalf("invite active curator: %v", err)
	}

	// Почта занята учеником.
	register(t, e, "anna@example.com")
	if _, err := e.svc.InviteCurator(ctx, auth.InviteCuratorRequest{FirstName: "А", LastName: "П", Email: "anna@example.com"}); !errors.Is(err, user.ErrEmailTaken) {
		t.Fatalf("student email: %v", err)
	}

	if _, err := e.svc.AcceptInvitation(ctx, auth.AcceptInvitationRequest{Token: "garbage", NewPassword: "curator-pass"}); !errors.Is(err, auth.ErrInvitationInvalid) {
		t.Fatalf("garbage token: %v", err)
	}
}
