import type { PoolClient } from "pg";
import { applyMove, applyOut, applyRoll, forcedMove, isPlaying, newGame, ranking, suggestMove, upgradeEvent, upgradeState, type GameEvent, type GameState, type Mode, type Seat } from "../engine";
import { applyDomino, dominoOut, dominoRanking, dominoView, newDominoes, suggestDomino, type DominoAction, type DominoState } from "../dominoes";
import { FIRST_TURN_SECONDS, MAX_MISSED, TOURNAMENT_FIRST_TURN_SECONDS, TURN_SECONDS, feeFor, type Currency, type Game } from "../rules";
import { inspectMatch } from "./anticheat";
import { AppError, one, rows, tx, type Db } from "./db";
import { deckFor, dieFor, firstSeat, hashSeed, newSeed } from "./dice";
import { gameFees, matchEscrow, post, wallet } from "./ledger";
import { afterTournamentMatch } from "./tournaments";

export interface PlayerRow { seat: Seat; user_id: string; seen_at: Date; out_at: Date | null; rating: number | null; delta: number | null; place: number | null }
export type AnyState = GameState | DominoState;
const isDominoes = (s: AnyState): s is DominoState => "game" in s && s.game === "dominoes";
const still = (s: AnyState, seat: Seat) => (isDominoes(s) ? !s.out[seat] : isPlaying(s, seat));
export interface MatchRow {
  id: string; game: Game; kind: "room" | "tournament" | "ranked" | "friend"; mode: Mode; stake: number; fee: number; currency: Currency; rated: boolean; counted: boolean;
  status: "waiting" | "active" | "finished" | "cancelled"; state: AnyState | null; seed: string; seed_hash: string; seq: number;
  turn_deadline: Date | null; turn_since: Date | null; winner_seat: Seat | null; end_reason: string | null;
  tournament_id: string | null; room_id: string | null; round: number | null; created_at: Date; finished_at: Date | null; players: PlayerRow[];
}
const GRACE_MS = 1500; // allowance for network delay on top of the visible clock
const AWAY_MS = 60000;

async function withPlayers(m: MatchRow | undefined, db?: Db) {
  if (!m) return undefined;
  m.players = await rows<PlayerRow>("SELECT seat,user_id,seen_at,out_at,rating,delta,place FROM match_players WHERE match_id=$1 ORDER BY seat", [m.id], db);
  if (m.state && !isDominoes(m.state)) m.state = upgradeState(m.state);
  return m;
}
const lock = async (db: PoolClient, id: string) => withPlayers(await one<MatchRow>("SELECT * FROM matches WHERE id=$1 FOR UPDATE", [id], db), db);
export const seatOf = (m: MatchRow, userId: string): Seat | null => m.players.find((p) => p.user_id === userId)?.seat ?? null;

/** `players` is the turn order. */
export async function createMatch(db: PoolClient, m: { kind: "room" | "tournament"; game?: Game; mode: Mode; players: string[]; stake?: number; currency?: Currency; rated: boolean; counted: boolean; tournamentId?: string; roomId?: string; round: number }) {
  const game = m.game ?? "ludo", cur = m.currency ?? "points", seed = newSeed(), stake = m.stake ?? 0, n = m.players.length;
  const secs = m.kind === "tournament" ? TOURNAMENT_FIRST_TURN_SECONDS : FIRST_TURN_SECONDS;
  const row = await one<{ id: string }>(`INSERT INTO matches (kind,mode,stake,fee,rated,status,state,seed,seed_hash,turn_deadline,turn_since,tournament_id,room_id,round,currency,counted,game)
    VALUES ($1,$2,$3,$4,$5,'active',$6,$7,$8,$9,now(),$10,$11,$12,$13,$14,$15) RETURNING id`,
    [m.kind, m.mode, stake, feeFor(stake, n), m.rated, game === "dominoes" ? newDominoes(m.mode, n, (h) => deckFor(seed, h)) : newGame(m.mode, n, firstSeat(seed, n)), seed, hashSeed(seed),
      new Date(Date.now() + secs * 1000), m.tournamentId ?? null, m.roomId ?? null, m.round, cur, m.counted, game], db);
  const id = row!.id;
  for (let seat = 0; seat < n; seat++) await db.query("INSERT INTO match_players (match_id,seat,user_id) VALUES ($1,$2,$3)", [id, seat, m.players[seat]]);
  if (stake) await post(db, { kind: "stake", ref: `stake:${id}`, memo: "Stake", currency: cur,
    legs: [...m.players.map((p) => [wallet(cur, p), -stake] as [string, number]), [matchEscrow(id), stake * n]] });
  return id;
}

/** The match this player still has to play in, if any. */
export const activeMatch = (userId: string, db?: Db) => one<{ id: string; kind: string }>(
  `SELECT m.id, m.kind FROM match_players p JOIN matches m ON m.id=p.match_id WHERE p.user_id=$1 AND p.out_at IS NULL AND m.status='active'
   ORDER BY (m.kind='tournament') DESC, m.created_at LIMIT 1`, [userId], db);

async function record(db: PoolClient, m: MatchRow, events: { t: string }[], auto: boolean, think: number | null) {
  for (let i = 0; i < events.length; i++) {
    m.seq++;
    await db.query("INSERT INTO match_events (match_id,seq,data,auto,think_ms) VALUES ($1,$2,$3,$4,$5)",
      [m.id, m.seq, events[i], auto || i > 0, i === 0 ? think : null]);
  }
}
const save = (db: PoolClient, m: MatchRow) => db.query(
  "UPDATE matches SET state=$2, seq=$3, turn_deadline=$4, turn_since=$5 WHERE id=$1", [m.id, m.state, m.seq, m.turn_deadline, m.turn_since]);
/** Sends the players back to their waiting room for the next round. */
async function reopenRoom(db: PoolClient, m: MatchRow) {
  if (!m.room_id) return;
  await db.query("UPDATE rooms SET status='open', match_id=NULL, kickoff_at=NULL WHERE id=$1 AND match_id=$2 AND status='playing'", [m.room_id, m.id]);
  await db.query("UPDATE room_members SET ready=false, seen_at=now() WHERE room_id=$1", [m.room_id]);
}

/** Pays the pot to the first player home, straight away, even while the others play on. Posting twice does nothing. */
async function payWinner(db: PoolClient, m: MatchRow, winner: Seat) {
  if (!m.stake) return;
  const pot = m.stake * m.players.length;
  await post(db, { kind: "prize", ref: `settle:${m.id}`, memo: "Won", currency: m.currency,
    legs: [[matchEscrow(m.id), -pot], [wallet(m.currency, m.players[winner].user_id), pot - m.fee], [gameFees(m.currency), m.fee]] });
}
/** A player who is home has a safe place and is free to go or to watch. */
async function noteFinishers(db: PoolClient, m: MatchRow) {
  for (const seat of m.state!.places) if (!m.players[seat].out_at) {
    m.players[seat].out_at = new Date();
    await db.query("UPDATE match_players SET out_at=now() WHERE match_id=$1 AND seat=$2", [m.id, seat]);
  }
  if (m.state!.places.length) await payWinner(db, m, m.state!.places[0]);
}
/** Settles points, rating and tournament place. Runs once per match, inside the caller's transaction. */
async function finish(db: PoolClient, m: MatchRow, winner: Seat, reason: string) {
  m.status = "finished"; m.winner_seat = winner; m.end_reason = reason; m.finished_at = new Date(); m.turn_deadline = null;
  const ids = m.players.map((p) => p.user_id), win = ids[winner];
  const us = await rows("SELECT id,rating,ranked_games FROM users WHERE id = ANY($1) ORDER BY id FOR UPDATE", [ids], db);
  await payWinner(db, m, winner);
  const order = [winner, ...(isDominoes(m.state!) ? dominoRanking(m.state!) : ranking(m.state!)).filter((s) => s !== winner)];
  for (const p of m.players) {
    const score = m.state!.scores[p.seat];
    p.place = order.indexOf(p.seat) + 1;
    await db.query("UPDATE match_players SET score=$3, place=$4 WHERE match_id=$1 AND seat=$2", [m.id, p.seat, score, p.place]);
    if (m.game === "ludo") await db.query("UPDATE users SET score=score+$2 WHERE id=$1", [p.user_id, score]);
  }
  if (m.rated && m.kind !== "tournament") {
    // The winner is scored against each loser. Losers are not ranked against each other.
    const u = m.players.map((p) => us.find((x) => x.id === p.user_id));
    const k = (x: any) => (x.ranked_games < 20 ? 40 : 24) / (ids.length - 1);
    const beats = (a: number, b: number) => 1 / (1 + 10 ** ((b - a) / 400));
    let gain = 0;
    for (const p of m.players) {
      p.rating = u[p.seat].rating;
      if (p.seat === winner) continue;
      const surprise = 1 - beats(u[winner].rating, u[p.seat].rating);
      gain += k(u[winner]) * surprise;
      p.delta = Math.max(100 - p.rating!, -Math.round(k(u[p.seat]) * surprise));
    }
    m.players[winner].delta = Math.round(gain);
    for (const p of m.players) {
      await db.query("UPDATE users SET rating=rating+$2, ranked_games=ranked_games+1 WHERE id=$1", [p.user_id, p.delta]);
      await db.query("UPDATE match_players SET rating=$3, delta=$4 WHERE match_id=$1 AND seat=$2", [m.id, p.seat, p.rating, p.delta]);
    }
  }
  if (m.rated) await db.query("UPDATE users SET wins=wins+(id=$2)::int, losses=losses+(id<>$2)::int WHERE id = ANY($1)", [ids, win]);
  if (m.kind === "tournament") await db.query("UPDATE tournament_players SET out_round=$3 WHERE tournament_id=$1 AND user_id = ANY($2) AND user_id<>$4", [m.tournament_id, ids, m.round, win]);
  await save(db, m);
  await db.query("UPDATE matches SET status='finished', winner_seat=$2, end_reason=$3, finished_at=now() WHERE id=$1", [m.id, winner, reason]);
  await reopenRoom(db, m);
}
/** Ends a match with nobody winning and returns every stake. */
async function cancel(db: PoolClient, m: MatchRow, reason: string) {
  if (m.stake) await post(db, { kind: "refund", ref: `settle:${m.id}`, memo: "Game cancelled", currency: m.currency,
    legs: [[matchEscrow(m.id), -m.stake * m.players.length], ...m.players.map((p) => [wallet(m.currency, p.user_id), m.stake] as [string, number])] });
  m.status = "cancelled"; m.end_reason = reason; m.turn_deadline = null; m.finished_at = new Date();
  await save(db, m);
  await db.query("UPDATE matches SET status='cancelled', end_reason=$2, finished_at=now() WHERE id=$1", [m.id, reason]);
  await reopenRoom(db, m);
}
/** Removes one player. The others play on; if nobody is home yet, the last one left wins. */
async function drop(db: PoolClient, m: MatchRow, seat: Seat, why: "left" | "resigned", at = Date.now()) {
  const turn = m.state!.turn, someoneHome = m.state!.places.length > 0, r = isDominoes(m.state!) ? dominoOut(m.state!, seat, why) : applyOut(m.state!, seat, why);
  m.state = r.state;
  await record(db, m, r.events, true, null);
  await db.query("UPDATE match_players SET out_at=now() WHERE match_id=$1 AND seat=$2", [m.id, seat]);
  m.players[seat].out_at = new Date();
  if (r.state.winner !== null) return finish(db, m, r.state.winner, someoneHome ? "home" : why);
  if (turn === seat) nextClock(m, at);
  await save(db, m);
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
    // When someone is watching live, the next clock starts now. Otherwise time runs on from the last deadline.
    const next = late < 5000 ? Date.now() : m.turn_deadline!.getTime() + GRACE_MS;
    s.missed[seat]++;
    if (s.missed[seat] >= MAX_MISSED) {
      const anyoneHere = m.players.some((p) => p.seat !== seat && !p.out_at && Date.now() - p.seen_at.getTime() <= AWAY_MS);
      if (m.kind !== "tournament" && !anyoneHere && !s.places.length) await cancel(db, m, "all-left");
      else await drop(db, m, seat, "left", next);
      continue;
    }
    const events: { t: string }[] = [];
    if (isDominoes(s)) {
      const deck = (h: number) => deckFor(m.seed, h);
      let r = applyDomino(s, suggestDomino(s), deck); events.push(...r.events);
      if (r.state.winner === null && r.state.turn === seat && r.state.hand === s.hand) { r = applyDomino(r.state, suggestDomino(r.state), deck); events.push(...r.events); }
      s = r.state;
    } else {
      if (s.phase === "roll") { const r = applyRoll(s, dieFor(m.seed, s.rolls)); s = r.state; events.push(...r.events); }
      if (s.phase === "move") { const r = applyMove(s, suggestMove(s)); s = r.state; events.push(...r.events); }
    }
    m.state = s;
    await record(db, m, events, true, null);
    if (s.winner !== null) { await finish(db, m, s.winner, "home"); return; }
    await noteFinishers(db, m);
    nextClock(m, next);
  }
  if (changed && m.status === "active") await save(db, m);
}

/** Follow-up work that must not undo a finished match if it fails. */
async function afterEnd(m: MatchRow) {
  if (m.status !== "finished") return;
  try { if (m.kind === "room" && m.stake) await inspectMatch(m.id); } catch (e) { console.error("anti-cheat", m.id, e); }
  try { if (m.tournament_id) await afterTournamentMatch(m.tournament_id); } catch (e) { console.error("tournament", m.id, e); }
}
async function change(id: string, fn: (db: PoolClient, m: MatchRow) => Promise<void>) {
  const r = await tx(async (db) => {
    const m = await lock(db, id);
    if (!m) throw new AppError(404, "That game does not exist.");
    const was = m.status;
    if (m.status === "active") await expire(db, m);
    await fn(db, m);
    return { m, ended: was === "active" && m.status !== "active" };
  });
  if (r.ended) await afterEnd(r.m);
  return r.m;
}
const mySeat = (m: MatchRow, userId: string) => {
  const seat = seatOf(m, userId);
  if (seat === null) throw new AppError(404, "That game does not exist.");
  return seat;
};

export async function act(userId: string, id: string, a: { type: "roll" | "move" | "play" | "draw"; token?: number; tile?: number; end?: "l" | "r"; seq: number }) {
  return change(id, async (db, m) => {
    const seat = mySeat(m, userId);
    // A repeated or late tap: change nothing and let the caller refresh.
    if (m.status !== "active" || m.seq !== a.seq || m.state!.turn !== seat) return;
    const s = m.state!;
    const think = Date.now() - m.turn_since!.getTime();
    let r: { state: AnyState; events: { t: string }[] };
    if (isDominoes(s)) {
      if (a.type !== "play" && a.type !== "draw") return;
      try { r = applyDomino(s, a as DominoAction, (h) => deckFor(m.seed, h)); } catch { throw new AppError(400, a.type === "draw" ? "You have a tile you can play." : "That tile does not fit there."); }
    } else if ((a.type === "roll") !== (s.phase === "roll") || a.type === "play" || a.type === "draw") return;
    else if (a.type === "roll") { const x = applyRoll(s, dieFor(m.seed, s.rolls)); r = withForced(x.state, x.events); }
    else {
      try { r = applyMove(s, a.token ?? -1); } catch { throw new AppError(400, "That token cannot move."); }
    }
    r.state.missed[seat] = 0;
    m.state = r.state;
    await record(db, m, r.events, false, think);
    await db.query("UPDATE match_players SET seen_at=now() WHERE match_id=$1 AND seat=$2", [m.id, seat]);
    if (r.state.winner !== null) await finish(db, m, r.state.winner, "home");
    else { await noteFinishers(db, m); nextClock(m); await save(db, m); }
  });
}
export const resign = (userId: string, id: string) => change(id, async (db, m) => {
  const seat = mySeat(m, userId);
  if (m.status === "active" && still(m.state!, seat)) await drop(db, m, seat, "resigned");
});
export const adminCancel = (id: string) => change(id, async (db, m) => {
  if (m.kind === "tournament") throw new AppError(409, "Tournament matches need a winner. Award the match to a player instead.");
  if (m.status !== "active") throw new AppError(409, "This game has already ended.");
  if (m.state!.places.length) throw new AppError(409, "A player is already home and has won. The game ends by itself.");
  await cancel(db, m, "admin");
});
export const adminAward = (id: string, seat: Seat) => change(id, async (db, m) => {
  if (m.status !== "active") throw new AppError(409, "This game has already ended.");
  if (m.state!.places.length) throw new AppError(409, "A player is already home and has won. The game ends by itself.");
  if (!m.players[seat] || m.players[seat].out_at) throw new AppError(409, "That player is no longer in the game.");
  await finish(db, m, seat, "admin");
});

/** Finishes games everyone walked away from. */
export async function sweepMatches() {
  const due = await rows("SELECT id FROM matches WHERE status='active' AND turn_deadline < now() - interval '30 seconds' ORDER BY turn_deadline LIMIT 20");
  for (const d of due) await change(d.id, async () => {}).catch((e) => console.error("sweep", d.id, e));
}

/** Everything a player's screen needs. The seed stays secret until the game is over. */
export async function viewMatch(id: string, user: { id: string; role: string }, since: number) {
  let m = await withPlayers(await one<MatchRow>("SELECT * FROM matches WHERE id=$1", [id]));
  if (!m) throw new AppError(404, "That game does not exist.");
  const seat = seatOf(m, user.id), over = m.status !== "active";
  if (seat === null && !over && user.role !== "admin") throw new AppError(404, "That game does not exist.");
  if (seat !== null && !over && Date.now() - m.players[seat].seen_at.getTime() > 5000) await rows("UPDATE match_players SET seen_at=now() WHERE match_id=$1 AND seat=$2", [id, seat]);
  if (m.status === "active" && m.turn_deadline!.getTime() + GRACE_MS <= Date.now()) m = await change(id, async () => {});
  return render(m, seat, since);
}
export async function render(m: MatchRow, seat: Seat | null, since: number) {
  const [us, events] = await Promise.all([
    rows("SELECT id,username,rating FROM users WHERE id = ANY($1)", [m.players.map((p) => p.user_id)]),
    m.seq > since ? rows("SELECT seq,data,auto FROM match_events WHERE match_id=$1 AND seq>$2 AND seq<=$3 ORDER BY seq", [m.id, since, m.seq]) : [],
  ]);
  const over = m.status !== "active";
  return {
    id: m.id, game: m.game, kind: m.kind, mode: m.mode, status: m.status, seat, stake: m.stake, currency: m.currency, prize: m.stake * m.players.length - m.fee, rated: m.rated,
    players: m.players.map((p) => {
      const u = us.find((x) => x.id === p.user_id);
      return { username: u.username as string, rating: (p.rating ?? u.rating) as number, delta: p.delta, out: !!m.state?.out[p.seat], place: p.place, score: m.state?.scores[p.seat] ?? 0,
        away: !over && !p.out_at && p.seat !== seat && Date.now() - p.seen_at.getTime() > 12000 };
    }),
    state: (m.state && !isDominoes(m.state) ? m.state : null) as GameState | null, dominoes: m.state && isDominoes(m.state) ? dominoView(m.state, seat) : null,
    seq: m.seq, events: events.map((e) => ({ seq: e.seq as number, auto: e.auto as boolean, ...upgradeEvent(e.data) })),
    clockMs: m.turn_deadline ? Math.max(0, m.turn_deadline.getTime() - Date.now()) : null,
    winner: m.winner_seat, endReason: m.end_reason, tournamentId: m.tournament_id, roomId: m.room_id, round: m.round,
    seedHash: m.seed_hash, seed: over ? m.seed : null, finishedAt: m.finished_at,
  };
}
export type MatchView = Awaited<ReturnType<typeof render>>;
