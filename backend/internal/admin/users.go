package admin

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

// Статус пользователя в списке администратора вычисляется по профилю:
// hidden — наставник снят с публикации, awaiting_match — ученик ждёт помощи куратора,
// invited — куратор ещё не задал пароль по приглашению, иначе active.
const statusSQL = `CASE
	WHEN u.role = 'mentor' AND NOT COALESCE(p.is_published, FALSE) THEN 'hidden'
	WHEN u.role = 'student' AND COALESCE(p.needs_curator_help, FALSE) THEN 'awaiting_match'
	WHEN u.role = 'curator' AND u.password_hash IS NULL THEN 'invited'
	ELSE 'active'
END`

// Администраторы в списке не показываются.
const usersFrom = `
	FROM users u
	LEFT JOIN profiles p ON p.user_id = u.id
	WHERE u.role <> 'admin'
	  AND ($1::text IS NULL OR u.role::text = $1)
	  AND ($2::text IS NULL OR ` + statusSQL + ` = $2)
	  AND ($3::text IS NULL
	       OR concat_ws(' ', p.first_name, p.last_name) ILIKE $3
	       OR concat_ws(' ', p.last_name, p.first_name) ILIKE $3
	       OR u.email ILIKE $3)`

const (
	listUsersSQL = `
		SELECT u.id, COALESCE(p.first_name, ''), COALESCE(p.last_name, ''), u.email, u.role::text,
		       ` + statusSQL + `, u.created_at` + usersFrom + `
		ORDER BY u.created_at DESC, u.id
		LIMIT $4 OFFSET $5`

	countUsersSQL = `SELECT count(*)` + usersFrom

	// Плитки — по всем пользователям, без учёта фильтров. Пары в работе — все, кроме завершённых.
	countsSQL = `
		SELECT count(*) FILTER (WHERE role = 'student')::int,
		       count(*) FILTER (WHERE role = 'mentor')::int,
		       count(*) FILTER (WHERE role = 'curator')::int,
		       (SELECT count(*) FROM workspaces WHERE status <> 'completed')::int
		FROM users`
)

type UserItem struct {
	ID        uuid.UUID `json:"id"`
	FirstName string    `json:"first_name"`
	LastName  string    `json:"last_name"`
	Email     string    `json:"email"`
	Role      user.Role `json:"role"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"created_at"`
}

type Counts struct {
	Students    int `json:"students"`
	Mentors     int `json:"mentors"`
	Curators    int `json:"curators"`
	ActivePairs int `json:"active_pairs"`
}

// UsersFilter — параметры GET /admin/users; пустые поля не ограничивают выдачу.
type UsersFilter struct {
	Role   string
	Status string
	Query  string
	Limit  int
	Offset int
}

type UsersRepository struct {
	pool *pgxpool.Pool
}

func NewUsersRepository(pool *pgxpool.Pool) *UsersRepository {
	return &UsersRepository{pool: pool}
}

func (r *UsersRepository) List(ctx context.Context, f UsersFilter) ([]UserItem, int, Counts, error) {
	args := []any{nullable(f.Role), nullable(f.Status), nil}
	if q := strings.TrimSpace(f.Query); q != "" {
		args[2] = "%" + strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(q) + "%"
	}

	var total int
	if err := r.pool.QueryRow(ctx, countUsersSQL, args...).Scan(&total); err != nil {
		return nil, 0, Counts{}, fmt.Errorf("count users: %w", err)
	}

	rows, err := r.pool.Query(ctx, listUsersSQL, append(args, f.Limit, f.Offset)...)
	if err != nil {
		return nil, 0, Counts{}, fmt.Errorf("list users: %w", err)
	}
	items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (UserItem, error) {
		var it UserItem
		err := row.Scan(&it.ID, &it.FirstName, &it.LastName, &it.Email, &it.Role, &it.Status, &it.CreatedAt)
		return it, err
	})
	if err != nil {
		return nil, 0, Counts{}, fmt.Errorf("list users: %w", err)
	}

	var c Counts
	if err := r.pool.QueryRow(ctx, countsSQL).Scan(&c.Students, &c.Mentors, &c.Curators, &c.ActivePairs); err != nil {
		return nil, 0, Counts{}, fmt.Errorf("count roles: %w", err)
	}
	return items, total, c, nil
}

func nullable(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
