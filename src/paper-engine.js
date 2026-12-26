const MAX_DAILY_LOSS=2500,MAX_OPEN_POSITIONS=1;
const ALLOWED_SYMBOLS=new Set(["NIFTY","BANKNIFTY","SENSEX"]);
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const todayIndia=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const round2=n=>Math.round((n+Number.EPSILON)*100)/100;
async function getTrades(db,userId){const r=await db.prepare("SELECT * FROM paper_trades WHERE user_id=? ORDER BY created_at DESC").bind(userId).all();return r.results||[];}
async function riskSnapshot(db,date,userId){
 const r=await db.prepare("SELECT status,reserved_risk,pnl FROM paper_trades WHERE user_id=? AND (trade_date=? OR status='OPEN')").bind(userId,date).all(),rows=r.results||[];
 const realized=rows.filter(t=>t.status==="CLOSED").reduce((s,t)=>s+Number(t.pnl||0),0),reserved=rows.filter(t=>t.status==="OPEN").reduce((s,t)=>s+Number(t.reserved_risk||0),0),open=rows.filter(t=>t.status==="OPEN").length;
 return{date,maxDailyLoss:MAX_DAILY_LOSS,realizedPnl:round2(realized),reservedRisk:round2(reserved),riskUsed:round2(Math.max(0,-realized)+reserved),remaining:round2(Math.max(0,MAX_DAILY_LOSS-Math.max(0,-realized)-reserved)),openPositions:open,maxOpenPositions:MAX_OPEN_POSITIONS};
}
export async function handlePaperRequest(request,env,url,userId){
 if(!userId)return json({error:"Sign in is required."},401);
 if(!env.DB)return json({error:"Paper database is not configured. Apply migrations/0001 and 0002 and bind D1 as DB."},503);
 const db=env.DB,date=todayIndia(),path=url.pathname;
 if(request.method==="GET"&&path==="/api/paper/trades"){
  const [trades,risk]=await Promise.all([getTrades(db,userId),riskSnapshot(db,date,userId)]);
  return json({trades,risk,mode:"PAPER",brokerExecution:false});
 }
 if(request.method==="POST"&&path==="/api/paper/trades"){
  let body;try{body=await request.json();}catch{return json({error:"Invalid JSON body."},400);}
  const symbol=String(body.symbol||"").toUpperCase(),side=String(body.side||"").toUpperCase(),strike=Number(body.strike),entry=Number(body.entry),stop=Number(body.stop),target=Number(body.target),quantity=Number(body.quantity),charges=Number(body.charges??60),expiry=String(body.expiry||"");
  if(!ALLOWED_SYMBOLS.has(symbol)||!["CE","PE"].includes(side)||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(expiry)||![strike,entry,stop,target,quantity,charges].every(Number.isFinite)||!(strike>0&&target>entry&&entry>stop&&stop>0&&Number.isInteger(quantity)&&quantity>0&&charges>=0))return json({error:"Invalid trade details."},400);
  const risk=round2((entry-stop)*quantity+charges),id=crypto.randomUUID(),createdAt=new Date().toISOString();
  const result=await db.prepare(`INSERT INTO paper_trades(id,user_id,trade_date,symbol,side,strike,expiry,entry,stop,target,quantity,charges,reserved_risk,status,created_at)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?, 'OPEN',?
   WHERE (SELECT COUNT(*) FROM paper_trades WHERE user_id=? AND status='OPEN') < ?
   AND ? <= MAX(0,? - MAX(0,-(SELECT COALESCE(SUM(pnl),0) FROM paper_trades WHERE user_id=? AND trade_date=? AND status='CLOSED'))
   -(SELECT COALESCE(SUM(reserved_risk),0) FROM paper_trades WHERE user_id=? AND trade_date=? AND status='OPEN'))`)
   .bind(id,userId,date,symbol,side,strike,expiry,entry,stop,target,quantity,charges,risk,createdAt,userId,MAX_OPEN_POSITIONS,risk,MAX_DAILY_LOSS,userId,date,userId,date).run();
  if(!result.meta?.changes){const snapshot=await riskSnapshot(db,date,userId);return json({error:snapshot.openPositions>=1?"Only one open paper position is allowed per user.":"Trade rejected: risk including charges exceeds your remaining ₹2,500 daily loss budget.",risk:snapshot,remaining:snapshot.remaining},409);}
  return json({ok:true,trade:{id,date,symbol,side,strike,expiry,entry,stop,target,quantity,charges,risk,status:"OPEN",createdAt},risk:await riskSnapshot(db,date,userId),brokerExecution:false},201);
 }
 const match=path.match(/^\/api\/paper\/trades\/([a-f0-9-]+)\/close$/i);
 if(request.method==="POST"&&match){
  let body;try{body=await request.json();}catch{return json({error:"Invalid JSON body."},400);}
  const exit=Number(body.exit),additional=Number(body.additionalCharges||0);
  if(!(exit>0&&Number.isFinite(exit)&&additional>=0&&Number.isFinite(additional)))return json({error:"Enter a valid exit premium and non-negative charges."},400);
  const trade=await db.prepare("SELECT * FROM paper_trades WHERE id=? AND user_id=?").bind(match[1],userId).first();
  if(!trade)return json({error:"Trade not found."},404);if(trade.status!=="OPEN")return json({error:"Trade is already closed."},409);
  const pnl=round2((exit-trade.entry)*trade.quantity-trade.charges-additional);
  const updated=await db.prepare("UPDATE paper_trades SET status='CLOSED',exit=?,pnl=?,charges=charges+?,closed_at=? WHERE id=? AND user_id=? AND status='OPEN'").bind(exit,pnl,additional,new Date().toISOString(),match[1],userId).run();
  if(!updated.meta?.changes)return json({error:"Trade was already closed or is unavailable."},409);
  return json({ok:true,pnl,risk:await riskSnapshot(db,date,userId),brokerExecution:false});
 }
 return json({error:"Paper-trading route not found."},404);
}
