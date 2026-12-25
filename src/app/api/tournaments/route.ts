import { api } from "@/lib/server/http";
import { listTournaments } from "@/lib/server/players";
export const GET = api(async (c) => ({ tournaments: await listTournaments(c.user?.id) }), { auth: "none" });
