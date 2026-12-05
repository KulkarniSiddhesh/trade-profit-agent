const MAX_DAILY_LOSS = 2500;
const MAX_OPEN_POSITIONS = 1;
const ALLOWED_SYMBOLS = new Set(["NIFTY", "BANKNIFTY", "SENSEX"]);
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const todayIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

async function getTrades(db) {
  const result = await db.prepare("SELECT * FROM paper_trades ORDER BY created_at DESC").all();
  return result.results || [];
}
async function riskSnapshot(db, date) {
  const rows = await db.prepare("SELECT status, reserved_risk, pnl FROM paper_trades WHERE trade_date = ?").bind(date).all();
  const trades = rows.results || [];
  const realized = trades.filter(t => t.status === "CLOSED").reduce((s, t) => s + Number(t.pnl || 0), 0);
  const reserved = trades.filter(t => t.status === "OPEN").reduce((s, t) => s + Number(t.reserved_risk || 0), 0);
  const openCount = trades.filter(t => t.status === "OPEN").length;
  return { date, maxDailyLoss: MAX_DAILY_LOSS, realizedPnl: round2(realized), reservedRisk: round2(reserved), riskUsed: round2(Math.max(0, -realized) + reserved), remaining: round2(Math.max(0, MAX_DAILY_LOSS - Math.max(0, -realized) - reserved)), openPositions: openCount, maxOpenPositions: MAX_OPEN_POSITIONS };
}
export async function handlePaperRequest(request, env, url) {
  if (env.REQUIRE_ACCESS === "true" && !request.headers.get("Cf-Access-Jwt-Assertion")) return json({ error: "Authenticated access is required." }, 401);
  if (!env.DB) return json({ error: "Paper-trading database is not configured. Bind a Cloudflare D1 database as DB and apply migrations/0001_paper_trading.sql." }, 503);
  const db = env.DB, date = todayIndia(), path = url.pathname;
  if (request.method === "GET" && path === "/api/paper/trades") {
    const [trades, risk] = await Promise.all([getTrades(db), riskSnapshot(db, date)]);
    return json({ trades, risk, mode: "PAPER", brokerExecution: false });
  }
  if (request.method === "POST" && path === "/api/paper/trades") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
    const symbol = String(body.symbol || "").toUpperCase(), side = String(body.side || "").toUpperCase();
    const strike = Number(body.strike), entry = Number(body.entry), stop = Number(body.stop), target = Number(body.target);
    const quantity = Number(body.quantity), charges = Number(body.charges ?? 60), expiry = String(body.expiry || "");
    if (!ALLOWED_SYMBOLS.has(symbol) || !["CE","PE"].includes(side) || !/^\d{4}-\d{2}-\d{2}$/.test(expiry) ||
      ![strike,entry,stop,target,quantity,charges].every(Number.isFinite) ||
      !(strike > 0 && target > entry && entry > stop && stop > 0 && Number.isInteger(quantity) && quantity > 0 && charges >= 0)) {
      return json({ error: "Invalid trade. Check symbol, side, expiry, strike, target > entry > stop, quantity and charges." }, 400);
    }
    const risk = round2((entry - stop) * quantity + charges);
    const id = crypto.randomUUID(), createdAt = new Date().toISOString();
    const insert = await db.prepare(`INSERT INTO paper_trades
      (id,trade_date,symbol,side,strike,expiry,entry,stop,target,quantity,charges,reserved_risk,status,created_at)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,'OPEN',?
      WHERE (SELECT COUNT(*) FROM paper_trades WHERE status='OPEN') < ?
      AND ? <= MAX(0, ? - MAX(0, -(SELECT COALESCE(SUM(pnl),0) FROM paper_trades WHERE trade_date=? AND status='CLOSED'))
        - (SELECT COALESCE(SUM(reserved_risk),0) FROM paper_trades WHERE trade_date=? AND status='OPEN'))`)
      .bind(id,date,symbol,side,strike,expiry,entry,stop,target,quantity,charges,risk,createdAt,MAX_OPEN_POSITIONS,risk,MAX_DAILY_LOSS,date,date).run();
    if (!insert.meta?.changes) {
      const snapshot = await riskSnapshot(db, date);
      return json({ error: snapshot.openPositions >= MAX_OPEN_POSITIONS ? "Only one open paper position is allowed." : "Trade rejected: risk including charges exceeds remaining ₹2,500 daily loss budget.", risk, remaining: snapshot.remaining }, 409);
    }
    return json({ ok: true, trade: { id, date, symbol, side, strike, expiry, entry, stop, target, quantity, charges, risk, status: "OPEN", createdAt }, risk: await riskSnapshot(db,date), brokerExecution: false }, 201);
  }
  const match = path.match(/^\/api\/paper\/trades\/([a-f0-9-]+)\/close$/i);
  if (request.method === "POST" && match) {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
    const exit = Number(body.exit), charges = Number(body.additionalCharges || 0);
    if (!(exit > 0 && Number.isFinite(exit) && charges >= 0 && Number.isFinite(charges))) return json({ error: "Enter a valid exit premium and non-negative additional charges." }, 400);
    const trade = await db.prepare("SELECT * FROM paper_trades WHERE id = ?").bind(match[1]).first();
    if (!trade) return json({ error: "Trade not found." }, 404);
    if (trade.status !== "OPEN") return json({ error: "Trade is already closed." }, 409);
    const pnl = round2((exit - trade.entry) * trade.quantity - trade.charges - charges);
    await db.prepare("UPDATE paper_trades SET status='CLOSED', exit=?, pnl=?, charges=charges+?, closed_at=? WHERE id=? AND status='OPEN'")
      .bind(exit,pnl,charges,new Date().toISOString(),match[1]).run();
    return json({ ok: true, pnl, risk: await riskSnapshot(db,date), brokerExecution: false });
  }
  return json({ error: "Paper-trading route not found." }, 404);
}
