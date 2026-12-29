-- Counts tries, such as wrong passwords. Kept here and not in memory, because
-- several copies of the app can run at once. Keys are hashed: they hold emails.
CREATE TABLE rate_limits (
  key_hash TEXT PRIMARY KEY,
  tries    INTEGER NOT NULL,
  ends_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX rate_limits_ends_idx ON rate_limits (ends_at);
