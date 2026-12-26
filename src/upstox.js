const INDEXES = {
  NIFTY: { key: "NSE_INDEX|Nifty 50", label: "NIFTY" },
  BANKNIFTY: { key: "NSE_INDEX|Nifty Bank", label: "BANKNIFTY" },
  SENSEX: { key: "BSE_INDEX|SENSEX", label: "SENSEX" }
};

async function requestUpstox(path, token) {
  const response = await fetch("https://api.upstox.com" + path, {
    headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    signal: AbortSignal.timeout(10000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body?.errors?.[0]?.message || body?.message || "Upstox API request failed.");
    error.status = response.status;
    throw error;
  }
  if (body.status && body.status !== "success") throw new Error("Upstox returned an unsuccessful response.");
  return body;
}

export async function checkUpstox(env) {
  if (!env.UPSTOX_ACCESS_TOKEN) return { configured: false, connected: false, provider: "UPSTOX", message: "UPSTOX_ACCESS_TOKEN is not configured." };
  try {
    const result = await requestUpstox("/v2/option/chain?instrument_key=" + encodeURIComponent(INDEXES.NIFTY.key) + "&expiry_date=current_week", env.UPSTOX_ACCESS_TOKEN);
    const rows = Array.isArray(result.data) ? result.data : [];
    if (!rows.length) return { configured: true, connected: false, provider: "UPSTOX", message: "Upstox authenticated the request but returned no NIFTY option-chain rows. Check market hours and expiry availability." };
    return { configured: true, connected: true, provider: "UPSTOX", endpoint: "option-chain", symbol: "NIFTY", rows: rows.length, providerTimestamp: new Date().toISOString(), message: "Authenticated Upstox option-chain request succeeded." };
  } catch (error) {
    const status = Number(error.status || 0);
    return {
      configured: true, connected: false, provider: "UPSTOX",
      httpStatus: status || null,
      message: status === 401 || status === 403 ? "Upstox rejected the token. Check that the Analytics Token is active and correctly configured." :
        status === 429 ? "Upstox rate limit reached. Retry later." :
        status >= 500 ? "Upstox service returned an error. Retry shortly." :
        error.name === "TimeoutError" ? "Upstox request timed out." : "Upstox connectivity check failed: " + String(error.message || "unknown error").slice(0,180)
    };
  }
}

export async function getUpstoxOptionChain(env, symbol) {
  const item = INDEXES[String(symbol || "").toUpperCase()];
  if (!item) return { error: "Unsupported index. Choose NIFTY, BANKNIFTY or SENSEX.", status: 400 };
  if (!env.UPSTOX_ACCESS_TOKEN) return { error: "UPSTOX_ACCESS_TOKEN is not configured.", status: 503 };
  try {
    const result = await requestUpstox("/v2/option/chain?instrument_key=" + encodeURIComponent(item.key) + "&expiry_date=current_week", env.UPSTOX_ACCESS_TOKEN);
    const rows = Array.isArray(result.data) ? result.data : [];
    if (!rows.length) return { error: "No option-chain data returned for " + item.label + ". The market may be closed or this expiry may not be available.", status: 503 };
    return {
      status: "LIVE", provider: "UPSTOX", symbol: item.label, fetchedAt: new Date().toISOString(),
      underlyingSpotPrice: Number(rows[0].underlying_spot_price || 0),
      expiry: rows[0].expiry || null,
      rows: rows.map(row => ({
        strike: Number(row.strike_price),
        call: row.call_options ? { instrumentKey: row.call_options.instrument_key, ltp: Number(row.call_options.market_data?.ltp || 0), oi: Number(row.call_options.market_data?.oi || 0), volume: Number(row.call_options.market_data?.volume || 0), iv: Number(row.call_options.option_greeks?.iv || 0), delta: Number(row.call_options.option_greeks?.delta || 0), bid: Number(row.call_options.market_data?.bid_price || 0), ask: Number(row.call_options.market_data?.ask_price || 0) } : null,
        put: row.put_options ? { instrumentKey: row.put_options.instrument_key, ltp: Number(row.put_options.market_data?.ltp || 0), oi: Number(row.put_options.market_data?.oi || 0), volume: Number(row.put_options.market_data?.volume || 0), iv: Number(row.put_options.option_greeks?.iv || 0), delta: Number(row.put_options.option_greeks?.delta || 0), bid: Number(row.put_options.market_data?.bid_price || 0), ask: Number(row.put_options.market_data?.ask_price || 0) } : null,
        pcr: Number(row.pcr || 0)
      }))
    };
  } catch (error) {
    return { error: String(error.message || "Upstox request failed.").slice(0,200), status: Number(error.status) || 502 };
  }
}
