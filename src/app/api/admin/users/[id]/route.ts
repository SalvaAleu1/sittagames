import { z } from "zod";
import { api } from "@/lib/server/http";
import { manageUser } from "@/lib/server/players";
const S = z.object({ action: z.enum(["suspend", "restore", "points", "recovery", "two-step"]), reason: z.string().trim().max(200).optional(), amount: z.number().int("Use a whole number.").min(-1000000).max(1000000).optional(), key: z.string().uuid().optional() });
export const POST = api(async (c) => manageUser(c.user, c.params.id, await c.body(S)), { auth: "admin" });
