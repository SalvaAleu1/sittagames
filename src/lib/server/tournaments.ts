import type { PoolClient } from "pg";
import type { Mode } from "../engine";
import { AppError, one, rows, tx } from "./db";
import { ISSUE, post, tournamentEscrow, userAccount } from "./ledger";
import { createMatch } from "./matches";
import { prizesFor } from "../prizes";

export interface Tournament {
  id: string; name: string; mode: Mode; entry: number; bonus: number; min_players: number; max_players: number; starts_at: Date;
  status: "open" | "running" | "finished" | "cancelled"; round: number; rounds: number; winner: string | null;
}
const lock = (db: PoolClient, id: string) => one<Tournament>("SELECT * FROM tournaments WHERE id=$1 FOR UPDATE", [id], db);

/** Next Saturday 19:00 in Juba (17:00 UTC). */
export function nextWeekly(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 17));
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7));
  if (d <= now) d.setUTCDate(d.getUTCDate() + 7);
  return d;
}
/** Standard bracket order, so the strongest seeds meet last. */
export function bracketOrder(size: number): number[] {
  let o = [0];
  while (o.length < size) { const n = o.length * 2; o = o.flatMap((s) => [s, n - 1 - s]); }
  return o;
}
export { prizesFor as prizes };

export async function joinTournament(userId: string, id: string) {
  await tx(async (db) => {
    const t = await lock(db, id);
    if (!t) throw new AppError(404, "That tournament does not exist.");
    if (t.status !== "open" || t.starts_at <= new Date()) throw new AppError(409, "Entry has closed for this tournament.");
    if (await one("SELECT 1 FROM tournament_players WHERE tournament_id=$1 AND user_id=$2", [id, userId], db)) return;
    const shared = await one(`SELECT 1 FROM tournament_players p JOIN user_devices a ON a.user_id=p.user_id JOIN user_devices b ON b.device_id=a.device_id
      WHERE p.tournament_id=$1 AND b.user_id=$2 LIMIT 1`, [id, userId], db);
    if (shared) throw new AppError(409, "Another account used on this phone has already entered. One entry per phone.");
    const n = (await one("SELECT count(*)::int AS n FROM tournament_players WHERE tournament_id=$1", [id], db)).n;
    if (n >= t.max_players) throw new AppError(409, "This tournament is full.");
    await db.query("INSERT INTO tournament_players (tournament_id,user_id) VALUES ($1,$2)", [id, userId]);
    const { c } = await one("SELECT count(*)::int AS c FROM ledger_tx WHERE ref LIKE $1", [`tentry:${id}:${userId}:%`], db);
    if (t.entry) await post(db, { kind: "tournament-entry", ref: `tentry:${id}:${userId}:${c}`, memo: `Entry: ${t.name}`, legs: [[userAccount(userId), -t.entry], [tournamentEscrow(id), t.entry]] });
  });
}
export async function leaveTournament(userId: string, id: string) {
  await tx(async (db) => {
    const t = await lock(db, id);
    if (!t || t.status !== "open" || t.starts_at <= new Date()) throw new AppError(409, "You can only leave before the tournament starts.");
    const gone = await db.query("DELETE FROM tournament_players WHERE tournament_id=$1 AND user_id=$2", [id, userId]);
    if (!gone.rowCount) return;
    const { c } = await one("SELECT count(*)::int AS c FROM ledger_tx WHERE ref LIKE $1", [`tleave:${id}:${userId}:%`], db);
    if (t.entry) await post(db, { kind: "refund", ref: `tleave:${id}:${userId}:${c}`, memo: `Left: ${t.name}`, legs: [[tournamentEscrow(id), -t.entry], [userAccount(userId), t.entry]] });
  });
}

async function callOff(db: PoolClient, t: Tournament) {
  if (t.entry) for (const p of await rows("SELECT user_id FROM tournament_players WHERE tournament_id=$1", [t.id], db))
    await post(db, { kind: "refund", ref: `tcancel:${t.id}:${p.user_id}`, memo: `Called off: ${t.name}`, legs: [[tournamentEscrow(t.id), -t.entry], [userAccount(p.user_id), t.entry]] });
  await db.query("UPDATE tournaments SET status='cancelled', finished_at=now() WHERE id=$1", [t.id]);
}
export const cancelTournament = (id: string) => tx(async (db) => {
  const t = await lock(db, id);
  if (!t || t.status !== "open") throw new AppError(409, "Only a tournament that has not started can be called off.");
  await callOff(db, t);
});

/** Pairs everyone still in; a player with no opponent in their slot moves on. */
async function pairRound(db: PoolClient, t: Tournament, round: number) {
  const alive = await rows("SELECT user_id, position FROM tournament_players WHERE tournament_id=$1 AND out_round IS NULL ORDER BY position", [t.id], db);
  const groups = new Map<number, string[]>();
  for (const p of alive) { const k = p.position >> round; groups.set(k, [...(groups.get(k) ?? []), p.user_id]); }
  for (const g of groups.values()) if (g.length === 2)
    await createMatch(db, { kind: "tournament", mode: t.mode, players: g, rated: true, counted: true, tournamentId: t.id, round });
  await db.query("UPDATE tournaments SET round=$2 WHERE id=$1", [t.id, round]);
}

/** Moves a tournament on by one step if it is ready. Safe to call at any time, by anyone. */
export async function stepTournament(id: string) {
  await tx(async (db) => {
    const t = await lock(db, id);
    if (!t) return;
    if (t.status === "open" && t.starts_at <= new Date()) {
      await db.query("UPDATE room_members SET ready=false WHERE ready AND user_id IN (SELECT user_id FROM tournament_players WHERE tournament_id=$1)", [id]);
      const ps = await rows(`SELECT p.user_id FROM tournament_players p JOIN users u ON u.id=p.user_id WHERE p.tournament_id=$1 ORDER BY u.rating DESC, p.joined_at`, [id], db);
      if (ps.length < t.min_players) return callOff(db, t);
      const rounds = Math.ceil(Math.log2(ps.length)), order = bracketOrder(2 ** rounds);
      for (let i = 0; i < ps.length; i++) await db.query("UPDATE tournament_players SET position=$3 WHERE tournament_id=$1 AND user_id=$2", [id, ps[i].user_id, order.indexOf(i)]);
      await db.query("UPDATE tournaments SET status='running', rounds=$2 WHERE id=$1", [id, rounds]);
      return pairRound(db, t, 1);
    }
    if (t.status !== "running") return;
    if (await one("SELECT 1 FROM matches WHERE tournament_id=$1 AND status='active' LIMIT 1", [id], db)) return;
    const alive = await rows("SELECT user_id FROM tournament_players WHERE tournament_id=$1 AND out_round IS NULL", [id], db);
    if (alive.length > 1) return pairRound(db, t, t.round + 1);
    const ps = await rows("SELECT user_id,out_round FROM tournament_players WHERE tournament_id=$1", [id], db);
    const pot = t.entry * ps.length, pool = pot + t.bonus, z = prizesFor(pool);
    const pay = ps.map((p) => [p.user_id, p.out_round === null ? z.first : p.out_round === t.rounds ? z.second : p.out_round === t.rounds - 1 ? z.semi : 0] as [string, number]).filter(([, n]) => n > 0);
    await post(db, { kind: "tournament-prize", ref: `tprize:${id}`, memo: `Prize: ${t.name}`,
      legs: [[tournamentEscrow(id), -pot], [ISSUE, -t.bonus], ...pay.map(([u, n]) => [userAccount(u), n] as [string, number])] });
    for (const [u, n] of pay) await db.query("UPDATE tournament_players SET prize=$3 WHERE tournament_id=$1 AND user_id=$2", [id, u, n]);
    await db.query("UPDATE tournaments SET status='finished', winner=$2, finished_at=now() WHERE id=$1", [id, alive[0].user_id]);
  });
}
export const afterTournamentMatch = stepTournament;

/** Creates the weekly tournament and starts or advances any that are due. */
export async function tickTournaments() {
  const at = nextWeekly();
  await rows(`INSERT INTO tournaments (name,week_key,mode,entry,bonus,starts_at) VALUES ('Saturday Cup',$1,'quick',100,2000,$2) ON CONFLICT (week_key) DO NOTHING`,
    [at.toISOString().slice(0, 10), at]);
  const due = await rows(`SELECT id FROM tournaments t WHERE (status='open' AND starts_at <= now())
    OR (status='running' AND NOT EXISTS (SELECT 1 FROM matches m WHERE m.tournament_id=t.id AND m.status='active'))`);
  for (const t of due) await stepTournament(t.id).catch((e) => console.error("tournament step", t.id, e));
}
