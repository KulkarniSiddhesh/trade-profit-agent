# Trade Profit Agent

Cloudflare Worker application for Indian index-options research and paper trading.

## Current capability

- NIFTY, BANKNIFTY and SENSEX simulated market dashboard.
- Synthetic index indicators: VWAP, EMA 9/21, RSI and momentum.
- Synthetic nine-strike option chain with CE/PE LTP, OI, volume and IV.
- Derived option analytics: PCR, max pain, OI concentration/walls and illustrative Greeks.
- Paper-trading API with optional Cloudflare D1 persistence.
- Server-side validation of the ₹2,500 daily loss ceiling (including estimated charges) and one-open-position rule when D1 is configured.
- Resend test-email endpoint.
- No live market feed and no broker order execution.

## Simulation and analytics warning

All market and option-chain values are synthetic. OI walls, PCR and max pain are calculated from fabricated values. Greeks are illustrative Black-Scholes estimates using an assumed 3-day expiry and 6% risk-free rate. None of these are live prices, exchange data or trade recommendations.

## Deployment

Cloudflare Workers Builds:
- Build command: leave empty.
- Deploy command: `npx wrangler deploy`.
- Root directory: repository root.
- Worker entry point: `src/index.js`.
- Static assets: `public/`.

## D1 setup for persistent paper trading

1. Create a Cloudflare D1 database in the same account and region as the Worker.
2. Add a D1 binding named `DB` to the Worker. The database ID is account-specific and is intentionally not committed here.
3. Apply the migration: `wrangler d1 migrations apply <DATABASE_NAME> --remote`.
4. Configure Cloudflare Access for the application before saving personal trading records.
5. Set Worker variable `REQUIRE_ACCESS=true` to require the Cloudflare Access JWT assertion on paper APIs.
6. Check `GET /api/health`; it reports whether the D1 binding exists and whether Access enforcement is enabled.

Without D1, the dashboard remains usable and the browser displays a local-only paper journal warning. The server paper API returns HTTP 503 until D1 is configured.

## Paper API

- `GET /api/paper/trades`: returns paper trades and the current India-date risk snapshot.
- `POST /api/paper/trades`: creates a paper position after server-side validation.
- `POST /api/paper/trades/:id/close`: closes a position using a hypothetical exit premium and calculates P&L after charges.

The server enforces a maximum of one open position and ₹2,500 risk per India trading date. D1 is the authoritative journal when configured. Do not treat browser-local fallback records as durable or server-enforced.

## Existing API

- `GET /api/health`: service mode and capability flags.
- `GET /api/demo/market`: synthetic market snapshot, option chain, analytics and demonstration signals.
- `POST /api/notify-test`: sends a test email only to the configured `ALERT_TO_EMAIL`.

## Next stages

1. Configure D1 and Cloudflare Access in the account, then validate persistence and risk enforcement end to end.
2. Add automated unit/integration tests and historical replay.
3. Add a provider-neutral market-data interface, quote freshness checks and instrument/expiry/lot-size validation.
4. Integrate Upstox as primary and Angel One as secondary after API eligibility and credentials are confirmed.
5. Complete at least 20 forward paper-trading sessions before evaluating any real-money use.

## Safety

- Synthetic/demo data must never be represented as live market data.
- Live signals must be disabled when the feed is stale, incomplete or unverified.
- Broker order execution is out of scope; the application is recommendation and paper trading only.
- Daily risk ceiling is ₹2,500 including estimated charges. Configure D1 and Access before relying on server-side controls or storing personal trading records.
