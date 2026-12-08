package workspaces

import (
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/platform/authctx"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres/pgtest"
	"github.com/sonixxks/Mentor/backend/internal/user"
)

func TestMeetingLifecycle(t *testing.T) {
	pool := pgtest.Pool(t)
	fixtures := pgtest.NewFixtures(t, pool)
	mentor := authctx.Principal{UserID: fixtures.Mentor("Иван", "Тест", pgtest.MentorOpts{}), Role: user.Mentor}
	student := authctx.Principal{UserID: fixtures.Student("Анна", "Тест"), Role: user.Student}
	id := fixtures.Workspace(student.UserID, mentor.UserID, "active")
	svc := NewService(NewRepository(pool))
	ctx := t.Context()
	start := time.Now().UTC().Truncate(time.Second).Add(-24 * time.Hour)
	end := start.Add(time.Hour)
	m, err := svc.SaveMeeting(ctx, mentor, id, MeetingInput{Start: &start, End: &end}, true)
	if err != nil {
		t.Fatal(err)
	}
	later := start.Add(time.Hour)
	moved, err := svc.SaveMeeting(ctx, student, m.ID, MeetingInput{Start: &later}, false)
	if err != nil || moved.End == nil || moved.End.Sub(moved.Start) != time.Hour {
		t.Fatalf("reschedule: %+v %v", moved, err)
	}
	if _, err := svc.ReviewMeeting(ctx, student, m.ID, ReviewInput{Rating: 2}); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.ReviewMeeting(ctx, student, m.ID, ReviewInput{Rating: 4}); !errors.Is(err, errReviewExists) {
		t.Fatal(err)
	}
	meetings, err := svc.GetMeetings(ctx, student, id)
	if err != nil || len(meetings) != 1 || meetings[0].MyReviewRating == nil || *meetings[0].MyReviewRating != 2 {
		t.Fatalf("meetings: %+v %v", meetings, err)
	}
	outsider := authctx.Principal{UserID: uuid.New(), Role: user.Student}
	if _, err := svc.SaveMeeting(ctx, outsider, m.ID, MeetingInput{Start: &start}, false); !errors.Is(err, ErrForbidden) {
		t.Fatal(err)
	}
}
