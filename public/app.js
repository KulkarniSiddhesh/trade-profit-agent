let authReady=false;
async function initializeAuth(){
 try{
  const health=await fetch("/api/health",{cache:"no-store"}).then(r=>r.json());
  if(!health.googleClientId){$("loginStatus").textContent="Google sign-in is not configured on the Worker yet.";return;}
  const ready=()=>{if(!window.google?.accounts?.id){setTimeout(ready,250);return;}
   google.accounts.id.initialize({client_id:health.googleClientId,callback:async response=>{
    $("loginStatus").textContent="Verifying Google account…";
    try{const result=await fetch("/api/auth/google",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({credential:response.credential})});const data=await result.json();if(!result.ok)throw new Error(data.error||"Sign-in failed.");await showAuthenticated(data.user);}
    catch(error){$("loginStatus").textContent=error.message;}
   }});
   google.accounts.id.renderButton($("googleButton"),{theme:"outline",size:"large",shape:"rectangular",text:"signin_with",width:280});
   $("loginStatus").textContent="Use any valid Google account to continue.";
  };ready();
 }catch{$("loginStatus").textContent="Unable to initialize sign-in. Refresh and try again.";}
}
async function showAuthenticated(user){
 authReady=true;$("loginGate").classList.add("hidden");$("userLabel").textContent=user.email||"Signed in";
 await refreshPaper();render();
}
async function checkSession(){
 try{const r=await fetch("/api/auth/me",{cache:"no-store"});if(r.ok){const d=await r.json();await showAuthenticated(d.user);return;}}catch{}
 $("loginGate").classList.remove("hidden");initializeAuth();
}

let market = null;
let serverPaper = false;
let serverRisk = null;
let S = { limit: 2500, trades: [] };
const $ = id => document.getElementById(id);
$("logout").onclick=async()=>{await fetch("/api/auth/logout",{method:"POST"});location.reload();};
const money = n => "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
let toastTimer;
function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}
function go(tab) {
  document.querySelectorAll("nav button").forEach(button => button.classList.toggle("active", button.dataset.tab === tab));
  document.querySelectorAll(".view").forEach(view => view.classList.toggle("hidden", view.id !== tab));
  $("heading").textContent = ({ overview: "Market overview", signals: "Signal centre", paper: "Paper trading", analytics: "Performance", settings: "Configuration" })[tab];
}
document.querySelectorAll("nav button").forEach(button => button.onclick = () => go(button.dataset.tab));
function opened() { return S.trades.filter(trade => trade.status === "OPEN"); }
function closed() { return S.trades.filter(trade => trade.status === "CLOSED"); }
function realizedToday() { return S.trades.filter(trade => trade.date === today() && trade.status === "CLOSED").reduce((sum, trade) => sum + trade.pnl, 0); }
function reservedRisk() { return opened().filter(trade => trade.date === today()).reduce((sum, trade) => sum + trade.risk, 0); }
function riskUsed() { return Math.max(0, -realizedToday()) + reservedRisk(); }
function netPnl() { return closed().reduce((sum, trade) => sum + trade.pnl, 0); }
function renderMarket() {
  if (!market) return;
  $("indices").innerHTML = market.indexes.map(index => `
    <article class="index"><b>${index.symbol}</b><small> · SYNTHETIC DEMO</small>
      <strong>${index.price.toLocaleString("en-IN")}</strong>
      <span class="${index.changePct < 0 ? "no" : "green"}">${index.changePct > 0 ? "+" : ""}${index.changePct}%</span>
      <p class="muted">${index.bias} · RSI ${index.rsi}</p>
      <p class="muted">VWAP ${index.vwap.toLocaleString("en-IN")} · EMA 9/21 ${index.ema9.toLocaleString("en-IN")} / ${index.ema21.toLocaleString("en-IN")}</p>
    </article>`).join("");
  const signalHtml = market.signals.map(signal => `
    <div class="signal"><b>${signal.index}</b>
      <span class="muted">${signal.rationale}${signal.strike ? ` · ATM ${signal.strike} ${signal.side} · Premium ${money(signal.premium)} · SL ${money(signal.stopPremium)} · Target ${money(signal.targetPremium)}` : ""}</span>
      <b class="${signal.action === "NO TRADE" ? "no" : "green"}">${signal.action}</b>
    </div>`).join("");
  $("decisions").innerHTML = signalHtml;
  $("signalrows").innerHTML = signalHtml;
  const selector = $("chainIndex");
  const selected = selector.value || "NIFTY";
  selector.innerHTML = market.indexes.map(index => `<option value="${index.symbol}">${index.symbol}</option>`).join("");
  selector.value = selected;
  renderChain();
  $("marketStamp").textContent = "Synthetic feed updated " + new Date(market.generatedAt).toLocaleTimeString("en-IN");
}
function renderChain() {
  if (!market) return;
  const index = market.indexes.find(item => item.symbol === $("chainIndex").value) || market.indexes[0];
  const a = index.analytics || {};
  $("chainTitle").textContent = index.symbol + " · ATM " + index.atmStrike + " · PCR " + (a.pcr ?? index.pcr) + " · Max pain " + (a.maxPain ?? "—") + " · OI walls: CE " + (index.optionChain.find(r=>r.callOiWall)?.strike ?? "—") + " / PE " + (index.optionChain.find(r=>r.putOiWall)?.strike ?? "—");
  $("chainRows").innerHTML = index.optionChain.map(row => `
    <tr class="${row.strike === index.atmStrike ? "atm" : ""}">
      <td>${row.call.oi.toLocaleString("en-IN")}${row.callOiWall ? " ★" : ""}</td><td>${row.call.volume.toLocaleString("en-IN")}</td><td>${money(row.call.ltp)}<small> Δ ${row.call.greeks?.delta ?? "—"}</small></td>
      <th>${row.strike.toLocaleString("en-IN")}</th>
      <td>${money(row.put.ltp)}<small> Δ ${row.put.greeks?.delta ?? "—"}</small></td><td>${row.put.volume.toLocaleString("en-IN")}</td><td>${row.put.oi.toLocaleString("en-IN")}${row.putOiWall ? " ★" : ""}</td>
    </tr>`).join("");
}
async function refreshPaper() {
  try {
    const response = await fetch("/api/paper/trades", { cache: "no-store" });
    if (!response.ok) throw new Error("Paper API unavailable");
    const data = await response.json(); serverPaper = true; serverRisk = data.risk;
    S.trades = (data.trades || []).map(t => ({ id:t.id, date:t.trade_date, index:t.symbol, side:t.side, strike:t.strike, expiry:t.expiry, entry:t.entry, stop:t.stop, target:t.target, qty:t.quantity, charges:t.charges, risk:t.reserved_risk, status:t.status, exit:t.exit, pnl:t.pnl, closedAt:t.closed_at }));
    render(); $("paperMode").textContent = "D1 PERSISTENCE ACTIVE · SERVER RISK ENFORCED";
  } catch { serverPaper = false; S.trades = []; serverRisk = null; render(); $("paperMode").textContent = "SERVER JOURNAL UNAVAILABLE · PAPER TRADING DISABLED"; }
}
async function refreshMarket() {
  try {
    const response = await fetch("/api/demo/market", { cache: "no-store" });
    if (!response.ok) throw new Error("Market simulation API unavailable");
    market = await response.json();
    renderMarket();
    $("feedStatus").textContent = "SIMULATED DATA · NOT LIVE";
    $("feedStatus").className = "demo";
  } catch (error) {
    $("feedStatus").textContent = "DATA UNAVAILABLE";
    toast(error.message);
  }
}
function renderTrades() {
  const list = S.trades.slice().reverse();
  $("trades").innerHTML = list.length ? list.map(trade => `
    <div class="signal"><b>${trade.index} ${trade.strike} ${trade.side}</b>
      <span class="muted">${trade.status} · ${trade.qty} units · Entry ${money(trade.entry)} · Risk ${money(trade.risk)} incl. charges</span>
      ${trade.status === "OPEN" ? `<button class="secondary" data-close="${trade.id}">Close</button>` : `<b class="${trade.pnl >= 0 ? "green" : "no"}">${money(trade.pnl)}</b>`}
    </div>`).join("") : '<p class="muted">No paper trades recorded.</p>';
  $("trades").querySelectorAll("[data-close]").forEach(button => button.onclick = () => closeTrade(button.dataset.close));
}
function renderAnalytics() {
  const done = closed(), profit = netPnl();
  $("closed").textContent = done.length;
  $("win").textContent = done.length ? (done.filter(trade => trade.pnl > 0).length / done.length * 100).toFixed(1) + "%" : "—";
  $("net").textContent = money(profit);
  const grossProfit = done.filter(trade => trade.pnl > 0).reduce((sum, trade) => sum + trade.pnl, 0);
  const grossLoss = Math.abs(done.filter(trade => trade.pnl < 0).reduce((sum, trade) => sum + trade.pnl, 0));
  $("pf").textContent = grossLoss ? (grossProfit / grossLoss).toFixed(2) : grossProfit ? "∞" : "—";
  $("curve").textContent = done.length ? "Closed trades: " + done.length + " · Net P&L: " + money(profit) : "Close paper trades to populate analytics.";
}
function render() {
  const pnl = netPnl(), used = riskUsed();
  $("pnl").textContent = money(pnl);
  $("riskused").textContent = money(used) + " / " + money(S.limit);
  $("riskbar").style.width = Math.min(100, used / S.limit * 100) + "%";
  $("open").textContent = opened().length + " / 1";
  if (serverRisk) { $("riskused").textContent = money(serverRisk.riskUsed) + " / " + money(serverRisk.maxDailyLoss); $("riskbar").style.width = Math.min(100, serverRisk.riskUsed/serverRisk.maxDailyLoss*100) + "%"; $("open").textContent = serverRisk.openPositions + " / " + serverRisk.maxOpenPositions; }
  renderTrades(); renderAnalytics();
}
function persist() { localStorage.setItem("tpa-web-v2", JSON.stringify(S)); }
try { Object.assign(S, JSON.parse(localStorage.getItem("tpa-web-v2") || "{}")); } catch {}
S.limit = Math.min(2500, Math.max(100, Number(S.limit) || 2500));
$("limit").value = S.limit;
$("chainIndex").onchange = renderChain;
$("refresh").onclick = refreshMarket;
$("save").onclick = () => {
  const value = Number($("limit").value);
  if (!Number.isFinite(value) || value < 100 || value > 2500) return toast("Daily loss ceiling must be between ₹100 and ₹2,500.");
  if (value < riskUsed()) return toast("New limit cannot be lower than risk already used today.");
  S.limit = value; persist(); render(); toast("Daily loss ceiling saved.");
};
$("newtrade").onclick = () => { $("err").textContent = ""; $("dlg").showModal(); };
$("cancel").onclick = () => $("dlg").close();
$("form").onsubmit = event => {
  event.preventDefault();
  const value = id => $(id).value;
  const entry = Number(value("entry")), stop = Number(value("stop")), target = Number(value("target"));
  const qty = Number(value("qty")), charges = Number(value("charges"));
  const risk = (entry - stop) * qty + charges;
  if (opened().length >= 1) return $("err").textContent = "Only one open paper position is allowed.";
  if (!(target > entry && entry > stop && stop > 0 && qty > 0 && charges >= 0)) return $("err").textContent = "Require target > entry > stop > 0, positive quantity and non-negative charges.";
  if (risk > S.limit - riskUsed()) return $("err").textContent = "Rejected: position risk including charges exceeds remaining daily loss budget.";
  if (serverPaper) {
    fetch("/api/paper/trades", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({symbol:value("idx"),side:value("side"),strike:Number(value("strike")),expiry:value("expiry"),entry,stop,target,quantity:qty,charges}) })
      .then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error||"Trade rejected");$("dlg").close();await refreshPaper();toast("Paper trade saved on server. No broker order was sent.");})
      .catch(error=>$("err").textContent=error.message);
    return;
  }
  $("err").textContent = "Server journal is unavailable. Paper trading is disabled until D1 is restored.";
};
async function closeTrade(id) {
  const trade = S.trades.find(item => item.id === id);
  const raw = prompt("Enter hypothetical exit premium (₹):", String(trade.target));
  if (raw === null) return;
  const exit = Number(raw);
  if (!Number.isFinite(exit) || exit <= 0) return toast("Enter a valid exit premium.");
  if (serverPaper) {
    try { const response=await fetch("/api/paper/trades/"+id+"/close",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({exit})}); const data=await response.json(); if(!response.ok)throw new Error(data.error||"Close failed"); await refreshPaper(); toast("Paper trade closed. P&L "+money(data.pnl)); } catch(error){toast(error.message);} return;
  }
  toast("Server journal unavailable. No changes were made; paper trading is disabled.");
}
$("checkUpstox").onclick = async () => {
  const status = $("upstoxStatus");
  status.textContent = "Testing authenticated Upstox option-chain API…";
  try {
    const response = await fetch("/api/upstox/status", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Connectivity test failed.");
    status.textContent = data.connected
      ? "CONNECTED · " + data.provider + " · " + data.symbol + " · " + data.rows + " option-chain rows · " + data.message
      : (data.configured ? "NOT CONNECTED · " : "NOT CONFIGURED · ") + data.message;
  } catch (error) { status.textContent = error.message; }
};
$("testmail").onclick = async () => {
  const to = $("email").value.trim();
  if (!to) return $("mailstatus").textContent = "Enter the configured recipient email.";
  $("mailstatus").textContent = "Sending…";
  try {
    const response = await fetch("/api/notify-test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Email unavailable");
    $("mailstatus").textContent = "Test email sent.";
  } catch (error) { $("mailstatus").textContent = error.message; }
};
refreshMarket();
render();
checkSession();
setInterval(refreshMarket, 30000);
