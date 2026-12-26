import { randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import type { Mode } from "../engine";
import { COUNTDOWN_SECONDS, MAX_HOSTED, MAX_JOINED, RATED_PER_PAIR, SCHEDULE_DAYS, type Currency, type Game } from "../rules";
import type { User } from "./auth";
import { AppError, one, rows, tx, type Db } from "./db";
import { canPlayCash } from "./cash";
import { wallet } from "./ledger";
import { activeMatch, createMatch } from "./matches";

/**
 * A room is a scheduled game. Players take a seat ahead of time, meet in the waiting
 * room from the start time, and can play any number of rounds. Points are staked only
 * when a round kicks off, once from everyone who is ready.
 */
interface Room {
  id: string; game: Game; host: string; mode: Mode; seats: number; min_players: number; stake: number; currency: Currency; private: boolean; starts_at: Date;
  status: "open" | "playing" | "closed"; round: number; kickoff_at: Date | null; match_id: string | null;
}
interface Member { user_id: string; ready: boolean; seen_at: Date; joined_at: Date }

const HERE = "20 seconds"; // seen this recently counts as being in the waiting room
/** A seat still counts unless its holder has gone missing after the start time. */
const HOLDS = "(r.starts_at > now() - interval '5 minutes' OR m.seen_at > now() - interval '2 minutes')";
const lock = async (db: PoolClient, id: string) => {
  const r = await one<Room>("SELECT * FROM rooms WHERE id=$1 FOR UPDATE", [id], db);
  if (!r) throw new AppError(404, "That game does not exist.");
  if (r.status === "closed") throw new AppError(409, "That game has closed.");
  return r;
};
const members = (id: string, db?: Db) => rows<Member>("SELECT user_id,ready,seen_at,joined_at FROM room_members WHERE room_id=$1 ORDER BY joined_at, user_id", [id], db);
const balance = async (userId: string, cur: Currency, db?: Db) => ((await one("SELECT balance FROM accounts WHERE id=$1", [wallet(cur, userId)], db))?.balance ?? 0) as number;
const close = (db: Db, id: string) => db.query("UPDATE rooms SET status='closed', closed_at=now(), kickoff_at=NULL WHERE id=$1", [id]);

/** Checks the player may stake in this currency and can afford it. */
export async function needFunds(userId: string, stake: number, cur: Currency, db: Db) {
  if (cur !== "points") await canPlayCash(userId, cur, db);
  const b = await balance(userId, cur, db), unit = cur === "points" ? "coins" : cur === "SSP" ? "SSP" : "test SSP";
  if (b < stake) throw new AppError(409, `You need ${stake} ${unit} for this game and have ${b}.`, "points");
}
async function checkJoined(userId: string, db: Db) {
  const { n } = await one("SELECT count(*)::int AS n FROM room_members m JOIN rooms r ON r.id=m.room_id WHERE m.user_id=$1 AND r.status<>'closed'", [userId], db);
  if (n >= MAX_JOINED) throw new AppError(409, `You can hold a seat in ${MAX_JOINED} games at once. Leave one first.`);
}

export async function createRoom(user: User, r: { game?: Game; mode: Mode; seats: number; min: number; stake: number; currency?: Currency; startsAt?: string; private: boolean }) {
  const at = r.startsAt ? new Date(r.startsAt) : new Date();
  if (r.min > r.seats) throw new AppError(400, "The minimum cannot be more than the number of players.");
  if (at.getTime() < Date.now() - 120000) throw new AppError(400, "Choose a start time in the future.");
  if (at.getTime() > Date.now() + SCHEDULE_DAYS * 86400000) throw new AppError(400, `Choose a time within the next ${SCHEDULE_DAYS} days.`);
  return tx(async (db) => {
    await db.query("SELECT 1 FROM users WHERE id=$1 FOR UPDATE", [user.id]);
    const cur = r.currency ?? "points";
    await needFunds(user.id, r.stake, cur, db);
    if (cur !== "points") { const s = await one("SELECT min_stake,max_stake FROM cash_settings", [], db); if (r.stake < s.min_stake || r.stake > s.max_stake) throw new AppError(400, `Cash stakes are from ${s.min_stake} to ${s.max_stake} SSP.`); }
    const { n } = await one("SELECT count(*)::int AS n FROM rooms WHERE host=$1 AND status<>'closed'", [user.id], db);
    if (n >= MAX_HOSTED) throw new AppError(409, `You can have ${MAX_HOSTED} games open at once. Close one first.`);
    await checkJoined(user.id, db);
    const room = await one("INSERT INTO rooms (host,mode,seats,min_players,stake,private,starts_at,currency,game) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id",
      [user.id, r.mode, r.seats, r.min, r.stake, r.private, at, cur, r.game ?? "ludo"], db);
    await db.query("INSERT INTO room_members (room_id,user_id) VALUES ($1,$2)", [room.id, user.id]);
    return { id: room.id as string };
  });
}

export async function joinRoom(user: User, id: string) {
  await tx(async (db) => {
    const r = await lock(db, id);
    const all = await members(id, db);
    if (all.some((m) => m.user_id === user.id)) return;
    if (r.status === "playing") throw new AppError(409, "This round has started. You can join when it ends.");
    await needFunds(user.id, r.stake, r.currency, db);
    await checkJoined(user.id, db);
    if (r.stake && await one(`SELECT 1 FROM user_devices a JOIN user_devices b ON a.device_id=b.device_id
        WHERE a.user_id=$1 AND b.user_id = ANY($2) LIMIT 1`, [user.id, all.map((m) => m.user_id)], db))
      throw new AppError(409, "Another account used on this phone already has a seat. One account per phone in a staked game.");
    if (all.length >= r.seats) {
      const gone = await db.query("DELETE FROM room_members m USING rooms r WHERE r.id=m.room_id AND m.room_id=$1 AND NOT " + HOLDS, [id]);
      if (all.length - (gone.rowCount ?? 0) >= r.seats) throw new AppError(409, "This game is full.");
      await handOver(db, id);
    }
    await db.query("INSERT INTO room_members (room_id,user_id) VALUES ($1,$2)", [id, user.id]);
  });
}
/** Makes sure the host is still in the room, and closes a room with nobody in it. */
async function handOver(db: PoolClient, id: string) {
  const all = await members(id, db);
  if (!all.length) { await close(db, id); return; }
  await db.query("UPDATE rooms SET host=$2 WHERE id=$1 AND host <> ALL($3)", [id, all[0].user_id, all.map((m) => m.user_id)]);
}
/** Starts, keeps or stops the countdown to match who is ready. */
async function countdown(db: PoolClient, r: Room) {
  const n = (await members(r.id, db)).filter((m) => m.ready).length;
  if (n < r.min_players) await db.query("UPDATE rooms SET kickoff_at=NULL WHERE id=$1", [r.id]);
  else if (n === r.seats) await db.query("UPDATE rooms SET kickoff_at=least(kickoff_at, now()+interval '3 seconds') WHERE id=$1", [r.id]);
}

export async function leaveRoom(user: User, id: string) {
  await tx(async (db) => {
    const r = await lock(db, id);
    if (r.match_id && await one("SELECT 1 FROM match_players WHERE match_id=$1 AND user_id=$2 AND out_at IS NULL", [r.match_id, user.id], db))
      throw new AppError(409, "You are playing this round. Resign first, then leave.");
    await db.query("DELETE FROM room_members WHERE room_id=$1 AND user_id=$2", [id, user.id]);
    if (r.status === "playing") return; // the round goes on; an empty room is closed by the sweep
    await handOver(db, id);
    await countdown(db, r);
  });
}
export async function setReady(user: User, id: string, ready: boolean) {
  await tx(async (db) => {
    const r = await lock(db, id);
    if (!(await members(id, db)).some((m) => m.user_id === user.id)) throw new AppError(409, "Take a seat first.");
    if (r.status === "playing") throw new AppError(409, "This round has started. You can play the next one.");
    if (ready) {
      if (r.starts_at.getTime() > Date.now()) throw new AppError(409, "The waiting room opens at the start time.");
      if (await activeMatch(user.id, db)) throw new AppError(409, "Finish your current game first.");
      const t = await one(`SELECT t.name FROM tournament_players p JOIN tournaments t ON t.id=p.tournament_id
        WHERE p.user_id=$1 AND ((t.status='open' AND t.starts_at < now() + interval '15 minutes') OR (t.status='running' AND p.out_round IS NULL)) LIMIT 1`, [user.id], db);
      if (t) throw new AppError(409, `You are playing in ${t.name}. Stay free for your tournament match.`);
      await needFunds(user.id, r.stake, r.currency, db);
      await db.query("UPDATE room_members SET ready=false WHERE user_id=$1 AND room_id<>$2 AND ready", [user.id, id]);
    }
    await db.query("UPDATE room_members SET ready=$3, seen_at=now() WHERE room_id=$1 AND user_id=$2", [id, user.id, ready]);
    await countdown(db, r);
  });
}
/** Any ready player can start the countdown once enough are ready. Others can still get ready while it runs. */
export async function startRoom(user: User, id: string) {
  await tx(async (db) => {
    const r = await lock(db, id);
    if (r.status === "playing") return;
    const ready = (await members(id, db)).filter((m) => m.ready);
    if (!ready.some((m) => m.user_id === user.id)) throw new AppError(409, "Get ready first.");
    if (ready.length < r.min_players) throw new AppError(409, `This game needs at least ${r.min_players} ready players.`);
    await db.query(`UPDATE rooms SET kickoff_at = coalesce(kickoff_at, now() + make_interval(secs => $2)) WHERE id=$1`, [id, ready.length === r.seats ? 3 : COUNTDOWN_SECONDS]);
  });
}

/** Takes the stakes and starts the round. Safe to call from every waiting phone at once. */
async function kickoff(id: string) {
  await tx(async (db) => {
    const r = await one<Room>("SELECT * FROM rooms WHERE id=$1 AND status='open' AND kickoff_at <= now() FOR UPDATE", [id], db);
    if (!r) return;
    const ready = await rows<{ user_id: string }>(`SELECT user_id FROM room_members WHERE room_id=$1 AND ready AND seen_at > now()-interval '${HERE}' ORDER BY user_id`, [id], db);
    await db.query("SELECT 1 FROM users WHERE id = ANY($1) ORDER BY id FOR UPDATE", [ready.map((m) => m.user_id)]);
    const able = await rows<{ id: string }>(`SELECT u.id FROM users u LEFT JOIN accounts a ON a.id = CASE WHEN $3='points' THEN 'user:' || u.id ELSE 'cash:' || $3 || ':' || u.id END
      WHERE u.id = ANY($1) AND u.status='active' AND coalesce(a.balance,0) >= $2
      AND ($3='points' OR (EXISTS (SELECT 1 FROM cash_settings s WHERE s.open AND s.stage=$3) AND EXISTS (SELECT 1 FROM cash_profiles c WHERE c.user_id=u.id AND (c.break_until IS NULL OR c.break_until < now()))))
      AND NOT EXISTS (SELECT 1 FROM match_players p JOIN matches x ON x.id=p.match_id WHERE p.user_id=u.id AND p.out_at IS NULL AND x.status='active')`, [ready.map((m) => m.user_id), r.stake, r.currency], db);
    const players = able.map((u) => u.id);
    await db.query("UPDATE room_members SET ready=false WHERE room_id=$1 AND user_id <> ALL($2)", [id, players]);
    if (players.length < r.min_players) { await db.query("UPDATE rooms SET kickoff_at=NULL WHERE id=$1", [id]); return; }
    for (let i = players.length - 1; i > 0; i--) { const j = randomInt(i + 1); [players[i], players[j]] = [players[j], players[i]]; }
    const counted = !(await tooFamiliar(players, db));
    const matchId = await createMatch(db, { kind: "room", game: r.game, mode: r.mode, players, stake: r.stake, currency: r.currency, counted, rated: r.game === "ludo" && counted && r.stake > 0, roomId: id, round: r.round + 1 });
    await db.query("UPDATE rooms SET status='playing', round=round+1, kickoff_at=NULL, match_id=$2 WHERE id=$1", [id, matchId]);
    await db.query("DELETE FROM room_members WHERE room_id=$1 AND user_id <> ALL($2) AND seen_at < now()-interval '1 minute'", [id, players]);
  });
}
/** Friends may play each other all day, but only the first few rounds count for leaderboards and rating. */
const tooFamiliar = async (players: string[], db: Db) => !!(await one(`SELECT 1 FROM match_players a JOIN match_players b ON b.match_id=a.match_id AND a.user_id < b.user_id
  JOIN matches m ON m.id=a.match_id WHERE a.user_id = ANY($1) AND b.user_id = ANY($1) AND m.counted AND m.kind<>'tournament' AND m.status<>'cancelled' AND m.created_at > now()-interval '24 hours'
  GROUP BY a.user_id, b.user_id HAVING count(*) >= ${RATED_PER_PAIR} LIMIT 1`, [players], db));

export async function viewRoom(id: string, user: User | null) {
  if (user) await rows("UPDATE room_members SET seen_at=now() WHERE room_id=$1 AND user_id=$2 AND seen_at < now()-interval '3 seconds'", [id, user.id]);
  let r = await one<Room>("SELECT * FROM rooms WHERE id=$1", [id]);
  if (!r) throw new AppError(404, "That game does not exist.");
  if (r.status === "open" && r.kickoff_at && r.kickoff_at <= new Date()) { await kickoff(id); r = (await one<Room>("SELECT * FROM rooms WHERE id=$1", [id]))!; }
  const [list, past, playing] = await Promise.all([
    rows(`SELECT u.id,u.username,u.rating,m.ready,(m.seen_at > now()-interval '${HERE}') AS here FROM room_members m JOIN users u ON u.id=m.user_id WHERE m.room_id=$1 ORDER BY m.joined_at, u.id`, [id]),
    rows(`SELECT m.id,m.round,m.status,m.stake,m.fee,u.username AS winner,(SELECT count(*)::int FROM match_players p WHERE p.match_id=m.id) AS players
      FROM matches m LEFT JOIN match_players w ON w.match_id=m.id AND w.seat=m.winner_seat LEFT JOIN users u ON u.id=w.user_id
      WHERE m.room_id=$1 AND m.status<>'active' ORDER BY m.round DESC LIMIT 10`, [id]),
    r.match_id && user ? one("SELECT 1 FROM match_players WHERE match_id=$1 AND user_id=$2 AND out_at IS NULL", [r.match_id, user.id]) : undefined,
  ]);
  return {
    id: r.id, game: r.game, mode: r.mode, seats: r.seats, min: r.min_players, stake: r.stake, currency: r.currency, private: r.private, startsAt: r.starts_at, status: r.status, round: r.round,
    opensInMs: Math.max(0, r.starts_at.getTime() - Date.now()), kickoffInMs: r.kickoff_at ? Math.max(0, r.kickoff_at.getTime() - Date.now()) : null,
    host: list.find((m) => m.id === r.host)?.username ?? null, joined: !!user && list.some((m) => m.id === user.id), matchId: playing ? r.match_id : null,
    members: list.map((m) => ({ username: m.username as string, rating: m.rating as number, ready: m.ready as boolean, here: m.here as boolean, me: m.id === user?.id })),
    past: past.map((p) => ({ id: p.id as string, round: p.round as number, winner: p.winner as string | null, prize: (p.stake * p.players - p.fee) as number })),
  };
}
export type RoomView = Awaited<ReturnType<typeof viewRoom>>;

export interface RoomCard { id: string; game: Game; host: string; rating: number; mode: Mode; seats: number; min_players: number; stake: number; currency: Currency; starts_at: string; round: number; players: number }
const PAGE = 30;
/** Public games with a free seat, soonest first. Pages by position, so it stays fast with any number of games. */
export async function listRooms(f: { seats?: number; max?: number; money?: "cash" | "points"; game?: Game; after?: string }, userId?: string) {
  const [at, id] = f.after?.split("_") ?? [];
  if (f.after && (isNaN(+new Date(at)) || !/^[0-9a-f-]{36}$/.test(id ?? ""))) throw new AppError(400, "Request is not valid.");
  const list = await rows<RoomCard>(`SELECT r.id,r.game,u.username AS host,u.rating,r.mode,r.seats,r.min_players,r.stake,r.currency,to_char(r.starts_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS starts_at,r.round,c.n AS players
    FROM rooms r JOIN users u ON u.id=r.host CROSS JOIN LATERAL (SELECT count(*)::int AS n, coalesce(bool_or(m.seen_at > now()-interval '30 seconds'),false) AS here, coalesce(bool_or(m.user_id=$1),false) AS mine
      FROM room_members m WHERE m.room_id=r.id AND ${HOLDS}) c
    WHERE r.status='open' AND NOT r.private AND (r.currency='points' OR EXISTS (SELECT 1 FROM cash_settings s WHERE s.open AND s.stage=r.currency))
      AND ($6::text IS NULL OR (r.currency='points') = ($6='points')) AND ($7::text IS NULL OR r.game=$7) AND c.n < r.seats AND NOT c.mine AND (c.here OR r.starts_at > now()-interval '2 minutes')
      AND ($2::int IS NULL OR r.seats=$2) AND ($3::int IS NULL OR r.stake<=$3) AND ($4::timestamptz IS NULL OR (r.starts_at,r.id) > ($4,$5::uuid))
    ORDER BY r.starts_at, r.id LIMIT ${PAGE + 1}`, [userId ?? null, f.seats ?? null, f.max ?? null, at ?? null, id ?? null, f.money ?? null, f.game ?? null]);
  const more = list.length > PAGE, page = list.slice(0, PAGE), last = page.at(-1);
  return { rooms: page, next: more && last ? `${last.starts_at}_${last.id}` : null };
}
export const myRooms = (userId: string) => rows<RoomCard & { status: string; joined: true }>(`SELECT r.id,r.game,u.username AS host,u.rating,r.mode,r.seats,r.min_players,r.stake,r.currency,r.starts_at,r.round,r.status,
    (SELECT count(*)::int FROM room_members x WHERE x.room_id=r.id) AS players
  FROM room_members m JOIN rooms r ON r.id=m.room_id JOIN users u ON u.id=r.host WHERE m.user_id=$1 AND r.status<>'closed' ORDER BY r.starts_at LIMIT ${MAX_JOINED}`, [userId]);

/** Closes games nobody turned up for or everybody left. */
export async function sweepRooms() {
  await rows(`UPDATE rooms r SET status='closed', closed_at=now(), kickoff_at=NULL WHERE r.status='open' AND r.starts_at < now()-interval '15 minutes'
    AND NOT EXISTS (SELECT 1 FROM room_members m WHERE m.room_id=r.id AND m.seen_at > now()-interval '10 minutes')`);
}
