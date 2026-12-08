package auth

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/profile"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

// ErrInvitationInvalid — ссылка-приглашение просрочена, уже использована или не существует (400 INVALID_TOKEN).
var ErrInvitationInvalid = errors.New("ссылка-приглашение недействительна или устарела")

// InvitationSettings — приглашения кураторов. Заполняется в app.go из конфига.
type InvitationSettings struct {
	TTL time.Duration // api.yaml: 48 часов
	// LinkBase — страница фронтенда, к ней добавляется ?token=...
	LinkBase string
}

// InvitationStore хранит токены приглашений (в проде — Redis). Хранится только хэш токена.
type InvitationStore interface {
	// Save сохраняет токен; прежнее приглашение этого пользователя перестаёт действовать.
	Save(ctx context.Context, hash string, userID uuid.UUID, ttl time.Duration) error
	// Consume одноразово забирает токен; ErrInvitationInvalid, если его нет или он истёк.
	Consume(ctx context.Context, hash string) (uuid.UUID, error)
}

type InvitationMailer interface {
	SendCuratorInvitation(ctx context.Context, email, link string) error
}

// CuratorInvite — результат приглашения для ответа администратору.
type CuratorInvite struct {
	User      user.User
	FirstName string
	LastName  string
	// Resent — куратор уже был создан, но пароль не задал: приглашение отправлено повторно.
	Resent bool
}

// InviteCurator создаёт аккаунт куратора без пароля и отправляет письмо со ссылкой.
// Если куратор уже создан и пароль не задал — отправляет новое приглашение;
// если почта занята другим аккаунтом — user.ErrEmailTaken.
func (s *Service) InviteCurator(ctx context.Context, req InviteCuratorRequest) (CuratorInvite, error) {
	email := normalizeEmail(req.Email)
	invite := CuratorInvite{FirstName: strings.TrimSpace(req.FirstName), LastName: strings.TrimSpace(req.LastName)}

	rec, err := s.userRepo.FindByEmail(ctx, email)
	switch {
	case err == nil:
		if rec.User.Role != user.Curator || rec.Hash != nil {
			return CuratorInvite{}, user.ErrEmailTaken
		}
		invite.User, invite.Resent = rec.User, true
	case errors.Is(err, user.ErrUserNotFound):
		err = s.transactions.ExecuteInTransaction(ctx, func(ctx context.Context) error {
			created, err := s.userRepo.Create(ctx, user.UserRecord{User: user.User{Email: email, Role: user.Curator}})
			if err != nil {
				return err
			}
			if _, err := s.profileRepo.Create(ctx, profile.Profile{UserID: created.ID, FirstName: invite.FirstName, LastName: invite.LastName}); err != nil {
				return err
			}
			invite.User = created
			return nil
		})
		if err != nil {
			return CuratorInvite{}, err
		}
	default:
		return CuratorInvite{}, fmt.Errorf("find user: %w", err)
	}

	token := generateRefreshToken()
	if err := s.invitations.Save(ctx, hashRefreshToken(token), invite.User.ID, s.settings.Invitation.TTL); err != nil {
		return CuratorInvite{}, fmt.Errorf("save invitation: %w", err)
	}
	link := s.settings.Invitation.LinkBase + "?token=" + url.QueryEscape(token)
	if err := s.invitationMailer.SendCuratorInvitation(ctx, email, link); err != nil {
		return CuratorInvite{}, fmt.Errorf("send invitation: %w", err)
	}
	return invite, nil
}

// AcceptInvitation — куратор задаёт пароль по ссылке из письма и сразу входит.
func (s *Service) AcceptInvitation(ctx context.Context, req AcceptInvitationRequest) (TokenPair, error) {
	if len(req.NewPassword) > BcryptLimit {
		return TokenPair{}, ErrPasswordTooLong
	}
	userID, err := s.invitations.Consume(ctx, hashRefreshToken(req.Token))
	if err != nil {
		return TokenPair{}, err
	}

	hash, err := s.hasher.GenerateHash(req.NewPassword)
	if err != nil {
		return TokenPair{}, fmt.Errorf("generate hash: %w", err)
	}
	if err := s.userRepo.UpdatePassword(ctx, userID, hash); err != nil {
		if errors.Is(err, user.ErrUserNotFound) {
			return TokenPair{}, ErrInvitationInvalid
		}
		return TokenPair{}, fmt.Errorf("set password: %w", err)
	}

	rec, err := s.userRepo.FindByID(ctx, userID)
	if err != nil {
		return TokenPair{}, fmt.Errorf("find user: %w", err)
	}
	return s.issueTokenPair(ctx, rec.User, false)
}
