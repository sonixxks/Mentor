package workspaces

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/sonixxks/Mentor/backend/internal/notifications"
	"github.com/sonixxks/Mentor/backend/internal/platform/authctx"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres"
)

type MeetingInput struct {
	Title *string    `json:"title"`
	Start *time.Time `json:"start_time"`
	End   *time.Time `json:"end_time"`
}
type ReviewInput struct {
	Rating  int     `json:"rating"`
	Comment *string `json:"comment"`
}
type Review struct {
	ID          uuid.UUID `json:"id"`
	Rating      int       `json:"rating"`
	Comment     *string   `json:"comment,omitempty"`
	Author      string    `json:"author_first_name"`
	MeetingDate time.Time `json:"meeting_date"`
	Created     time.Time `json:"created_at"`
}

var errMeetingInput = errors.New("проверьте название, время встречи и поля запроса")
var errReviewInput = errors.New("встречу можно оценить после её начала, оценка от 1 до 5, комментарий до 2000 символов")
var errReviewExists = errors.New("вы уже оценили эту встречу")

type pairAccess struct {
	Partner uuid.UUID
	Link    string
}

func loadPair(ctx context.Context, db postgres.DBTX, actor authctx.Principal, id uuid.UUID) (pairAccess, error) {
	var student, mentor uuid.UUID
	var pair pairAccess
	err := db.QueryRow(ctx, `SELECT r.student_id,r.mentor_id,w.jitsi_link FROM workspaces w JOIN requests r ON r.id=w.request_id WHERE w.id=$1`, id).Scan(&student, &mentor, &pair.Link)
	if errors.Is(err, pgx.ErrNoRows) {
		return pair, ErrNotFound
	}
	if err != nil {
		return pair, err
	}
	switch {
	case actor.Role == "student" && student == actor.UserID:
		pair.Partner = mentor
	case actor.Role == "mentor" && mentor == actor.UserID:
		pair.Partner = student
	default:
		return pair, ErrForbidden
	}
	return pair, nil
}

func (r *PostgresRepository) GetMeetings(ctx context.Context, actor authctx.Principal, id uuid.UUID) ([]MeetingRecord, error) {
	pair, err := loadPair(ctx, r.pool, actor, id)
	if err != nil {
		return nil, err
	}
	rows, err := r.pool.Query(ctx, `SELECT m.id,m.workspace_id,m.title,m.start_time,m.end_time,$3::text,s.rating
 FROM meetings m LEFT JOIN session_reviews s ON s.meeting_id=m.id AND s.author_id=$2
 WHERE m.workspace_id=$1 ORDER BY m.start_time,m.id`, id, actor.UserID, pair.Link)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[MeetingRecord])
}

func loadMeeting(ctx context.Context, tx pgx.Tx, id uuid.UUID) (Meeting, error) {
	var m Meeting
	err := tx.QueryRow(ctx, `SELECT id,workspace_id,title,start_time,end_time FROM meetings WHERE id=$1 FOR UPDATE`, id).Scan(&m.ID, &m.WorkspaceID, &m.Title, &m.Start, &m.End)
	if errors.Is(err, pgx.ErrNoRows) {
		return m, ErrNotFound
	}
	return m, err
}

func (r *PostgresRepository) SaveMeeting(ctx context.Context, actor authctx.Principal, id uuid.UUID, in MeetingInput, create bool) (Meeting, error) {
	var m Meeting
	err := pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		m = Meeting{WorkspaceID: id, Title: "Встреча"}
		if !create {
			var err error
			m, err = loadMeeting(ctx, tx, id)
			if err != nil {
				return err
			}
		}
		pair, err := loadPair(ctx, tx, actor, m.WorkspaceID)
		if err != nil {
			return err
		}
		m.JitsiLink = pair.Link
		if in.Title != nil {
			m.Title = strings.TrimSpace(*in.Title)
		}
		if in.Start != nil {
			if m.End != nil && in.End == nil {
				end := in.Start.Add(m.End.Sub(m.Start))
				m.End = &end
			}
			m.Start = *in.Start
		}
		if in.End != nil {
			m.End = in.End
		}
		if m.Start.IsZero() || m.Title == "" || utf8.RuneCountInString(m.Title) > 255 || (m.End != nil && !m.End.After(m.Start)) || in == (MeetingInput{}) {
			return errMeetingInput
		}
		action := "Встреча назначена"
		if create {
			err = tx.QueryRow(ctx, `INSERT INTO meetings(workspace_id,title,start_time,end_time) VALUES($1,$2,$3,$4) RETURNING id`, m.WorkspaceID, m.Title, m.Start, m.End).Scan(&m.ID)
		} else {
			action = "Встреча обновлена"
			err = tx.QueryRow(ctx, `UPDATE meetings SET title=$2,start_time=$3,end_time=$4 WHERE id=$1 RETURNING (SELECT rating FROM session_reviews WHERE meeting_id=$1 AND author_id=$5)`, id, m.Title, m.Start, m.End, actor.UserID).Scan(&m.MyReviewRating)
		}
		if err != nil {
			return err
		}
		message := fmt.Sprintf("%s: %s (%s)", action, m.Title, m.Start.Format(time.RFC3339))
		if _, err = tx.Exec(ctx, `INSERT INTO messages(workspace_id,type,text) VALUES($1,'system',$2)`, m.WorkspaceID, message); err != nil {
			return err
		}
		return notifications.Insert(ctx, tx, notifications.Notification{UserID: pair.Partner, Type: notifications.TypeMeetingUpdate, Title: action, Message: &message, EntityID: &m.WorkspaceID})
	})
	return m, err
}

func (r *PostgresRepository) ReviewMeeting(ctx context.Context, actor authctx.Principal, id uuid.UUID, in ReviewInput) (Review, error) {
	var review Review
	err := pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		m, err := loadMeeting(ctx, tx, id)
		if err != nil {
			return err
		}
		pair, err := loadPair(ctx, tx, actor, m.WorkspaceID)
		if err != nil {
			return err
		}
		if m.Start.After(time.Now()) || in.Rating < 1 || in.Rating > 5 || (in.Comment != nil && utf8.RuneCountInString(*in.Comment) > 2000) {
			return errReviewInput
		}
		review.MeetingDate = m.Start
		err = tx.QueryRow(ctx, `INSERT INTO session_reviews(workspace_id,author_id,target_id,meeting_id,rating,comment)
 VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(meeting_id,author_id) DO NOTHING
 RETURNING id,rating,comment,created_at,COALESCE((SELECT first_name FROM profiles WHERE user_id=$2),'')`, m.WorkspaceID, actor.UserID, pair.Partner, id, in.Rating, in.Comment).Scan(&review.ID, &review.Rating, &review.Comment, &review.Created, &review.Author)
		if errors.Is(err, pgx.ErrNoRows) {
			return errReviewExists
		}
		return err
	})
	return review, err
}
