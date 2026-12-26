import { upgradeWebSocket } from "@vercel/functions";
import { NextResponse, type NextRequest } from "next/server";
import { userFromToken } from "@/lib/server/auth";
import { one } from "@/lib/server/db";
import { hub } from "@/lib/server/relay";
export const maxDuration = 300;
export const dynamic = "force-dynamic";
/** The live line between two phones. A game's own players only, except for the connection test, which closes itself. */
export async function GET(req: NextRequest) {
  const no = (m: string, status: number) => NextResponse.json({ error: m }, { status }), q = req.nextUrl.searchParams, game = q.get("game") ?? "";
  if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") return no("This address is for live games.", 426);
  const from = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!from || new URL(from).host !== host) return no("Not allowed.", 403);
  const test = /^test-[0-9a-f-]{36}$/.test(game); let seat = q.get("seat") === "1" ? 1 : 0;
  if (!test) {
    if (!/^[0-9a-f-]{36}$/.test(game)) return no("Not found.", 404);
    const token = req.cookies.get("sitta_session")?.value, user = token ? await userFromToken(token) : null;
    const g = user && (await one("SELECT home,away FROM football_games WHERE id=$1 AND status='live' AND $2 IN (home,away)", [game, user.id]));
    if (!g) return no("Not allowed.", 403);
    seat = g.home === user!.id ? 0 : 1;
  }
  return upgradeWebSocket((ws) => {
    const h = hub(); let n = 0, since = Date.now();
    const sock = { send: (d: string) => { if (ws.readyState === 1) ws.send(d); }, close: (c?: number, r?: string) => ws.close(c, r) };
    ws.on("message", (d) => { const now = Date.now(); if (now - since > 1000) { since = now; n = 0; } if (++n > 90) return; h.pass(game, seat, d.toString()); });
    const end = () => h.leave(game, seat, sock); ws.on("close", end); ws.on("error", end);
    h.join(game, seat, sock).then(() => sock.send("w"), () => ws.close(1011, "unavailable"));
    if (test) setTimeout(() => ws.close(1000), 15000);
  });
}
