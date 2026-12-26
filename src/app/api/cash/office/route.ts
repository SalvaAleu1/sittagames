import { z } from "zod";
import { api } from "@/lib/server/http";
import { addAgent, changeAgent, changeSettings, closeMove, collectFromSuspended, dashboard, goLive, officeEntry, reverseDeposit, seenCount, sendFloat } from "@/lib/server/cash";
const amount = z.number("Enter an amount.").int("Use whole pounds.").min(1, "Enter an amount.").max(1000000000), reason = z.string().trim().min(3, "Give a reason.").max(200), id = z.string().uuid(), password = z.string().min(1, "Enter your password.").max(200);
const text = (what: string, max = 60) => z.string().trim().min(2, `Enter the ${what}.`).max(max);
const S = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add-agent"), username: text("agent's username"), name: text("agent's full name", 80), counter: text("counter name"), town: text("town"), address: text("address", 120), phone: text("phone number", 20), limit: amount }),
  z.object({ action: z.literal("agent"), id, change: z.enum(["suspend", "restore", "remove", "limit"]), reason: z.string().trim().max(200).optional(), limit: amount.optional() }),
  z.object({ action: z.literal("float"), id, amount, note: z.string().trim().max(200).optional() }),
  z.object({ action: z.literal("collect"), id, amount, reason }),
  z.object({ action: z.literal("move"), id, answer: z.enum(["confirmed", "refused", "cancelled"]) }),
  z.object({ action: z.literal("reverse"), receipt: text("receipt number"), reason, }),
  z.object({ action: z.literal("entry"), kind: z.enum(["capital-in", "capital-out", "tax", "commission", "expense", "profit"]), amount, note: reason, password }),
  z.object({ action: z.literal("count-seen"), id: z.number().int(), reason }),
  z.object({ action: z.literal("settings"), open: z.boolean().optional(), min_deposit: amount.optional(), max_deposit: amount.optional(), min_withdraw: amount.optional(), min_stake: amount.optional(), max_stake: amount.optional(), tax_percent: z.number().int().min(0).max(100).optional(), football: z.boolean().optional(), hosting_paid: z.boolean().optional(), support_phone: z.string().trim().max(30).regex(/^[+0-9 ]*$/, "Phone numbers are digits, spaces and +.").optional(), support_whatsapp: z.string().trim().max(30).regex(/^[+0-9 ]*$/, "Phone numbers are digits, spaces and +.").optional(), support_email: z.union([z.literal(""), z.email("Enter a full email address.")]).optional() }),
  z.object({ action: z.literal("go-live"), licenceNo: text("licence number"), licenceBy: text("authority that issued it", 100), licenceUntil: z.iso.date("Enter the date the licence ends."), password, sure: z.literal("REAL MONEY", "Type REAL MONEY to confirm.") }),
]);
export const GET = api(async () => dashboard(), { auth: "admin" });
export const POST = api(async (c) => {
  const b = await c.body(S), me = c.user;
  switch (b.action) {
    case "add-agent": await addAgent(me, b); break;
    case "agent": await changeAgent(me, b.id, { action: b.change, reason: b.reason, limit: b.limit }); break;
    case "float": await sendFloat(me, b.id, b.amount, b.note); break;
    case "collect": await collectFromSuspended(me, b.id, b.amount, b.reason); break;
    case "move": await closeMove(me, b.id, b.answer); break;
    case "reverse": await reverseDeposit(me, b.receipt, b.reason); break;
    case "entry": await officeEntry(me, b); break;
    case "count-seen": await seenCount(me, b.id, b.reason); break;
    case "settings": { const { action: _, ...rest } = b; await changeSettings(me, rest); break; }
    case "go-live": await goLive(me, b); break;
  }
  return dashboard();
}, { auth: "admin" });
