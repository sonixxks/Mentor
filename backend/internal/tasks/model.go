package tasks

import (
	"time"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/workspaces"
)

type task struct {
	ID            uuid.UUID  `json:"id"`
	Title         string     `json:"title"`
	Description   *string    `json:"description,omitempty"`
	Status        string     `json:"status"`
	Deadline      time.Time  `json:"deadline_at"`
	Created       time.Time  `json:"created_at"`
	Updated       time.Time  `json:"updated_at"`
	Completed     *time.Time `json:"completed_at"`
	Artifacts     *string    `json:"artifacts_url,omitempty"`
	MentorComment *string    `json:"mentor_comment,omitempty"`
	CommentsCount int        `json:"comments_count"`
}

type comment struct {
	ID      uuid.UUID         `json:"id"`
	TaskID  uuid.UUID         `json:"task_id"`
	Author  workspaces.Person `json:"author"`
	Text    string            `json:"text"`
	Created time.Time         `json:"created_at"`
}
