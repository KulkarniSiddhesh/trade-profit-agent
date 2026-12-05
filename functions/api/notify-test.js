export async function onRequestPost({ request, env }) {
  try {
    const { to } = await request.json();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(to || ''))) return Response.json({ error: 'Valid recipient email required.' }, { status: 400 });
    if (!env.RESEND_API_KEY || !env.ALERT_FROM_EMAIL) return Response.json({ error: 'Email is not configured. Add RESEND_API_KEY and ALERT_FROM_EMAIL as Cloudflare Pages secrets.' }, { status: 503 });
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.ALERT_FROM_EMAIL, to: [to], subject: 'Trade Profit Agent — test notification', text: 'Your email channel works. This is a test only; no live signal is being sent.' })
    });
    const result = await response.json();
    if (!response.ok) return Response.json({ error: result.message || 'Email provider rejected request.' }, { status: 502 });
    return Response.json({ ok: true, id: result.id });
  } catch {
    return Response.json({ error: 'Invalid request or email provider unavailable.' }, { status: 400 });
  }
}
