package tasks

import (
	"context"
	"errors"
	"net/url"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/notifications"
	"github.com/sonixxks/Mentor/backend/internal/platform/authctx"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

type Repository interface {
	list(ctx context.Context, workspace, actor uuid.UUID) ([]task, error)
	create(ctx context.Context, workspace, mentor uuid.UUID, in taskInput) (task, error)
	state(ctx context.Context, id uuid.UUID, lock bool) (taskState, error)
	update(ctx context.Context, id uuid.UUID, in taskInput) (task, error)
	remove(ctx context.Context, id uuid.UUID) error
	changeStatus(ctx context.Context, id uuid.UUID, in statusInput) (task, error)
	comments(ctx context.Context, id uuid.UUID) ([]comment, error)
	addComment(ctx context.Context, id, author uuid.UUID, text string) (comment, error)
	notify(ctx context.Context, notice notifications.Notification) error
}

type TransactionManager interface {
	ExecuteInTransaction(context.Context, func(context.Context) error) error
}

type Service struct {
	repo Repository
	tx   TransactionManager
}

func NewService(repo Repository, tx TransactionManager) *Service {
	return &Service{repo: repo, tx: tx}
}

type statusInput struct {
	Status        string  `json:"status"`
	Artifacts     *string `json:"artifacts_url"`
	MentorComment *string `json:"mentor_comment"`
}

type invalidInput string

func (e invalidInput) Error() string { return string(e) }

var errTransition = errors.New("недопустимый переход статуса задачи")

func (s *Service) list(ctx context.Context, id uuid.UUID, actor authctx.Principal) ([]task, error) {
	return s.repo.list(ctx, id, actor.UserID)
}

func (s *Service) create(ctx context.Context, id uuid.UUID, actor authctx.Principal, in taskInput) (task, error) {
	if actor.Role != user.Mentor {
		return task{}, errForbidden
	}
	if msg := in.validate(true); msg != "" {
		return task{}, invalidInput(msg)
	}
	return s.repo.create(ctx, id, actor.UserID, in)
}

func (s *Service) withEditable(ctx context.Context, id uuid.UUID, actor authctx.Principal, edit func(context.Context) error) error {
	return s.tx.ExecuteInTransaction(ctx, func(ctx context.Context) error {
		state, err := s.repo.state(ctx, id, true)
		if err != nil {
			return err
		}
		if actor.Role != user.Mentor || actor.UserID != state.mentor {
			return errForbidden
		}
		if state.status == "completed" || state.status == "on_review" {
			return errLocked
		}
		return edit(ctx)
	})
}

func (s *Service) update(ctx context.Context, id uuid.UUID, actor authctx.Principal, in taskInput) (task, error) {
	if msg := in.validate(false); msg != "" {
		return task{}, invalidInput(msg)
	}
	var updated task
	err := s.withEditable(ctx, id, actor, func(ctx context.Context) error {
		var err error
		updated, err = s.repo.update(ctx, id, in)
		return err
	})
	return updated, err
}

func (s *Service) remove(ctx context.Context, id uuid.UUID, actor authctx.Principal) error {
	return s.withEditable(ctx, id, actor, func(ctx context.Context) error { return s.repo.remove(ctx, id) })
}

func (state taskState) member(actor authctx.Principal) bool {
	return (actor.Role == user.Student && actor.UserID == state.student) || (actor.Role == user.Mentor && actor.UserID == state.mentor)
}

func allowedTransition(role user.Role, from, to string) bool {
	switch role {
	case user.Student:
		return (from == "todo" && to == "in_progress") || ((from == "in_progress" || from == "needs_revision") && to == "on_review")
	case user.Mentor:
		return from == "on_review" && (to == "completed" || to == "needs_revision")
	}
	return false
}

func (in statusInput) validate() error {
	switch in.Status {
	case "in_progress", "on_review", "completed", "needs_revision":
	default:
		return invalidInput("неизвестный статус задачи")
	}
	if in.Artifacts != nil {
		u, err := url.Parse(*in.Artifacts)
		if in.Status != "on_review" || err != nil || u.Hostname() == "" || (u.Scheme != "https" && u.Scheme != "http") || utf8.RuneCountInString(*in.Artifacts) > 255 {
			return invalidInput("artifacts_url: ожидается ссылка HTTP(S) до 255 символов при отправке на проверку")
		}
	}
	if in.MentorComment != nil && in.Status != "completed" && in.Status != "needs_revision" {
		return invalidInput("mentor_comment доступен при решении наставника")
	}
	return nil
}

func (s *Service) changeStatus(ctx context.Context, id uuid.UUID, actor authctx.Principal, in statusInput) (task, error) {
	if err := in.validate(); err != nil {
		return task{}, err
	}
	var updated task
	err := s.tx.ExecuteInTransaction(ctx, func(ctx context.Context) error {
		state, err := s.repo.state(ctx, id, true)
		if err != nil {
			return err
		}
		if !state.member(actor) {
			return errForbidden
		}
		if !allowedTransition(actor.Role, state.status, in.Status) {
			return errTransition
		}
		updated, err = s.repo.changeStatus(ctx, id, in)
		if err != nil {
			return err
		}
		n := notifications.Notification{Type: notifications.TypeTaskReview, EntityID: &id, UserID: state.student, Message: &updated.Title}
		switch in.Status {
		case "on_review":
			n.UserID = state.mentor
			n.Title = "Задача отправлена на проверку"
		case "completed":
			n.Title = "Наставник принял задачу"
		case "needs_revision":
			n.Title = "Наставник вернул задачу на доработку"
		default:
			return nil
		}
		return s.repo.notify(ctx, n)
	})
	return updated, err
}

func (s *Service) comments(ctx context.Context, id uuid.UUID, actor authctx.Principal) ([]comment, error) {
	state, err := s.repo.state(ctx, id, false)
	if err != nil {
		return nil, err
	}
	if !state.member(actor) {
		return nil, errForbidden
	}
	return s.repo.comments(ctx, id)
}

func (s *Service) addComment(ctx context.Context, id uuid.UUID, actor authctx.Principal, text string) (comment, error) {
	text = strings.TrimSpace(text)
	if text == "" || utf8.RuneCountInString(text) > 2000 {
		return comment{}, invalidInput("длина комментария должна быть от 1 до 2000 символов")
	}
	var c comment
	err := s.tx.ExecuteInTransaction(ctx, func(ctx context.Context) error {
		state, err := s.repo.state(ctx, id, true)
		if err != nil {
			return err
		}
		if !state.member(actor) {
			return errForbidden
		}
		c, err = s.repo.addComment(ctx, id, actor.UserID, text)
		return err
	})
	return c, err
}
