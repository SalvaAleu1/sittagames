import { z } from "zod";
import { api } from "@/lib/server/http";
import { backup } from "@/lib/server/backup";
export const maxDuration = 60;
export const POST = api(async (c) => { const { password } = await c.body(z.object({ password: z.string().min(1, "Enter your password.").max(200) })), f = await backup(c.user, password); return new Response(new Uint8Array(f), { headers: { "Content-Type": "application/gzip", "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="sitta-backup-${new Date().toISOString().slice(0, 10)}.json.gz"` } }); }, { auth: "admin" });
