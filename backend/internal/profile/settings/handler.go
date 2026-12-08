package settings

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/sonixxks/Mentor/backend/internal/platform/storage"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/httpx"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

type Handler struct {
	pool  *pgxpool.Pool
	files *storage.Local
	auth  *middleware.Auth
}

func NewHandler(pool *pgxpool.Pool, files *storage.Local, auth *middleware.Auth) *Handler {
	return &Handler{pool, files, auth}
}
func (h *Handler) Register(mux *http.ServeMux) {
	mux.Handle("POST /profiles/me/avatar", h.auth.Require(h.avatar))
	mux.Handle("GET /profiles/me/packages", h.auth.Require(h.list, user.Mentor))
	mux.Handle("POST /profiles/me/packages", h.auth.Require(h.write, user.Mentor))
	mux.Handle("PATCH /packages/{id}", h.auth.Require(h.write, user.Mentor))
	mux.Handle("DELETE /packages/{id}", h.auth.Require(h.write, user.Mentor))
}
func (h *Handler) avatar(w http.ResponseWriter, r *http.Request) {
	const max = 5 << 20
	r.Body = http.MaxBytesReader(w, r.Body, max+(128<<10))
	f, hdr, err := r.FormFile("file")
	if err != nil {
		httpx.SendBadRequest(w, "загрузите JPG или PNG до 5 МБ")
		return
	}
	defer f.Close()
	if hdr.Size > max {
		httpx.SendBadRequest(w, "максимальный размер 5 МБ")
		return
	}
	data, err := io.ReadAll(f)
	if err != nil {
		httpx.SendInternalError(w)
		return
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || (format != "jpeg" && format != "png") || int64(cfg.Width)*int64(cfg.Height) > 24000000 {
		httpx.SendBadRequest(w, "некорректное изображение")
		return
	}
	if _, _, err = image.Decode(bytes.NewReader(data)); err != nil {
		httpx.SendBadRequest(w, "повреждённое изображение")
		return
	}
	actor, _ := middleware.PrincipalFrom(r.Context())
	path, err := h.files.Save(r.Context(), "avatars", "avatar."+format, bytes.NewReader(data))
	if err != nil {
		httpx.SendInternalError(w)
		return
	}
	var old *string
	err = pgx.BeginFunc(r.Context(), h.pool, func(tx pgx.Tx) error {
		if err := tx.QueryRow(r.Context(), "SELECT avatar_url FROM profiles WHERE user_id=$1 FOR UPDATE", actor.UserID).Scan(&old); err != nil {
			return err
		}
		_, err := tx.Exec(r.Context(), "UPDATE profiles SET avatar_url=$2 WHERE user_id=$1", actor.UserID, path)
		return err
	})
	if err != nil {
		_ = h.files.Delete(context.WithoutCancel(r.Context()), path)
		httpx.SendInternalError(w)
		return
	}
	if old != nil {
		_ = h.files.Delete(context.WithoutCancel(r.Context()), *old)
	}
	httpx.SendJSON(w, 200, map[string]string{"avatar_url": path})
}

type packageInput struct {
	Title       *string   `json:"title"`
	Description *string   `json:"description"`
	Result      *string   `json:"result"`
	Price       *float64  `json:"price"`
	Count       *int      `json:"session_count"`
	Skills      *[]string `json:"skills"`
	Status      *string   `json:"status"`
}

const packageJSON = `jsonb_build_object('id',p.id,'title',p.title,'description',p.description,'result',p.result,'price',p.price,'session_count',p.session_count,'skills',coalesce(p.skills,'[]'),'status',p.status,
 'pairs_count',(SELECT count(*) FROM requests r JOIN workspaces w ON w.request_id=r.id WHERE r.service_package_id=p.id))`

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	actor, _ := middleware.PrincipalFrom(r.Context())
	rows, err := h.pool.Query(r.Context(), "SELECT "+packageJSON+" FROM service_packages p WHERE mentor_id=$1 AND status<>'archived' ORDER BY created_at,id", actor.UserID)
	if err != nil {
		httpx.SendInternalError(w)
		return
	}
	list, err := pgx.CollectRows(rows, pgx.RowTo[json.RawMessage])
	if err != nil {
		httpx.SendInternalError(w)
		return
	}
	httpx.SendJSON(w, 200, list)
}

var errOwner = errors.New("программа принадлежит другому наставнику")

type invalidFields []string

func (invalidFields) Error() string { return "проверьте поля программы" }
func (h *Handler) write(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	actor, _ := middleware.PrincipalFrom(ctx)
	var id uuid.UUID
	var err error
	create := r.Method == http.MethodPost
	if !create {
		id, err = httpx.PathUUID(r, "id")
		if err != nil {
			httpx.SendBadRequest(w, httpx.MsgValidation, err.Error())
			return
		}
	}
	var in packageInput
	if r.Method != http.MethodDelete && !httpx.ReadBodyWithLimit(w, r, &in) {
		return
	}
	var result json.RawMessage
	err = pgx.BeginFunc(ctx, h.pool, func(tx pgx.Tx) error {
		var price *float64
		var count *int
		title, status := "", "draft"
		if !create {
			var owner uuid.UUID
			err := tx.QueryRow(ctx, "SELECT mentor_id,title,price,session_count,status FROM service_packages WHERE id=$1 FOR UPDATE", id).Scan(&owner, &title, &price, &count, &status)
			if err != nil {
				return err
			}
			if owner != actor.UserID {
				return errOwner
			}
			if status == "archived" {
				return pgx.ErrNoRows
			}
		}
		if r.Method == http.MethodDelete {
			_, err := tx.Exec(ctx, "UPDATE service_packages SET status='archived',updated_at=now() WHERE id=$1", id)
			return err
		}
		if in.Title != nil {
			title = strings.TrimSpace(*in.Title)
		}
		if in.Price != nil {
			price = in.Price
		}
		if in.Count != nil {
			count = in.Count
		}
		if in.Status != nil {
			status = *in.Status
		}
		var bad invalidFields
		if title == "" || utf8.RuneCountInString(title) > 255 {
			bad = append(bad, "title")
		}
		if status != "draft" && status != "published" || create && status != "draft" {
			bad = append(bad, "status")
		}
		if status == "published" && price == nil || price != nil && (*price < 0 || *price >= 100000000) {
			bad = append(bad, "price")
		}
		if status == "published" && count == nil || count != nil && (*count < 1 || *count > 2147483647) {
			bad = append(bad, "session_count")
		}
		if len(bad) > 0 {
			return bad
		}
		if create {
			err = tx.QueryRow(ctx, `INSERT INTO service_packages(mentor_id,title,description,result,price,session_count,skills,status) VALUES($1,$2,$3,$4,$5,$6,$7,'draft') RETURNING id`, actor.UserID, title, in.Description, in.Result, price, count, in.Skills).Scan(&id)
		} else {
			_, err = tx.Exec(ctx, `UPDATE service_packages SET title=$2,description=coalesce($3,description),result=coalesce($4,result),price=$5,session_count=$6,skills=coalesce($7,skills),status=$8,updated_at=now() WHERE id=$1`, id, title, in.Description, in.Result, price, count, in.Skills, status)
		}
		if err != nil {
			return err
		}
		return tx.QueryRow(ctx, "SELECT "+packageJSON+" FROM service_packages p WHERE id=$1", id).Scan(&result)
	})
	var bad invalidFields
	switch {
	case errors.As(err, &bad):
		httpx.SendBadRequest(w, bad.Error(), bad...)
	case errors.Is(err, errOwner):
		httpx.SendError(w, 403, httpx.ErrorResponse{ErrorCode: httpx.ErrForbidden, Message: err.Error()})
	case errors.Is(err, pgx.ErrNoRows):
		httpx.SendError(w, 404, httpx.ErrorResponse{ErrorCode: httpx.ErrNotFound, Message: "программа не найдена"})
	case err != nil:
		httpx.SendInternalError(w)
	case r.Method == http.MethodDelete:
		w.WriteHeader(204)
	case create:
		httpx.SendJSON(w, 201, result)
	default:
		httpx.SendJSON(w, 200, result)
	}
}
