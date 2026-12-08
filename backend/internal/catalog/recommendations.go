package catalog

import (
	"context"
	"errors"
	"net/http"
	"sort"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/httpx"
)

var errIncomplete = errors.New("для подбора заполните анкету")

func (s *Service) Recommendations(ctx context.Context, id uuid.UUID) ([]MentorSummary, error) {
	mentors, _, err := s.repo.ListMentors(ctx, Filter{HasFreeSlots: true, Sort: SortRating})
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, len(mentors))
	for i, m := range mentors {
		ids[i] = m.ID
	}
	matches, complete, err := s.matcher.Match(ctx, id, ids)
	if err != nil {
		return nil, err
	}
	if !complete {
		return nil, errIncomplete
	}
	eligible := make([]MentorSummary, 0, len(mentors))
	for _, m := range mentors {
		if score, ok := matches[m.ID]; ok && score.Percent >= 60 {
			m.Match = &score
			eligible = append(eligible, m)
		}
	}
	sort.SliceStable(eligible, func(i, j int) bool { return eligible[i].Match.Percent > eligible[j].Match.Percent })
	return paginate(eligible, 10, 0), nil
}
func (h *Handler) recommendations(w http.ResponseWriter, r *http.Request) {
	mentors, err := h.svc.Recommendations(r.Context(), viewerFrom(r).UserID)
	if errors.Is(err, errIncomplete) {
		httpx.SendError(w, 409, httpx.ErrorResponse{ErrorCode: httpx.ErrProfileIncomplete, Message: err.Error()})
		return
	}
	if err != nil {
		h.sendError(w, err)
		return
	}
	list := make([]mentorSummaryJSON, len(mentors))
	for i, m := range mentors {
		list[i] = toSummaryJSON(m)
	}
	httpx.SendJSON(w, 200, list)
}
