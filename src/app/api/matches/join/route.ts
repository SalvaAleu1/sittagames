import { z } from "zod";
import { api } from "@/lib/server/http";
import { limit } from "@/lib/server/auth";
import { joinFriendMatch } from "@/lib/server/matches";
const S = z.object({ code: z.string().trim().length(5, "Game codes have 5 characters.") });
export const POST = api(async (c) => { const b = await c.body(S); await limit(`join:${c.user.id}`, 20, 300); const m = await joinFriendMatch(c.user.id, b.code); return { id: m.id }; });
