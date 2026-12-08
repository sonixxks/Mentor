package memory

import (
	"context"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/sonixxks/Mentor/backend/internal/auth"
)

var _ auth.InvitationStore = (*InvitationStore)(nil)

type invitationEntry struct {
	userID    uuid.UUID
	expiresAt time.Time
}

// InvitationStore хранит приглашения кураторов по хэшу токена.
// byUser нужен, чтобы новое приглашение отменяло старое.
type InvitationStore struct {
	mu     sync.Mutex
	tokens map[string]invitationEntry
	byUser map[uuid.UUID]string
	now    func() time.Time
}

func NewInvitationStore() *InvitationStore {
	return &InvitationStore{tokens: map[string]invitationEntry{}, byUser: map[uuid.UUID]string{}, now: time.Now}
}

func (s *InvitationStore) Save(_ context.Context, hash string, userID uuid.UUID, ttl time.Duration) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if old, ok := s.byUser[userID]; ok {
		delete(s.tokens, old)
	}
	s.tokens[hash] = invitationEntry{userID: userID, expiresAt: s.now().Add(ttl)}
	s.byUser[userID] = hash
	return nil
}

func (s *InvitationStore) Consume(_ context.Context, hash string) (uuid.UUID, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	e, ok := s.tokens[hash]
	if !ok {
		return uuid.Nil, auth.ErrInvitationInvalid
	}
	delete(s.tokens, hash)
	delete(s.byUser, e.userID)
	if !s.now().Before(e.expiresAt) {
		return uuid.Nil, auth.ErrInvitationInvalid
	}
	return e.userID, nil
}
