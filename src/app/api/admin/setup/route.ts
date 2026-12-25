import { z } from "zod";
import { api, username } from "@/lib/server/http";
import { timingSafeEqual } from "node:crypto";
import { limit } from "@/lib/server/auth";
import { AppError, one, tx } from "@/lib/server/db";
import { log } from "@/lib/server/players";
export const GET = api(async (c) => ({ admin: c.user.role === "admin", open: !!process.env.ADMIN_SETUP_KEY && !(await one("SELECT 1 FROM users WHERE role='admin'")) }));
export const POST = api(async (c) => {
  const { key } = await c.body(z.object({ key: z.string().min(1, "Enter the setup key.").max(200) }));
  await limit(`setup:${c.origin.ip}`, 5, 3600);
  const want = Buffer.from(process.env.ADMIN_SETUP_KEY ?? ""), got = Buffer.from(key.trim());
  if (!want.length || want.length !== got.length || !timingSafeEqual(want, got)) throw new AppError(403, "That setup key is wrong.");
  await tx(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(726003)");
    if (await one("SELECT 1 FROM users WHERE role='admin'", [], db)) throw new AppError(409, "An admin account already exists.");
    await db.query("UPDATE users SET role='admin' WHERE id=$1", [c.user.id]);
  });
  await log(c.user, "Claimed first admin account", c.user.username);
  return { ok: true };
});
