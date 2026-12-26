import { z } from "zod";
import { api } from "@/lib/server/http";
import { limit } from "@/lib/server/auth";
import { cancelCode, openWallet, requestDeposit, requestWithdrawal, setDayLimit, takeBreak, walletView } from "@/lib/server/cash";
const amount = z.number("Enter an amount.").int("Use whole pounds.").min(1, "Enter an amount.").max(1000000000);
const S = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open"), name: z.string().trim().min(5, "Enter your full name as it is on your ID.").max(80), phone: z.string().trim().transform((p) => p.replace(/[\s()-]/g, "").replace(/^0(?=9\d{8}$)/, "+211").replace(/^211/, "+211")).pipe(z.string().regex(/^\+\d{9,15}$/, "Enter a full phone number, for example 0912 345 678.")), adult: z.literal(true, "Cash games are for people aged 18 or over.") }),
  z.object({ action: z.literal("deposit"), amount }),
  z.object({ action: z.literal("withdraw"), amount, password: z.string().min(1, "Enter your password.").max(200) }),
  z.object({ action: z.literal("cancel"), id: z.string().uuid() }),
  z.object({ action: z.literal("limit"), max: amount.nullable() }),
  z.object({ action: z.literal("break"), days: z.union([z.literal(1), z.literal(7), z.literal(30), z.literal(180)]) }),
]);
export const GET = api(async (c) => walletView(c.user));
export const POST = api(async (c) => {
  const b = await c.body(S);
  await limit(`cash:${c.user.id}`, 60, 3600);
  if (b.action === "open") await openWallet(c.user, b.name, b.phone);
  else if (b.action === "deposit") await requestDeposit(c.user, b.amount);
  else if (b.action === "withdraw") await requestWithdrawal(c.user, b.amount, b.password);
  else if (b.action === "cancel") await cancelCode(c.user, b.id);
  else if (b.action === "limit") await setDayLimit(c.user, b.max);
  else await takeBreak(c.user, b.days);
  return walletView(c.user);
});
