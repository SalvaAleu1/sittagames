import { z } from "zod";
import { api, password, username, withSession } from "@/lib/server/http";
import { logIn } from "@/lib/server/auth";
const S = z.object({ username: z.string().trim().min(1, "Enter your username.").max(40), password: z.string().min(1, "Enter your password.").max(200), step: z.string().max(12).optional() });
export const POST = api(async (c) => { const b = await c.body(S); return withSession({ ok: true }, await logIn(b.username, b.password, c.origin, b.step)); }, { auth: "none" });
