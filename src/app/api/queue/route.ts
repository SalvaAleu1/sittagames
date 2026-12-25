import { z } from "zod";
import { api, mode } from "@/lib/server/http";
import { leaveQueue, search } from "@/lib/server/queue";
import { STAKES } from "@/lib/rules";
const S = z.object({ mode, stake: z.number().refine((n) => (STAKES as readonly number[]).includes(n), "Choose a table.") });
export const POST = api(async (c) => { const b = await c.body(S); return search(c.user, b.mode, b.stake); });
export const DELETE = api(async (c) => { await leaveQueue(c.user.id); return { ok: true }; });
