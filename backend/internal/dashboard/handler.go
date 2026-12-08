package dashboard

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/httpx"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

type Handler struct {
	pool *pgxpool.Pool
	auth *middleware.Auth
}

func NewHandler(pool *pgxpool.Pool, auth *middleware.Auth) *Handler { return &Handler{pool, auth} }
func (h *Handler) Register(mux *http.ServeMux) {
	mux.Handle("GET /calendar", h.auth.Require(h.calendar, user.Student, user.Mentor))
	mux.Handle("GET /mentors/me/stats", h.auth.Require(h.stats, user.Mentor))
}

const statsSQL = `WITH pairs AS (SELECT w.id,r.student_id,w.status FROM workspaces w JOIN requests r ON r.id=w.request_id WHERE r.mentor_id=$1),
 counts AS (SELECT count(DISTINCT student_id) FILTER(WHERE status<>'completed') active,count(*) FILTER(WHERE status='completed') completed FROM pairs)
 SELECT jsonb_build_object('rating_avg',avg(sr.rating),'reviews_count',count(sr.id),'active_students',c.active,
 'max_students',coalesce(p.max_students,0),'free_slots',greatest(coalesce(p.max_students,0)-c.active,0),'completed_pairs',c.completed,
 'meetings_this_month',(SELECT count(*) FROM meetings m JOIN pairs ON pairs.id=m.workspace_id WHERE m.start_time BETWEEN now()-interval '30 days' AND now()))
 FROM counts c JOIN profiles p ON p.user_id=$1 LEFT JOIN session_reviews sr ON sr.target_id=p.user_id GROUP BY c.active,c.completed,p.max_students`

func (h *Handler) stats(w http.ResponseWriter, r *http.Request) {
	actor, _ := middleware.PrincipalFrom(r.Context())
	var stats json.RawMessage
	if err := h.pool.QueryRow(r.Context(), statsSQL, actor.UserID).Scan(&stats); err != nil {
		httpx.SendInternalError(w)
		return
	}
	httpx.SendJSON(w, 200, stats)
}

const calendarSQL = `WITH pairs AS (SELECT w.id,w.jitsi_link,CASE WHEN r.student_id=$1 THEN r.mentor_id ELSE r.student_id END partner_id
 FROM workspaces w JOIN requests r ON r.id=w.request_id WHERE $1 IN(r.student_id,r.mentor_id)),
 scheduled AS (SELECT m.*,p.jitsi_link,s.rating AS my_review_rating FROM meetings m JOIN pairs p ON p.id=m.workspace_id
 LEFT JOIN session_reviews s ON s.meeting_id=m.id AND s.author_id=$1 WHERE m.start_time >= $2 AND m.start_time < $3),
 deadlines AS (SELECT t.id AS task_id,t.workspace_id,t.title,t.deadline_at,t.status FROM tasks t JOIN pairs p ON p.id=t.workspace_id WHERE t.deadline_at >= $2 AND t.deadline_at < $3),
 partners AS (SELECT p.id AS workspace_id,jsonb_build_object('id',p.partner_id,'first_name',u.first_name,'last_name',u.last_name,'avatar_url',u.avatar_url) AS partner,
 coalesce(u.availability_slots,'{}') AS availability_slots FROM pairs p JOIN profiles u ON u.user_id=p.partner_id)
 SELECT jsonb_build_object('meetings',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY start_time,id) FROM scheduled s),'[]'),
 'task_deadlines',coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY deadline_at,task_id) FROM deadlines d),'[]'),
 'availability_slots',coalesce((SELECT availability_slots FROM profiles WHERE user_id=$1),'{}'),
 'partners_availability',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY workspace_id) FROM partners p),'[]'))`

func (h *Handler) calendar(w http.ResponseWriter, r *http.Request) {
	zone := time.FixedZone("Екатеринбург", 5*3600)
	from, e1 := time.ParseInLocation(time.DateOnly, r.URL.Query().Get("from"), zone)
	to, e2 := time.ParseInLocation(time.DateOnly, r.URL.Query().Get("to"), zone)
	if e1 != nil || e2 != nil || to.Before(from) || to.Sub(from) >= 62*24*time.Hour {
		httpx.SendBadRequest(w, "ожидается интервал до 62 дней в формате YYYY-MM-DD")
		return
	}
	actor, _ := middleware.PrincipalFrom(r.Context())
	var calendar json.RawMessage
	if err := h.pool.QueryRow(r.Context(), calendarSQL, actor.UserID, from, to.AddDate(0, 0, 1)).Scan(&calendar); err != nil {
		httpx.SendInternalError(w)
		return
	}
	httpx.SendJSON(w, 200, calendar)
}
