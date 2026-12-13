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

// UsersLister — список пользователей для кабинета администратора.
type UsersLister interface {
	List(ctx context.Context, f UsersFilter) ([]UserItem, int, Counts, error)
}

type Handler struct {
	inviter  Inviter
	users    UsersLister
	validate *validator.Validate
	auth     *middleware.Auth
	log      *slog.Logger
}

func NewHandler(inviter Inviter, users UsersLister, validate *validator.Validate, auth *middleware.Auth, log *slog.Logger) *Handler {
	return &Handler{inviter: inviter, users: users, validate: validate, auth: auth, log: log}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.Handle("GET /admin/users", h.auth.Require(h.listUsers, user.Admin))
	mux.Handle("POST /admin/curators", h.auth.Require(h.createCurator, user.Admin))
}

type usersPageJSON struct {
	Total  int        `json:"total"`
	Page   int        `json:"page"`
	Items  []UserItem `json:"items"`
	Counts Counts     `json:"counts"`
}

func (h *Handler) listUsers(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	page, err := httpx.ParsePage(q, 20, 100)
	if err != nil {
		httpx.SendBadRequest(w, httpx.MsgValidation, err.Error())
		return
	}
	p := httpx.NewQueryParser(q)
	f := UsersFilter{
		Role:   p.Enum("role", "", "student", "mentor", "curator"),
		Status: p.Enum("status", "", "active", "hidden", "awaiting_match", "invited"),
		Query:  p.String("q"),
		Limit:  page.Limit,
		Offset: page.Offset(),
	}
	if errs := p.Errors(); len(errs) > 0 {
		httpx.SendBadRequest(w, httpx.MsgValidation, errs...)
		return
	}

	items, total, counts, err := h.users.List(r.Context(), f)
	if err != nil {
		h.log.ErrorContext(r.Context(), "list users", "error", err)
		httpx.SendInternalError(w)
		return
	}
	if items == nil {
		items = []UserItem{}
	}
	httpx.SendJSON(w, http.StatusOK, usersPageJSON{Total: total, Page: page.Number, Items: items, Counts: counts})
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
