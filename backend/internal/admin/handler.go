// Package admin — ручки администратора. Пока только приглашение кураторов.
package admin

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-playground/validator/v10"
	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/auth"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/httpx"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

type Inviter interface {
	InviteCurator(ctx context.Context, req auth.InviteCuratorRequest) (auth.CuratorInvite, error)
}

type Handler struct {
	inviter  Inviter
	validate *validator.Validate
	auth     *middleware.Auth
	log      *slog.Logger
}

func NewHandler(inviter Inviter, validate *validator.Validate, auth *middleware.Auth, log *slog.Logger) *Handler {
	return &Handler{inviter: inviter, validate: validate, auth: auth, log: log}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.Handle("POST /admin/curators", h.auth.Require(h.createCurator, user.Admin))
}

// userItemJSON — AdminUserItem из контракта.
type userItemJSON struct {
	ID        uuid.UUID `json:"id"`
	FirstName string    `json:"first_name"`
	LastName  string    `json:"last_name"`
	Email     string    `json:"email"`
	Role      user.Role `json:"role"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"created_at"`
}

// createCurator: 201 — куратор создан, 200 — приглашение отправлено повторно, 409 — почта занята.
func (h *Handler) createCurator(w http.ResponseWriter, r *http.Request) {
	var req auth.InviteCuratorRequest
	if !httpx.ReadBodyWithLimit(w, r, &req) {
		return
	}
	if err := h.validate.Struct(req); err != nil {
		httpx.SendValidationErrors(w, err, http.StatusBadRequest)
		return
	}

	invite, err := h.inviter.InviteCurator(r.Context(), req)
	switch {
	case errors.Is(err, user.ErrEmailTaken):
		httpx.SendError(w, http.StatusConflict, httpx.ErrorResponse{ErrorCode: httpx.ErrConflict, Message: "почта уже занята другим аккаунтом"})
		return
	case err != nil:
		h.log.ErrorContext(r.Context(), "invite curator", "error", err)
		httpx.SendInternalError(w)
		return
	}

	status := http.StatusCreated
	if invite.Resent {
		status = http.StatusOK
	}
	httpx.SendJSON(w, status, userItemJSON{
		ID:        invite.User.ID,
		FirstName: invite.FirstName,
		LastName:  invite.LastName,
		Email:     invite.User.Email,
		Role:      user.Curator,
		Status:    "invited",
		CreatedAt: invite.User.CreatedAt,
	})
}
