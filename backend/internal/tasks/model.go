package tasks

import (
	"strings"
	"time"
	"unicode/utf8"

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

type taskInput struct {
	Title       *string    `json:"title"`
	Description *string    `json:"description"`
	Deadline    *time.Time `json:"deadline_at"`
}

type comment struct {
	ID      uuid.UUID         `json:"id"`
	TaskID  uuid.UUID         `json:"task_id"`
	Author  workspaces.Person `json:"author"`
	Text    string            `json:"text"`
	Created time.Time         `json:"created_at"`
}

func (in *taskInput) validate(create bool) string {
	if create && (in.Title == nil || in.Deadline == nil) {
		return "обязательные поля: title и deadline_at"
	}
	if in.Title == nil && in.Deadline == nil && in.Description == nil {
		return "укажите хотя бы одно поле задачи"
	}
	if in.Title != nil {
		*in.Title = strings.TrimSpace(*in.Title)
		if *in.Title == "" || utf8.RuneCountInString(*in.Title) > 255 {
			return "название должно содержать от 1 до 255 символов"
		}
	}
	return ""
}
