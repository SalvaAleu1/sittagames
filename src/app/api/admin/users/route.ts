import { api } from "@/lib/server/http";
import { findUsers } from "@/lib/server/players";
export const GET = api(async (c) => ({ users: await findUsers((c.req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 16)) }), { auth: "admin" });
