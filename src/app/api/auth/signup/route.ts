import { z } from "zod";
import { api, password, username, withSession } from "@/lib/server/http";
import { signUp } from "@/lib/server/auth";
const S = z.object({ username, password, adult: z.literal(true, "Confirm that you are 13 or older.") });
export const POST = api(async (c) => { const b = await c.body(S); const r = await signUp(b.username, b.password, c.origin); return withSession({ recovery: r.recovery }, r.token); }, { auth: "none" });
