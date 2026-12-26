# Trade Profit Agent

**A simulation-first research and paper-trading workspace for Indian index options.**

Trade Profit Agent is a small Cloudflare Worker application exploring how a transparent options-research workflow can combine market context, option-chain views, rule-based demonstration signals and explicit risk budgeting.

> **Current mode: simulation only.** The application uses synthetic market data. It has no broker connectivity and does not place, modify or execute live orders. Its current paper-trade journal and risk controls are browser-local and are not a production-grade risk system.

[Source repository](https://github.com/KulkarniSiddhesh/trade-profit-agent)

---

## What the current build does

- Displays NIFTY, BANKNIFTY and SENSEX demonstration views.
- Serves synthetic index snapshots and a nine-strike option-chain sample around the at-the-money level.
- Calculates demonstration indicators including VWAP, EMA 9/21, RSI and momentum from generated data.
- Produces transparent simulation labels: BUY CE / BUY PE candidates or NO TRADE.
- Supports a browser-local paper-trade journal with hypothetical entry, stop, target, quantity, charges and exit premium.
- Enforces a configurable daily paper-loss ceiling in the browser journal, capped at ₹2,500; open-position risk is reserved and realised daily losses consume the remaining budget.
- Provides a test-notification endpoint that can send only to the configured recipient when the Resend email integration is configured.

All displayed market values and generated signals are for product testing only. They are not exchange quotes, historical observations, forecasts or trade recommendations.

## Architecture

The current runtime is intentionally small:

```text
Browser dashboard
      |
      +---- Static assets (HTML / CSS / JavaScript)
      |
      v
Cloudflare Worker (src/index.js)
      |
      +---- GET /api/health
      |
      +---- GET /api/demo/market
      |
      +---- POST /api/notify-test (optional Resend integration)
      |
      v
Synthetic market generator (src/demo-market.js)
```

| Component | Responsibility |
|---|---|
| `public/` | Static dashboard assets served by the Worker assets binding |
| `src/index.js` | Worker routing, JSON responses and optional test-email handling |
| `src/demo-market.js` | Synthetic index / option-chain data and demonstration indicators |
| `wrangler.toml` | Cloudflare Worker entry point and static asset configuration |
| `schema.sql` | Draft D1 paper-trade table definition; not currently wired into the application |

## API surface

### `GET /api/health`

Returns service health and capability flags. The current Worker reports simulation mode, `liveMarketData: false` and `orderExecution: false`.

### `GET /api/demo/market`

Returns a generated synthetic market snapshot, sample option chains and demonstration signals. Treat every value as synthetic test data.

### `POST /api/notify-test`

Optional test-only email path. It requires the configured Resend API key, sender and single allowed recipient. The endpoint rejects requests addressed to any other recipient. It does not send trading alerts or execute a trade.

## Run locally

### Prerequisites

- Node.js
- npm
- Cloudflare Wrangler for local Worker emulation and deployment

Install Wrangler if it is not already available:

```bash
npm install --global wrangler
```

Run the Worker locally:

```bash
wrangler dev
```

The local dashboard and Worker API are served by Wrangler using the configuration in `wrangler.toml`.

For the optional email test, configure `RESEND_API_KEY`, `ALERT_FROM_EMAIL` and `ALERT_TO_EMAIL` as local Worker variables/secrets. Use a test mailbox and never commit credentials.

## Deploy to Cloudflare Workers

The repository is configured for a Worker with static assets:

- Worker entry point: `src/index.js`
- Static assets directory: `public/`
- Wrangler configuration: `wrangler.toml`

Authenticate Wrangler with the intended Cloudflare account, review the target environment and deploy:

```bash
wrangler whoami
wrangler deploy
```

Configure email secrets only if the test-notification capability is required. Verify `/api/health` after deployment and confirm that simulation flags remain false for live data and order execution.

## Risk and safety boundaries

The current ₹2,500 daily paper-loss ceiling is a **client-side simulation control**, not a server-enforced financial risk limit. Browser storage can be cleared or modified and does not provide authenticated, multi-device or tamper-resistant records.

The application must continue to make these boundaries explicit:

- Never label synthetic values as live exchange data.
- Never present demonstration signals as investment recommendations.
- Keep live signals unavailable when a future market-data feed is stale, incomplete or unverified.
- Do not enable broker order execution as part of this project without a separate security, compliance and risk review.
- Do not treat a paper-trading result as evidence of a profitable live strategy.

## Roadmap

The documented next stages are intentionally gated:

1. Add Cloudflare D1 persistence and move paper-risk calculations to trusted server-side code.
2. Add authenticated access before storing personal trading records.
3. Introduce a provider-neutral market-data interface with freshness and completeness checks.
4. Validate instrument master, expiry, lot-size and exchange-session metadata.
5. Add audit trails and provider failure handling.
6. Evaluate any signal logic through historical replay and forward paper trading before considering further use.

These are planned capabilities, not current features.

---

*Independent FinTech engineering prototype for learning and simulation. Not a broker, exchange, investment adviser or order-execution system.*
