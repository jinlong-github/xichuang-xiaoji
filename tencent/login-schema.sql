CREATE TABLE login_accounts (
  subject text PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK(email = lower(email)),
  salt text NOT NULL,
  digest text NOT NULL
);
CREATE TABLE login_sessions (
  token_hash text PRIMARY KEY,
  subject text NOT NULL REFERENCES login_accounts(subject) ON DELETE CASCADE,
  expires_at bigint NOT NULL
);
CREATE INDEX login_sessions_expires ON login_sessions(expires_at);
