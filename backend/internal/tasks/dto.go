package tasks

import (
	"strings"
	"time"
	"unicode/utf8"
)

type taskInput struct {
	Title       *string    `json:"title"`
	Description *string    `json:"description"`
	Deadline    *time.Time `json:"deadline_at"`
}

type statusInput struct {
	Status        string  `json:"status"`
	Artifacts     *string `json:"artifacts_url"`
	MentorComment *string `json:"mentor_comment"`
}

type createCommentRequest struct {
	Text string `json:"text"`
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
