package account

import (
	"context"
	"errors"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/auth"
)

type passwordUsers interface {
	Users
	ReplacePassword(ctx context.Context, id uuid.UUID, expected *string, hash string) (bool, error)
}

type sessionRevoker interface {
	DeleteAllForUser(context.Context, uuid.UUID) error
}

type PasswordService struct {
	users    passwordUsers
	hasher   auth.Hasher
	sessions sessionRevoker
	tx       auth.TransactionManager
}

func NewPasswordService(users passwordUsers, hasher auth.Hasher, sessions sessionRevoker, tx auth.TransactionManager) *PasswordService {
	return &PasswordService{users: users, hasher: hasher, sessions: sessions, tx: tx}
}

type passwordInput struct {
	Current string `json:"current_password"`
	New     string `json:"new_password"`
}

var errNewPassword = errors.New("новый пароль должен содержать не менее 8 символов и не более 72 байт")
var errCurrentPassword = errors.New("укажите текущий пароль")
var errWrongPassword = errors.New("неверный текущий пароль")

func (s *PasswordService) change(ctx context.Context, id uuid.UUID, in passwordInput) error {
	if utf8.RuneCountInString(in.New) < 8 || len(in.New) > auth.BcryptLimit {
		return errNewPassword
	}
	rec, err := s.users.FindByID(ctx, id)
	if err != nil {
		return err
	}
	if rec.Hash != nil {
		if in.Current == "" {
			return errCurrentPassword
		}
		if err := s.hasher.VerifyHash(in.Current, *rec.Hash); err != nil {
			if errors.Is(err, auth.ErrInvalidCredentials) {
				return errWrongPassword
			}
			return err
		}
	} else if rec.User.YandexID == nil {
		return errCurrentPassword
	}
	hash, err := s.hasher.GenerateHash(in.New)
	if err != nil {
		return err
	}
	return s.tx.ExecuteInTransaction(ctx, func(ctx context.Context) error {
		changed, err := s.users.ReplacePassword(ctx, id, rec.Hash, hash)
		if err != nil {
			return err
		}
		if !changed {
			return errWrongPassword
		}
		return s.sessions.DeleteAllForUser(ctx, id)
	})
}
