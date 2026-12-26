import { one, rows } from "./db";
/**
 * Looks for patterns worth a human look. It never punishes anyone by itself:
 * every finding becomes a flag for an admin to review.
 */
async function flag(f: { user: string; other?: string; match: string; kind: string; severity: 1 | 2 | 3; detail: string; dedupe: string }) {
  await rows(`INSERT INTO flags (user_id,other_id,match_id,kind,severity,detail,dedupe) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (dedupe) DO NOTHING`,
    [f.user, f.other ?? null, f.match, f.kind, f.severity, f.detail, f.dedupe]);
}
export async function inspectMatch(id: string) {
  const m = await one("SELECT * FROM matches WHERE id=$1", [id]);
  if (!m || m.status !== "finished") return;
  const players = await rows<{ seat: number; user_id: string }>("SELECT seat,user_id FROM match_players WHERE match_id=$1 ORDER BY seat", [id]);
  const winner = players[m.winner_seat].user_id;
  for (const p of players) if (p.user_id !== winner) await inspectPair(id, winner, p.user_id);

  // Timing: people vary, scripts do not.
  const times = await rows(`SELECT (data->>'seat')::int AS seat, count(*)::int AS n, avg(think_ms)::float AS mean, stddev_pop(think_ms)::float AS sd
    FROM match_events WHERE match_id=$1 AND NOT auto AND think_ms IS NOT NULL GROUP BY 1`, [id]);
  for (const t of times) if (t.n >= 20 && (t.sd < 60 || t.mean < 250 || t.sd / t.mean < 0.05))
    await flag({ user: players[t.seat].user_id, match: id, kind: "robotic-timing", severity: 2, detail: `${t.n} actions averaging ${Math.round(t.mean)} ms with only ${Math.round(t.sd)} ms of variation.`, dedupe: `time:${id}:${t.seat}` });
}
/** `winner` has just beaten `loser`. */
async function inspectPair(id: string, winner: string, loser: string) {
  const day = new Date().toISOString().slice(0, 10);
  const [a, b] = [winner, loser].sort(), pair = `${a}:${b}`;

  const dev = await one("SELECT 1 FROM user_devices x JOIN user_devices y ON x.device_id=y.device_id WHERE x.user_id=$1 AND y.user_id=$2 LIMIT 1", [a, b]);
  if (dev) await flag({ user: a, other: b, match: id, kind: "same-device", severity: 3, detail: "Both accounts have been used on the same phone or browser.", dedupe: `dev:${pair}` });

  const ip = await one(`SELECT 1 FROM user_devices x JOIN user_devices y ON x.ip_hash=y.ip_hash WHERE x.user_id=$1 AND y.user_id=$2 LIMIT 1`, [a, b]);
  if (ip && !dev) await flag({ user: a, other: b, match: id, kind: "same-network", severity: 1, detail: "Both players logged in from the same network. Common at a home, campus or café.", dedupe: `net:${pair}` });

  // Points passed from one player to the other in two-player games, where dumping is easiest.
  const h = await one(`SELECT count(*)::int AS n, count(*) FILTER (WHERE w.user_id=$1)::int AS wins, count(*) FILTER (WHERE m.end_reason IN ('resigned','left') AND m.seq < 40)::int AS early
    FROM matches m JOIN match_players w ON w.match_id=m.id AND w.seat=m.winner_seat
    WHERE m.kind='room' AND m.stake>0 AND m.status='finished' AND m.finished_at > now()-interval '7 days'
      AND (SELECT array_agg(p.user_id ORDER BY p.user_id) FROM match_players p WHERE p.match_id=m.id) = ARRAY[$2,$3]::uuid[]
      AND EXISTS (SELECT 1 FROM match_players p WHERE p.match_id=m.id AND p.user_id=$1)`, [winner, a, b]);
  if (h.n >= 6 && h.wins / h.n >= 0.9)
    await flag({ user: winner, other: loser, match: id, kind: "one-sided-pair", severity: 2, detail: `Won ${h.wins} of ${h.n} two-player games against the same person this week.`, dedupe: `pair:${pair}:${day}` });
  if (h.early >= 3)
    await flag({ user: loser, other: winner, match: id, kind: "early-losses", severity: 3, detail: `${h.early} two-player games between these players ended early this week by resigning or leaving.`, dedupe: `early:${pair}:${day}` });
}
