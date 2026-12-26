import { getDemoMarket } from "./demo-market.js";
import { handlePaperRequest } from "./paper-engine.js";
import { enrichOptionAnalytics } from "./option-analytics.js";
import { handleAuthRequest, requireUser } from "./auth.js";
import { checkUpstox, getUpstoxOptionChain } from "./upstox.js";

function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});}
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname.startsWith("/api/auth/")){
   try{return await handleAuthRequest(request,env,url);}catch{return json({error:"Authentication service unavailable."},503);}
  }
  if(url.pathname==="/api/upstox/status"&&request.method==="GET"){
   const user=await requireUser(request,env);if(!user)return json({error:"Sign in is required."},401);
   return json(await checkUpstox(env));
  }
  if(url.pathname==="/api/upstox/chain"&&request.method==="GET"){
   const user=await requireUser(request,env);if(!user)return json({error:"Sign in is required."},401);
   const result=await getUpstoxOptionChain(env,url.searchParams.get("symbol"));
   if(result.status && result.status!==200 && result.status!=="LIVE"){const status=result.status;delete result.status;return json(result,status);}
   return json(result);
  }
  if(url.pathname==="/api/health"&&request.method==="GET"){
   return json({status:"ok",mode:"SIMULATION",liveMarketData:false,orderExecution:false,paperDatabaseConfigured:Boolean(env.DB),googleLoginConfigured:Boolean(env.GOOGLE_CLIENT_ID),googleClientId:env.GOOGLE_CLIENT_ID||null,emailConfigured:Boolean(env.RESEND_API_KEY&&env.ALERT_FROM_EMAIL&&env.ALERT_TO_EMAIL)});
  }
  if(url.pathname==="/api/demo/market"&&request.method==="GET"){
   const market=getDemoMarket();market.indexes=market.indexes.map(index=>enrichOptionAnalytics(index));return json(market);
  }
  if(url.pathname.startsWith("/api/paper/")){
   try{const user=await requireUser(request,env);if(!user)return json({error:"Sign in is required."},401);return await handlePaperRequest(request,env,url,user.id);}
   catch{return json({error:"Paper-trading service failed safely. Check D1 binding and migration status."},500);}
  }
  if(url.pathname==="/api/notify-test"){
   const user=await requireUser(request,env);if(!user)return json({error:"Sign in is required."},401);
   if(request.method!=="POST")return json({error:"Method not allowed."},405);
   try{
    const body=await request.json(),recipient=String(body.to||"").trim().toLowerCase(),allowed=String(env.ALERT_TO_EMAIL||"").trim().toLowerCase();
    if(!recipient || recipient.includes(" ") || recipient.indexOf("@")<=0 || recipient.lastIndexOf(".")<recipient.indexOf("@")+2)return json({error:"Enter a valid recipient email."},400);
    if(!env.RESEND_API_KEY||!env.ALERT_FROM_EMAIL||!allowed)return json({error:"Email is not configured."},503);
    if(recipient!==allowed)return json({error:"Test emails can only be sent to the configured recipient."},403);
    const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{authorization:"Bearer "+env.RESEND_API_KEY,"content-type":"application/json"},body:JSON.stringify({from:env.ALERT_FROM_EMAIL,to:[allowed],subject:"Trade Profit Agent — test notification",text:"Email channel works. No live signal or broker order was generated."})});
    const result=await response.json();if(!response.ok)return json({error:result.message||"Email provider rejected the request."},502);return json({ok:true,id:result.id});
   }catch{return json({error:"Invalid request or email provider unavailable."},400);}
  }
  if(url.pathname.startsWith("/api/"))return json({error:"API route not found."},404);
  return env.ASSETS.fetch(request);
 }
};
