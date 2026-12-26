import { z } from "zod";
import { api } from "@/lib/server/http";
import { limit } from "@/lib/server/auth";
import { startCampaign } from "@/lib/server/football";
import { half, team } from "../schemas";
export const POST = api(async (c) => { const b = await c.body(z.object({ competition: z.string().max(20), team, half, twice: z.boolean(), level: z.union([z.literal(0), z.literal(1), z.literal(2)]) })); await limit(`campaign:${c.user.id}`, 20, 3600); return startCampaign(c.user, b); });
