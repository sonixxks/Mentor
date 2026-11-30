package workspaces

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/platform/authctx"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/httpx"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

type WorkspaceService interface {
	Get(ctx context.Context, actor authctx.Principal, id uuid.UUID) (Detail, error)
	List(ctx context.Context, actor authctx.Principal, limit, offset int) ([]Summary, int, error)
}

type Handler struct {
	service WorkspaceService
	auth    *middleware.Auth
	log     *slog.Logger
}

func NewHandler(service WorkspaceService, auth *middleware.Auth, log *slog.Logger) *Handler {
	return &Handler{service: service, auth: auth, log: log}
}

func (h *Handler) Register(mux *http.ServeMux) {
	mux.Handle("GET /workspaces/{id}", h.auth.Require(h.detail, user.Student, user.Mentor))
	mux.Handle("GET /workspaces", h.auth.Require(h.list, user.Student, user.Mentor))
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	page, err := httpx.ParsePage(r.URL.Query(), 10, 50)
	if err != nil {
		httpx.SendBadRequest(w, httpx.MsgValidation, err.Error())
		return
	}

	p, _ := middleware.PrincipalFrom(r.Context())
	list, total, err := h.service.List(r.Context(), p, page.Limit, page.Offset())
	if err != nil {
		h.writeError(r.Context(), w, err)
		return
	}
	httpx.SendJSON(w, http.StatusOK, pageJSON{Total: total, Page: page.Number, Items: list})
}

func (h *Handler) detail(w http.ResponseWriter, r *http.Request) {
	id, err := httpx.PathUUID(r, "id")
	if err != nil {
		httpx.SendBadRequest(w, httpx.MsgValidation, err.Error())
		return
	}
	p, _ := middleware.PrincipalFrom(r.Context())
	detail, err := h.service.Get(r.Context(), p, id)
	if err != nil {
		h.writeError(r.Context(), w, err)
		return
	}
	httpx.SendJSON(w, http.StatusOK, detail)
}

func (h *Handler) writeError(ctx context.Context, w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrForbidden):
		httpx.SendError(w, http.StatusForbidden, httpx.ErrorResponse{ErrorCode: httpx.ErrForbidden, Message: ErrForbidden.Error()})
	case errors.Is(err, ErrNotFound):
		httpx.SendError(w, http.StatusNotFound, httpx.ErrorResponse{ErrorCode: httpx.ErrNotFound, Message: ErrNotFound.Error()})
	default:
		h.log.ErrorContext(ctx, "workspace request failed", "error", err)
		httpx.SendInternalError(w)
	}
}
