import { z } from "zod";
import { api, password, username, withSession } from "@/lib/server/http";
import { recover } from "@/lib/server/auth";
const S = z.object({ username: z.string().trim().min(1, "Enter your username.").max(40), code: z.string().trim().min(12, "Enter the full recovery code.").max(30), password, step: z.string().max(12).optional() });
export const POST = api(async (c) => { const b = await c.body(S); const r = await recover(b.username, b.code, b.password, c.origin, b.step); return withSession({ recovery: r.recovery }, r.token); }, { auth: "none" });
