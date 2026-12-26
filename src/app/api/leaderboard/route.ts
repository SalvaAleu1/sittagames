import { api } from "@/lib/server/http";
import { leaderboard } from "@/lib/server/players";
export const GET = api(async (c) => ({ players: await leaderboard(c.req.nextUrl.searchParams.get("board") === "rating" ? "rating" : "week", c.user?.id, c.req.nextUrl.searchParams.get("game") === "dominoes" ? "dominoes" : "ludo") }), { auth: "none" });
