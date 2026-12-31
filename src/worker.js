import ordersHandler from "../api/orders.js";
import authHandler from "../api/auth.js";
import pricingHandler from "../api/pricing.js";
import paymentsHandler from "../api/payments.js";
import { setDatabaseRuntime } from "../api/_lib/db.js";
import { setSecurityRuntime } from "../api/_lib/security.js";

const routes = new Map([
  ["/api/orders", ordersHandler],
  ["/api/auth", authHandler],
  ["/api/pricing", pricingHandler],
  ["/api/payments", paymentsHandler]
]);

function responseAdapter() {
  const headers = new Headers();
  let statusCode = 200;
  let payload = null;
  return {
    headers,
    get statusCode() { return statusCode; },
    get payload() { return payload; },
    setHeader(name, value) { headers.set(name, String(value)); return this; },
    status(code) { statusCode = code; return this; },
    json(value) { payload = value; return this; }
  };
}

async function invokeApi(request, handler, env) {
  let body;
  if (!["GET", "HEAD"].includes(request.method)) {
    const raw = await request.text();
    if (raw) {
      try { body = JSON.parse(raw); }
      catch { return Response.json({ error: "صيغة البيانات غير صحيحة." }, { status: 400 }); }
    }
  }

  const headers = Object.fromEntries(request.headers.entries());
  headers.host = new URL(request.url).host;
  headers["x-forwarded-host"] = headers.host;
  headers["cf-connecting-ip"] = request.headers.get("cf-connecting-ip") || "";
  const req = { method: request.method, headers, body };
  const res = responseAdapter();

  try {
    await handler(req, res);
    const responseHeaders = new Headers(res.headers);
    if (!responseHeaders.has("Content-Type")) responseHeaders.set("Content-Type", "application/json; charset=utf-8");
    responseHeaders.set("Cache-Control", "no-store");
    return new Response(res.payload === null ? null : JSON.stringify(res.payload), {
      status: res.statusCode,
      headers: responseHeaders
    });
  } catch (error) {
    console.error("Eqrar Worker API failure:", error?.message || "unknown");
    return Response.json({ error: "حدث خطأ داخلي. حاول مرة أخرى." }, {
      status: 500,
      headers: { "Cache-Control": "no-store" }
    });
  }
}

export default {
  async fetch(request, env) {
    setDatabaseRuntime(env);
    setSecurityRuntime(env);
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({ service: "eqrar", status: "ok" }, {
        headers: { "Cache-Control": "no-store" }
      });
    }

    if (url.pathname === "/api/health") {
      try {
        await (await import("../api/_lib/db.js")).getPool().query("SELECT 1");
        return Response.json({ database: "connected" }, { headers: { "Cache-Control": "no-store" } });
      } catch {
        return Response.json({ database: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
    }

    const handler = routes.get(url.pathname);
    if (handler) return invokeApi(request, handler, env);

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Eqrar assets binding is not configured.", { status: 503 });
  }
};
