import { z } from "zod";
import { api } from "@/lib/server/http";
import { adminStop, liveFootball } from "@/lib/server/football";
export const GET = api(async () => ({ games: await liveFootball() }), { auth: "admin" });
export const POST = api(async (c) => { const b = await c.body(z.object({ id: z.string().uuid(), reason: z.string().trim().min(3, "Give a reason.").max(200) })); await adminStop(c.user, b.id, b.reason); return { games: await liveFootball() }; }, { auth: "admin" });
