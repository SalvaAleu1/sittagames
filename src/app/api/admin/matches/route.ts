import { z } from "zod";
import { api } from "@/lib/server/http";
import { listMatches, log } from "@/lib/server/players";
import { adminAward, adminCancel } from "@/lib/server/matches";
const st = z.enum(["active", "finished", "cancelled", "waiting"]).catch("active");
export const GET = api(async (c) => ({ matches: await listMatches(st.parse(c.req.nextUrl.searchParams.get("status"))) }), { auth: "admin" });
export const POST = api(async (c) => {
  const b = await c.body(z.object({ id: z.string().uuid(), action: z.enum(["cancel", "award"]), seat: z.union([z.literal(0), z.literal(1)]).optional(), reason: z.string().trim().min(3, "Give a reason.").max(200) }));
  if (b.action === "award") await adminAward(b.id, b.seat ?? 0); else await adminCancel(b.id);
  await log(c.user, b.action === "award" ? `Awarded match to player ${(b.seat ?? 0) + 1}` : "Cancelled match", b.id, b.reason);
  return { ok: true };
}, { auth: "admin" });
