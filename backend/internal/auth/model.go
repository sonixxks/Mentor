package auth

import (
	"time"
)

type TokenPair struct {
	AccessToken     string
	RefreshToken    string
	AccessExpiresAt time.Time
}

type RegisterResult struct {
	CodeExpiresIn time.Duration
	ResendAfter   time.Duration
}
