import { api } from "@/lib/server/http";
import { footballLeaders } from "@/lib/server/football";
import { leaderboard } from "@/lib/server/players";
export const GET = api(async (c) => ({ players: c.req.nextUrl.searchParams.get("game") === "football" ? await footballLeaders(c.user?.id) : await leaderboard(c.req.nextUrl.searchParams.get("board") === "rating" ? "rating" : "week", c.user?.id, c.req.nextUrl.searchParams.get("game") === "dominoes" ? "dominoes" : "ludo") }), { auth: "none" });
