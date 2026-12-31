import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from "node:crypto";
function key() {
 const raw = process.env.PII_ENCRYPTION_KEY || "";
 if (!/^[a-f0-9]{64}$/i.test(raw)) throw new Error("PII_ENCRYPTION_KEY must be 32-byte hex");
 return Buffer.from(raw, "hex");
}
export function encryptJson(value) {
 const iv = randomBytes(12);
 const cipher = createCipheriv("aes-256-gcm", key(), iv);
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
export function requireAdmin(req, res) {
 const expected = process.env.EQAR_ADMIN_TOKEN || "";
 const supplied = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
 if (expected.length < 32 || supplied.length !== expected.length) { res.status(401).json({error:"غير مصرح. يرجى تسجيل دخول المسؤول."}); return false; }
 if (!timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))) { res.status(401).json({error:"غير مصرح. يرجى تسجيل دخول المسؤول."}); return false; }
 return true;
}
export function cleanText(value, max=300) { return typeof value === "string" ? value.trim().replace(/\u0000/g, "").slice(0,max) : ""; }