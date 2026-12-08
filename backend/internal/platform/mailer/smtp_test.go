package mailer

import (
	"bufio"
	"context"
	"fmt"
	"io"
	"net"
	"net/textproto"
	"strings"
	"testing"
	"time"

	"github.com/sonixxks/Mentor/backend/internal/config"
)

func TestSMTPInvitation(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	type delivery struct {
		message string
		err     error
	}
	received := make(chan delivery, 1)
	go func() {
		conn, err := listener.Accept()
		if err != nil {
			received <- delivery{err: err}
			return
		}
		defer conn.Close()
		conn.SetDeadline(time.Now().Add(5 * time.Second))
		send := func(s string) { fmt.Fprint(conn, s+"\r\n") }
		send("220 localhost SMTP")
		reader := textproto.NewReader(bufio.NewReader(conn))
		for {
			line, err := reader.ReadLine()
			if err != nil {
				received <- delivery{err: err}
				return
			}
			if line == "DATA" {
				send("354 Send data")
				b, err := io.ReadAll(reader.DotReader())
				send("250 Accepted")
				received <- delivery{string(b), err}
				return
			}
			send("250 OK")
		}
	}()
	host, port, err := net.SplitHostPort(listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	smtp, err := NewSMTP(config.SMTP{Host: host, Port: port, From: "team@example.org"})
	if err != nil {
		t.Fatal(err)
	}
	const link = "https://front.example.org/invitation?token=sample"
	if err := smtp.SendCuratorInvitation(context.Background(), "new@example.org", link); err != nil {
		t.Fatal(err)
	}
	got := <-received
	if got.err != nil || !strings.Contains(got.message, link) || !strings.Contains(got.message, "To: new@example.org") {
		t.Fatalf("invalid invitation: %v", got.err)
	}
}
