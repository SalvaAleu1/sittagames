import { api } from "@/lib/server/http";
import { resign } from "@/lib/server/matches";
export const POST = api(async (c) => { await resign(c.user.id, c.params.id); return { ok: true }; });
