import { api } from "@/lib/server/http";
import { showTournament } from "@/lib/server/players";
import { joinTournament, leaveTournament } from "@/lib/server/tournaments";
export const GET = api(async (c) => showTournament(c.params.id, c.user?.id), { auth: "none" });
export const POST = api(async (c) => { await joinTournament(c.user.id, c.params.id); return { ok: true }; });
export const DELETE = api(async (c) => { await leaveTournament(c.user.id, c.params.id); return { ok: true }; });
