package yandex

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/sonixxks/Mentor/backend/internal/auth"
)

func fakeYandex(t *testing.T, info string) *httptest.Server {
	t.Helper()
	mux := http.NewServeMux()
	mux.HandleFunc("POST /token", func(w http.ResponseWriter, r *http.Request) {
		id, secret, ok := r.BasicAuth()
		if !ok || id != "client" || secret != "secret" {
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = w.Write([]byte(`{"error":"invalid_client"}`))
			return
		}
		if r.PostFormValue("grant_type") != "authorization_code" || r.PostFormValue("code") != "good" {
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"error":"invalid_grant","error_description":"Code has expired"}`))
			return
		}
		_, _ = w.Write([]byte(`{"access_token":"ya-token","token_type":"bearer"}`))
	})
	mux.HandleFunc("GET /info", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "OAuth ya-token" || r.URL.Query().Get("format") != "json" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		_, _ = w.Write([]byte(info))
	})
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return srv
}

func TestExchange(t *testing.T) {
	srv := fakeYandex(t, `{"id":"123","default_email":"anna@yandex.ru","first_name":"Анна","last_name":"Петрова"}`)
	c := New("client", "secret", srv.URL+"/token", srv.URL+"/info")

	u, err := c.Exchange(context.Background(), "good")
	if err != nil {
		t.Fatal(err)
	}
	if u != (auth.YandexUser{ID: "123", Email: "anna@yandex.ru", FirstName: "Анна", LastName: "Петрова"}) {
		t.Fatalf("user = %+v", u)
	}

	if _, err := c.Exchange(context.Background(), "expired"); !errors.Is(err, auth.ErrYandexCode) {
		t.Fatalf("invalid_grant: %v", err)
	}

	wrongSecret := New("client", "nope", srv.URL+"/token", srv.URL+"/info")
	if _, err := wrongSecret.Exchange(context.Background(), "good"); err == nil || errors.Is(err, auth.ErrYandexCode) {
		t.Fatalf("invalid client must be a server error, got %v", err)
	}
}

func TestExchangeEmailFallback(t *testing.T) {
	srv := fakeYandex(t, `{"id":"7","emails":["second@ya.ru"]}`)
	u, err := New("client", "secret", srv.URL+"/token", srv.URL+"/info").Exchange(context.Background(), "good")
	if err != nil || u.Email != "second@ya.ru" {
		t.Fatalf("user = %+v, err = %v", u, err)
	}
}
