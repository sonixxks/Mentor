package auth

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/profile"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

var (
	// ErrYandexCode — Яндекс не принял код авторизации (просрочен, уже использован, чужой).
	ErrYandexCode = errors.New("код авторизации Яндекса недействителен или устарел")
	// ErrYandexNoEmail — у аккаунта Яндекса нет почты, а без неё аккаунт на платформе не создать.
	ErrYandexNoEmail = errors.New("у аккаунта Яндекса нет почты")
	// ErrRoleRequired — первый вход через Яндекс: нужны role и terms_accepted (409 ROLE_REQUIRED).
	ErrRoleRequired = errors.New("выберите роль и примите условия, чтобы создать аккаунт")
	// ErrYandexDisabled — в конфиге нет ключей приложения Яндекса.
	ErrYandexDisabled = errors.New("вход через Яндекс не настроен")
)

// YandexUser — данные пользователя из Яндекс ID. Почта от Яндекса считается подтверждённой.
type YandexUser struct {
	ID        string
	Email     string
	FirstName string
	LastName  string
}

// YandexAuthenticator меняет код авторизации на данные пользователя (oauth.yandex.ru + login.yandex.ru).
type YandexAuthenticator interface {
	Exchange(ctx context.Context, code string) (YandexUser, error)
}

// YandexUsers — поиск и привязка аккаунтов по yandex_id.
type YandexUsers interface {
	FindByYandexID(ctx context.Context, yandexID string) (user.UserRecord, error)
	SetYandexID(ctx context.Context, userID uuid.UUID, yandexID string) error
}

// LoginWithYandex ищет аккаунт по yandex_id, затем по почте (и привязывает Яндекс к найденному).
// Если аккаунта нет — создаёт его без пароля; для этого нужны role и terms_accepted.
// created = true, если аккаунт создан (201).
func (s *Service) LoginWithYandex(ctx context.Context, req YandexLoginRequest) (pair TokenPair, created bool, err error) {
	if s.yandex == nil || s.yandexUsers == nil {
		return TokenPair{}, false, ErrYandexDisabled
	}

	yu, err := s.yandex.Exchange(ctx, req.Code)
	if err != nil {
		return TokenPair{}, false, err
	}

	rec, err := s.yandexUsers.FindByYandexID(ctx, yu.ID)
	if err == nil {
		pair, err = s.issueTokenPair(ctx, rec.User, false)
		return pair, false, err
	}
	if !errors.Is(err, user.ErrUserNotFound) {
		return TokenPair{}, false, fmt.Errorf("find by yandex id: %w", err)
	}

	email := normalizeEmail(yu.Email)
	if email == "" {
		return TokenPair{}, false, ErrYandexNoEmail
	}

	rec, err = s.userRepo.FindByEmail(ctx, email)
	switch {
	case err == nil:
		// Почта уже привязана к другому аккаунту Яндекса — не перепривязываем молча.
		if rec.User.YandexID != nil && *rec.User.YandexID != yu.ID {
			return TokenPair{}, false, user.ErrEmailTaken
		}
		if err := s.yandexUsers.SetYandexID(ctx, rec.User.ID, yu.ID); err != nil {
			return TokenPair{}, false, fmt.Errorf("link yandex id: %w", err)
		}
		pair, err = s.issueTokenPair(ctx, rec.User, false)
		return pair, false, err
	case !errors.Is(err, user.ErrUserNotFound):
		return TokenPair{}, false, fmt.Errorf("find user: %w", err)
	}

	if !req.Role.Registrable() || !req.TermsAccepted {
		return TokenPair{}, false, ErrRoleRequired
	}

	now := s.now().UTC()
	yandexID := yu.ID
	var newUser user.User
	err = s.transactions.ExecuteInTransaction(ctx, func(ctx context.Context) error {
		u, err := s.userRepo.Create(ctx, user.UserRecord{User: user.User{
			Email: email, Role: req.Role, ConsentAt: &now, YandexID: &yandexID,
		}})
		if err != nil {
			return err
		}
		_, err = s.profileRepo.Create(ctx, profile.Profile{
			UserID: u.ID, FirstName: strings.TrimSpace(yu.FirstName), LastName: strings.TrimSpace(yu.LastName),
		})
		newUser = u
		return err
	})
	if err != nil {
		return TokenPair{}, false, err
	}

	pair, err = s.issueTokenPair(ctx, newUser, false)
	return pair, true, err
}
