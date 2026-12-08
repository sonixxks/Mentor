package notifications

import (
	"encoding/json"
	"net/http"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/httpx"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
)

type Handler struct {
	pool *pgxpool.Pool
	auth *middleware.Auth
}

func NewHandler(pool *pgxpool.Pool, auth *middleware.Auth) *Handler { return &Handler{pool, auth} }
func (h *Handler) Register(mux *http.ServeMux) {
	mux.Handle("GET /notifications", h.auth.Require(h.list))
	mux.Handle("GET /notifications/unread-count", h.auth.Require(h.count))
	for _, method := range []string{"PATCH", "POST"} {
		mux.Handle(method+" /notifications/read-all", h.auth.Require(h.readAll))
		mux.Handle(method+" /notifications/{id}/read", h.auth.Require(h.read))
	}
}

const categoryFilter = `($2='' OR ($2='requests' AND type='request_update') OR ($2='tasks' AND type IN ('task_review','meeting_update')) OR ($2='messages' AND type='new_message'))`

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	actor, _ := middleware.PrincipalFrom(r.Context())
	q := r.URL.Query()
	page, err := httpx.ParsePage(q, 20, 100)
	if err != nil {
		httpx.SendBadRequest(w, httpx.MsgValidation, err.Error())
		return
	}
	p := httpx.NewQueryParser(q)
	category := p.Enum("category", "", "requests", "tasks", "messages")
	unread := p.Bool("unread_only")
	if errs := p.Errors(); len(errs) > 0 {
		httpx.SendBadRequest(w, httpx.MsgValidation, errs...)
		return
	}
	var result json.RawMessage
	err = h.pool.QueryRow(r.Context(), `WITH mine AS (SELECT id,type,title,message,entity_id,is_read,created_at FROM notifications WHERE user_id=$1),
 filtered AS (SELECT * FROM mine WHERE `+categoryFilter+` AND (NOT $3 OR NOT is_read)),
 items AS (SELECT * FROM filtered ORDER BY created_at DESC,id LIMIT $4 OFFSET $5)
 SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY created_at DESC,id) FROM items i),'[]'),
 'total',(SELECT count(*) FROM filtered),'page',$6::int,'unread_count',(SELECT count(*) FROM mine WHERE NOT is_read))`, actor.UserID, category, unread != nil && *unread, page.Limit, page.Offset(), page.Number).Scan(&result)
	if err != nil {
		httpx.SendInternalError(w)
		return
	}
	httpx.SendJSON(w, 200, result)
}
func (h *Handler) count(w http.ResponseWriter, r *http.Request) {
	actor, _ := middleware.PrincipalFrom(r.Context())
	var counts json.RawMessage
	err := h.pool.QueryRow(r.Context(), `SELECT jsonb_build_object('total',count(*),'requests',count(*) FILTER(WHERE type='request_update'),'tasks',count(*) FILTER(WHERE type IN('task_review','meeting_update')),'messages',count(*) FILTER(WHERE type='new_message')) FROM notifications WHERE user_id=$1 AND NOT is_read`, actor.UserID).Scan(&counts)
	if err != nil {
		httpx.SendInternalError(w)
		return
	}
	httpx.SendJSON(w, 200, counts)
}
func (h *Handler) readAll(w http.ResponseWriter, r *http.Request) {
	p := httpx.NewQueryParser(r.URL.Query())
	category := p.Enum("category", "", "requests", "tasks", "messages")
	if errs := p.Errors(); len(errs) > 0 {
		httpx.SendBadRequest(w, httpx.MsgValidation, errs...)
		return
	}
	actor, _ := middleware.PrincipalFrom(r.Context())
	if _, err := h.pool.Exec(r.Context(), "UPDATE notifications SET is_read=true WHERE user_id=$1 AND NOT is_read AND "+categoryFilter, actor.UserID, category); err != nil {
		httpx.SendInternalError(w)
		return
	}
	w.WriteHeader(204)
}
func (h *Handler) read(w http.ResponseWriter, r *http.Request) {
	id, err := httpx.PathUUID(r, "id")
	if err != nil {
		httpx.SendBadRequest(w, httpx.MsgValidation, err.Error())
		return
	}
	actor, _ := middleware.PrincipalFrom(r.Context())
	tag, err := h.pool.Exec(r.Context(), "UPDATE notifications SET is_read=true WHERE user_id=$1 AND id=$2", actor.UserID, id)
	if err != nil {
		httpx.SendInternalError(w)
		return
	}
	if tag.RowsAffected() == 0 {
		httpx.SendError(w, 404, httpx.ErrorResponse{ErrorCode: httpx.ErrNotFound, Message: "уведомление не найдено"})
		return
	}
	w.WriteHeader(204)
}
