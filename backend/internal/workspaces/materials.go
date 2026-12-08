package workspaces

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/sonixxks/Mentor/backend/internal/platform/authctx"
	"github.com/sonixxks/Mentor/backend/internal/platform/storage"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/httpx"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

type MaterialHandler struct {
	pool  *pgxpool.Pool
	files *storage.Local
	auth  *middleware.Auth
}

func NewMaterialHandler(pool *pgxpool.Pool, files *storage.Local, auth *middleware.Auth) *MaterialHandler {
	return &MaterialHandler{pool, files, auth}
}

type pairAction func(http.ResponseWriter, *http.Request, authctx.Principal, uuid.UUID) error

func (h *MaterialHandler) route(action pairAction) http.Handler {
	return h.auth.Require(func(w http.ResponseWriter, r *http.Request) {
		id, err := httpx.PathUUID(r, "id")
		if err != nil {
			httpx.SendBadRequest(w, httpx.MsgValidation, err.Error())
			return
		}
		actor, _ := middleware.PrincipalFrom(r.Context())
		err = action(w, r, actor, id)
		switch {
		case err == nil:
		case errors.Is(err, ErrForbidden):
			httpx.SendError(w, 403, httpx.ErrorResponse{ErrorCode: httpx.ErrForbidden, Message: err.Error()})
		case errors.Is(err, ErrNotFound), errors.Is(err, pgx.ErrNoRows):
			httpx.SendError(w, 404, httpx.ErrorResponse{ErrorCode: httpx.ErrNotFound, Message: ErrNotFound.Error()})
		default:
			httpx.SendInternalError(w)
		}
	}, user.Student, user.Mentor)
}
func (h *MaterialHandler) Register(mux *http.ServeMux) {
	mux.Handle("GET /workspaces/{id}/files", h.route(h.materials))
	mux.Handle("POST /workspaces/{id}/files", h.route(h.upload))
	mux.Handle("POST /workspaces/{id}/links", h.route(h.link))
	mux.Handle("GET /workspaces/{id}/notes", h.route(h.notes))
	mux.Handle("POST /workspaces/{id}/notes", h.route(h.notes))
	mux.Handle("PATCH /notes/{id}", h.route(h.editNote))
	mux.Handle("DELETE /notes/{id}", h.route(h.editNote))
}

type material struct {
	ID      uuid.UUID `json:"id"`
	Type    string    `json:"type"`
	Name    string    `json:"file_name"`
	URL     string    `json:"file_url"`
	Size    *int      `json:"file_size_kb"`
	Author  uuid.UUID `json:"uploaded_by"`
	Created time.Time `json:"created_at"`
}

const materialFields = "id,type,file_name,file_url,file_size_kb,uploaded_by,created_at"

func (h *MaterialHandler) materials(w http.ResponseWriter, r *http.Request, actor authctx.Principal, id uuid.UUID) error {
	if _, err := loadPair(r.Context(), h.pool, actor, id); err != nil {
		return err
	}
	rows, err := h.pool.Query(r.Context(), "SELECT "+materialFields+" FROM knowledge_base WHERE workspace_id=$1 ORDER BY created_at DESC,id", id)
	if err != nil {
		return err
	}
	items, err := pgx.CollectRows(rows, pgx.RowToStructByPos[material])
	if err == nil {
		httpx.SendJSON(w, 200, items)
	}
	return err
}
func (h *MaterialHandler) insertMaterial(ctx context.Context, id uuid.UUID, m material) (material, error) {
	err := h.pool.QueryRow(ctx, `INSERT INTO knowledge_base(workspace_id,type,file_name,file_url,file_size_kb,uploaded_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,created_at`, id, m.Type, m.Name, m.URL, m.Size, m.Author).Scan(&m.ID, &m.Created)
	return m, err
}
func (h *MaterialHandler) link(w http.ResponseWriter, r *http.Request, actor authctx.Principal, id uuid.UUID) error {
	if _, err := loadPair(r.Context(), h.pool, actor, id); err != nil {
		return err
	}
	var in struct {
		Title string `json:"title"`
		URL   string `json:"url"`
	}
	if !httpx.ReadBodyWithLimit(w, r, &in) {
		return nil
	}
	in.Title = strings.TrimSpace(in.Title)
	u, err := url.ParseRequestURI(in.URL)
	if err != nil || u.Hostname() == "" || (u.Scheme != "https" && u.Scheme != "http") || in.Title == "" || utf8.RuneCountInString(in.Title) > 200 || utf8.RuneCountInString(in.URL) > 255 {
		httpx.SendBadRequest(w, "проверьте название и ссылку HTTP(S)")
		return nil
	}
	m, err := h.insertMaterial(r.Context(), id, material{Type: "link", Name: in.Title, URL: in.URL, Author: actor.UserID})
	if err == nil {
		httpx.SendJSON(w, 201, m)
	}
	return err
}
func (h *MaterialHandler) upload(w http.ResponseWriter, r *http.Request, actor authctx.Principal, id uuid.UUID) error {
	if _, err := loadPair(r.Context(), h.pool, actor, id); err != nil {
		return err
	}
	r.Body = http.MaxBytesReader(w, r.Body, 32<<20)
	f, header, err := r.FormFile("file")
	if err != nil {
		httpx.SendBadRequest(w, "ожидается файл multipart")
		return nil
	}
	defer f.Close()
	if header.Size == 0 || utf8.RuneCountInString(header.Filename) > 255 {
		httpx.SendBadRequest(w, "проверьте размер и имя файла")
		return nil
	}
	path, err := h.files.Save(r.Context(), "knowledge", "download.bin", f)
	if err != nil {
		return err
	}
	size := int((header.Size + 1023) / 1024)
	m, err := h.insertMaterial(r.Context(), id, material{Type: "file", Name: header.Filename, URL: path, Size: &size, Author: actor.UserID})
	if err != nil {
		_ = h.files.Delete(context.WithoutCancel(r.Context()), path)
		return err
	}
	httpx.SendJSON(w, 201, m)
	return nil
}

type note struct {
	ID      uuid.UUID `json:"id"`
	Author  uuid.UUID `json:"author_id"`
	Title   string    `json:"title"`
	Content string    `json:"content"`
	Date    time.Time `json:"meeting_date"`
	Created time.Time `json:"created_at"`
	Updated time.Time `json:"updated_at"`
}

const noteFields = "id,author_id,title,content,meeting_date,created_at,updated_at"

type noteInput struct {
	Title   *string    `json:"title"`
	Content *string    `json:"content"`
	Date    *time.Time `json:"meeting_date"`
}

func readNote(w http.ResponseWriter, r *http.Request, in *noteInput, create bool) bool {
	if !httpx.ReadBodyWithLimit(w, r, in) {
		return false
	}
	if *in == (noteInput{}) || create && (in.Title == nil || in.Content == nil || in.Date == nil) || in.Title != nil && (strings.TrimSpace(*in.Title) == "" || utf8.RuneCountInString(*in.Title) > 255) {
		httpx.SendBadRequest(w, "проверьте поля заметки")
		return false
	}
	return true
}
func (h *MaterialHandler) notes(w http.ResponseWriter, r *http.Request, actor authctx.Principal, id uuid.UUID) error {
	ctx := r.Context()
	if _, err := loadPair(ctx, h.pool, actor, id); err != nil {
		return err
	}
	if r.Method == http.MethodGet {
		rows, err := h.pool.Query(ctx, "SELECT "+noteFields+" FROM meeting_notes WHERE workspace_id=$1 ORDER BY meeting_date DESC,id", id)
		if err != nil {
			return err
		}
		list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[note])
		if err == nil {
			httpx.SendJSON(w, 200, list)
		}
		return err
	}
	var in noteInput
	if !readNote(w, r, &in, true) {
		return nil
	}
	rows, err := h.pool.Query(ctx, "INSERT INTO meeting_notes(workspace_id,author_id,title,content,meeting_date) VALUES($1,$2,$3,$4,$5) RETURNING "+noteFields, id, actor.UserID, in.Title, in.Content, in.Date)
	if err != nil {
		return err
	}
	n, err := pgx.CollectOneRow(rows, pgx.RowToStructByPos[note])
	if err == nil {
		httpx.SendJSON(w, 201, n)
	}
	return err
}
func (h *MaterialHandler) editNote(w http.ResponseWriter, r *http.Request, actor authctx.Principal, id uuid.UUID) error {
	ctx := r.Context()
	var workspace uuid.UUID
	if err := h.pool.QueryRow(ctx, "SELECT workspace_id FROM meeting_notes WHERE id=$1", id).Scan(&workspace); err != nil {
		return err
	}
	if _, err := loadPair(ctx, h.pool, actor, workspace); err != nil {
		return err
	}
	if r.Method == http.MethodDelete {
		tag, err := h.pool.Exec(ctx, "DELETE FROM meeting_notes WHERE id=$1", id)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return ErrNotFound
		}
		w.WriteHeader(204)
		return nil
	}
	var in noteInput
	if !readNote(w, r, &in, false) {
		return nil
	}
	rows, err := h.pool.Query(ctx, "UPDATE meeting_notes SET title=COALESCE($2,title),content=COALESCE($3,content),meeting_date=COALESCE($4,meeting_date),updated_at=now() WHERE id=$1 RETURNING "+noteFields, id, in.Title, in.Content, in.Date)
	if err != nil {
		return err
	}
	n, err := pgx.CollectOneRow(rows, pgx.RowToStructByPos[note])
	if err == nil {
		httpx.SendJSON(w, 200, n)
	}
	return err
}
