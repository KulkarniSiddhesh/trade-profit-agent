# Trade Profit Agent

Cloudflare Pages web application for Indian index-options research and paper trading.

## Status
This is an MVP scaffold. All market values and signals must be labelled DEMO until a licensed/authorized live market-data provider is connected and validated. No broker order placement is implemented.

## Product configuration
- Indices: NIFTY 50, BANKNIFTY, SENSEX
- Intraday CE/PE research; recommendation-only
- Paper trading only
- Maximum daily loss ceiling: INR 2,500 including charges
- One lot maximum per trade; one open position at a time
- Browser-based responsive interface; no local installation

## Deployment
Connect this private GitHub repository to Cloudflare Pages. Use no build command and `/` as the output directory. Deploy Cloudflare Pages Functions under `functions/` as part of the project. Protect access with Cloudflare Access before putting personal trading or configuration data into the application.

Configure `RESEND_API_KEY` and `ALERT_FROM_EMAIL` as server-side Cloudflare Pages secrets for the test email endpoint. Never store secrets in frontend code or this repository.

## Production hardening still required
- Authenticated server-side persistence (D1 or Supabase)
- Server-side daily aggregate risk enforcement
- Provider-neutral, authorized market-data ingestion
- Official instrument master, lot-size and expiry validation
- Live data freshness checks and option-chain confirmation
- Historical backtesting and forward paper-trading validation

Free-tier services do not provide a trading-grade uptime guarantee. Do not rely on scheduled jobs as real-time stop-loss or execution controls.
