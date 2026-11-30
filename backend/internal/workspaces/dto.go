package workspaces

import (
	"time"

	"github.com/google/uuid"
)

type Person struct {
	ID        uuid.UUID `json:"id"`
	FirstName string    `json:"first_name"`
	LastName  string    `json:"last_name"`
	AvatarURL *string   `json:"avatar_url"`
}

// Summary — WorkspaceSummary из контракта. После создания пары партнёр виден с фамилией и фото.
type Summary struct {
	ID              uuid.UUID `json:"id"`
	Status          string    `json:"status"`
	Partner         Person    `json:"partner"`
	ProgressPercent int       `json:"progress_percent"`
	StartedAt       time.Time `json:"started_at"`
	UnreadMessages  int       `json:"unread_messages"`
	TasksOnReview   *int      `json:"tasks_on_review,omitempty"`
	InactiveDays    *int      `json:"inactive_days"`
}

type Meeting struct {
	ID             uuid.UUID  `json:"id"`
	WorkspaceID    uuid.UUID  `json:"workspace_id"`
	Title          string     `json:"title"`
	Start          time.Time  `json:"start_time"`
	End            *time.Time `json:"end_time,omitempty"`
	JitsiLink      string     `json:"jitsi_link"`
	MyReviewRating *int       `json:"my_review_rating"`
}

type Detail struct {
	Summary
	Goal                *string  `json:"goal,omitempty"`
	ServicePackageTitle *string  `json:"service_package_title,omitempty"`
	JitsiLink           string   `json:"jitsi_link"`
	SessionsDone        int      `json:"sessions_done"`
	SessionsTotal       *int     `json:"sessions_total"`
	TasksTotal          int      `json:"tasks_total"`
	TasksCompleted      int      `json:"tasks_completed"`
	NextMeeting         *Meeting `json:"next_meeting,omitempty"`
}

type pageJSON struct {
	Total int       `json:"total"`
	Page  int       `json:"page"`
	Items []Summary `json:"items"`
}
