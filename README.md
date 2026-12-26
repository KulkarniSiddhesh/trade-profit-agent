# Trade Profit Agent

**Simulation-first research and multi-user paper-trading workspace for Indian index options.**

## Current capability

- NIFTY, BANKNIFTY and SENSEX dashboard using synthetic demonstration data only.
- Synthetic VWAP, EMA 9/21, RSI, momentum and nine-strike option-chain samples.
- Derived option analytics: PCR, max pain, OI concentration/walls and illustrative Greeks.
- Google Identity Services sign-in with server-validated Google ID tokens.
- D1-backed, per-user paper journal with isolated trades and server-side risk enforcement.
- Maximum one open position per user and ₹2,500 daily risk budget including estimated charges.
- Optional test-email endpoint restricted to the configured recipient.

**The dashboard and signal engine still use synthetic data; no live signal generation or broker order execution is implemented.** The Upstox adapter now includes a secure connectivity probe and a live option-chain API endpoint, pending validation against the owner-configured token. Synthetic signals and analytics are for software testing only, not trading recommendations. Greeks use assumed model inputs and are illustrative.

## Architecture

- `public/`: static dashboard and Google sign-in UI.
- `src/index.js`: Cloudflare Worker routing.
- `src/auth.js`: Google credential validation, opaque session cookies and user resolution.
- `src/paper-engine.js`: user-scoped D1 paper-trade API and risk calculations.
- `src/demo-market.js`: synthetic market and option-chain generator.
- `src/option-analytics.js`: derived analytics.
- `migrations/`: ordered D1 schema migrations.
- `tests/`: migration and isolation smoke tests.

## Cloudflare configuration

Worker settings:
- D1 binding: `DB`, pointing to the `trade-profit-agent-db` database.
- Environment variable: `GOOGLE_CLIENT_ID`, set to the Google OAuth Web Client ID.
- Upstox Analytics Token secret: `UPSTOX_ACCESS_TOKEN` (read-only market data; never expose it to the browser).\n- Optional email secrets: `RESEND_API_KEY`, `ALERT_FROM_EMAIL`, and `ALERT_TO_EMAIL`.

Google OAuth configuration:
1. Add the deployed HTTPS Worker URL as an Authorized JavaScript origin in Google Cloud.
2. If the OAuth consent screen is in Testing mode, add each permitted Google account under Google Auth Platform → Audience → Test users.
3. No Google Client Secret is required by this Google Identity Services ID-token flow.

Apply D1 migrations in order, only after reviewing the target database:
```bash
wrangler d1 migrations apply trade-profit-agent-db --remote
```

The current deployment must have migration 0001 and migration 0002 applied, with the D1 binding named `DB`. Do not apply migration 0002 to a production database until the release candidate and backup/rollback plan are approved.

## API

- `GET /api/health`: health and capability flags; Google Client ID is public configuration.
- `GET /api/demo/market`: synthetic market snapshot and demonstration analytics.\n- `GET /api/upstox/status`: authenticated server-side token/API probe using a NIFTY current-week option-chain request; returns connection metadata only, never the token.\n- `GET /api/upstox/chain?symbol=NIFTY|BANKNIFTY|SENSEX`: authenticated live option-chain data from Upstox, when the Analytics Token is configured and the provider returns data.
- `POST /api/auth/google`, `GET /api/auth/me`, `POST /api/auth/logout`: authentication and session lifecycle.
- `GET /api/paper/trades`: authenticated user's trades and India-date risk snapshot.
- `POST /api/paper/trades`: create an authenticated user's paper position.
- `POST /api/paper/trades/:id/close`: close only a trade owned by the authenticated user.
- `POST /api/notify-test`: authenticated test email to the single configured recipient.

## Validation and release status

GitHub Actions currently checks JavaScript syntax and executes SQLite migration/isolation smoke tests. These checks do not replace Cloudflare D1 runtime validation, browser-based Google sign-in testing, or a full security review.

Release gates:
1. Complete code and security review, including session lifecycle, rate limiting and user isolation.
2. Pass CI on the consolidated release pull request.
3. Approve and apply migrations to the intended D1 database.
4. Deploy the Worker and validate sign-in, persistence, cross-user access denial and risk enforcement.
5. Validate Upstox Analytics Token connectivity using the Settings → Test Upstox connection control.\n6. Validate live option-chain data and freshness for NIFTY, BANKNIFTY and SENSEX before switching the dashboard or signal engine from synthetic mode.\n7. Keep synthetic market data visibly labelled and never use it for live signals.

## Safety boundaries

- Simulation data must never be represented as live exchange data.
- No broker connectivity or live order execution is implemented.
- ₹2,500 is the server-side paper risk ceiling; it is not a guarantee against simulated slippage or a real-world loss.
- Existing pre-authentication paper trades with `user_id = NULL` are not assigned to any signed-in account.
- Do not use paper-trading results as evidence of a profitable live strategy.

*Independent prototype for learning and simulation. Not a broker, exchange, investment adviser or order-execution system.*
