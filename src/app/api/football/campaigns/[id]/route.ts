import { z } from "zod";
import { api } from "@/lib/server/http";
import { campaign, quitCampaign, recordCampaign } from "@/lib/server/football";
import { score } from "../../schemas";
export const GET = api(async (c) => campaign(c.user, c.params.id));
export const POST = api(async (c) => { const b = await c.body(z.object({ round: z.number().int().min(0).max(60), score, pens: score.optional() })); await recordCampaign(c.user, c.params.id, b.round, b.score, b.pens); return campaign(c.user, c.params.id); });
export const DELETE = api(async (c) => { await quitCampaign(c.user, c.params.id); return { ok: true }; });
