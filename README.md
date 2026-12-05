# Trade Profit Agent

Cloudflare Worker application for Indian index-options research and paper trading.

## Current release: simulated market engine

- Dashboard for NIFTY, BANKNIFTY and SENSEX.
- Worker API: `GET /api/health` and `GET /api/demo/market`.
- Synthetic index snapshots with VWAP, EMA 9/21, RSI and momentum.
- Synthetic nine-strike option chain around ATM with CE/PE LTP, OI, volume and IV.
- Transparent simulation-only signal output: BUY CE / BUY PE simulation candidates or NO TRADE.
- Paper-trading journal remains browser-local in localStorage.
- Daily paper risk ceiling is capped at ₹2,500; open risk is reserved and realized daily losses consume the budget.
- No broker connectivity and no live order execution.

## Deployment

Cloudflare Workers Builds:
- Build command: leave empty.
- Deploy command: `npx wrangler deploy`.
- Root directory: repository root.
- Worker entry point: `src/index.js`.
- Static assets: `public/`.

## API

### `GET /api/health`

Returns service mode and capability flags. `liveMarketData` remains false until a verified provider is connected.

### `GET /api/demo/market`

Returns a clearly labelled synthetic market snapshot, simulated option chains and rule-based demonstration signals. Values are generated for product testing only; they are not exchange prices, historical observations or trade recommendations.

## Planned next stages

1. Add Cloudflare D1 for server-side paper-trade persistence and risk enforcement.
2. Add authenticated access (Cloudflare Access) before storing personal trading records.
3. Implement a provider-neutral market-data interface.
4. Integrate Upstox as primary and Angel One as secondary after account/API eligibility is confirmed.
5. Add quote freshness checks, instrument master/expiry/lot-size validation, provider failover and audit logs.
6. Validate signals with historical replay and forward paper trading before considering any real-money use.

## Safety

- Synthetic/demo data must never be represented as live market data.
- Live signals must be disabled when the feed is stale, incomplete or unverified.
- Broker order execution is out of scope; the application is recommendation and paper-trading only.
- Daily loss limit is ₹2,500 including estimated charges. This current browser-side journal is not yet production-grade server-side enforcement.
