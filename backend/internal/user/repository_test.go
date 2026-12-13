package user

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres/pgtest"
)

func TestYandexAccounts(t *testing.T) {
	pool := pgtest.Pool(t)
	repo := NewRepository(postgres.NewTransactionManager(pool))
	ctx := context.Background()

	now := time.Now()
	yid := "ya-100"
	created, err := repo.Create(ctx, UserRecord{User: User{Email: "anna@yandex.ru", Role: Student, ConsentAt: &now, YandexID: &yid}})
	if err != nil {
		t.Fatal(err)
	}

	rec, err := repo.FindByYandexID(ctx, "ya-100")
	if err != nil || rec.User.ID != created.ID || rec.Hash != nil {
		t.Fatalf("find by yandex id: %+v, %v", rec, err)
	}
	if _, err := repo.FindByYandexID(ctx, "ya-missing"); !errors.Is(err, ErrUserNotFound) {
		t.Fatalf("missing: %v", err)
	}

	other, err := repo.Create(ctx, UserRecord{User: User{Email: "ivan@example.com", Role: Mentor}})
	if err != nil {
		t.Fatal(err)
	}
	if err := repo.SetYandexID(ctx, other.ID, "ya-200"); err != nil {
		t.Fatal(err)
	}
	if rec, err := repo.FindByYandexID(ctx, "ya-200"); err != nil || rec.User.Email != "ivan@example.com" {
		t.Fatalf("linked: %+v, %v", rec, err)
	}
	if err := repo.SetYandexID(ctx, uuid.New(), "ya-300"); !errors.Is(err, ErrUserNotFound) {
		t.Fatalf("missing user: %v", err)
	}
}
