import { z } from "zod";
import { api, mode } from "@/lib/server/http";
import { createFriendMatch } from "@/lib/server/matches";
export const POST = api(async (c) => { const b = await c.body(z.object({ mode })); const m = await createFriendMatch(c.user.id, b.mode); return { id: m.id }; });
