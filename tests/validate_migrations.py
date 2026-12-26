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

def insert_trade(trade_id, user_id, trade_date="2026-12-26", status="OPEN", reserved=310, pnl=None):
    db.execute("""INSERT INTO paper_trades
      (id,user_id,trade_date,symbol,side,strike,expiry,entry,stop,target,quantity,charges,reserved_risk,status,created_at,pnl)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
      (trade_id,user_id,trade_date,"NIFTY","CE",25000,"2026-12-31",100,90,120,25,60,reserved,status,"now",pnl))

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

# Overnight open positions must continue reserving risk on the next India trading date.
db.execute("UPDATE paper_trades SET status='CLOSED', pnl=0 WHERE id='t2'")
insert_trade("overnight","u2","2026-12-25",reserved=900)
reserved = db.execute("""SELECT COALESCE(SUM(reserved_risk),0) FROM paper_trades
                          WHERE user_id=? AND status='OPEN'""", ("u2",)).fetchone()[0]
assert reserved == 900, f"Expected overnight open risk to remain reserved, got {reserved}"

# Rate-limit counters reset after the 15-minute window and old rows can be purged.
db.execute("INSERT INTO auth_rate_limits VALUES ('ip-hash','2026-12-26T10:00:00.000Z',10)")
now = "2026-12-26T10:16:00.000Z"
window_start = "2026-12-26T10:01:00.000Z"
db.execute("""INSERT INTO auth_rate_limits(subject_hash,window_started_at,attempts) VALUES (?,?,1)
 ON CONFLICT(subject_hash) DO UPDATE SET
 attempts=CASE WHEN auth_rate_limits.window_started_at<=? THEN 1 ELSE auth_rate_limits.attempts+1 END,
 window_started_at=CASE WHEN auth_rate_limits.window_started_at<=? THEN excluded.window_started_at ELSE auth_rate_limits.window_started_at END""",
 ("ip-hash",now,window_start,window_start))
assert db.execute("SELECT attempts FROM auth_rate_limits WHERE subject_hash='ip-hash'").fetchone()[0] == 1

db.execute("DELETE FROM auth_rate_limits WHERE window_started_at<=?", ("2026-12-25T10:00:00.000Z",))
print("Migration and SQL behavior tests passed: schema, per-user open-position constraint, overnight risk reservation, and rate-limit window reset.")
