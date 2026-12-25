import type { PoolClient } from "pg";
import { applyMove, applyRoll, forcedMove, newGame, other, suggestMove, type GameEvent, type GameState, type Mode, type Seat } from "../engine";
import { FIRST_TURN_SECONDS, MAX_MISSED, TOURNAMENT_FIRST_TURN_SECONDS, TURN_SECONDS, feeFor } from "../rules";
import { inspectMatch } from "./anticheat";
import { AppError, one, rows, tx, type Db } from "./db";
import { dieFor, firstSeat, hashSeed, newSeed } from "./dice";
import { FEES, matchEscrow, post, userAccount } from "./ledger";
import { randomCode } from "./auth";
import { afterTournamentMatch } from "./tournaments";

export interface MatchRow {
  id: string; kind: "ranked" | "friend" | "tournament"; mode: Mode; stake: number; fee: number;
  status: "waiting" | "active" | "finished" | "cancelled"; code: string | null; p0: string; p1: string | null;
  state: GameState | null; seed: string; seed_hash: string; seq: number; turn_deadline: Date | null; turn_since: Date | null;
  seen0: Date; seen1: Date; winner_seat: Seat | null; end_reason: string | null;
  rating0: number | null; rating1: number | null; delta0: number | null; delta1: number | null;
  tournament_id: string | null; round: number | null; created_at: Date; finished_at: Date | null;
}
const GRACE_MS = 1500; // allowance for network delay on top of the visible clock
const AWAY_MS = 60000;
const secs = (n: number) => new Date(Date.now() + n * 1000);

export async function createMatch(db: PoolClient, m: { kind: MatchRow["kind"]; mode: Mode; stake?: number; p0: string; p1: string; tournamentId?: string; round?: number }) {
  const seed = newSeed(), stake = m.stake ?? 0, fee = feeFor(stake);
  const row = await one<MatchRow>(`INSERT INTO matches (kind,mode,stake,fee,status,p0,p1,state,seed,seed_hash,turn_deadline,turn_since,tournament_id,round)
    VALUES ($1,$2,$3,$4,'active',$5,$6,$7,$8,$9,$10,now(),$11,$12) RETURNING *`,
    [m.kind, m.mode, stake, fee, m.p0, m.p1, newGame(m.mode, firstSeat(seed)), seed, hashSeed(seed),
      secs(m.kind === "tournament" ? TOURNAMENT_FIRST_TURN_SECONDS : FIRST_TURN_SECONDS), m.tournamentId ?? null, m.round ?? null], db);
  if (stake) await post(db, { kind: "stake", ref: `stake:${row!.id}`, memo: "Match entry",
    legs: [[userAccount(m.p0), -stake], [userAccount(m.p1), -stake], [matchEscrow(row!.id), stake * 2]] });
  return row!;
}

export async function activeMatch(userId: string, db?: Db) {
  return one<{ id: string; kind: string; status: string; code: string | null }>(
    `SELECT id, kind, status, code FROM matches WHERE (p0=$1 OR p1=$1) AND status IN ('active','waiting')
     ORDER BY (status='active') DESC, (kind='tournament') DESC, created_at LIMIT 1`, [userId], db);
}

export async function createFriendMatch(userId: string, mode: Mode) {
  return tx(async (db) => {
    await db.query("SELECT 1 FROM users WHERE id=$1 FOR UPDATE", [userId]);
    const busy = await activeMatch(userId, db);
    if (busy) return busy;
    await db.query("DELETE FROM queue WHERE user_id=$1", [userId]);
    const seed = newSeed();
    for (let i = 0; i < 5; i++) {
      const m = await one<MatchRow>(`INSERT INTO matches (kind,mode,status,code,p0,seed,seed_hash) VALUES ('friend',$1,'waiting',$2,$3,$4,$5)
        ON CONFLICT DO NOTHING RETURNING *`, [mode, randomCode(5), userId, seed, hashSeed(seed)], db);
      if (m) return m;
    }
    throw new Error("could not find a free code");
  });
}
export async function joinFriendMatch(userId: string, code: string) {
  return tx(async (db) => {
    await db.query("SELECT 1 FROM users WHERE id=$1 FOR UPDATE", [userId]);
    const m = await one<MatchRow>("SELECT * FROM matches WHERE code=$1 AND status='waiting' FOR UPDATE", [code.toUpperCase()], db);
    if (!m) throw new AppError(404, "No open game has that code. Ask your friend for a new one.");
    if (m.p0 === userId) return m;
    const busy = await activeMatch(userId, db);
    if (busy?.status === "active") throw new AppError(409, "Finish your current match first.");
    if (busy) await db.query("UPDATE matches SET status='cancelled', end_reason='replaced', finished_at=now() WHERE id=$1", [busy.id]);
    await db.query("DELETE FROM queue WHERE user_id=$1", [userId]);
    await db.query("UPDATE matches SET p1=$2, status='active', state=$3, turn_deadline=$4, turn_since=now(), seen1=now() WHERE id=$1",
      [m.id, userId, newGame(m.mode, firstSeat(m.seed)), secs(FIRST_TURN_SECONDS)]);
    return m;
  });
}

async function record(db: PoolClient, m: MatchRow, events: GameEvent[], auto: boolean, think: number | null) {
  for (let i = 0; i < events.length; i++) {
    m.seq++;
    await db.query("INSERT INTO match_events (match_id,seq,data,auto,think_ms) VALUES ($1,$2,$3,$4,$5)",
      [m.id, m.seq, events[i], auto || i > 0, i === 0 ? think : null]);
  }
}
const save = (db: PoolClient, m: MatchRow) => db.query(
  "UPDATE matches SET state=$2, seq=$3, turn_deadline=$4, turn_since=$5 WHERE id=$1", [m.id, m.state, m.seq, m.turn_deadline, m.turn_since]);

/** Settles points, rating and tournament place. Runs once per match, inside the caller's transaction. */
async function finish(db: PoolClient, m: MatchRow, winner: Seat, reason: string) {
  m.status = "finished"; m.winner_seat = winner; m.end_reason = reason; m.finished_at = new Date(); m.turn_deadline = null;
  const ids = [m.p0, m.p1!], win = ids[winner], lose = ids[other(winner)];
  if (m.stake) await post(db, { kind: "prize", ref: `settle:${m.id}`, memo: "Match won",
    legs: [[matchEscrow(m.id), -m.stake * 2], [userAccount(win), m.stake * 2 - m.fee], [FEES, m.fee]] });
  if (m.kind === "ranked") {
    const us = await rows("SELECT id,rating,ranked_games FROM users WHERE id = ANY($1) ORDER BY id FOR UPDATE", [ids], db);
    const r = ids.map((id) => us.find((u) => u.id === id));
    const k = (u: any) => (u.ranked_games < 20 ? 40 : 24);
    const expected0 = 1 / (1 + 10 ** ((r[1].rating - r[0].rating) / 400));
    const score0 = winner === 0 ? 1 : 0;
    m.rating0 = r[0].rating; m.rating1 = r[1].rating;
    m.delta0 = Math.max(100 - r[0].rating, Math.round(k(r[0]) * (score0 - expected0)));
    m.delta1 = Math.max(100 - r[1].rating, Math.round(k(r[1]) * (expected0 - score0)));
    await db.query("UPDATE users SET rating=rating+$2, ranked_games=ranked_games+1 WHERE id=$1", [m.p0, m.delta0]);
    await db.query("UPDATE users SET rating=rating+$2, ranked_games=ranked_games+1 WHERE id=$1", [m.p1, m.delta1]);
  }
  if (m.kind !== "friend") {
    for (const id of [...ids].sort()) await db.query("UPDATE users SET wins=wins+$2, losses=losses+$3 WHERE id=$1", [id, id === win ? 1 : 0, id === win ? 0 : 1]);
  }
  if (m.kind === "tournament") await db.query("UPDATE tournament_players SET out_round=$3 WHERE tournament_id=$1 AND user_id=$2", [m.tournament_id, lose, m.round]);
  await save(db, m);
  await db.query("UPDATE matches SET status='finished', winner_seat=$2, end_reason=$3, finished_at=now(), rating0=$4, rating1=$5, delta0=$6, delta1=$7 WHERE id=$1",
    [m.id, winner, reason, m.rating0, m.rating1, m.delta0, m.delta1]);
}
/** Ends a match with nobody winning and returns both entries. */
async function cancel(db: PoolClient, m: MatchRow, reason: string) {
  if (m.stake && m.status === "active") await post(db, { kind: "refund", ref: `settle:${m.id}`, memo: "Match cancelled",
    legs: [[matchEscrow(m.id), -m.stake * 2], [userAccount(m.p0), m.stake], [userAccount(m.p1!), m.stake]] });
  m.status = "cancelled"; m.end_reason = reason; m.turn_deadline = null; m.finished_at = new Date();
  await save(db, m);
  await db.query("UPDATE matches SET status='cancelled', end_reason=$2, finished_at=now() WHERE id=$1", [m.id, reason]);
}

function nextClock(m: MatchRow, start = Date.now()) {
  m.turn_since = new Date(start);
  m.turn_deadline = new Date(start + TURN_SECONDS * 1000);
}
/** Plays a forced move straight away so nobody waits on a choice that does not exist. */
function withForced(state: GameState, events: GameEvent[]) {
  const f = forcedMove(state);
  if (f === null) return { state, events };
  const r = applyMove(state, f);
  return { state: r.state, events: [...events, ...r.events] };
}

/** Plays out every turn whose clock has run out. The match row must be locked. */
async function expire(db: PoolClient, m: MatchRow) {
  let changed = false;
  for (let i = 0; i < 500 && m.status === "active" && m.turn_deadline!.getTime() + GRACE_MS <= Date.now(); i++) {
    changed = true;
    let s = m.state!;
    const seat = s.turn, late = Date.now() - m.turn_deadline!.getTime();
    s.missed[seat]++;
    if (s.missed[seat] >= MAX_MISSED) {
      const foeSeen = (seat === 0 ? m.seen1 : m.seen0).getTime();
      if (m.kind !== "tournament" && Date.now() - foeSeen > AWAY_MS) await cancel(db, m, "both-left");
      else await finish(db, m, other(seat), "left");
      return true;
    }
    const events: GameEvent[] = [];
    if (s.phase === "roll") { const r = applyRoll(s, dieFor(m.seed, s.rolls)); s = r.state; events.push(...r.events); }
    if (s.phase === "move") { const r = applyMove(s, suggestMove(s)); s = r.state; events.push(...r.events); }
    m.state = s;
    await record(db, m, events, true, null);
    if (s.winner !== null) { await finish(db, m, s.winner, "home"); return true; }
    nextClock(m, late < 5000 ? Date.now() : m.turn_deadline!.getTime() + GRACE_MS);
  }
  if (changed) await save(db, m);
  return changed;
}
const lock = (db: PoolClient, id: string) => one<MatchRow>("SELECT * FROM matches WHERE id=$1 FOR UPDATE", [id], db);

/** Follow-up work that must not undo a finished match if it fails. */
async function afterEnd(m: MatchRow) {
  if (m.status !== "finished") return;
  try { if (m.kind === "ranked") await inspectMatch(m.id); } catch (e) { console.error("anti-cheat", m.id, e); }
  try { if (m.tournament_id) await afterTournamentMatch(m.tournament_id); } catch (e) { console.error("tournament", m.id, e); }
}
async function change(id: string, fn: (db: PoolClient, m: MatchRow) => Promise<void>) {
  const m = await tx(async (db) => {
    const m = await lock(db, id);
    if (!m) throw new AppError(404, "That match does not exist.");
    const was = m.status;
    if (m.status === "active") await expire(db, m);
    await fn(db, m);
    return { m, ended: was === "active" && m.status !== "active" };
  });
  if (m.ended) await afterEnd(m.m);
  return m.m;
}
export const seatOf = (m: MatchRow, userId: string): Seat | null => (m.p0 === userId ? 0 : m.p1 === userId ? 1 : null);

export async function act(userId: string, id: string, a: { type: "roll" | "move"; token?: number; seq: number }) {
  return change(id, async (db, m) => {
    const seat = seatOf(m, userId);
    if (seat === null) throw new AppError(404, "That match does not exist.");
    // A repeated or late tap: change nothing and let the caller refresh.
    if (m.status !== "active" || m.seq !== a.seq || m.state!.turn !== seat) return;
    const s = m.state!;
    if ((a.type === "roll") !== (s.phase === "roll")) return;
    const think = Date.now() - m.turn_since!.getTime();
    let r;
    if (a.type === "roll") { r = applyRoll(s, dieFor(m.seed, s.rolls)); r = withForced(r.state, r.events); }
    else {
      try { r = applyMove(s, a.token ?? -1); } catch { throw new AppError(400, "That token cannot move."); }
    }
    r.state.missed[seat] = 0;
    m.state = r.state;
    await record(db, m, r.events, false, think);
    if (r.state.winner !== null) await finish(db, m, r.state.winner, "home");
    else { nextClock(m); await save(db, m); }
    await db.query(`UPDATE matches SET seen${seat}=now() WHERE id=$1`, [m.id]);
  });
}
export async function resign(userId: string, id: string) {
  return change(id, async (db, m) => {
    const seat = seatOf(m, userId);
    if (seat === null) throw new AppError(404, "That match does not exist.");
    if (m.status === "waiting") await cancel(db, m, "closed");
    else if (m.status === "active") await finish(db, m, other(seat), "resigned");
  });
}
export const adminCancel = (id: string) => change(id, async (db, m) => {
  if (m.kind === "tournament") throw new AppError(409, "Tournament matches need a winner. Award the match to a player instead.");
  if (m.status === "active" || m.status === "waiting") await cancel(db, m, "admin");
  else throw new AppError(409, "This match has already ended.");
});
export const adminAward = (id: string, seat: Seat) => change(id, async (db, m) => {
  if (m.status !== "active") throw new AppError(409, "This match has already ended.");
  await finish(db, m, seat, "admin");
});

/** Finishes matches both players walked away from and closes old invitations. */
export async function sweepMatches() {
  const due = await rows("SELECT id FROM matches WHERE status='active' AND turn_deadline < now() - interval '30 seconds' ORDER BY turn_deadline LIMIT 20");
  for (const d of due) await change(d.id, async () => {}).catch((e) => console.error("sweep", d.id, e));
  await rows("UPDATE matches SET status='cancelled', end_reason='closed', finished_at=now() WHERE status='waiting' AND created_at < now() - interval '30 minutes'");
  return due.length;
}

/** Everything a player's screen needs. The seed stays secret until the match is over. */
export async function viewMatch(id: string, user: { id: string; role: string }, since: number) {
  let m = await one<MatchRow>("SELECT * FROM matches WHERE id=$1", [id]);
  if (!m) throw new AppError(404, "That match does not exist.");
  const seat = seatOf(m, user.id), over = m.status === "finished" || m.status === "cancelled";
  if (seat === null && !over && user.role !== "admin") throw new AppError(404, "That match does not exist.");
  if (seat !== null && !over && Date.now() - (seat === 0 ? m.seen0 : m.seen1).getTime() > 5000) await rows(`UPDATE matches SET seen${seat}=now() WHERE id=$1`, [id]);
  if (m.status === "active" && m.turn_deadline!.getTime() + GRACE_MS <= Date.now()) m = await change(id, async () => {});
  return render(m, seat, since);
}
export async function render(m: MatchRow, seat: Seat | null, since: number) {
  const [players, events] = await Promise.all([
    rows("SELECT id,username,rating FROM users WHERE id = ANY($1)", [[m.p0, m.p1].filter(Boolean)]),
    m.seq > since ? rows("SELECT seq,data,auto FROM match_events WHERE match_id=$1 AND seq>$2 AND seq<=$3 ORDER BY seq", [m.id, since, m.seq]) : [],
  ]);
  const over = m.status === "finished" || m.status === "cancelled";
  const p = (id: string | null, r: number | null, d: number | null) => {
    const u = players.find((x) => x.id === id);
    return u ? { username: u.username as string, rating: (r ?? u.rating) as number, delta: d } : null;
  };
  const foeSeen = seat === null ? null : seat === 0 ? m.seen1 : m.seen0;
  return {
    id: m.id, kind: m.kind, mode: m.mode, status: m.status, code: m.status === "waiting" ? m.code : null, seat,
    stake: m.stake, prize: m.stake * 2 - m.fee, players: [p(m.p0, m.rating0, m.delta0), p(m.p1, m.rating1, m.delta1)],
    state: m.state, seq: m.seq, events: events.map((e) => ({ seq: e.seq as number, auto: e.auto as boolean, ...(e.data as GameEvent) })),
    clockMs: m.turn_deadline ? Math.max(0, m.turn_deadline.getTime() - Date.now()) : null,
    opponentAway: foeSeen !== null && m.status === "active" && Date.now() - foeSeen.getTime() > 12000,
    winner: m.winner_seat, endReason: m.end_reason, tournamentId: m.tournament_id, round: m.round,
    seedHash: m.seed_hash, seed: over ? m.seed : null, finishedAt: m.finished_at,
  };
}
export type MatchView = Awaited<ReturnType<typeof render>>;
