# Trade Profit Agent — Cloudflare Workers MVP

A browser-based demo and paper-trading dashboard for Indian index options.

## Deployment architecture

- Cloudflare Workers Builds deploys this repository using `npx wrangler deploy`.
- Worker entry point: `src/index.js`.
- Static frontend assets: `public/`.
- API routes: `/api/health` and `/api/notify-test`.
- Wrangler configuration: `wrangler.toml`.

## Current behaviour

- Demo-only synthetic index values for NIFTY, BANKNIFTY and SENSEX.
- Signals deliberately return NO TRADE because no verified live market/option-chain feed is connected.
- Paper-trade journal is browser-local (localStorage), not yet persisted to D1.
- UI validates a maximum ₹2,500 daily risk ceiling; this is a demo-side guard, not production-grade server-side enforcement.
- No broker connection and no live order execution.

## Worker configuration

The Worker serves assets from `public/` and handles `/api/*` routes.

Optional runtime variables/secrets for the test email endpoint:
- `RESEND_API_KEY` (secret)
- `ALERT_FROM_EMAIL` (verified sender)
- `ALERT_TO_EMAIL` (the one permitted recipient)

The email endpoint only sends to the configured `ALERT_TO_EMAIL`; it will reject other recipients. Protect the dashboard with Cloudflare Access before enabling email functionality.

## Deploy

Workers Builds deploy command:

```bash
npx wrangler deploy
```

No build command is required. Root directory is the repository root.

## Production-readiness gaps

Before relying on the application for trading decisions, implement authenticated user access, D1 persistence, server-side daily risk accounting including open-position reserved risk and charges, an authorized real-time market-data/option-chain provider, instrument/expiry/lot validation, robust signal rules, audit logging, monitoring, and extensive paper-trading validation. No return is guaranteed.
