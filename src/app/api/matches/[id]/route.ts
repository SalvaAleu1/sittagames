import { api } from "@/lib/server/http";
import { viewMatch } from "@/lib/server/matches";
export const GET = api(async (c) => viewMatch(c.params.id, c.user, Math.max(0, Number(c.req.nextUrl.searchParams.get("since")) || 0)));
