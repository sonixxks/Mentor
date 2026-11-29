package tasks

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/sonixxks/Mentor/backend/internal/platform/authctx"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/httpx"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

type taskService interface {
	list(context.Context, uuid.UUID, authctx.Principal) ([]task, error)
	create(context.Context, uuid.UUID, authctx.Principal, taskInput) (task, error)
	update(context.Context, uuid.UUID, authctx.Principal, taskInput) (task, error)
	remove(context.Context, uuid.UUID, authctx.Principal) error
	changeStatus(context.Context, uuid.UUID, authctx.Principal, statusInput) (task, error)
	comments(context.Context, uuid.UUID, authctx.Principal) ([]comment, error)
	addComment(context.Context, uuid.UUID, authctx.Principal, string) (comment, error)
}

type Handler struct {
	service taskService
	auth    *middleware.Auth
	log     *slog.Logger
}

func NewHandler(service taskService, auth *middleware.Auth, log *slog.Logger) *Handler {
	return &Handler{service, auth, log}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.Handle("GET /workspaces/{id}/tasks", h.auth.Require(h.handle, user.Student, user.Mentor))
	mux.Handle("POST /workspaces/{id}/tasks", h.auth.Require(h.handle, user.Mentor))
	mux.Handle("PATCH /tasks/{id}", h.auth.Require(h.handle, user.Mentor))
	mux.Handle("DELETE /tasks/{id}", h.auth.Require(h.handle, user.Mentor))
	mux.Handle("PATCH /tasks/{id}/status", h.auth.Require(h.handleStatus, user.Student, user.Mentor))
	mux.Handle("GET /tasks/{id}/comments", h.auth.Require(h.handleComments, user.Student, user.Mentor))
	mux.Handle("POST /tasks/{id}/comments", h.auth.Require(h.handleComments, user.Student, user.Mentor))
}

func (h *Handler) handle(w http.ResponseWriter, r *http.Request) {
	id, err := httpx.PathUUID(r, "id")
	if err != nil {
		httpx.SendBadRequest(w, httpx.MsgValidation, err.Error())
		return
	}
	actor, _ := middleware.PrincipalFrom(r.Context())
	ctx := r.Context()
	var result any
	status := http.StatusOK
	switch r.Method {
	case http.MethodGet:
		result, err = h.service.list(ctx, id, actor)
	case http.MethodDelete:
		err = h.service.remove(ctx, id, actor)
		status = http.StatusNoContent
	case http.MethodPost, http.MethodPatch:
		var in taskInput
		if !httpx.ReadBodyWithLimit(w, r, &in) {
			return
		}
		if r.Method == http.MethodPost {
			result, err = h.service.create(ctx, id, actor, in)
			status = http.StatusCreated
		} else {
			result, err = h.service.update(ctx, id, actor, in)
		}
	}
	if err != nil {
		h.writeError(ctx, w, err)
		return
	}
	if status == http.StatusNoContent {
		w.WriteHeader(status)
		return
	}
	httpx.SendJSON(w, status, result)
}

func (h *Handler) writeError(ctx context.Context, w http.ResponseWriter, err error) {
	var invalid invalidInput
	switch {
	case errors.As(err, &invalid):
		httpx.SendBadRequest(w, httpx.MsgValidation, invalid.Error())
	case errors.Is(err, pgx.ErrNoRows):
		httpx.SendError(w, 404, httpx.ErrorResponse{ErrorCode: httpx.ErrNotFound, Message: "задача или пространство не найдены"})
	case errors.Is(err, errForbidden):
		httpx.SendError(w, 403, httpx.ErrorResponse{ErrorCode: httpx.ErrForbidden, Message: err.Error()})
	case errors.Is(err, errLocked), errors.Is(err, errTransition):
		httpx.SendError(w, 409, httpx.ErrorResponse{ErrorCode: httpx.ErrInvalidTransition, Message: err.Error()})
	default:
		h.log.ErrorContext(ctx, "workspace tasks", "error", err)
		httpx.SendInternalError(w)
	}
}

func (h *Handler) handleStatus(w http.ResponseWriter, r *http.Request) {
	id, err := httpx.PathUUID(r, "id")
	if err != nil {
		httpx.SendBadRequest(w, httpx.MsgValidation, err.Error())
		return
	}
	var in statusInput
	if !httpx.ReadBodyWithLimit(w, r, &in) {
		return
	}
	actor, _ := middleware.PrincipalFrom(r.Context())
	updated, err := h.service.changeStatus(r.Context(), id, actor, in)
	if err != nil {
		h.writeError(r.Context(), w, err)
		return
	}
	httpx.SendJSON(w, http.StatusOK, updated)
}
func (h *Handler) handleComments(w http.ResponseWriter, r *http.Request) {
	id, err := httpx.PathUUID(r, "id")
	if err != nil {
		httpx.SendBadRequest(w, httpx.MsgValidation, err.Error())
		return
	}
	actor, _ := middleware.PrincipalFrom(r.Context())
	if r.Method == http.MethodGet {
		comments, err := h.service.comments(r.Context(), id, actor)
		if err != nil {
			h.writeError(r.Context(), w, err)
			return
		}
		httpx.SendJSON(w, http.StatusOK, comments)
		return
	}
	var body struct {
		Text string `json:"text"`
	}
	if !httpx.ReadBodyWithLimit(w, r, &body) {
		return
	}
	c, err := h.service.addComment(r.Context(), id, actor, body.Text)
	if err != nil {
		h.writeError(r.Context(), w, err)
		return
	}
	httpx.SendJSON(w, http.StatusCreated, c)
}
