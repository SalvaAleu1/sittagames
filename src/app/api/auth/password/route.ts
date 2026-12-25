import { z } from "zod";
import { api, password, withSession } from "@/lib/server/http";
import { changePassword } from "@/lib/server/auth";
const S = z.object({ current: z.string().max(200), password });
export const POST = api(async (c) => { const b = await c.body(S); const r = await changePassword(c.user, b.current, b.password, c.origin); return withSession({ recovery: r.recovery }, r.token); });
