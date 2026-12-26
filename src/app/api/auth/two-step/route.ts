import { z } from "zod";
import { api } from "@/lib/server/http";
import { one } from "@/lib/server/db";
import { begin, confirm, turnOff } from "@/lib/server/totp";
import { confirmPassword } from "@/lib/server/cash";
export const GET = api(async (c) => ({ on: (await one("SELECT totp_on FROM users WHERE id=$1", [c.user.id])).totp_on }));
export const POST = api(async (c) => {
  const b = await c.body(z.discriminatedUnion("action", [z.object({ action: z.literal("begin"), password: z.string().min(1, "Enter your password.").max(200) }), z.object({ action: z.literal("confirm"), code: z.string().max(12) }), z.object({ action: z.literal("off"), code: z.string().max(12), password: z.string().min(1, "Enter your password.").max(200) })]));
  if (b.action === "begin") { await confirmPassword(c.user, b.password); return begin(c.user.id, c.user.username); }
  if (b.action === "confirm") await confirm(c.user.id, b.code); else { await confirmPassword(c.user, b.password); await turnOff(c.user.id, b.code); }
  return { ok: true };
});
