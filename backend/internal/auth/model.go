package auth

import (
	"time"
)

type TokenPair struct {
	AccessToken     string
	RefreshToken    string
	AccessExpiresAt time.Time
}

type CodeSend struct {
	CodeExpiresIn time.Duration
	ResendAfter   time.Duration
}
