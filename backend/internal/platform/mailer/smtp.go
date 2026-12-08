package mailer

import (
	"context"
	"crypto/tls"
	"fmt"
	"io"
	"mime"
	"net"
	"net/mail"
	"net/smtp"
	"time"

	"github.com/sonixxks/Mentor/backend/internal/auth"
	"github.com/sonixxks/Mentor/backend/internal/config"
)

type Sender interface {
	auth.Mailer
	auth.InvitationMailer
	auth.PasswordResetMailer
}

type SMTP struct{ cfg config.SMTP }

func NewSMTP(cfg config.SMTP) (*SMTP, error) {
	from, err := mail.ParseAddress(cfg.From)
	if err != nil || from.Address != cfg.From {
		return nil, fmt.Errorf("SMTP_FROM: ожидается адрес отправителя")
	}
	return &SMTP{cfg}, nil
}

func (m *SMTP) send(ctx context.Context, to, subject, body string) error {
	recipient, err := mail.ParseAddress(to)
	if err != nil || recipient.Address != to {
		return fmt.Errorf("некорректный адрес получателя")
	}
	dialer := net.Dialer{Timeout: 10 * time.Second}
	conn, err := dialer.DialContext(ctx, "tcp", net.JoinHostPort(m.cfg.Host, m.cfg.Port))
	if err != nil {
		return err
	}
	defer conn.Close()
	deadline := time.Now().Add(20 * time.Second)
	if d, ok := ctx.Deadline(); ok && d.Before(deadline) {
		deadline = d
	}
	if err = conn.SetDeadline(deadline); err != nil {
		return err
	}
	client, err := smtp.NewClient(conn, m.cfg.Host)
	if err != nil {
		return err
	}
	defer client.Close()
	if ok, _ := client.Extension("STARTTLS"); ok {
		if err = client.StartTLS(&tls.Config{ServerName: m.cfg.Host, MinVersion: tls.VersionTLS12}); err != nil {
			return err
		}
	} else if !conn.RemoteAddr().(*net.TCPAddr).IP.IsLoopback() {
		return fmt.Errorf("SMTP-сервер должен поддерживать STARTTLS")
	}
	if m.cfg.Username != "" {
		if err = client.Auth(smtp.PlainAuth("", m.cfg.Username, m.cfg.Password, m.cfg.Host)); err != nil {
			return err
		}
	}
	if err = client.Mail(m.cfg.From); err != nil {
		return err
	}
	if err = client.Rcpt(to); err != nil {
		return err
	}
	msg, err := client.Data()
	if err != nil {
		return err
	}
	_, err = io.WriteString(msg, "From: "+m.cfg.From+"\r\nTo: "+to+"\r\nSubject: "+mime.QEncoding.Encode("UTF-8", subject)+"\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n"+body+"\r\n")
	if err != nil {
		return err
	}
	return msg.Close()
}
func (m *SMTP) SendVerificationCode(ctx context.Context, email, code string) error {
	return m.send(ctx, email, "Подтверждение почты", "Код подтверждения почты: "+code)
}
func (m *SMTP) SendPasswordResetCode(ctx context.Context, email, code string) error {
	return m.send(ctx, email, "Восстановление пароля", "Код восстановления пароля: "+code)
}
func (m *SMTP) SendCuratorInvitation(ctx context.Context, email, link string) error {
	return m.send(ctx, email, "Приглашение куратора", "Для входа в кабинет куратора задайте пароль по ссылке:\r\n"+link)
}
