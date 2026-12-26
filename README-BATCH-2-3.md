# Batch 2 + 3 — Paper engine and option analytics

## Included
- Optional Cloudflare D1 persistence for paper trades.
- Server-side validation of trade fields, one-open-position limit, and ₹2,500 daily risk budget including estimated charges.
- Close-trade endpoint calculates realized P&L after charges.
- Option-chain enrichments: per-strike OI share, call/put OI walls, max pain and illustrative Black-Scholes Greeks.
- All endpoints remain paper/simulation only. No broker order execution.

## D1 setup
1. Create a Cloudflare D1 database.
2. Apply: `wrangler d1 migrations apply <DATABASE_NAME> --remote`.
3. Add a Worker D1 binding named `DB` pointing to that database.
4. Configure Cloudflare Access for the application before storing personal trading records. Set Worker variable `REQUIRE_ACCESS=true` to require the Access JWT assertion on paper APIs.
5. The existing app can still display synthetic market data without D1; paper API returns HTTP 503 until the binding exists.

## Paper API
- `GET /api/paper/trades`: trades and current India-date risk snapshot.
- `POST /api/paper/trades`: create paper position.
- `POST /api/paper/trades/:id/close`: close position with hypothetical exit premium.

## Analytics caveats
Synthetic option-chain OI, volume and IV are fabricated test values. Max pain and OI walls are calculations over the synthetic chain. Greeks are illustrative estimates with an assumed three-day time to expiry and 6% risk-free rate; they must not be treated as market-grade values. Live expiry, contract metadata, IV surface and quote timestamps are not yet integrated.
