import { randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import { nextFixture, record, start, type Campaign, type Score } from "../football/campaign";
import { FORMATIONS } from "../football/engine";
import { configOf, replay, unpack } from "../football/log";
import { matchday, pickEleven, type Player } from "../football/squad";
import { COMPETITIONS, team as findTeam } from "../football/teams";
import type { User } from "./auth";
import { AppError, one, rows, tx, type Db } from "./db";
import { squad } from "./squads";
import { matchEscrow, gameFees, post, wallet } from "./ledger";
import { needFunds } from "./rooms";
import { settings } from "./cash";
import { feeFor, STAKE_MAX, STAKE_MIN, type Currency } from "../rules";

export interface Choice { team: string; form: string; line?: string[] }
/** Someone who has not been heard from for this long has left the game. */
const GONE = "18 seconds", HERE = "8 seconds";
interface Game { id: string; cup_id: string | null; round: number | null; slot: number | null; home: string; away: string | null; home_team: string; away_team: string | null; home_form: string; away_form: string; home_line: Player[]; away_line: Player[] | null; half: number; knockout: boolean; private: boolean; seed: number | null; status: "open" | "ready" | "live" | "done" | "void"; stake: number; currency: Currency; fee: number; strict: boolean; started_at: Date | null; reported_at: Date | null; [k: string]: any }
const lock = (db: Db, id: string) => one<Game>("SELECT *, (home_seen > now()-interval '" + HERE + "') AS home_here, (away_seen > now()-interval '" + HERE + "') AS away_here, (home_seen IS NULL OR home_seen < now()-interval '" + GONE + "') AS home_gone, (away_seen IS NULL OR away_seen < now()-interval '" + GONE + "') AS away_gone, (reported_at < now()-interval '30 seconds') AS waited, (reported_at < now()-interval '60 seconds') AS late, (started_at < now()-interval '20 seconds') AS begun FROM football_games WHERE id=$1 FOR UPDATE", [id], db);
async function eleven(c: Choice): Promise<Player[]> {
  if (!FORMATIONS[c.form]) throw new AppError(400, "Choose a formation.");
  const s = await squad(c.team), chosen = (c.line ?? []).map((n) => s.players.find((p) => p.name === n)).filter(Boolean) as Player[];
  return chosen.length === 11 && new Set(chosen.map((p) => p.name)).size === 11 && chosen[0].pos === "GK" ? matchday(s.players, chosen) : matchday(s.players, pickEleven(s.players, c.form));
}
/** Frees a player who is still attached to an older friendly. */
async function leaveOthers(db: PoolClient, user: string) {
  await db.query("UPDATE football_games SET status='void', end_reason='closed', finished_at=now() WHERE cup_id IS NULL AND home=$1 AND status='open'", [user]);
  const live = await one("SELECT id FROM football_games WHERE status IN ('ready','live') AND cup_id IS NULL AND (home=$1 OR away=$1) LIMIT 1", [user], db);
  if (live) throw new AppError(409, "You are already in a football game. Finish or leave it first.");
}
/** Checks a stake against the limits for its currency. */
async function checkStake(stake: number, cur: Currency) {
  if (!stake) return;
  if (cur === "points") { if (stake < STAKE_MIN || stake > STAKE_MAX) throw new AppError(400, `Stakes are from ${STAKE_MIN} to ${STAKE_MAX} coins.`); return; }
  const s = await settings();
  if (!s.football) throw new AppError(409, "Cash football is not open. You can play for coins.");
  if (stake < s.min_stake || stake > s.max_stake) throw new AppError(400, `Cash stakes are from ${s.min_stake} to ${s.max_stake} SSP.`);
}
const samePhone = async (db: Db, a: string, b: string[]) => !!(await one("SELECT 1 FROM user_devices a JOIN user_devices b ON a.device_id=b.device_id WHERE a.user_id=$1 AND b.user_id = ANY($2) LIMIT 1", [a, b], db));
export async function createGame(user: User, c: Choice & { half: number; knockout: boolean; private: boolean; stake?: number; currency?: Currency }) {
  const line = await eleven(c), stake = c.stake ?? 0, cur = c.currency ?? "points";
  await checkStake(stake, cur);
  return tx(async (db) => {
    await db.query("SELECT 1 FROM users WHERE id=$1 FOR UPDATE", [user.id]);
    await leaveOthers(db, user.id);
    if (stake) await needFunds(user.id, stake, cur, db);
    // A game with a stake must have a winner, and is settled from the server's own record.
    return (await one<{ id: string }>("INSERT INTO football_games (home,home_team,home_form,home_line,half,knockout,private,stake,currency,fee,strict,home_seen) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now()) RETURNING id", [user.id, c.team, c.form, JSON.stringify(line), c.half, c.knockout || stake > 0, c.private, stake, cur, stake ? feeFor(stake, 2) : 0, stake > 0], db))!;
  });
}
export async function joinGame(user: User, id: string, c: Choice) {
  const line = await eleven(c);
  await tx(async (db) => {
    await db.query("SELECT 1 FROM users WHERE id=$1 FOR UPDATE", [user.id]);
    const g = await lock(db, id);
    if (!g) throw new AppError(404, "That game does not exist.");
    if (g.home === user.id || g.away === user.id) return;
    if (g.status !== "open") throw new AppError(409, "Someone else has already joined this game.");
    await leaveOthers(db, user.id);
    if (g.stake) { if (g.currency !== "points" && !(await settings(db)).football) throw new AppError(409, "Cash football is closed."); await needFunds(user.id, g.stake, g.currency, db); if (await samePhone(db, user.id, [g.home])) throw new AppError(409, "The other player has used this phone. One account per phone in a game with a stake."); }
    await db.query("UPDATE football_games SET away=$2, away_team=$3, away_form=$4, away_line=$5, away_seen=now(), status='ready' WHERE id=$1", [id, user.id, c.team, c.form, JSON.stringify(line)]);
  });
}
/** Changes the formation and players before a cup game starts. */
export async function setLine(user: User, id: string, c: Omit<Choice, "team">) {
  const g = await one<Game>("SELECT * FROM football_games WHERE id=$1", [id]), side = g?.home === user.id ? "home" : g?.away === user.id ? "away" : null;
  if (!g || !side) throw new AppError(404, "That game does not exist.");
  const line = await eleven({ ...c, team: g[`${side}_team`] as string });
  const r = await one(`UPDATE football_games SET ${side}_form=$2, ${side}_line=$3 WHERE id=$1 AND status IN ('open','ready') RETURNING id`, [id, c.form, JSON.stringify(line)]);
  if (!r) throw new AppError(409, "The game has started.");
}
async function finish(db: PoolClient, g: Game, r: { home: number; away: number; pens?: Score | null; winner: 0 | 1 | null; goals?: unknown; stats?: unknown }, reason: string) {
  await db.query("UPDATE football_games SET status='done', home_goals=$2, away_goals=$3, pens=$4, winner=$5, goals=$6, stats=$7, end_reason=$8, finished_at=now() WHERE id=$1",
    [g.id, r.home, r.away, r.pens ? JSON.stringify(r.pens) : null, r.winner, JSON.stringify(r.goals ?? []), r.stats ? JSON.stringify(r.stats) : null, reason]);
  if (g.stake) { const pot = g.stake * 2, to = r.winner === 0 ? g.home : g.away!; await post(db, r.winner === null ? { kind: "refund", ref: `settle:${g.id}`, memo: "Football stake returned", currency: g.currency, legs: [[matchEscrow(g.id), -pot], [wallet(g.currency, g.home), g.stake], [wallet(g.currency, g.away!), g.stake]] } : { kind: "prize", ref: `settle:${g.id}`, memo: "Won at football", currency: g.currency, legs: [[matchEscrow(g.id), -pot], [wallet(g.currency, to), pot - g.fee], [gameFees(g.currency), g.fee]] }); }
  if (g.cup_id) await advance(db, g.cup_id, g.round!);
}
/** Ends a game with no result and gives any stakes back. */
async function cancelGame(db: PoolClient, g: Game, reason: string) {
  if (g.stake && g.status === "live") await post(db, { kind: "refund", ref: `settle:${g.id}`, memo: "Football stake returned", currency: g.currency, legs: [[matchEscrow(g.id), -2 * g.stake], [wallet(g.currency, g.home), g.stake], [wallet(g.currency, g.away!), g.stake]] });
  await db.query("UPDATE football_games SET status='void', end_reason=$2, finished_at=now() WHERE id=$1", [g.id, reason]);
}
/** The inputs the server wrote down for each player. */
async function written(db: Db, id: string): Promise<[number[], number[]]> {
  const out: [number[], number[]] = [[], []];
  for (const r of await rows<{ seat: 0 | 1; start: number; data: string }>("SELECT seat,start,data FROM football_inputs WHERE game_id=$1 ORDER BY seat,start", [id], db)) if (r.start === out[r.seat].length) out[r.seat].push(...unpack(r.data));
  return out;
}
/** Settles a strict game from the server's record. If play stopped, the player whose phone went quiet first loses. */
async function settleStrict(db: PoolClient, g: Game, stopped: boolean) {
  const [a, b] = await written(db, g.id); let r = null; try { r = replay(g.seed!, configOf(g), a, b); } catch { /* unreadable */ }
  if (r) return finish(db, g, r, "played");
  if (!stopped) return;
  if (Math.abs(a.length - b.length) >= 10) { const w = a.length > b.length ? 0 : 1; return finish(db, g, { home: w ? 0 : 3, away: w ? 3 : 0, winner: w }, "left"); }
  if (g.cup_id) { await db.query("DELETE FROM football_inputs WHERE game_id=$1", [g.id]); await db.query("DELETE FROM football_reports WHERE game_id=$1", [g.id]); await db.query("UPDATE football_games SET status='ready', seed=NULL, started_at=NULL, reported_at=NULL WHERE id=$1", [g.id]); }
  else await cancelGame(db, g, "stopped");
}
/** Settles a game that has reports, or whose players have gone. Call with the game locked. */
async function settle(db: PoolClient, g: Game) {
  if (g.status === "live" && g.strict) {
    const quiet = await one("SELECT coalesce(max(at),'epoch') < now()-interval '45 seconds' AS q FROM football_inputs WHERE game_id=$1", [g.id], db), n = await one("SELECT count(*)::int AS n FROM football_reports WHERE game_id=$1", [g.id], db);
    const stopped = quiet.q && +new Date() - +new Date(g.started_at!) > 90000;
    if (n.n || stopped) await settleStrict(db, g, stopped);
  } else if (g.status === "live") {
    const reps = await rows<{ seat: number; result: any }>("SELECT seat,result FROM football_reports WHERE game_id=$1 ORDER BY seat", [g.id], db);
    if (reps.length === 2) {
      const [a, b] = reps.map((r) => r.result);
      if (JSON.stringify([a.home, a.away, a.pens]) === JSON.stringify([b.home, b.away, b.pens])) await finish(db, g, a, "played");
      else if (g.cup_id) { await db.query("DELETE FROM football_reports WHERE game_id=$1", [g.id]); await db.query("UPDATE football_games SET status='ready', seed=NULL, started_at=NULL, reported_at=NULL WHERE id=$1", [g.id]); }
      else await db.query("UPDATE football_games SET status='void', end_reason='disagreed', finished_at=now() WHERE id=$1", [g.id]);
    } else if (reps.length === 1 && g.waited) await finish(db, g, reps[0].result, "played");
    else if (!reps.length && g.begun && g.home_gone && g.away_gone && +new Date() - +new Date(g.started_at!) > 180000) {
      if (g.cup_id) await db.query("UPDATE football_games SET status='ready', seed=NULL, started_at=NULL WHERE id=$1", [g.id]);
      else await db.query("UPDATE football_games SET status='void', end_reason='left', finished_at=now() WHERE id=$1", [g.id]);
    }
  } else if (g.status === "ready" && !g.cup_id && g.home_gone && g.away_gone) await db.query("UPDATE football_games SET status='void', end_reason='left', finished_at=now() WHERE id=$1", [g.id]);
}
/** Takes both stakes and starts the match, or closes the game if someone can no longer pay. */
async function kickOff(db: PoolClient, g: Game) {
  if (g.stake) {
    const poor = await one("SELECT count(*)::int AS n FROM accounts WHERE id = ANY($1) AND balance >= $2", [[wallet(g.currency, g.home), wallet(g.currency, g.away!)], g.stake], db);
    if (poor.n < 2) return cancelGame(db, g, "funds");
    await post(db, { kind: "stake", ref: `stake:${g.id}`, memo: "Football stake", currency: g.currency, legs: [[wallet(g.currency, g.home), -g.stake], [wallet(g.currency, g.away!), -g.stake], [matchEscrow(g.id), 2 * g.stake]] });
  }
  await db.query("UPDATE football_games SET status='live', seed=$2, started_at=now() WHERE id=$1", [g.id, randomInt(1, 2 ** 31 - 1)]);
}
export async function viewGame(id: string, user?: User | null) {
  const g = await tx(async (db) => {
    let x = await lock(db, id);
    if (!x) throw new AppError(404, "That game does not exist.");
    const side = user ? (x.home === user.id ? "home" : x.away === user.id ? "away" : null) : null;
    if (side && ["open", "ready", "live"].includes(x.status)) { await db.query(`UPDATE football_games SET ${side}_seen=now() WHERE id=$1`, [id]); x[`${side}_here`] = true; x[`${side}_gone`] = false; }
    if (x.status === "ready" && x.home_here && x.away_here) await kickOff(db, x);
    else await settle(db, x);
    return (await one<Game>(`SELECT g.*,h.username AS home_name,a.username AS away_name,(g.home_seen > now()-interval '${HERE}') AS home_here,(g.away_seen > now()-interval '${HERE}') AS away_here FROM football_games g JOIN users h ON h.id=g.home LEFT JOIN users a ON a.id=g.away WHERE g.id=$1`, [id], db))!;
  });
  const seat = user ? (g.home === user.id ? 0 : g.away === user.id ? 1 : null) : null;
  return {
    id: g.id, cup: g.cup_id, round: g.round, half: g.half, knockout: g.knockout, private: g.private, status: g.status, stake: g.stake, currency: g.currency, prize: g.stake * 2 - g.fee, strict: g.strict, seat, seed: seat === null ? null : g.seed, endReason: g.end_reason,
    home: { name: g.home_name as string, team: g.home_team, form: g.home_form, line: g.home_line, here: !!g.home_here }, away: g.away ? { name: g.away_name as string, team: g.away_team!, form: g.away_form, line: g.away_line!, here: !!g.away_here } : null,
    result: g.status === "done" ? { home: g.home_goals as number, away: g.away_goals as number, pens: g.pens as Score | null, winner: g.winner as 0 | 1 | null, goals: g.goals as { by: number; minute: number; team: number }[], stats: g.stats } : null,
  };
}
export type GameView = Awaited<ReturnType<typeof viewGame>>;
/** Takes the inputs of both players and plays the match again here, so a score cannot simply be typed in. */
export async function report(user: User, id: string, logs: [string, string], speed?: object) {
  const g = await one<Game>("SELECT * FROM football_games WHERE id=$1", [id]), seat = g?.home === user.id ? 0 : g?.away === user.id ? 1 : null;
  if (!g || seat === null) throw new AppError(404, "That game does not exist.");
  if (g.status !== "live") return;
  if (g.strict) {
    await tx(async (db) => { const x = await lock(db, id); if (x!.status !== "live") return; await db.query("INSERT INTO football_reports (game_id,seat,result,speed) VALUES ($1,$2,'{}',$3) ON CONFLICT DO NOTHING", [id, seat, speed ? JSON.stringify(speed) : null]); await db.query("UPDATE football_games SET reported_at=coalesce(reported_at,now()) WHERE id=$1", [id]); await settle(db, (await lock(db, id))!); });
    return;
  }
  let r; try { r = replay(g.seed!, configOf(g), unpack(logs[0]), unpack(logs[1])); } catch { r = null; }
  if (!r) throw new AppError(400, "The match did not reach full time.");
  await tx(async (db) => {
    const x = await lock(db, id); if (x!.status !== "live") return;
    await db.query("INSERT INTO football_reports (game_id,seat,result,speed) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING", [id, seat, JSON.stringify(r), speed ? JSON.stringify(speed) : null]);
    await db.query("UPDATE football_games SET reported_at=coalesce(reported_at,now()) WHERE id=$1", [id]);
    await settle(db, (await lock(db, id))!);
  });
}
/** Leaves a game. Leaving a match that has started gives it to the other player, 3-0. */
export async function leaveGame(user: User, id: string) {
  await tx(async (db) => {
    const g = await lock(db, id), seat = g?.home === user.id ? 0 : g?.away === user.id ? 1 : null;
    if (!g || seat === null) throw new AppError(404, "That game does not exist.");
    if (g.status === "live") await finish(db, g, { home: seat ? 3 : 0, away: seat ? 0 : 3, winner: seat ? 0 : 1 }, "left");
    else if (g.cup_id) return;
    else if (g.status === "ready" && seat === 1) await db.query("UPDATE football_games SET away=NULL, away_team=NULL, away_line=NULL, away_seen=NULL, status='open' WHERE id=$1", [id]);
    else if (g.status === "open" || g.status === "ready") await db.query("UPDATE football_games SET status='void', end_reason='closed', finished_at=now() WHERE id=$1", [id]);
  });
}
/** Claims the win when the other player has disappeared during a match. */
export async function claim(user: User, id: string) {
  await tx(async (db) => {
    const g = await lock(db, id), seat = g?.home === user.id ? 0 : g?.away === user.id ? 1 : null;
    if (!g || seat === null) throw new AppError(404, "That game does not exist.");
    if (g.status !== "live") return;
    if (g.strict) {
      // Judged by whose inputs stopped reaching the server, not by who says so.
      const t = await one("SELECT coalesce(max(at) FILTER (WHERE seat=$2),'epoch') < now()-interval '20 seconds' AS them, (SELECT coalesce(sum(len),0) FROM football_inputs WHERE game_id=$1 AND seat=$2)::int AS theirs, (SELECT coalesce(sum(len),0) FROM football_inputs WHERE game_id=$1 AND seat<>$2)::int AS mine FROM football_inputs WHERE game_id=$1", [id, 1 - seat], db);
      if (!g.begun || !t.them || t.mine - t.theirs < 10) throw new AppError(409, "The other player is still connected.");
      return settleStrict(db, g, true);
    }
    if (!(seat ? g.home_gone : g.away_gone) || !g.begun) throw new AppError(409, "The other player is still connected.");
    await finish(db, g, { home: seat ? 0 : 3, away: seat ? 3 : 0, winner: seat as 0 | 1 }, "left");
  });
}
export const listGames = () => rows(`SELECT g.id,u.username AS host,g.home_team AS team,g.half,g.knockout,g.stake,g.currency,(g.home_seen > now()-interval '20 seconds') AS here,g.created_at FROM football_games g JOIN users u ON u.id=g.home
  WHERE g.status='open' AND NOT g.private AND g.home_seen > now()-interval '15 minutes' ORDER BY here DESC, g.created_at DESC LIMIT 30`);
/** The football game a player should be sent to, if there is one. */
export const activeFootball = (user: string) => one<{ id: string; status: string; cup: string | null }>("SELECT id,status,cup_id AS cup FROM football_games WHERE (home=$1 OR away=$1) AND (status IN ('ready','live') OR (status='open' AND home_seen > now()-interval '15 minutes')) ORDER BY (status='live') DESC,(status='ready') DESC,created_at DESC LIMIT 1", [user]);

/* Cups */
const compTeams = (id: string) => COMPETITIONS.find((c) => c.id === id)?.teams;
export async function createCup(user: User, c: { competition: string; size: number; half: number; private: boolean; team: string; stake?: number; currency?: Currency }) {
  if (!compTeams(c.competition)?.includes(c.team)) throw new AppError(400, "Choose a team from this competition.");
  await squad(c.team); const stake = c.stake ?? 0, cur = c.currency ?? "points"; await checkStake(stake, cur);
  return tx(async (db) => {
    await db.query("SELECT 1 FROM users WHERE id=$1 FOR UPDATE", [user.id]);
    if (stake) await needFunds(user.id, stake, cur, db);
    const n = await one("SELECT count(*)::int AS n FROM football_cups WHERE host=$1 AND status='open'", [user.id], db);
    if (n.n >= 3) throw new AppError(409, "You already have 3 cups waiting for players.");
    const cup = (await one<{ id: string }>("INSERT INTO football_cups (host,competition,size,half,private,stake,currency,fee) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id", [user.id, c.competition, c.size, c.half, c.private, stake, cur, stake ? feeFor(stake, c.size) : 0], db))!;
    await db.query("INSERT INTO football_cup_players (cup_id,user_id,team) VALUES ($1,$2,$3)", [cup.id, user.id, c.team]);
    return cup;
  });
}
async function cupGame(db: PoolClient, cup: any, round: number, slot: number, a: any, b: any) {
  const line = async (t: string) => { const all = (await one("SELECT players FROM squads WHERE team=$1", [t], db)).players; return JSON.stringify(matchday(all, pickEleven(all, "4-3-3"))); };
  await db.query("INSERT INTO football_games (cup_id,round,slot,home,away,home_team,away_team,home_line,away_line,half,knockout,private,status,strict) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,true,'ready',$11) ON CONFLICT DO NOTHING",
    [cup.id, round, slot, a.user_id, b.user_id, a.team, b.team, await line(a.team), await line(b.team), cup.half, cup.stake > 0]);
}
export async function joinCup(user: User, id: string, team: string) {
  await squad(team);
  await tx(async (db) => {
    const cup = await one("SELECT * FROM football_cups WHERE id=$1 FOR UPDATE", [id], db);
    if (!cup) throw new AppError(404, "That cup does not exist.");
    const ps = await rows("SELECT * FROM football_cup_players WHERE cup_id=$1 ORDER BY joined_at", [id], db);
    if (ps.some((p) => p.user_id === user.id)) return;
    if (cup.status !== "open") throw new AppError(409, "This cup is full.");
    if (!compTeams(cup.competition)?.includes(team)) throw new AppError(400, "Choose a team from this competition.");
    if (ps.some((p) => p.team === team)) throw new AppError(409, "Someone already has that team.");
    if (cup.stake) { if (cup.currency !== "points" && !(await settings(db)).football) throw new AppError(409, "Cash football is closed."); await needFunds(user.id, cup.stake, cup.currency, db); if (await samePhone(db, user.id, ps.map((p) => p.user_id))) throw new AppError(409, "Another account used on this phone is already in this cup."); }
    await db.query("INSERT INTO football_cup_players (cup_id,user_id,team) VALUES ($1,$2,$3)", [id, user.id, team]);
    ps.push({ user_id: user.id, team });
    if (ps.length < cup.size) return;
    if (cup.stake) {
      // Everyone pays when the cup fills. Anyone who can no longer pay loses the place, and it stays open.
      const ok = new Set((await rows("SELECT id FROM accounts WHERE id = ANY($1) AND balance >= $2", [ps.map((p) => wallet(cup.currency, p.user_id)), cup.stake], db)).map((r) => r.id)), short = ps.filter((p) => !ok.has(wallet(cup.currency, p.user_id)));
      if (short.length) { await db.query("DELETE FROM football_cup_players WHERE cup_id=$1 AND user_id = ANY($2)", [id, short.map((p) => p.user_id)]); return; }
      await post(db, { kind: "stake", ref: `stake:${id}`, memo: "Football cup entry", currency: cup.currency, legs: [...ps.map((p) => [wallet(cup.currency, p.user_id), -cup.stake] as [string, number]), [matchEscrow(id), cup.stake * cup.size]] });
    }
    for (let i = ps.length - 1; i > 0; i--) { const j = randomInt(i + 1); [ps[i], ps[j]] = [ps[j], ps[i]]; }
    for (const [i, p] of ps.entries()) await db.query("UPDATE football_cup_players SET slot=$3 WHERE cup_id=$1 AND user_id=$2", [id, p.user_id, i]);
    await db.query("UPDATE football_cups SET status='running' WHERE id=$1", [id]);
    for (let i = 0; i < ps.length; i += 2) await cupGame(db, cup, 1, i / 2, ps[i], ps[i + 1]);
  });
}
export async function leaveCup(user: User, id: string) {
  await tx(async (db) => {
    const cup = await one("SELECT * FROM football_cups WHERE id=$1 FOR UPDATE", [id], db);
    if (!cup || cup.status !== "open") throw new AppError(409, "This cup has started.");
    if (cup.host === user.id) await db.query("UPDATE football_cups SET status='cancelled', finished_at=now() WHERE id=$1", [id]);
    else await db.query("DELETE FROM football_cup_players WHERE cup_id=$1 AND user_id=$2", [id, user.id]);
  });
}
async function advance(db: PoolClient, id: string, round: number) {
  const cup = await one("SELECT * FROM football_cups WHERE id=$1 FOR UPDATE", [id], db), games = await rows<Game>("SELECT * FROM football_games WHERE cup_id=$1 AND round=$2 ORDER BY slot", [id, round], db);
  const won = (g: Game) => (g.winner === 0 ? { user_id: g.home, team: g.home_team } : { user_id: g.away, team: g.away_team });
  if (games.length === 1) { if (games[0].status === "done") { const w = won(games[0]).user_id!; await db.query("UPDATE football_cups SET status='finished', winner=$2, finished_at=now() WHERE id=$1", [id, w]); if (cup.stake) await post(db, { kind: "prize", ref: `settle:${id}`, memo: "Won a football cup", currency: cup.currency, legs: [[matchEscrow(id), -cup.stake * cup.size], [wallet(cup.currency, w), cup.stake * cup.size - cup.fee], [gameFees(cup.currency), cup.fee]] }); } return; }
  for (let i = 0; i < games.length; i += 2) if (games[i].status === "done" && games[i + 1].status === "done") await cupGame(db, cup, round + 1, i / 2, won(games[i]), won(games[i + 1]));
}
export const listCups = (user?: string) => rows(`SELECT c.id,c.competition,c.size,c.half,c.status,c.stake,c.currency,u.username AS host,w.username AS winner,count(p.user_id)::int AS players,coalesce(bool_or(p.user_id=$1),false) AS mine
  FROM football_cups c JOIN users u ON u.id=c.host LEFT JOIN users w ON w.id=c.winner LEFT JOIN football_cup_players p ON p.cup_id=c.id
  WHERE c.status IN ('open','running') OR c.finished_at > now()-interval '7 days' AND c.status='finished' GROUP BY c.id,u.username,w.username
  HAVING NOT c.private AND c.status='open' OR bool_or(p.user_id=$1) ORDER BY (c.status='running') DESC,(c.status='open') DESC,c.created_at DESC LIMIT 30`, [user ?? null]);
export async function viewCup(id: string, user?: string) {
  const cup = await one("SELECT c.id,c.competition,c.size,c.half,c.status,c.stake,c.currency,c.fee,c.private,(c.host=$2) AS host,w.username AS winner FROM football_cups c LEFT JOIN users w ON w.id=c.winner WHERE c.id=$1", [id, user ?? null]);
  if (!cup) throw new AppError(404, "That cup does not exist.");
  const [players, games] = await Promise.all([
    rows("SELECT u.username,p.team,(u.id=$2) AS me FROM football_cup_players p JOIN users u ON u.id=p.user_id WHERE p.cup_id=$1 ORDER BY p.slot NULLS LAST,p.joined_at", [id, user ?? null]),
    rows("SELECT g.id,g.round,g.slot,g.status,g.home_team,g.away_team,g.home_goals,g.away_goals,g.pens,g.winner,h.username AS home,a.username AS away,coalesce($2 IN (g.home,g.away),false) AS mine FROM football_games g JOIN users h ON h.id=g.home JOIN users a ON a.id=g.away WHERE g.cup_id=$1 ORDER BY g.round,g.slot", [id, user ?? null]),
  ]);
  return { ...cup, players, games };
}

/* Competitions against the computer */
export async function startCampaign(user: User, c: { competition: string; team: string; level: 0 | 1 | 2; half: number; twice: boolean }) {
  if (!compTeams(c.competition)?.includes(c.team)) throw new AppError(400, "Choose a team from this competition.");
  await squad(c.team);
  const state = start(c.competition, c.team, c.level, c.half, c.twice, randomInt(1, 2 ** 31 - 1));
  await rows("DELETE FROM football_campaigns WHERE user_id=$1 AND id IN (SELECT id FROM football_campaigns WHERE user_id=$1 ORDER BY updated_at DESC OFFSET 9)", [user.id]);
  return (await one<{ id: string }>("INSERT INTO football_campaigns (user_id,competition,team,state) VALUES ($1,$2,$3,$4) RETURNING id", [user.id, c.competition, c.team, JSON.stringify(state)]))!;
}
export const myCampaigns = (user: string) => rows("SELECT id,competition,team,done,(state->>'champion') AS champion,updated_at FROM football_campaigns WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 10", [user]);
export async function campaign(user: User, id: string) {
  const c = await one<{ id: string; state: Campaign }>("SELECT id,state FROM football_campaigns WHERE id=$1 AND user_id=$2", [id, user.id]);
  if (!c) throw new AppError(404, "That competition does not exist.");
  return c;
}
export async function recordCampaign(user: User, id: string, round: number, score: Score, pens?: Score) {
  await tx(async (db) => {
    const c = await one<{ state: Campaign }>("SELECT state FROM football_campaigns WHERE id=$1 AND user_id=$2 FOR UPDATE", [id, user.id], db);
    if (!c) throw new AppError(404, "That competition does not exist.");
    if (nextFixture(c.state)?.round !== round) return; // already stored
    let s; try { s = record(c.state, score, pens); } catch { throw new AppError(400, "That result is not valid."); }
    await db.query("UPDATE football_campaigns SET state=$2, done=$3, updated_at=now() WHERE id=$1", [id, JSON.stringify(s), s.champion !== null]);
  });
}
export async function quitCampaign(user: User, id: string) { await rows("DELETE FROM football_campaigns WHERE id=$1 AND user_id=$2", [id, user.id]); }

/** Closes games nobody is in, and cup games left unplayed for two days. */
export async function sweepFootball() {
  await rows("UPDATE football_games SET status='void', end_reason='left', finished_at=now() WHERE status='open' AND home_seen < now()-interval '2 hours'");
  for (const { id } of await rows("SELECT id FROM football_games WHERE status='live' AND greatest(home_seen,away_seen) < now()-interval '1 minute' OR status='ready' AND cup_id IS NULL AND greatest(home_seen,away_seen) < now()-interval '1 minute' LIMIT 20")) await tx(async (db) => { const g = await lock(db, id); if (g) await settle(db, g); });
  for (const { id } of await rows("SELECT id FROM football_games WHERE status='ready' AND cup_id IS NOT NULL AND created_at < now()-interval '2 days' LIMIT 20")) await tx(async (db) => {
    const g = await lock(db, id); if (g?.status !== "ready") return;
    const w = +(g.away_seen ?? 0) > +(g.home_seen ?? 0) ? 1 : +(g.home_seen ?? 0) > +(g.away_seen ?? 0) ? 0 : (randomInt(2) as 0 | 1); await finish(db, g, { home: w ? 0 : 3, away: w ? 3 : 0, winner: w }, "unplayed");
  });
}
/** The week's table: 3 points a win, 1 a draw, for games that were played or won by the other player leaving. */
export const footballLeaders = (user?: string) => rows(`SELECT u.username,sum(x.pts)::int AS score,count(*)::int AS played,count(*) FILTER (WHERE x.pts=3)::int AS wins,rank() OVER (ORDER BY sum(x.pts) DESC)::int AS place,(u.id=$1) AS me FROM (
    SELECT home AS id,CASE WHEN winner=0 THEN 3 WHEN winner IS NULL THEN 1 ELSE 0 END AS pts FROM football_games WHERE status='done' AND finished_at > date_trunc('week', now() AT TIME ZONE 'Africa/Juba') AT TIME ZONE 'Africa/Juba'
    UNION ALL SELECT away,CASE WHEN winner=1 THEN 3 WHEN winner IS NULL THEN 1 ELSE 0 END FROM football_games WHERE status='done' AND finished_at > date_trunc('week', now() AT TIME ZONE 'Africa/Juba') AT TIME ZONE 'Africa/Juba') x
  JOIN users u ON u.id=x.id WHERE u.status='active' GROUP BY u.id HAVING sum(x.pts)>0 ORDER BY place,u.username LIMIT 100`, [user ?? null]);

/** For the admin: football being played now, and stopping a game with the stakes returned. */
export const liveFootball = () => rows(`SELECT g.id,g.status,g.stake,g.currency,g.started_at,g.cup_id,h.username AS home,a.username AS away FROM football_games g JOIN users h ON h.id=g.home LEFT JOIN users a ON a.id=g.away WHERE g.status='live' ORDER BY g.started_at LIMIT 50`);
export async function adminStop(admin: User, id: string, reason: string) {
  await tx(async (db) => { const g = await lock(db, id); if (!g || g.status !== "live") throw new AppError(409, "That game is not being played."); if (g.cup_id) throw new AppError(409, "A cup game needs a winner. It is replayed or settled by itself."); await cancelGame(db, g, "admin"); await db.query("INSERT INTO audit_log (admin_id,action,target,detail) VALUES ($1,'Stopped football game',$2,$3)", [admin.id, id, reason]); });
}
export const myFootball = (user: string) => rows(`SELECT g.id,g.home_team,g.away_team,g.home_goals,g.away_goals,g.pens,g.stake,g.currency,g.finished_at,(g.home=$1) AS at_home,CASE WHEN g.winner IS NULL THEN NULL ELSE (g.winner=0)=(g.home=$1) END AS won,u.username AS other FROM football_games g JOIN users u ON u.id=CASE WHEN g.home=$1 THEN g.away ELSE g.home END WHERE $1 IN (g.home,g.away) AND g.status='done' ORDER BY g.finished_at DESC LIMIT 20`, [user]);
