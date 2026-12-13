// Package yandex — вход через Яндекс ID: обмен кода авторизации на данные пользователя.
// Документация: https://yandex.ru/dev/id/doc/ru/codes/code-url
package yandex

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/sonixxks/Mentor/backend/internal/auth"
)

var _ auth.YandexAuthenticator = (*Client)(nil)

const (
	DefaultTokenURL = "https://oauth.yandex.ru/token" //nolint:gosec // адрес, а не учётные данные
	DefaultInfoURL  = "https://login.yandex.ru/info"
)

type Client struct {
	clientID     string
	clientSecret string
	tokenURL     string
	infoURL      string
	http         *http.Client
}

// New — клиент с адресами Яндекса. tokenURL и infoURL можно подменить (тесты).
func New(clientID, clientSecret, tokenURL, infoURL string) *Client {
	if tokenURL == "" {
		tokenURL = DefaultTokenURL
	}
	if infoURL == "" {
		infoURL = DefaultInfoURL
	}
	return &Client{
		clientID: clientID, clientSecret: clientSecret,
		tokenURL: tokenURL, infoURL: infoURL,
		http: &http.Client{Timeout: 10 * time.Second},
	}
}

type tokenResponse struct {
	AccessToken string `json:"access_token"`
	Error       string `json:"error"`
}

type infoResponse struct {
	ID           string   `json:"id"`
	DefaultEmail string   `json:"default_email"`
	Emails       []string `json:"emails"`
	FirstName    string   `json:"first_name"`
	LastName     string   `json:"last_name"`
}

func (c *Client) Exchange(ctx context.Context, code string) (auth.YandexUser, error) {
	token, err := c.token(ctx, code)
	if err != nil {
		return auth.YandexUser{}, err
	}
	return c.info(ctx, token)
}

func (c *Client) token(ctx context.Context, code string) (string, error) {
	form := url.Values{"grant_type": {"authorization_code"}, "code": {code}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.tokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		return "", fmt.Errorf("yandex token request: %w", err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.SetBasicAuth(c.clientID, c.clientSecret)

	var body tokenResponse
	status, err := c.do(req, &body)
	if err != nil {
		return "", err
	}
	// Неверный, просроченный или чужой код Яндекс возвращает как 400 invalid_grant.
	if status == http.StatusBadRequest && body.Error == "invalid_grant" {
		return "", auth.ErrYandexCode
	}
	if status != http.StatusOK || body.AccessToken == "" {
		return "", fmt.Errorf("yandex token: status %d, error %q", status, body.Error)
	}
	return body.AccessToken, nil
}

func (c *Client) info(ctx context.Context, token string) (auth.YandexUser, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.infoURL+"?format=json", nil)
	if err != nil {
		return auth.YandexUser{}, fmt.Errorf("yandex info request: %w", err)
	}
	req.Header.Set("Authorization", "OAuth "+token)

	var body infoResponse
	status, err := c.do(req, &body)
	if err != nil {
		return auth.YandexUser{}, err
	}
	if status != http.StatusOK || body.ID == "" {
		return auth.YandexUser{}, fmt.Errorf("yandex info: status %d", status)
	}

	email := body.DefaultEmail
	if email == "" && len(body.Emails) > 0 {
		email = body.Emails[0]
	}
	return auth.YandexUser{ID: body.ID, Email: email, FirstName: body.FirstName, LastName: body.LastName}, nil
}

func (c *Client) do(req *http.Request, dst any) (int, error) {
	resp, err := c.http.Do(req)
	if err != nil {
		return 0, fmt.Errorf("yandex request: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	data, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return 0, fmt.Errorf("read yandex response: %w", err)
	}
	if len(data) > 0 {
		if err := json.Unmarshal(data, dst); err != nil {
			return resp.StatusCode, fmt.Errorf("decode yandex response (status %d): %w", resp.StatusCode, err)
		}
	}
	return resp.StatusCode, nil
}
