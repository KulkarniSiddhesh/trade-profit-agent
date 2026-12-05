const INDEXES = [
  { symbol: "NIFTY", base: 26142.8, step: 50, lotSize: 75 },
  { symbol: "BANKNIFTY", base: 59480.2, step: 100, lotSize: 30 },
  { symbol: "SENSEX", base: 85620.5, step: 100, lotSize: 20 }
];

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function makeIndex(item, slot) {
  const phase = slot / 7 + INDEXES.indexOf(item) * 1.7;
  const drift = Math.sin(phase) * 0.0035 + Math.cos(phase * 0.43) * 0.0018;
  const change = Math.sin(phase * 0.8) * 0.006;
  const price = item.base * (1 + drift);
  const vwap = item.base * (1 + drift - change * 0.25);
  const ema9 = item.base * (1 + drift + Math.sin(phase * 0.7) * 0.001);
  const ema21 = item.base * (1 + drift - Math.cos(phase * 0.6) * 0.0012);
  const rsi = Math.max(28, Math.min(72, 50 + Math.sin(phase * 0.9) * 17));
  const momentum = (ema9 - ema21) / ema21 * 100;
  const bias = price > vwap && ema9 > ema21 ? "Bullish" : price < vwap && ema9 < ema21 ? "Bearish" : "Mixed";
  const atm = Math.round(price / item.step) * item.step;
  const chain = [];
  for (let offset = -4; offset <= 4; offset++) {
    const strike = atm + offset * item.step;
    const distance = Math.abs(offset);
    const callIntrinsic = Math.max(0, price - strike);
    const putIntrinsic = Math.max(0, strike - price);
    const timeValue = Math.max(item.step * 0.12, item.step * (0.95 - distance * 0.16));
    const callPremium = round(callIntrinsic + timeValue);
    const putPremium = round(putIntrinsic + timeValue);
    const oiBase = 120000 + Math.round((Math.cos(phase + offset) + 1) * 85000);
    chain.push({
      strike,
      call: { ltp: callPremium, oi: oiBase + offset * 2100, volume: 18000 + Math.round((4 - distance) * 3600), iv: round(12 + distance * 0.7 + Math.abs(Math.sin(phase)) * 2, 1) },
      put: { ltp: putPremium, oi: oiBase + Math.round(Math.sin(phase + offset) * 14000), volume: 16000 + Math.round((4 - distance) * 3300), iv: round(12.5 + distance * 0.75 + Math.abs(Math.cos(phase)) * 2, 1) }
    });
  }
  const callOi = chain.reduce((sum, row) => sum + row.call.oi, 0);
  const putOi = chain.reduce((sum, row) => sum + row.put.oi, 0);
  return {
    symbol: item.symbol,
    price: round(price, 1),
    changePct: round(change * 100, 2),
    vwap: round(vwap, 1),
    ema9: round(ema9, 1),
    ema21: round(ema21, 1),
    rsi: round(rsi, 1),
    momentumPct: round(momentum, 3),
    bias,
    lotSize: item.lotSize,
    atmStrike: atm,
    pcr: round(putOi / callOi, 2),
    optionChain: chain
  };
}

function buildSignal(index) {
  const bullish = index.price > index.vwap && index.ema9 > index.ema21 && index.rsi >= 52 && index.rsi <= 68;
  const bearish = index.price < index.vwap && index.ema9 < index.ema21 && index.rsi <= 48 && index.rsi >= 32;
  const side = bullish ? "CE" : bearish ? "PE" : null;
  const score = side ? 4 : (index.price > index.vwap || index.price < index.vwap ? 1 : 0) +
    (index.ema9 > index.ema21 || index.ema9 < index.ema21 ? 1 : 0) +
    (index.rsi > 55 || index.rsi < 45 ? 1 : 0);
  if (!side || score < 4) {
    return { index: index.symbol, action: "NO TRADE", confidence: Math.min(65, 35 + score * 8), rationale: "The simulated trend, momentum and VWAP conditions do not align strongly enough.", side: null };
  }
  const atm = index.optionChain.find(row => row.strike === index.atmStrike);
  const option = side === "CE" ? atm.call : atm.put;
  return {
    index: index.symbol, action: "SIMULATED BUY " + side, side, confidence: 70 + Math.min(20, Math.round(Math.abs(index.momentumPct) * 20)),
    strike: index.atmStrike, premium: option.ltp, lotSize: index.lotSize,
    stopPremium: round(option.ltp * 0.8), targetPremium: round(option.ltp * 1.35),
    rationale: "Simulated price/VWAP, EMA alignment and RSI agree. This is a training signal, not a live recommendation."
  };
}

export function getDemoMarket() {
  const now = new Date();
  const slot = Math.floor(now.getTime() / 300000);
  const indexes = INDEXES.map(item => makeIndex(item, slot));
  return {
    mode: "SIMULATION",
    liveMarketData: false,
    generatedAt: now.toISOString(),
    warning: "Synthetic demonstration data. Not live prices and not trade recommendations.",
    indexes,
    signals: indexes.map(buildSignal)
  };
}
