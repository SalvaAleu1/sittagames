import { z } from "zod";
import { api } from "@/lib/server/http";
import { createCup } from "@/lib/server/football";
import { currency, half, stake, team } from "../schemas";
export const POST = api(async (c) => createCup(c.user, await c.body(z.object({ competition: z.string().max(20), size: z.union([z.literal(4), z.literal(8)]), half, private: z.boolean(), team, stake, currency }))));
