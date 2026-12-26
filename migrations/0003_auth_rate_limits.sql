CREATE TABLE IF NOT EXISTS auth_rate_limits (
  subject_hash TEXT PRIMARY KEY,
  window_started_at TEXT NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts >= 0)
);
