import { api } from "@/lib/server/http";
import { overview } from "@/lib/server/players";
export const GET = api(async () => overview(), { auth: "admin" });
