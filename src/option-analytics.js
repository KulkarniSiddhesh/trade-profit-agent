function round(n, d = 2) { const p = 10 ** d; return Math.round(n * p) / p; }
function normalCdf(x) {
  const a = Math.abs(x), t = 1 / (1 + 0.2316419 * a);
  const d = 0.3989423 * Math.exp(-x * x / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}
function normalPdf(x) { return Math.exp(-x*x/2) / Math.sqrt(2*Math.PI); }
function greeks(spot, strike, ivPct, days, side) {
  const t = Math.max(days, 0.25) / 365, sigma = Math.max(ivPct, 1) / 100, r = 0.06;
  const d1 = (Math.log(spot/strike) + (r + sigma*sigma/2)*t) / (sigma*Math.sqrt(t));
  const d2 = d1 - sigma*Math.sqrt(t), callDelta = normalCdf(d1);
  const delta = side === "CE" ? callDelta : callDelta - 1;
  const gamma = normalPdf(d1)/(spot*sigma*Math.sqrt(t));
  const vega = spot*normalPdf(d1)*Math.sqrt(t)/100;
  const theta = (-(spot*normalPdf(d1)*sigma)/(2*Math.sqrt(t)) - (side === "CE" ? r*strike*Math.exp(-r*t)*normalCdf(d2) : -r*strike*Math.exp(-r*t)*normalCdf(-d2))) / 365;
  return { delta: round(delta,3), gamma: round(gamma,5), theta: round(theta), vega: round(vega) };
}
export function enrichOptionAnalytics(index, now = new Date()) {
  const daysToExpiry = 3;
  const chain = index.optionChain.map(row => ({
    ...row,
    call: { ...row.call, greeks: greeks(index.price,row.strike,row.call.iv,daysToExpiry,"CE") },
    put: { ...row.put, greeks: greeks(index.price,row.strike,row.put.iv,daysToExpiry,"PE") }
  }));
  const callOi = chain.reduce((s,r)=>s+r.call.oi,0), putOi = chain.reduce((s,r)=>s+r.put.oi,0);
  const maxPain = chain.map(candidate => {
    const payout = chain.reduce((sum,row) => sum + row.call.oi*Math.max(0,candidate.strike-row.strike) + row.put.oi*Math.max(0,row.strike-candidate.strike),0);
    return { strike:candidate.strike, payout };
  }).sort((a,b)=>a.payout-b.payout)[0]?.strike ?? index.atmStrike;
  const enriched = chain.map(row => {
    const callWall = Math.max(...chain.map(r=>r.call.oi)), putWall = Math.max(...chain.map(r=>r.put.oi));
    return { ...row, callOiShare: round(row.call.oi/callOi*100,1), putOiShare: round(row.put.oi/putOi*100,1), callOiWall: row.call.oi===callWall, putOiWall: row.put.oi===putWall };
  });
  return { ...index, optionChain: enriched, analytics: { pcr: round(putOi/callOi,2), maxPain, callOi, putOi, daysToExpiry, methodology: "Illustrative Black-Scholes Greeks using 6% rate and 3-day assumed expiry; synthetic IV/OI inputs. Not exchange analytics." } };
}
