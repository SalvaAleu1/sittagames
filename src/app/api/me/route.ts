import { api } from "@/lib/server/http";
import { me } from "@/lib/server/players";
export const GET = api(async (c) => (c.user ? me(c.user) : { user: null }), { auth: "none" });
