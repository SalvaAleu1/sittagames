import { api } from "@/lib/server/http";
import { squad } from "@/lib/server/squads";
export const GET = api(async (c) => squad(c.params.team), { auth: "none" });
