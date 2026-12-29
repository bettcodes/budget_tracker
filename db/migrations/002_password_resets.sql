-- One open reset per user. Asking again replaces the earlier link.
-- As with sessions, only a hash of the token in the link is stored.
CREATE TABLE password_resets (
  user_id    BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL
);
