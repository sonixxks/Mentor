package account

import (
	"crypto/hmac"
	"crypto/sha256"
	"errors"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/sonixxks/Mentor/backend/internal/auth"
	"github.com/sonixxks/Mentor/backend/internal/config"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/httpx"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

type EmailHandler struct {
	pool   *pgxpool.Pool
	auth   *middleware.Auth
	cfg    config.ConfirmationCode
	hasher auth.Hasher
	mailer auth.Mailer
}

func NewEmailHandler(pool *pgxpool.Pool, mw *middleware.Auth, cfg config.ConfirmationCode, hasher auth.Hasher, mailer auth.Mailer) *EmailHandler {
	return &EmailHandler{pool, mw, cfg, hasher, mailer}
}
func (h *EmailHandler) Register(mux *http.ServeMux) {
	mux.Handle("POST /users/me/email/change-request", h.auth.Require(h.request))
	mux.Handle("POST /users/me/email/confirm", h.auth.Require(h.confirm))
}

var errEmailWait = errors.New("превышен лимит попыток, запросите код позже")
var errEmailCode = errors.New("неверный или просроченный код")

func (h *EmailHandler) fail(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, errEmailWait):
		httpx.SendError(w, 429, httpx.ErrorResponse{ErrorCode: httpx.ErrTooManyRequests, Message: err.Error()})
	case errors.Is(err, user.ErrEmailTaken), postgres.IsUniqueViolation(err, "users_email_key"):
		httpx.SendError(w, 409, httpx.ErrorResponse{ErrorCode: httpx.ErrConflict, Message: user.ErrEmailTaken.Error()})
	case errors.Is(err, errEmailCode):
		httpx.SendError(w, 400, httpx.ErrorResponse{ErrorCode: httpx.ErrInvalidCode, Message: err.Error()})
	case errors.Is(err, errWrongPassword):
		httpx.SendBadRequest(w, errWrongPassword.Error())
	default:
		httpx.SendInternalError(w)
	}
}
func (h *EmailHandler) mac(id uuid.UUID, email, code string) []byte {
	mac := hmac.New(sha256.New, []byte(h.cfg.OTPSecret))
	mac.Write(id[:])
	mac.Write([]byte(email))
	mac.Write([]byte{0})
	mac.Write([]byte(code))
	return mac.Sum(nil)
}
func (h *EmailHandler) request(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email    string `json:"new_email"`
		Password string `json:"password"`
	}
	if !httpx.ReadBodyWithLimit(w, r, &in) {
		return
	}
	email := strings.ToLower(strings.TrimSpace(in.Email))
	address, err := mail.ParseAddress(email)
	if err != nil || address.Address != email || len(email) > 255 {
		httpx.SendBadRequest(w, "проверьте новую почту")
		return
	}
	actor, _ := middleware.PrincipalFrom(r.Context())
	ctx := r.Context()
	err = pgx.BeginFunc(ctx, h.pool, func(tx pgx.Tx) error {
		var hash *string
		if err := tx.QueryRow(ctx, "SELECT password_hash FROM users WHERE id=$1 FOR UPDATE", actor.UserID).Scan(&hash); err != nil {
			return err
		}
		if hash != nil {
			if err := h.hasher.VerifyHash(in.Password, *hash); err != nil {
				return errWrongPassword
			}
		}
		var taken, wait bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE email=$1),EXISTS(SELECT 1 FROM email_changes WHERE user_id=$2 AND resend_at>now())`, email, actor.UserID).Scan(&taken, &wait); err != nil {
			return err
		}
		if taken {
			return user.ErrEmailTaken
		}
		if wait {
			return errEmailWait
		}
		code, err := (auth.RandomCodeGenerator{}).Generate()
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `INSERT INTO email_changes(user_id,email,code_mac,expires_at,resend_at) VALUES($1,$2,$3,$4,$5)
 ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,code_mac=excluded.code_mac,expires_at=excluded.expires_at,resend_at=excluded.resend_at,attempts=0`, actor.UserID, email, h.mac(actor.UserID, email, code), time.Now().Add(h.cfg.ExpiresInSeconds), time.Now().Add(h.cfg.ResendAfterSeconds))
		if err != nil {
			return err
		}
		return h.mailer.SendVerificationCode(ctx, email, code)
	})
	if err != nil {
		h.fail(w, err)
		return
	}
	httpx.SendJSON(w, 200, auth.CodeSentResponse{ExpiresInSeconds: int(h.cfg.ExpiresInSeconds / time.Second), ResendAfterSeconds: int(h.cfg.ResendAfterSeconds / time.Second)})
}
func (h *EmailHandler) confirm(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email string `json:"new_email"`
		Code  string `json:"code"`
	}
	if !httpx.ReadBodyWithLimit(w, r, &in) {
		return
	}
	actor, _ := middleware.PrincipalFrom(r.Context())
	ctx := r.Context()
	var result meJSON
	var rejected error
	email := strings.ToLower(strings.TrimSpace(in.Email))
	err := pgx.BeginFunc(ctx, h.pool, func(tx pgx.Tx) error {
		// Единый порядок блокировок для запроса нового кода и подтверждения.
		var id uuid.UUID
		if err := tx.QueryRow(ctx, "SELECT id FROM users WHERE id=$1 FOR UPDATE", actor.UserID).Scan(&id); err != nil {
			return err
		}
		var stored []byte
		var attempts int
		err := tx.QueryRow(ctx, "SELECT code_mac,attempts FROM email_changes WHERE user_id=$1 AND email=$2 AND expires_at>now() FOR UPDATE", id, email).Scan(&stored, &attempts)
		if errors.Is(err, pgx.ErrNoRows) {
			return errEmailCode
		}
		if err != nil {
			return err
		}
		if attempts >= h.cfg.MaxAttempts {
			return errEmailWait
		}
		if !hmac.Equal(stored, h.mac(id, email, in.Code)) {
			rejected = errEmailCode
			if attempts+1 >= h.cfg.MaxAttempts {
				rejected = errEmailWait
			}
			_, err = tx.Exec(ctx, "UPDATE email_changes SET attempts=attempts+1 WHERE user_id=$1", id)
			return err
		}
		if err := tx.QueryRow(ctx, `UPDATE users SET email=$2 WHERE id=$1 RETURNING id,email,role,password_hash IS NOT NULL,password_changed_at`, id, email).Scan(&result.ID, &result.Email, &result.Role, &result.HasPassword, &result.PasswordChangedAt); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, "DELETE FROM email_changes WHERE user_id=$1", id)
		return err
	})
	if err != nil {
		h.fail(w, err)
		return
	}
	if rejected != nil {
		h.fail(w, rejected)
		return
	}
	httpx.SendJSON(w, 200, result)
}
