import { z } from "zod";
import { api, mode } from "@/lib/server/http";
import { limit } from "@/lib/server/auth";
import { createRoom, listRooms, myRooms } from "@/lib/server/rooms";
import { STAKE_MAX, STAKE_MIN } from "@/lib/rules";
const S = z.object({
  mode, seats: z.number().int().min(2, "Choose 2, 3 or 4 players.").max(4, "Choose 2, 3 or 4 players."), min: z.number().int().min(2).max(4),
  stake: z.number("Enter a stake.").int("Use a whole number of points.").refine((n) => n === 0 || (n >= STAKE_MIN && n <= STAKE_MAX), `Stake 0 for a friendly game, or ${STAKE_MIN} to ${STAKE_MAX.toLocaleString("en-GB")} points.`),
  startsAt: z.iso.datetime("Choose a start time.").optional(), private: z.boolean(),
});
const int = (v: string | null) => (v && /^\d{1,7}$/.test(v) ? Number(v) : undefined);
export const GET = api(async (c) => {
  const q = c.req.nextUrl.searchParams, after = q.get("after") ?? undefined;
  const [list, mine] = await Promise.all([listRooms({ seats: int(q.get("seats")), max: int(q.get("max")), after }, c.user?.id), c.user && !after ? myRooms(c.user.id) : []]);
  return { ...list, mine };
}, { auth: "none" });
export const POST = api(async (c) => { const b = await c.body(S); await limit(`room:${c.user.id}`, 30, 3600); return createRoom(c.user, b); });
