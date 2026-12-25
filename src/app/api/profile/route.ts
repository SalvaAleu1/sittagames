import { api } from "@/lib/server/http";
import { profile } from "@/lib/server/players";
export const GET = api(async (c) => profile(c.user));
