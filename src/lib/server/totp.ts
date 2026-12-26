/** Two-step login with an authenticator app (RFC 6238). The secret is stored encrypted. */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { AppError, one, rows } from "./db";
import { limit } from "./auth";
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const key = () => { const s = process.env.APP_SECRET; if (!s) throw new AppError(503, "Two-step login is not set up on this server."); return createHash("sha256").update(`totp:${s}`).digest(); };
const seal = (t: string) => { const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv), d = Buffer.concat([c.update(t, "utf8"), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString("base64"); };
const open = (t: string) => { const b = Buffer.from(t, "base64"), d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"); };
const decode = (s: string) => { let bits = "", out: number[] = []; for (const c of s) bits += ABC.indexOf(c).toString(2).padStart(5, "0"); for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
export function codeAt(secret: string, step: number) { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(step)); const h = createHmac("sha1", decode(secret)).update(m).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, "0"); }
const now = () => Math.floor(Date.now() / 30000);
/** Checks a code once. The same code cannot be used again. */
async function check(id: string, secret: string, code: string) {
  await limit(`totp:${id}`, 10, 900);
  const c = code.replace(/\D/g, "");
  for (const s of [now(), now() - 1, now() + 1]) if (c.length === 6 && timingSafeEqual(Buffer.from(codeAt(secret, s)), Buffer.from(c))) return !!(await one("UPDATE users SET totp_step=$2 WHERE id=$1 AND totp_step < $2 RETURNING id", [id, s]));
  return false;
}
/** Part of logging in: does nothing for accounts without two-step login. */
export async function secondStep(u: { id: string; totp_on: boolean; totp_secret: string | null }, code?: string) {
  if (!u.totp_on) return;
  if (!code) throw new AppError(401, "Enter the 6-digit code from your authenticator app.", "totp");
  if (!(await check(u.id, open(u.totp_secret!), code))) throw new AppError(401, "That code is wrong or already used. Wait for the next one.", "totp");
}
export async function begin(id: string, name: string) {
  const u = await one("SELECT totp_on FROM users WHERE id=$1", [id]); if (u.totp_on) throw new AppError(409, "Two-step login is already on.");
  const secret = Array.from(randomBytes(32), (b) => ABC[b & 31]).join("");
  await rows("UPDATE users SET totp_secret=$2 WHERE id=$1", [id, seal(secret)]);
  return { secret, uri: `otpauth://totp/Sitta:${encodeURIComponent(name)}?secret=${secret}&issuer=Sitta` };
}
export async function confirm(id: string, code: string) {
  const u = await one("SELECT totp_on,totp_secret FROM users WHERE id=$1", [id]);
  if (u.totp_on || !u.totp_secret) throw new AppError(409, "Start again.");
  if (!(await check(id, open(u.totp_secret), code))) throw new AppError(400, "That code is wrong. Check that your phone's time is automatic.");
  await rows("UPDATE users SET totp_on=true WHERE id=$1", [id]);
}
export async function turnOff(id: string, code: string) {
  const u = await one("SELECT id,totp_on,totp_secret FROM users WHERE id=$1", [id]); await secondStep(u, code || " ");
  await rows("UPDATE users SET totp_on=false, totp_secret=NULL WHERE id=$1", [id]);
}
