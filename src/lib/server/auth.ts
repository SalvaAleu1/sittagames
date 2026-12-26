import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { AppError, dbUrl, one, rows, tx, type Db } from "./db";
import { ISSUE, post, userAccount } from "./ledger";
import { WELCOME_POINTS } from "../rules";

export const SESSION_DAYS = 60;
export interface User { id: string; username: string; role: "player" | "admin"; status: string; rating: number; ranked_games: number; device_id: string; ip_hash: string; }
export interface Origin { ip: string; device: string; }

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const hashIp = (ip: string) => createHmac("sha256", process.env.APP_SECRET || dbUrl()).update(ip).digest("hex").slice(0, 24);

const derive = (pw: string, salt: Buffer) => new Promise<Buffer>((ok, no) =>
  scrypt(pw.normalize("NFKC"), salt, 32, { N: 16384, r: 8, p: 2 }, (e, k) => (e ? no(e) : ok(k))));
export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(pw, salt)).toString("hex")}`;
}
export async function checkPassword(pw: string, stored: string) {
  const [salt, key] = stored.split(":");
  return timingSafeEqual(await derive(pw, Buffer.from(salt, "hex")), Buffer.from(key, "hex"));
}
const DUMMY = hashPassword(randomBytes(12).toString("hex"));

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const randomCode = (n: number) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
const newRecovery = () => `${randomCode(4)}-${randomCode(4)}-${randomCode(4)}`;
const cleanRecovery = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Counts a hit and throws once `max` is passed inside the window. */
export async function limit(key: string, max: number, seconds: number) {
  const bucket = Math.floor(Date.now() / 1000 / seconds);
  const r = await one("INSERT INTO rate_limits (key, bucket) VALUES ($1,$2) ON CONFLICT (key,bucket) DO UPDATE SET hits = rate_limits.hits + 1 RETURNING hits",
    [`${key}:${seconds}`, bucket]);
  if (r.hits > max) throw new AppError(429, "Too many attempts. Wait a few minutes and try again.");
}

async function openSession(db: Db, userId: string, o: Origin) {
  const token = randomBytes(32).toString("base64url");
  await db.query(`INSERT INTO sessions (token_hash,user_id,device_id,ip_hash,expires_at) VALUES ($1,$2,$3,$4, now() + interval '${SESSION_DAYS} days')`,
    [sha(token), userId, o.device, hashIp(o.ip)]);
  await db.query(`INSERT INTO user_devices (user_id,device_id,ip_hash) VALUES ($1,$2,$3)
    ON CONFLICT (user_id,device_id) DO UPDATE SET ip_hash=excluded.ip_hash, last_seen_at=now()`, [userId, o.device, hashIp(o.ip)]);
  return token;
}

export async function signUp(username: string, password: string, o: Origin) {
  await limit(`signup:${hashIp(o.ip)}`, 20, 3600);
  const recovery = newRecovery();
  const [ph, rh] = await Promise.all([hashPassword(password), hashPassword(cleanRecovery(recovery))]);
  try {
    const token = await tx(async (db) => {
      const u = await one("INSERT INTO users (username,password_hash,recovery_hash) VALUES ($1,$2,$3) RETURNING id", [username, ph, rh], db);
      await db.query("INSERT INTO accounts (id,user_id) VALUES ($1,$2)", [userAccount(u.id), u.id]);
      await post(db, { kind: "welcome", ref: `welcome:${u.id}`, memo: "Welcome coins", legs: [[ISSUE, -WELCOME_POINTS], [userAccount(u.id), WELCOME_POINTS]] });
      return openSession(db, u.id, o);
    });
    return { token, recovery };
  } catch (e: any) {
    if (e?.constraint === "users_username_key") throw new AppError(409, "That username is taken. Try another one.");
    throw e;
  }
}

export async function logIn(username: string, password: string, o: Origin, code?: string) {
  await limit(`login:${hashIp(o.ip)}:${username.toLowerCase()}`, 10, 900);
  await limit(`login-user:${username.toLowerCase()}`, 40, 900);
  const u = await one("SELECT * FROM users WHERE lower(username)=lower($1)", [username]);
  const ok = await checkPassword(password, u?.password_hash ?? (await DUMMY));
  if (!u || !ok) throw new AppError(401, "Username or password is wrong.");
  if (u.status !== "active") throw new AppError(403, `This account is suspended${u.status_reason ? `: ${u.status_reason}` : "."}`);
  await (await import("./totp")).secondStep(u, code);
  return tx((db) => openSession(db, u.id, o));
}

export async function recover(username: string, code: string, password: string, o: Origin, step?: string) {
  await limit(`recover:${hashIp(o.ip)}`, 10, 3600);
  await limit(`recover-user:${username.toLowerCase()}`, 10, 3600);
  const u = await one("SELECT * FROM users WHERE lower(username)=lower($1)", [username]);
  const ok = await checkPassword(cleanRecovery(code), u?.recovery_hash ?? (await DUMMY));
  if (!u || !ok) throw new AppError(401, "Username or recovery code is wrong.");
  if (u.status !== "active") throw new AppError(403, "This account is suspended.");
  await (await import("./totp")).secondStep(u, step);
  const recovery = await setPassword(u.id, password);
  return { token: await tx((db) => openSession(db, u.id, o)), recovery };
}

/** Sets a new password, replaces the recovery code and signs out every device. */
export async function setPassword(userId: string, password: string) {
  const recovery = newRecovery();
  const [ph, rh] = await Promise.all([hashPassword(password), hashPassword(cleanRecovery(recovery))]);
  await tx(async (db) => {
    await db.query("UPDATE users SET password_hash=$2, recovery_hash=$3 WHERE id=$1", [userId, ph, rh]);
    await db.query("DELETE FROM sessions WHERE user_id=$1", [userId]);
  });
  return recovery;
}
export async function changePassword(user: User, current: string, next: string, o: Origin) {
  await limit(`change:${user.id}`, 10, 900);
  const u = await one("SELECT password_hash FROM users WHERE id=$1", [user.id]);
  if (!(await checkPassword(current, u.password_hash))) throw new AppError(401, "Your current password is wrong.");
  const recovery = await setPassword(user.id, next);
  return { token: await tx((db) => openSession(db, user.id, o)), recovery };
}
/** Admin reset: a new recovery code the player can use on the "Forgot password" screen. */
export async function resetRecovery(userId: string) {
  const recovery = newRecovery();
  await rows("UPDATE users SET recovery_hash=$2 WHERE id=$1", [userId, await hashPassword(cleanRecovery(recovery))]);
  return recovery;
}

export async function userFromToken(token: string | undefined): Promise<User | null> {
  if (!token) return null;
  const u = await one(`SELECT u.id,u.username,u.role,u.status,u.rating,u.ranked_games,u.last_seen_at,s.device_id,s.ip_hash
    FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at > now()`, [sha(token)]);
  if (!u || u.status !== "active") return null;
  if (Date.now() - new Date(u.last_seen_at).getTime() > 60000) await rows("UPDATE users SET last_seen_at=now() WHERE id=$1", [u.id]);
  return u;
}
export const logOut = (token: string) => rows("DELETE FROM sessions WHERE token_hash=$1", [sha(token)]);
