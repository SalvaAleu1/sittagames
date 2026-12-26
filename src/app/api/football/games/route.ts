import { z } from "zod";
import { api } from "@/lib/server/http";
import { limit } from "@/lib/server/auth";
import { createGame } from "@/lib/server/football";
import { currency, form, half, line, stake, team } from "../schemas";
const S = z.object({ team, form, line, half, knockout: z.boolean(), private: z.boolean(), stake, currency });
export const POST = api(async (c) => { const b = await c.body(S); await limit(`football:${c.user.id}`, 40, 3600); return createGame(c.user, b); });
