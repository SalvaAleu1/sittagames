import { z } from "zod";
import { api } from "@/lib/server/http";
import { report } from "@/lib/server/cash";
const day = z.iso.date("Choose a date.");
export const POST = api(async (c) => report(c.user, await c.body(z.object({ from: day, to: day, agent: z.string().uuid().optional() }))));
