package user

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres"
)

type Repository struct {
	transactions TransactionManager
}

func NewRepository(transactions TransactionManager) *Repository {
	return &Repository{transactions: transactions}
}

type TransactionManager interface {
	Executor(ctx context.Context) postgres.DBTX
}

func (r *Repository) Create(ctx context.Context, userRecord UserRecord) (User, error) {

	u := userRecord.User
	err := r.transactions.Executor(ctx).QueryRow(ctx, `INSERT INTO users(email,password_hash,role,consent_at,yandex_id)
VALUES ($1,$2,$3,$4,$5) RETURNING id, created_at`, u.Email, userRecord.Hash, u.Role, u.ConsentAt, u.YandexID).Scan(&u.ID, &u.CreatedAt)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == "users_email_key" {
		return User{}, ErrEmailTaken
	}
	return u, err
}
func (r *Repository) FindByEmail(ctx context.Context, email string) (UserRecord, error) {
	var rec UserRecord
	u := &rec.User
	err := r.transactions.Executor(ctx).QueryRow(ctx, `SELECT id,email,role,yandex_id,consent_at,password_changed_at,created_at,password_hash FROM users WHERE email=$1`, email).Scan(&u.ID, &u.Email, &u.Role, &u.YandexID, &u.ConsentAt, &u.PasswordChangedAt, &u.CreatedAt, &rec.Hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return UserRecord{}, ErrUserNotFound
	}
	return rec, err
}

// FindByID — пользователь с хэшем пароля (nil, если вход только через Яндекс).
func (r *Repository) FindByID(ctx context.Context, id uuid.UUID) (UserRecord, error) {
	var rec UserRecord
	u := &rec.User
	err := r.transactions.Executor(ctx).QueryRow(ctx, `SELECT id,email,role,yandex_id,consent_at,password_changed_at,created_at,password_hash FROM users WHERE id=$1`, id).Scan(&u.ID, &u.Email, &u.Role, &u.YandexID, &u.ConsentAt, &u.PasswordChangedAt, &u.CreatedAt, &rec.Hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return UserRecord{}, ErrUserNotFound
	}
	return rec, err
}

// UpdatePassword меняет хэш пароля и время его смены.
func (r *Repository) UpdatePassword(ctx context.Context, id uuid.UUID, hash string) error {
	tag, err := r.transactions.Executor(ctx).Exec(ctx, `UPDATE users SET password_hash=$2, password_changed_at=now() WHERE id=$1`, id, hash)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

// FindByYandexID — аккаунт, привязанный к Яндекс ID.
func (r *Repository) FindByYandexID(ctx context.Context, yandexID string) (UserRecord, error) {
	var rec UserRecord
	u := &rec.User
	err := r.transactions.Executor(ctx).QueryRow(ctx, `SELECT id,email,role,yandex_id,consent_at,password_changed_at,created_at,password_hash FROM users WHERE yandex_id=$1`, yandexID).Scan(&u.ID, &u.Email, &u.Role, &u.YandexID, &u.ConsentAt, &u.PasswordChangedAt, &u.CreatedAt, &rec.Hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return UserRecord{}, ErrUserNotFound
	}
	return rec, err
}

// SetYandexID привязывает Яндекс ID к существующему аккаунту.
func (r *Repository) SetYandexID(ctx context.Context, id uuid.UUID, yandexID string) error {
	tag, err := r.transactions.Executor(ctx).Exec(ctx, `UPDATE users SET yandex_id=$2 WHERE id=$1`, id, yandexID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *Repository) ExistsByEmail(ctx context.Context, email string) (bool, error) {
	var exists bool
	err := r.transactions.Executor(ctx).QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE email=$1)`, email).Scan(&exists)
	return exists, err
}

// ReplacePassword обновляет пароль только если проверенный хэш всё ещё актуален.
func (r *Repository) ReplacePassword(ctx context.Context, id uuid.UUID, expected *string, hash string) (bool, error) {
	tag, err := r.transactions.Executor(ctx).Exec(ctx, `UPDATE users SET password_hash=$3,password_changed_at=clock_timestamp()
 WHERE id=$1 AND password_hash IS NOT DISTINCT FROM $2`, id, expected, hash)
	return tag.RowsAffected() == 1, err
}
