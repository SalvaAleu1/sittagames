import { api, withSession } from "@/lib/server/http";
import { logOut } from "@/lib/server/auth";
export const POST = api(async (c) => { if (c.token) await logOut(c.token); return withSession({ ok: true }, null); }, { auth: "none" });
