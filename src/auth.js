const COOKIE = "__Host-tpa_session";
const json = (data, status=200, headers={}) => new Response(JSON.stringify(data), {status, headers:{ "content-type":"application/json; charset=utf-8", "cache-control":"no-store", ...headers }});
const cookieValue = (request) => (request.headers.get("Cookie") || "").split(";").map(x=>x.trim()).find(x=>x.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);
const hash = async value => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))).map(x=>x.toString(16).padStart(2,"0")).join("");
const cookie = (value, maxAge) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function verifyGoogleCredential(credential, clientId) {
  if (!credential || credential.length > 10000 || !clientId) throw new Error("Google sign-in is not configured.");
  let response; try { response = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token="+encodeURIComponent(credential)); } catch { throw new Error("Google sign-in verification service is temporarily unavailable."); }
  if (!response.ok) throw new Error("Google sign-in token was rejected.");
  const claims = await response.json();
  const now = Math.floor(Date.now()/1000);
  if (claims.aud !== clientId || claims.iss !== "https://accounts.google.com" && claims.iss !== "accounts.google.com" ||
      !claims.sub || !claims.email || !(claims.email_verified === "true" || claims.email_verified === true) || Number(claims.iat) > now + 60 || Number(claims.exp) <= now) {
    throw new Error("Google identity could not be verified.");
  }
  return claims;
}
export async function handleAuthRequest(request, env, url) {
  if (request.method === "POST" && request.headers.get("Origin") !== url.origin) return json({error:"Invalid request origin."},403);
  if (!env.DB) return json({error:"Database is not configured."},503);
  if (request.method==="POST" && url.pathname==="/api/auth/google") {
    const nowIso=new Date().toISOString(), windowStart=new Date(Date.now()-15*60*1000).toISOString();
    const ip=request.headers.get("CF-Connecting-IP")||"unknown";
    const subjectHash=await hash(ip+"|"+(env.GOOGLE_CLIENT_ID||""));
    await env.DB.prepare(`INSERT INTO auth_rate_limits(subject_hash,window_started_at,attempts) VALUES (?,?,1)
      ON CONFLICT(subject_hash) DO UPDATE SET
      attempts=CASE WHEN auth_rate_limits.window_started_at<=? THEN 1 ELSE auth_rate_limits.attempts+1 END,
      window_started_at=CASE WHEN auth_rate_limits.window_started_at<=? THEN excluded.window_started_at ELSE auth_rate_limits.window_started_at END`)
      .bind(subjectHash,nowIso,windowStart,windowStart).run();
    const rate=await env.DB.prepare("SELECT attempts FROM auth_rate_limits WHERE subject_hash=?").bind(subjectHash).first();
    if(Number(rate?.attempts||0)>10) return json({error:"Too many sign-in attempts. Try again in 15 minutes."},429,{"retry-after":"900"});
    await env.DB.prepare("DELETE FROM app_sessions WHERE expires_at<=?").bind(nowIso).run();
    const staleRateLimitCutoff=new Date(Date.now()-24*60*60*1000).toISOString();
    await env.DB.prepare("DELETE FROM auth_rate_limits WHERE window_started_at<=?").bind(staleRateLimitCutoff).run();
    let body; try { body=await request.json(); } catch { return json({error:"Invalid request."},400); }
    try {
      const claims=await verifyGoogleCredential(String(body.credential||""),env.GOOGLE_CLIENT_ID);
      const now=new Date().toISOString(), userId=crypto.randomUUID();
      await env.DB.prepare(`INSERT INTO app_users (id,google_sub,email,display_name,picture_url,created_at,last_login_at)
        VALUES (?,?,?,?,?,?,?) ON CONFLICT(google_sub) DO UPDATE SET email=excluded.email,display_name=excluded.display_name,picture_url=excluded.picture_url,last_login_at=excluded.last_login_at`)
        .bind(userId,claims.sub,claims.email,claims.name||null,claims.picture||null,now,now).run();
      const user=await env.DB.prepare("SELECT id,email,display_name,picture_url FROM app_users WHERE google_sub=?").bind(claims.sub).first();
      const token=Array.from(crypto.getRandomValues(new Uint8Array(32))).map(x=>x.toString(16).padStart(2,"0")).join("");
      const expires=new Date(Date.now()+7*24*60*60*1000).toISOString();
      await env.DB.prepare("INSERT INTO app_sessions (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)").bind(await hash(token),user.id,expires,now).run();
      return json({ok:true,user},200,{"set-cookie":cookie(token,7*24*60*60)});
    } catch(error) { const unavailable=String(error.message||"").includes("temporarily unavailable"); return json({error:error.message||"Google sign-in failed."},unavailable?503:401); }
  }
  if (request.method==="GET" && url.pathname==="/api/auth/me") {
    const token=cookieValue(request); if(!token) return json({authenticated:false},401);
    const session=await env.DB.prepare("SELECT u.id,u.email,u.display_name,u.picture_url,s.expires_at FROM app_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=?").bind(await hash(token)).first();
    if(!session || session.expires_at<=new Date().toISOString()) return json({authenticated:false},401,{"set-cookie":clearCookie()});
    return json({authenticated:true,user:{id:session.id,email:session.email,name:session.display_name,picture:session.picture_url}});
  }
  if (request.method==="POST" && url.pathname==="/api/auth/logout") {
    const token=cookieValue(request); if(token) await env.DB.prepare("DELETE FROM app_sessions WHERE token_hash=?").bind(await hash(token)).run();
    return json({ok:true},200,{"set-cookie":clearCookie()});
  }
  return json({error:"Authentication route not found."},404);
}
export async function requireUser(request, env) {
  if (["POST","PUT","PATCH","DELETE"].includes(request.method) && request.headers.get("Origin") !== new URL(request.url).origin) return null;
  const token=cookieValue(request); if(!token || !env.DB) return null;
  const session=await env.DB.prepare("SELECT u.id,u.email,u.display_name FROM app_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(await hash(token),new Date().toISOString()).first();
  return session || null;
}
