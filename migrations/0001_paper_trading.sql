CREATE TABLE IF NOT EXISTS paper_trades (
  id TEXT PRIMARY KEY,
  trade_date TEXT NOT NULL,
  symbol TEXT NOT NULL CHECK (symbol IN ('NIFTY','BANKNIFTY','SENSEX')),
  side TEXT NOT NULL CHECK (side IN ('CE','PE')),
  strike REAL NOT NULL CHECK (strike > 0),
  expiry TEXT NOT NULL,
  entry REAL NOT NULL CHECK (entry > 0),
  stop REAL NOT NULL CHECK (stop > 0),
  target REAL NOT NULL CHECK (target > entry),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  charges REAL NOT NULL DEFAULT 0 CHECK (charges >= 0),
  reserved_risk REAL NOT NULL CHECK (reserved_risk >= 0),
  status TEXT NOT NULL CHECK (status IN ('OPEN','CLOSED')),
  exit REAL,
  pnl REAL,
  created_at TEXT NOT NULL,
  closed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_paper_trades_date_status ON paper_trades(trade_date,status);
CREATE INDEX IF NOT EXISTS idx_paper_trades_created ON paper_trades(created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_paper_trades_single_open ON paper_trades(status) WHERE status = 'OPEN';
