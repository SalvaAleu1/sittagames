import { upgradeWebSocket } from "@vercel/functions";
import { NextResponse, type NextRequest } from "next/server";
import { userFromToken } from "@/lib/server/auth";
import { one, rows } from "@/lib/server/db";
import { hub, Recorder } from "@/lib/server/relay";
export const maxDuration = 300;
export const dynamic = "force-dynamic";
/** The live line between two phones. A game's own players only, except for the connection test, which closes itself. */
export async function GET(req: NextRequest) {
  const no = (m: string, status: number) => NextResponse.json({ error: m }, { status }), q = req.nextUrl.searchParams, game = q.get("game") ?? "";
  if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") return no("This address is for live games.", 426);
  const from = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!from || new URL(from).host !== host) return no("Not allowed.", 403);
  const test = /^test-[0-9a-f-]{36}$/.test(game); let seat = q.get("seat") === "1" ? 1 : 0, strict = false;
  if (!test) {
    if (!/^[0-9a-f-]{36}$/.test(game)) return no("Not found.", 404);
    const token = req.cookies.get("sitta_session")?.value, user = token ? await userFromToken(token) : null;
    const g = user && (await one("SELECT home,away,strict FROM football_games WHERE id=$1 AND status='live' AND $2 IN (home,away)", [game, user.id]));
    if (!g) return no("Not allowed.", 403);
    seat = g.home === user!.id ? 0 : 1; strict = g.strict;
  }
  return upgradeWebSocket((ws) => {
    const h = hub(); let n = 0, since = Date.now();
    const sock = { send: (d: string) => { if (ws.readyState === 1) ws.send(d); }, close: (c?: number, r?: string) => ws.close(c, r) };
    let rec: Recorder | null = null, timer: ReturnType<typeof setInterval> | undefined; const early: string[] = [];
    if (strict) (async () => {
      const { n: known } = await one("SELECT coalesce(max(start+len),0)::int AS n FROM football_inputs WHERE game_id=$1 AND seat=$2", [game, seat]);
      rec = new Recorder(game, seat, known, async (start, len, data) => { await rows("INSERT INTO football_inputs (game_id,seat,start,len,data) SELECT $1,$2,$3,$4,$5 WHERE EXISTS (SELECT 1 FROM football_games WHERE id=$1 AND status='live') ON CONFLICT DO NOTHING", [game, seat, start, len, data]); });
      for (const t of early.splice(0)) rec.hear(t);
      sock.send(`n|${known}`); timer = setInterval(() => rec!.flush().catch((e) => { console.error("inputs", e); ws.close(1011, "record"); }), 1500);
    })().catch(() => ws.close(1011, "record"));
    ws.on("message", (d) => { const now = Date.now(); if (now - since > 1000) { since = now; n = 0; } if (++n > 90) return; const t = d.toString(); if (strict) { if (rec) rec.hear(t); else if (early.length < 200) early.push(t); } h.pass(game, seat, t); });
    const end = () => { clearInterval(timer); rec?.flush().catch(() => {}); h.leave(game, seat, sock); }; ws.on("close", end); ws.on("error", end);
    h.join(game, seat, sock).then(() => sock.send("w"), () => ws.close(1011, "unavailable"));
    if (test) setTimeout(() => ws.close(1000), 15000);
  });
}
