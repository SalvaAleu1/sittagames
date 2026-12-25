import { api } from "@/lib/server/http";
import { one } from "@/lib/server/db";
export const GET = api(async () => { await one("SELECT 1 FROM users LIMIT 1"); return { ok: true }; }, { auth: "none" });
