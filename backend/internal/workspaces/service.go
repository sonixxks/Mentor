package workspaces

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/platform/authctx"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

type Repository interface {
	ReviewMeeting(ctx context.Context, actor authctx.Principal, id uuid.UUID, in ReviewInput) (Review, error)
	SaveMeeting(ctx context.Context, actor authctx.Principal, id uuid.UUID, in MeetingInput, create bool) (Meeting, error)
	List(ctx context.Context, actor authctx.Principal, limit, offset int) ([]WorkspaceRecord, int, error)
	Get(ctx context.Context, actor authctx.Principal, id uuid.UUID) (DetailRecord, error)
	GetMeetings(ctx context.Context, actor authctx.Principal, id uuid.UUID) ([]MeetingRecord, error)
}

type Service struct {
	repo Repository
}

func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

func (s *Service) GetMeetings(ctx context.Context, actor authctx.Principal, id uuid.UUID) ([]Meeting, error) {
	if actor.Role != user.Student && actor.Role != user.Mentor {
		return nil, ErrForbidden
	}
	records, err := s.repo.GetMeetings(ctx, actor, id)
	if err != nil {
		return nil, err
	}

	meetings := make([]Meeting, len(records))
	for i, record := range records {
		meetings[i] = Meeting{
			ID:             record.ID,
			WorkspaceID:    record.WorkspaceID,
			Title:          record.Title,
			Start:          record.Start,
			End:            record.End,
			JitsiLink:      record.JitsiLink,
			MyReviewRating: record.MyReviewRating,
		}
	}
	return meetings, nil
}

func (s *Service) List(ctx context.Context, actor authctx.Principal, limit, offset int) ([]Summary, int, error) {
	if actor.Role != user.Student && actor.Role != user.Mentor {
		return nil, 0, ErrForbidden
	}
	records, total, err := s.repo.List(ctx, actor, limit, offset)
	if err != nil {
		return nil, 0, err
	}

	now := time.Now()
	items := make([]Summary, len(records))
	for i, record := range records {
		items[i] = summarize(record, actor.Role, now)
	}
	return items, total, nil
}

func (s *Service) Get(ctx context.Context, actor authctx.Principal, id uuid.UUID) (Detail, error) {
	if actor.Role != user.Student && actor.Role != user.Mentor {
		return Detail{}, ErrForbidden
	}
	record, err := s.repo.Get(ctx, actor, id)
	if err != nil {
		return Detail{}, err
	}
	return Detail{
		Summary:             summarize(record.WorkspaceRecord, actor.Role, time.Now()),
		Goal:                record.Goal,
		ServicePackageTitle: record.ServicePackageTitle,
		JitsiLink:           record.JitsiLink,
		SessionsDone:        record.SessionsDone,
		SessionsTotal:       record.SessionsTotal,
		TasksTotal:          record.TasksTotal,
		TasksCompleted:      record.TasksCompleted,
		NextMeeting:         record.NextMeeting,
	}, nil
}

func summarize(record WorkspaceRecord, role user.Role, now time.Time) Summary {
	summary := Summary{
		ID:             record.ID,
		Status:         record.Status,
		Partner:        record.Partner,
		StartedAt:      record.StartedAt,
		UnreadMessages: record.UnreadMessages,
	}
	if record.TasksTotal > 0 {
		summary.ProgressPercent = record.TasksCompleted * 100 / record.TasksTotal
	}
	if role == user.Mentor {
		summary.TasksOnReview = &record.TasksOnReview
	}
	if days := int(now.Sub(record.LastActivity) / (24 * time.Hour)); days > 0 {
		summary.InactiveDays = &days
	}
	return summary
}

func (s *Service) SaveMeeting(ctx context.Context, actor authctx.Principal, id uuid.UUID, in MeetingInput, create bool) (Meeting, error) {
	return s.repo.SaveMeeting(ctx, actor, id, in, create)
}

func (s *Service) ReviewMeeting(ctx context.Context, actor authctx.Principal, id uuid.UUID, in ReviewInput) (Review, error) {
	return s.repo.ReviewMeeting(ctx, actor, id, in)
}
