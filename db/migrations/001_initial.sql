-- Money is stored in whole cents: KSh 150 = 15000.
-- The upper limit (KSh 1 billion) catches typing mistakes.

CREATE TABLE users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  email         TEXT NOT NULL UNIQUE
                CHECK (email = lower(email) AND char_length(email) BETWEEN 3 AND 254),
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Only a hash of the cookie's token is stored, so a leaked table is not a login.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expiry_idx ON sessions (expires_at);

-- Periods repeat from start_date. end_date is the last day a budget applied,
-- and stays empty for the current one.
CREATE TABLE budgets (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  period       TEXT NOT NULL CHECK (period IN ('daily', 'weekly', 'monthly', 'yearly')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents BETWEEN 1 AND 100000000000),
  start_date   DATE NOT NULL,
  end_date     DATE CHECK (end_date >= start_date),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, start_date)
);
CREATE UNIQUE INDEX budgets_one_active_idx ON budgets (user_id) WHERE end_date IS NULL;

CREATE TABLE transactions (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  amount_cents BIGINT NOT NULL CHECK (amount_cents BETWEEN 1 AND 100000000000),
  category     TEXT NOT NULL CHECK (category IN (
                 'food', 'transport', 'data_airtime', 'rent',
                 'school', 'fun', 'mpesa_charges', 'other')),
  note         TEXT CHECK (char_length(note) BETWEEN 1 AND 200),
  spent_on     DATE NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX transactions_user_date_idx ON transactions (user_id, spent_on DESC, id DESC);

CREATE TABLE no_spend_days (
  user_id    BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  day        DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);

CREATE TABLE goals (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name         TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  target_cents BIGINT NOT NULL CHECK (target_cents BETWEEN 1 AND 100000000000),
  start_date   DATE NOT NULL,
  deadline     DATE NOT NULL CHECK (deadline >= start_date),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);
CREATE INDEX goals_user_idx ON goals (user_id);

-- The two-column link means a deposit can only go to the same user's goal.
CREATE TABLE goal_deposits (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  goal_id      BIGINT NOT NULL,
  user_id      BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  amount_cents BIGINT NOT NULL CHECK (amount_cents BETWEEN 1 AND 100000000000),
  deposited_on DATE NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (goal_id, user_id) REFERENCES goals (id, user_id) ON DELETE CASCADE
);
CREATE INDEX goal_deposits_goal_idx ON goal_deposits (goal_id, user_id);
CREATE INDEX goal_deposits_user_date_idx ON goal_deposits (user_id, deposited_on);

CREATE TABLE badges (
  user_id    BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  badge_type TEXT NOT NULL CHECK (char_length(badge_type) BETWEEN 1 AND 50),
  earned_on  DATE NOT NULL,
  PRIMARY KEY (user_id, badge_type)
);
