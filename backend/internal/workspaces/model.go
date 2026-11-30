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
