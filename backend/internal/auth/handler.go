package auth

import (
	"context"
	"log/slog"
	"net/http"
	"strings"

	"github.com/go-playground/validator/v10"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/httpx"
)

func NewHandler(validate *validator.Validate, log *slog.Logger, authService AuthService) *AuthHandler {
	return &AuthHandler{
		validate:    validate,
		log:         log,
		authService: authService,
	}
}

type AuthHandler struct {
	validate    *validator.Validate
	log         *slog.Logger
	authService AuthService
}

type AuthService interface {
	VerifyEmail(context.Context, VerifyEmailRequest) (TokenPair, error)
	Register(ctx context.Context, req RegRequest) (RegisterResult, error)
	Login(ctx context.Context, req LoginRequest) (TokenPair, error)
	ResendCode(ctx context.Context, req ResendCodeRequest) (RegisterResult, error)
	Refresh(ctx context.Context, req RefreshRequest) (TokenPair, error)
	ForgotPassword(ctx context.Context, req ForgotPasswordRequest) (RegisterResult, error)
	VerifyResetCode(ctx context.Context, req VerifyResetCodeRequest) error
	ResetPassword(ctx context.Context, req ResetPasswordRequest) (TokenPair, error)
	AcceptInvitation(ctx context.Context, req AcceptInvitationRequest) (TokenPair, error)
	LoginWithYandex(ctx context.Context, req YandexLoginRequest) (TokenPair, bool, error)
}

func (h *AuthHandler) handleRegister(w http.ResponseWriter, r *http.Request) {
	req := RegRequest{}

	if !httpx.ReadBodyWithLimit(w, r, &req) {
		return
	}
	req.Email = strings.TrimSpace(req.Email)
	req.FirstName = strings.TrimSpace(req.FirstName)
	req.LastName = strings.TrimSpace(req.LastName)
	req.MiddleName = strings.TrimSpace(req.MiddleName)

	err := h.validate.Struct(req)
	if err != nil {
		httpx.SendValidationErrors(w, err, http.StatusBadRequest)
		return
	}

	regResult, err := h.authService.Register(r.Context(), req)
	if err != nil {
		h.writeError(w, r, "register", err)
		return
	}

	resp := CodeSentResponse{
		ExpiresInSeconds:   int(regResult.CodeExpiresIn.Seconds()),
		ResendAfterSeconds: int(regResult.ResendAfter.Seconds()),
	}

	httpx.SendJSON(w, http.StatusOK, resp)
}

func (h *AuthHandler) handleLogin(w http.ResponseWriter, r *http.Request) {

	req := LoginRequest{}
	if !httpx.ReadBodyWithLimit(w, r, &req) {
		return
	}
	req.Email = strings.TrimSpace(req.Email)

	err := h.validate.Struct(req)
	if err != nil {
		httpx.SendValidationErrors(w, err, http.StatusBadRequest)
		return
	}

	loginRes, err := h.authService.Login(r.Context(), req)
	if err != nil {
		h.writeError(w, r, "login", err)
		return
	}

	resp := TokenResponse{
		AccessToken:  loginRes.AccessToken,
		RefreshToken: loginRes.RefreshToken,
	}

	httpx.SendJSON(w, http.StatusOK, resp)
}

func (h *AuthHandler) Register(mux *http.ServeMux) {

	mux.HandleFunc("POST /auth/verify-email", h.handleVerifyEmail)
	//Registration
	mux.HandleFunc("POST /auth/register", h.handleRegister)

	mux.HandleFunc("POST /auth/resend-code", h.handleResendCode)

	//Login
	mux.HandleFunc("POST /auth/login", h.handleLogin)
	mux.HandleFunc("POST /auth/refresh", h.handleRefresh)

	//Password reset
	mux.HandleFunc("POST /auth/password/forgot", h.handleForgotPassword)
	mux.HandleFunc("POST /auth/password/verify-code", h.handleVerifyResetCode)
	mux.HandleFunc("POST /auth/password/reset", h.handleResetPassword)

	//Curator invitation
	mux.HandleFunc("POST /auth/invitation/accept", h.handleAcceptInvitation)

	//Yandex ID
	mux.HandleFunc("POST /auth/yandex", h.handleYandex)
}

// handleYandex: 200 — вход в существующий аккаунт, 201 — аккаунт создан.
func (h *AuthHandler) handleYandex(w http.ResponseWriter, r *http.Request) {
	var req YandexLoginRequest
	if !httpx.ReadBodyWithLimit(w, r, &req) {
		return
	}
	req.Code = strings.TrimSpace(req.Code)
	if err := h.validate.Struct(req); err != nil {
		httpx.SendValidationErrors(w, err, http.StatusBadRequest)
		return
	}
	pair, created, err := h.authService.LoginWithYandex(r.Context(), req)
	if err != nil {
		h.writeError(w, r, "yandex", err)
		return
	}
	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	httpx.SendJSON(w, status, TokenResponse{AccessToken: pair.AccessToken, RefreshToken: pair.RefreshToken})
}

func (h *AuthHandler) handleAcceptInvitation(w http.ResponseWriter, r *http.Request) {
	var req AcceptInvitationRequest
	if !httpx.ReadBodyWithLimit(w, r, &req) {
		return
	}
	req.Token = strings.TrimSpace(req.Token)
	if err := h.validate.Struct(req); err != nil {
		httpx.SendValidationErrors(w, err, http.StatusBadRequest)
		return
	}
	pair, err := h.authService.AcceptInvitation(r.Context(), req)
	if err != nil {
		h.writeError(w, r, "invitation-accept", err)
		return
	}
	httpx.SendJSON(w, http.StatusOK, TokenResponse{AccessToken: pair.AccessToken, RefreshToken: pair.RefreshToken})
}

func (h *AuthHandler) handleForgotPassword(w http.ResponseWriter, r *http.Request) {
	var req ForgotPasswordRequest
	if !httpx.ReadBodyWithLimit(w, r, &req) {
		return
	}
	req.Email = normalizeEmail(req.Email)
	if err := h.validate.Struct(req); err != nil {
		httpx.SendValidationErrors(w, err, http.StatusBadRequest)
		return
	}
	res, err := h.authService.ForgotPassword(r.Context(), req)
	if err != nil {
		h.writeError(w, r, "password-forgot", err)
		return
	}
	httpx.SendJSON(w, http.StatusOK, CodeSentResponse{
		ExpiresInSeconds:   int(res.CodeExpiresIn.Seconds()),
		ResendAfterSeconds: int(res.ResendAfter.Seconds()),
	})
}

func (h *AuthHandler) handleVerifyResetCode(w http.ResponseWriter, r *http.Request) {
	var req VerifyResetCodeRequest
	if !httpx.ReadBodyWithLimit(w, r, &req) {
		return
	}
	req.Email = normalizeEmail(req.Email)
	if err := h.validate.Struct(req); err != nil {
		httpx.SendValidationErrors(w, err, http.StatusBadRequest)
		return
	}
	if err := h.authService.VerifyResetCode(r.Context(), req); err != nil {
		h.writeError(w, r, "password-verify-code", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *AuthHandler) handleResetPassword(w http.ResponseWriter, r *http.Request) {
	var req ResetPasswordRequest
	if !httpx.ReadBodyWithLimit(w, r, &req) {
		return
	}
	req.Email = normalizeEmail(req.Email)
	if err := h.validate.Struct(req); err != nil {
		httpx.SendValidationErrors(w, err, http.StatusBadRequest)
		return
	}
	pair, err := h.authService.ResetPassword(r.Context(), req)
	if err != nil {
		h.writeError(w, r, "password-reset", err)
		return
	}
	httpx.SendJSON(w, http.StatusOK, TokenResponse{AccessToken: pair.AccessToken, RefreshToken: pair.RefreshToken})
}

func (h *AuthHandler) handleResendCode(w http.ResponseWriter, r *http.Request) {
	var req ResendCodeRequest
	if !httpx.ReadBodyWithLimit(w, r, &req) {
		return
	}
	req.Email = normalizeEmail(req.Email)
	if err := h.validate.Struct(req); err != nil {
		httpx.SendValidationErrors(w, err, http.StatusBadRequest)
		return
	}
	res, err := h.authService.ResendCode(r.Context(), req)
	if err != nil {
		h.writeError(w, r, "resend-code", err)
		return
	}
	httpx.SendJSON(w, http.StatusOK, CodeSentResponse{
		ExpiresInSeconds:   int(res.CodeExpiresIn.Seconds()),
		ResendAfterSeconds: int(res.ResendAfter.Seconds()),
	})
}

func (h *AuthHandler) handleRefresh(w http.ResponseWriter, r *http.Request) {
	var req RefreshRequest
	if !httpx.ReadBodyWithLimit(w, r, &req) {
		return
	}
	if err := h.validate.Struct(req); err != nil {
		// Пустой токен — та же ситуация, что и отозванный: нужно войти заново.
		h.writeError(w, r, "refresh", ErrRefreshTokenNotFound)
		return
	}
	pair, err := h.authService.Refresh(r.Context(), req)
	if err != nil {
		h.writeError(w, r, "refresh", err)
		return
	}
	httpx.SendJSON(w, http.StatusOK, TokenResponse{AccessToken: pair.AccessToken, RefreshToken: pair.RefreshToken})
}

func (h *AuthHandler) handleVerifyEmail(w http.ResponseWriter, r *http.Request) {
	var req VerifyEmailRequest
	if !httpx.ReadBodyWithLimit(w, r, &req) {
		return
	}
	req.Email = normalizeEmail(req.Email)
	if err := h.validate.Struct(req); err != nil {
		httpx.SendValidationErrors(w, err, http.StatusBadRequest)
		return
	}
	pair, err := h.authService.VerifyEmail(r.Context(), req)
	if err != nil {
		h.writeError(w, r, "verify-email", err)
		return
	}
	httpx.SendJSON(w, http.StatusCreated, TokenResponse{AccessToken: pair.AccessToken, RefreshToken: pair.RefreshToken})
}
