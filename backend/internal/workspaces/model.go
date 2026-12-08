// Package workspaces предоставляет список и дашборд пространств пары.
package workspaces

import (
	"time"

	"github.com/google/uuid"
)

type WorkspaceRecord struct {
	ID             uuid.UUID
	Status         string
	Partner        Person
	StartedAt      time.Time
	LastActivity   time.Time
	TasksTotal     int
	TasksCompleted int
	TasksOnReview  int
	UnreadMessages int
}

type DetailRecord struct {
	WorkspaceRecord
	Goal                *string
	ServicePackageTitle *string
	JitsiLink           string
	SessionsDone        int
	SessionsTotal       *int
	NextMeeting         *Meeting
}

type MeetingRecord struct {
	ID             uuid.UUID
	WorkspaceID    uuid.UUID
	Title          string
	Start          time.Time
	End            *time.Time
	JitsiLink      string
	MyReviewRating *int
}
