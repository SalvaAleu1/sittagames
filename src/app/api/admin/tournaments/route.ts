import { z } from "zod";
import { api, mode } from "@/lib/server/http";
import { AppError, one } from "@/lib/server/db";
import { log } from "@/lib/server/players";
import { cancelTournament } from "@/lib/server/tournaments";
const S = z.object({ name: z.string().trim().min(3, "Give the tournament a name.").max(40), mode, entry: z.number().int().min(0).max(100000), bonus: z.number().int().min(0).max(1000000),
  max: z.number().int().min(4, "Allow at least 4 players.").max(128, "128 players is the limit."), startsAt: z.iso.datetime("Choose a start time.") });
export const POST = api(async (c) => {
  const b = await c.body(S);
  if (new Date(b.startsAt).getTime() < Date.now()) throw new AppError(400, "Choose a start time in the future.");
  const t = await one("INSERT INTO tournaments (name,mode,entry,bonus,max_players,starts_at,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id", [b.name, b.mode, b.entry, b.bonus, b.max, b.startsAt, c.user.id]);
  await log(c.user, "Created tournament", b.name);
  return { id: t.id };
}, { auth: "admin" });
export const DELETE = api(async (c) => { const { id } = await c.body(z.object({ id: z.string().uuid() })); await cancelTournament(id); await log(c.user, "Called off tournament", id); return { ok: true }; }, { auth: "admin" });
