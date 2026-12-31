import { timingSafeEqual } from "node:crypto";
import { makeSession, setAdminCookie, clearAdminCookie, validSession } from "./_lib/security.js";
const attempts = new Map();
function sameOrigin(req) {
 const origin = req.headers.origin;
 if (!origin) return true;
 const host = req.headers["x-forwarded-host"] || req.headers.host;
 return typeof host === "string" && new URL(origin).host === host;
}
export default async function handler(req,res) {
 res.setHeader("Cache-Control","no-store");
 if (req.method === "GET") return res.status(200).json({authenticated:validSession(req)});
 if (req.method === "DELETE") { clearAdminCookie(res); return res.status(200).json({ok:true}); }
 if (req.method !== "POST") { res.setHeader("Allow","GET, POST, DELETE"); return res.status(405).json({error:"الطريقة غير مدعومة."}); }
 if (!sameOrigin(req)) return res.status(403).json({error:"طلب غير مسموح."});
 const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
 const now = Date.now(), prior = attempts.get(ip) || {count:0,until:now+10*60*1000};
 if (prior.until < now) { prior.count=0; prior.until=now+10*60*1000; }
 if (prior.count >= 8) return res.status(429).json({error:"محاولات كثيرة. حاول بعد 10 دقائق."});
 const expected = process.env.EQAR_ADMIN_PASSWORD || "", supplied = String(req.body?.password || "");
 if (expected.length < 12 || supplied.length !== expected.length || !timingSafeEqual(Buffer.from(expected),Buffer.from(supplied))) {
  prior.count++; attempts.set(ip,prior); return res.status(401).json({error:"كلمة المرور غير صحيحة."});
 }
 attempts.delete(ip); setAdminCookie(res,makeSession()); return res.status(200).json({ok:true});
}
