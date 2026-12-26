import sqlite3
from pathlib import Path

root = Path(__file__).resolve().parents[1]
db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys = ON")

for migration in ("0001_paper_trading.sql", "0002_google_auth_multi_user.sql", "0003_auth_rate_limits.sql"):
    db.executescript((root / "migrations" / migration).read_text())

columns = {row[1] for row in db.execute("PRAGMA table_info(paper_trades)")}
assert "user_id" in columns
for table in ("app_users", "app_sessions", "auth_rate_limits"):
    assert db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone()

db.execute("INSERT INTO app_users(id,google_sub,email,created_at,last_login_at) VALUES ('u1','g1','one@example.com','now','now')")
db.execute("INSERT INTO app_users(id,google_sub,email,created_at,last_login_at) VALUES ('u2','g2','two@example.com','now','now')")

def insert_trade(trade_id, user_id):
    db.execute("""INSERT INTO paper_trades
      (id,user_id,trade_date,symbol,side,strike,expiry,entry,stop,target,quantity,charges,reserved_risk,status,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
      (trade_id,user_id,"2026-12-26","NIFTY","CE",25000,"2026-12-31",100,90,120,25,60,310,"OPEN","now"))

insert_trade("t1","u1")
insert_trade("t2","u2")
try:
    insert_trade("t3","u1")
    raise AssertionError("A user was allowed more than one open position")
except sqlite3.IntegrityError:
    pass

assert db.execute("SELECT COUNT(*) FROM paper_trades WHERE user_id='u1'").fetchone()[0] == 1
assert db.execute("SELECT COUNT(*) FROM paper_trades WHERE user_id='u2'").fetchone()[0] == 1
assert db.execute("SELECT COUNT(*) FROM paper_trades WHERE user_id IS NULL").fetchone()[0] == 0
print("Migration smoke test passed: schema, foreign keys and per-user open-position constraint.")
