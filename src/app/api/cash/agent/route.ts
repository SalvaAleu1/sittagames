import { z } from "zod";
import { api } from "@/lib/server/http";
import { agentView, closeMove, countCash, handOver, lookUp, settle } from "@/lib/server/cash";
import { ID_TYPES } from "@/lib/rules";
const amount = z.number("Enter an amount.").int("Use whole pounds.").min(1, "Enter an amount.").max(1000000000), note = z.string().trim().max(200).optional(), code = z.string().trim().min(1, "Enter the code.").max(20);
const S = z.discriminatedUnion("action", [
  z.object({ action: z.literal("look"), code }),
  z.object({ action: z.literal("settle"), type: z.enum(["deposit", "withdrawal"]), code, idType: z.enum(ID_TYPES).optional(), idLast4: z.string().trim().max(4).optional() }),
  z.object({ action: z.literal("handover"), amount, note }),
  z.object({ action: z.literal("count"), counted: z.number("Enter the cash you counted.").int().min(0).max(1000000000), note }),
  z.object({ action: z.literal("move"), id: z.string().uuid(), answer: z.enum(["confirmed", "refused", "cancelled"]) }),
]);
export const GET = api(async (c) => agentView(c.user));
export const POST = api(async (c) => {
  const b = await c.body(S);
  if (b.action === "look") return lookUp(c.user, b.code);
  if (b.action === "settle") return settle(c.user, b);
  if (b.action === "count") return countCash(c.user, b.counted, b.note);
  if (b.action === "handover") await handOver(c.user, b.amount, b.note); else await closeMove(c.user, b.id, b.answer);
  return { ok: true };
});
