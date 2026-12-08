-- +goose Up
CREATE TABLE email_changes (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email varchar(255) NOT NULL,
    code_mac bytea NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    expires_at timestamptz NOT NULL,
    resend_at timestamptz NOT NULL
);

-- +goose Down
DROP TABLE email_changes;
