CREATE TABLE IF NOT EXISTS paper_trades (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, trade_date TEXT NOT NULL,
  index_name TEXT NOT NULL CHECK (index_name IN ('NIFTY','BANKNIFTY','SENSEX')),
  option_side TEXT NOT NULL CHECK (option_side IN ('CE','PE')),
  strike REAL NOT NULL, expiry TEXT NOT NULL, entry_premium REAL NOT NULL,
  stop_premium REAL NOT NULL, target_premium REAL NOT NULL,
  lot_quantity INTEGER NOT NULL, estimated_charges REAL NOT NULL DEFAULT 0,
  max_loss_including_charges REAL NOT NULL, exit_premium REAL, net_pnl REAL,
  status TEXT NOT NULL CHECK (status IN ('OPEN','CLOSED','CANCELLED')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, closed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_trades_user_date ON paper_trades(user_id, trade_date);
