package auth

import (
	"context"
	"errors"
	"fmt"

	"github.com/sonixxks/Mentor/backend/internal/user"
)

// Refresh обменивает одноразовый refresh-токен на новую пару; remember_me сохраняется.
func (s *Service) Refresh(ctx context.Context, req RefreshRequest) (TokenPair, error) {
	session, err := s.refreshToken.Consume(ctx, hashRefreshToken(req.RefreshToken))
	if err != nil {
		return TokenPair{}, err
	}

	rec, err := s.userRepo.FindByID(ctx, session.UserID)
	if errors.Is(err, user.ErrUserNotFound) {
		return TokenPair{}, ErrRefreshTokenNotFound
	}
	if err != nil {
		return TokenPair{}, fmt.Errorf("find user: %w", err)
	}
	// Ротация могла начаться одновременно со сменой пароля.
	changed := rec.User.PasswordChangedAt
	if changed != nil && (session.PasswordChangedAt == nil || !changed.Equal(*session.PasswordChangedAt)) {
		return TokenPair{}, ErrRefreshTokenNotFound
	}
	return s.issueTokenPair(ctx, rec.User, session.RememberMe)
}
