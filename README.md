# Trade Profit Agent — Cloudflare Pages MVP

Responsive browser app for Indian index options research and paper trading.

## Included
- Mobile and desktop browser dashboard; no local install.
- NIFTY, BANKNIFTY and SENSEX watchlist with explicitly synthetic demo values.
- Conservative NO TRADE states while live option-chain data is unavailable.
- Paper trade entry/exit journal in browser local storage.
- ₹2,500 daily risk ceiling; estimated charges included in entry risk.
- One open paper position at a time and a one-lot configuration.
- Net P&L, win-rate and profit-factor analytics.
- Cloudflare Pages health and Resend test-email Functions.

## Important limitations
- No actual market data is connected. All displayed market values are synthetic demo data.
- Paper trades are saved only in the current browser local storage and do not sync between devices.
- Risk checks currently run client-side and are not tamper-proof. Server-side authenticated persistence and risk enforcement are required before relying on them.
- No broker order placement code exists.
- Protect the Pages deployment using Cloudflare Access.
- Free-tier services have quotas and no trading-grade uptime guarantee.

## Cloudflare Pages deployment
1. Connect this GitHub repository to Cloudflare Pages.
2. Framework preset: None; build command blank; output directory `/`.
3. Pages Functions inside `functions/` deploy with the site.
4. Configure Cloudflare Access email one-time PIN.
5. Add server-side secrets `RESEND_API_KEY` and `ALERT_FROM_EMAIL`.
6. Check `/api/health`.

## Email
The test endpoint uses Resend. Verify a sender with Resend and add the API key and sender address as Cloudflare Pages secrets. Never store secrets in frontend files or GitHub.

## Production backlog
- Validate Cloudflare Access identity on every API route.
- Add D1 or Supabase with authenticated server-side paper-trade CRUD.
- Enforce aggregate daily risk including open/reserved risk and realized losses.
- Add authorized market-data provider adapter and official instrument master.
- Validate expiry, lot size, NSE/BSE coverage and data freshness.
- Add option-chain/OI/IV/Greeks confirmation, backtesting and forward paper validation.
- Add scheduled pre-market/EOD email only after validating provider and exchange calendars.

Do not rely on free-tier scheduled jobs as real-time stop-loss or execution controls.
