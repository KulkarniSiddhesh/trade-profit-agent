import { getDemoMarket } from "./demo-market.js";
import { handlePaperRequest } from "./paper-engine.js";
import { enrichOptionAnalytics } from "./option-analytics.js";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({
        status: "ok",
        mode: "SIMULATION",
        liveMarketData: false,
        orderExecution: false,
        paperDatabaseConfigured: Boolean(env.DB),
        accessProtectionRequired: env.REQUIRE_ACCESS === "true",
        emailConfigured: Boolean(env.RESEND_API_KEY && env.ALERT_FROM_EMAIL && env.ALERT_TO_EMAIL)
      });
    }

    if (url.pathname === "/api/demo/market" && request.method === "GET") {
      const market = getDemoMarket();
      market.indexes = market.indexes.map(index => enrichOptionAnalytics(index));
      return json(market);
    }

    if (url.pathname.startsWith("/api/paper/")) {
      try { return await handlePaperRequest(request, env, url); }
      catch (error) {
        return json({ error: "Paper-trading service failed safely. Check D1 binding and migration status." }, 500);
      }
    }

    if (url.pathname === "/api/notify-test") {
      if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
      try {
        const body = await request.json();
        const recipient = String(body.to || "").trim().toLowerCase();
        const allowedRecipient = String(env.ALERT_TO_EMAIL || "").trim().toLowerCase();
        if (!recipient || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(recipient)) return json({ error: "Enter a valid recipient email." }, 400);
        if (!env.RESEND_API_KEY || !env.ALERT_FROM_EMAIL || !allowedRecipient) return json({ error: "Email is not configured. Add RESEND_API_KEY, ALERT_FROM_EMAIL and ALERT_TO_EMAIL as Worker secrets/variables." }, 503);
        if (recipient !== allowedRecipient) return json({ error: "For safety, test emails can only be sent to the configured ALERT_TO_EMAIL address." }, 403);
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
          body: JSON.stringify({
            from: env.ALERT_FROM_EMAIL, to: [allowedRecipient],
            subject: "Trade Profit Agent — test notification",
            text: "Your Trade Profit Agent email channel works. This is a test only; no live signal or broker order was generated."
          })
        });
        const result = await response.json();
        if (!response.ok) return json({ error: result.message || "Email provider rejected the request." }, 502);
        return json({ ok: true, id: result.id });
      } catch {
        return json({ error: "Invalid request or email provider unavailable." }, 400);
      }
    }

    if (url.pathname.startsWith("/api/")) return json({ error: "API route not found." }, 404);
    return env.ASSETS.fetch(request);
  }
};
