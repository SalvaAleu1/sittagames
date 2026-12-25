import { api } from "@/lib/server/http";
import { claimDaily } from "@/lib/server/players";
export const POST = api(async (c) => { await claimDaily(c.user); return { ok: true }; });
