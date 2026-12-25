import { z } from "zod";
import { api } from "@/lib/server/http";
import { listFlags, reviewFlag } from "@/lib/server/players";
const st = z.enum(["open", "confirmed", "dismissed"]).catch("open");
export const GET = api(async (c) => ({ flags: await listFlags(st.parse(c.req.nextUrl.searchParams.get("status"))) }), { auth: "admin" });
export const POST = api(async (c) => { const b = await c.body(z.object({ id: z.number().int(), status: z.enum(["dismissed", "confirmed"]) })); await reviewFlag(c.user, String(b.id), b.status); return { ok: true }; }, { auth: "admin" });
