ALTER TABLE paper_trades ADD COLUMN user_id TEXT;
DROP INDEX IF EXISTS idx_paper_trades_single_open;
CREATE INDEX IF NOT EXISTS idx_paper_trades_user_date_status ON paper_trades(user_id, trade_date, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_paper_trades_user_single_open ON paper_trades(user_id, status) WHERE status = 'OPEN' AND user_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  display_name TEXT,
  picture_url TEXT,
  created_at TEXT NOT NULL,
  last_login_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS app_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_app_sessions_expiry ON app_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_app_sessions_user ON app_sessions(user_id);
