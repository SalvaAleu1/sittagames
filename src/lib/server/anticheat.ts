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
  const day = new Date().toISOString().slice(0, 10);
  const [a, b] = [m.p0, m.p1].sort(), pair = `${a}:${b}`;

  const dev = await one("SELECT 1 FROM user_devices x JOIN user_devices y ON x.device_id=y.device_id WHERE x.user_id=$1 AND y.user_id=$2 LIMIT 1", [a, b]);
  if (dev) await flag({ user: a, other: b, match: id, kind: "same-device", severity: 3, detail: "Both accounts have been used on the same phone or browser.", dedupe: `dev:${pair}` });

  const ip = await one(`SELECT 1 FROM user_devices x JOIN user_devices y ON x.ip_hash=y.ip_hash WHERE x.user_id=$1 AND y.user_id=$2 LIMIT 1`, [a, b]);
  if (ip && !dev) await flag({ user: a, other: b, match: id, kind: "same-network", severity: 1, detail: "Both players logged in from the same network. Common at a home, campus or café.", dedupe: `net:${pair}` });

  const h = await one(`SELECT count(*)::int AS n, count(*) FILTER (WHERE (CASE winner_seat WHEN 0 THEN p0 ELSE p1 END)=$1)::int AS a_wins,
      count(*) FILTER (WHERE end_reason IN ('resigned','left') AND seq < 40)::int AS early
    FROM matches WHERE kind='ranked' AND status='finished' AND finished_at > now()-interval '7 days' AND ((p0=$1 AND p1=$2) OR (p0=$2 AND p1=$1))`, [a, b]);
  const top = Math.max(h.a_wins, h.n - h.a_wins);
  if (h.n >= 5 && top / h.n >= 0.9) {
    const winner = h.a_wins >= h.n - h.a_wins ? a : b;
    await flag({ user: winner, other: winner === a ? b : a, match: id, kind: "one-sided-pair", severity: 2, detail: `Won ${top} of ${h.n} ranked matches against the same player this week.`, dedupe: `pair:${pair}:${day}` });
  }
  if (h.early >= 3) {
    const loser = m.winner_seat === 0 ? m.p1 : m.p0;
    await flag({ user: loser, other: loser === a ? b : a, match: id, kind: "early-losses", severity: 3, detail: `${h.early} matches between these two players ended early this week by resigning or leaving.`, dedupe: `early:${pair}:${day}` });
  }

  // Timing: people vary, scripts do not.
  const times = await rows(`SELECT (data->>'seat')::int AS seat, count(*)::int AS n, avg(think_ms)::float AS mean, stddev_pop(think_ms)::float AS sd
    FROM match_events WHERE match_id=$1 AND NOT auto AND think_ms IS NOT NULL GROUP BY 1`, [id]);
  for (const t of times) if (t.n >= 20 && (t.sd < 60 || t.mean < 250 || t.sd / t.mean < 0.05))
    await flag({ user: t.seat === 0 ? m.p0 : m.p1, match: id, kind: "robotic-timing", severity: 2, detail: `${t.n} actions averaging ${Math.round(t.mean)} ms with only ${Math.round(t.sd)} ms of variation.`, dedupe: `time:${id}:${t.seat}` });
}
