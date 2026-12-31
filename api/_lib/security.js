import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

let runtimeEnv = null;
export function setSecurityRuntime(env) {
  runtimeEnv = env || null;
}
export function getSecret(name) {
  const fromRuntime = runtimeEnv?.[name];
  if (typeof fromRuntime === "string") return fromRuntime;
  return typeof process !== "undefined" ? (process.env?.[name] || "") : "";
}

function key() {
  const raw = getSecret("PII_ENCRYPTION_KEY");
  if (!/^[a-f0-9]{64}$/i.test(raw)) throw new Error("PII_ENCRYPTION_KEY must be 32-byte hex");
  return Buffer.from(raw, "hex");
}
export function encryptJson(value) {
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map(x => x.toString("base64url")).join(".");
}
export function decryptJson(value) {
  const [iv, tag, data] = String(value).split(".");
  if (!iv || !tag || !data) throw new Error("Invalid encrypted payload");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8"));
}
const cookieName = "eqrar_admin";
function sessionSecret() {
  const secret = getSecret("EQAR_SESSION_SECRET");
  if (secret.length < 32) throw new Error("EQAR_SESSION_SECRET must be at least 32 characters");
  return secret;
}
export function makeSession() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 8 * 60 * 60 * 1000, nonce: randomBytes(16).toString("hex") })).toString("base64url");
  const signature = createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
  return payload + "." + signature;
}
export function validSession(req) {
  const cookie = String(req.headers.cookie || "").split(";").map(v => v.trim()).find(v => v.startsWith(cookieName + "="));
  if (!cookie) return false;
  const token = decodeURIComponent(cookie.slice(cookieName.length + 1));
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = createHmac("sha256", sessionSecret()).update(payload).digest();
  let actual;
  try { actual = Buffer.from(signature, "base64url"); } catch { return false; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  try { return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).exp > Date.now(); } catch { return false; }
}
export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  try { return typeof host === "string" && new URL(origin).host === host; }
  catch { return false; }
}
export function requireAdmin(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD" && !sameOrigin(req)) {
    res.status(403).json({error:"طلب غير مسموح."});
    return false;
  }
  if (validSession(req)) return true;
  res.status(401).json({error:"يلزم تسجيل دخول المسؤول."});
  return false;
}
export function setAdminCookie(res, token) {
  res.setHeader("Set-Cookie", cookieName + "=" + encodeURIComponent(token) + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800");
}
export function clearAdminCookie(res) {
  res.setHeader("Set-Cookie", cookieName + "=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0");
}
export function cleanText(value, max=300) {
  return typeof value === "string" ? value.trim().replace(/\\u0000/g, "").slice(0,max) : "";
}
