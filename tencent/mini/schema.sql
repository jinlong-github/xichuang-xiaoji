-- Run once after journal-schema.sql and login-schema.sql. Does not alter Web data.
CREATE TABLE IF NOT EXISTS mini_wechat_bindings (
  appid text NOT NULL,
  openid text NOT NULL,
  subject text NOT NULL REFERENCES login_accounts(subject) ON DELETE CASCADE,
  account_digest text NOT NULL,
  created_at bigint NOT NULL,
  PRIMARY KEY (appid, openid),
  UNIQUE (appid, subject)
);
CREATE TABLE IF NOT EXISTS mini_bind_tickets (
  token_hash text PRIMARY KEY,
  appid text NOT NULL,
  openid text NOT NULL,
  expires_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS mini_bind_expiry ON mini_bind_tickets(expires_at);
CREATE TABLE IF NOT EXISTS mini_uploads (
  id text PRIMARY KEY,
  owner text NOT NULL REFERENCES login_accounts(subject) ON DELETE CASCADE,
  note_id text NOT NULL,
  object_key text NOT NULL UNIQUE,
  path text NOT NULL,
  mime text NOT NULL,
  size bigint NOT NULL,
  expires_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS mini_upload_owner ON mini_uploads(owner, expires_at);
