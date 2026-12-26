import { AppError, one, rows, tx } from "./db";
import { ISSUE, audit, post, userAccount } from "./ledger";
import { DAILY_POINTS, MIN_GAMES_FOR_BOARD, type Game } from "../rules";
import { activeMatch, sweepMatches } from "./matches";
import { sweepRooms } from "./rooms";
import { cashStatus, sweepCash } from "./cash";
import { activeFootball, myFootball, sweepFootball } from "./football";
import { tickTournaments } from "./tournaments";
import { resetRecovery, type User } from "./auth";

const today = "(now() AT TIME ZONE 'Africa/Juba')::date";
let lastTick = 0;
/** Background upkeep, driven by normal traffic because free hosting has no frequent scheduler. */
export async function tick(force = false) {
  if (!force && Date.now() - lastTick < 8000) return;
  lastTick = Date.now();
  await sweepMatches();
  await sweepRooms();
  await sweepCash();
  await tickTournaments();
  await sweepFootball();
}
export async function me(user: User) {
  await tick().catch((e) => console.error("tick", e));
  const [u, match, next, room, cash, football] = await Promise.all([
    one(`SELECT u.username,u.role,u.rating,u.ranked_games,u.wins,u.losses,u.score::int AS score,a.balance,(u.bonus_on IS DISTINCT FROM ${today}) AS daily
      FROM users u JOIN accounts a ON a.user_id=u.id WHERE u.id=$1`, [user.id]),
    activeMatch(user.id),
    one(`SELECT t.id,t.name,t.starts_at,t.status FROM tournaments t JOIN tournament_players p ON p.tournament_id=t.id
      WHERE p.user_id=$1 AND p.out_round IS NULL AND t.status IN ('open','running') ORDER BY t.starts_at LIMIT 1`, [user.id]),
    one(`SELECT r.id,r.starts_at,r.stake,r.currency,r.game,(r.starts_at <= now()) AS open FROM room_members m JOIN rooms r ON r.id=m.room_id
      WHERE m.user_id=$1 AND r.status='open' AND r.starts_at < now()+interval '1 hour' ORDER BY r.starts_at LIMIT 1`, [user.id]),
    cashStatus(user.id),
    activeFootball(user.id),
  ]);
  return { user: u, match: match ?? null, tournament: next ?? null, room: room ?? null, football: football ?? null, cash, dailyPoints: DAILY_POINTS };
}
export async function claimDaily(user: User) {
  await tx(async (db) => {
    const r = await db.query(`UPDATE users SET bonus_on=${today} WHERE id=$1 AND bonus_on IS DISTINCT FROM ${today} RETURNING bonus_on::text`, [user.id]);
    if (!r.rowCount) throw new AppError(409, "You have already collected today's coins. Come back tomorrow.");
    await post(db, { kind: "daily", ref: `daily:${user.id}:${r.rows[0].bonus_on}`, memo: "Daily coins", legs: [[ISSUE, -DAILY_POINTS], [userAccount(user.id), DAILY_POINTS]] });
  });
}
export async function profile(user: User) {
  const [football, history, points] = await Promise.all([
    myFootball(user.id),
    rows(`SELECT m.id,m.game,m.kind,m.mode,m.stake,m.currency,m.fee,m.status,m.finished_at,(me.seat=m.winner_seat) AS won,me.delta,me.score,me.place,
        (SELECT string_agg(u.username, ', ' ORDER BY p.seat) FROM match_players p JOIN users u ON u.id=p.user_id WHERE p.match_id=m.id AND p.user_id<>$1) AS opponents
      FROM match_players me JOIN matches m ON m.id=me.match_id WHERE me.user_id=$1 AND m.status IN ('finished','cancelled') ORDER BY m.created_at DESC LIMIT 30`, [user.id]),
    rows(`SELECT e.id,t.kind,t.memo,e.amount,e.balance_after,t.created_at FROM ledger_entries e JOIN ledger_tx t ON t.id=e.tx_id
      WHERE e.account_id=$1 ORDER BY e.id DESC LIMIT 40`, [userAccount(user.id)]),
  ]);
  return { football, history, points };
}
export async function leaderboard(board: "week" | "rating", userId?: string, game: Game = "ludo") {
  const list = board === "rating"
    ? await rows(`SELECT id,username,rating,wins,ranked_games AS played, rank() OVER (ORDER BY rating DESC)::int AS place FROM users
        WHERE status='active' AND ranked_games >= ${MIN_GAMES_FOR_BOARD} ORDER BY rating DESC, username LIMIT 100`)
    : await rows(`WITH g AS (
          SELECT p.user_id AS id, p.seat=m.winner_seat AS won, p.score FROM matches m JOIN match_players p ON p.match_id=m.id
          WHERE m.status='finished' AND m.game=$1 AND m.counted AND m.finished_at >= date_trunc('week', now() AT TIME ZONE 'Africa/Juba') AT TIME ZONE 'Africa/Juba')
        SELECT u.id,u.username,u.rating,sum(g.score)::int AS score,count(*) FILTER (WHERE won)::int AS wins,count(*)::int AS played,
          rank() OVER (ORDER BY sum(g.score) DESC)::int AS place
        FROM g JOIN users u ON u.id=g.id WHERE u.status='active' GROUP BY u.id HAVING sum(g.score) > 0 ORDER BY place, username LIMIT 100`, [game]);
  return list.map(({ id, ...r }) => ({ ...r, me: id === userId }));
}
export async function listTournaments(userId?: string) {
  await tick().catch((e) => console.error("tick", e));
  return rows(`SELECT t.id,t.name,t.mode,t.entry,t.bonus,t.min_players,t.max_players,t.starts_at,t.status,t.round,t.rounds,w.username AS winner,
      count(p.user_id)::int AS players, coalesce(bool_or(p.user_id=$1),false) AS joined
    FROM tournaments t LEFT JOIN tournament_players p ON p.tournament_id=t.id LEFT JOIN users w ON w.id=t.winner
    WHERE t.status IN ('open','running') OR t.finished_at > now()-interval '30 days'
    GROUP BY t.id,w.username ORDER BY (t.status='running') DESC,(t.status='open') DESC, CASE WHEN t.status='open' THEN t.starts_at END, t.finished_at DESC LIMIT 30`, [userId ?? null]);
}
export async function showTournament(id: string, userId?: string) {
  await tick().catch((e) => console.error("tick", e));
  const t = await one(`SELECT t.id,t.name,t.mode,t.entry,t.bonus,t.min_players,t.max_players,t.starts_at,t.status,t.round,t.rounds,w.username AS winner
    FROM tournaments t LEFT JOIN users w ON w.id=t.winner WHERE t.id=$1`, [id]);
  if (!t) throw new AppError(404, "That tournament does not exist.");
  const [players, matches] = await Promise.all([
    rows(`SELECT u.username,u.rating,p.position,p.out_round,p.prize,(u.id=$2) AS me FROM tournament_players p JOIN users u ON u.id=p.user_id
      WHERE p.tournament_id=$1 ORDER BY (p.out_round IS NULL) DESC, p.out_round DESC, u.rating DESC`, [id, userId ?? null]),
    rows(`SELECT m.id,m.round,m.status,m.winner_seat,a.username AS a,b.username AS b,($2::uuid IN (x.user_id,y.user_id)) AS mine FROM matches m
      JOIN match_players x ON x.match_id=m.id AND x.seat=0 JOIN users a ON a.id=x.user_id JOIN match_players y ON y.match_id=m.id AND y.seat=1 JOIN users b ON b.id=y.user_id
      WHERE m.tournament_id=$1 ORDER BY m.round, m.created_at, m.id`, [id, userId ?? "00000000-0000-0000-0000-000000000000"]),
  ]);
  return { tournament: t, players, matches };
}

// ---- Admin ----
export const log = (admin: User, action: string, target?: string, detail?: string) =>
  rows("INSERT INTO audit_log (admin_id,action,target,detail) VALUES ($1,$2,$3,$4)", [admin.id, action, target ?? null, detail ?? null]);

export async function overview() {
  const [n, ledger, trail] = await Promise.all([
    one(`SELECT (SELECT count(*) FROM users)::int AS users,(SELECT count(*) FROM users WHERE last_seen_at>now()-interval '24 hours')::int AS active_day,
      (SELECT count(*) FROM matches WHERE status='active')::int AS live,(SELECT count(*) FROM matches WHERE status='finished' AND finished_at>now()-interval '24 hours')::int AS finished_day,
      (SELECT count(*) FROM rooms WHERE status='open')::int AS open_games,(SELECT count(*) FROM flags WHERE status='open')::int AS flags,
      (SELECT count(*) FROM (SELECT 1 FROM users u WHERE u.created_at < now()-interval '7 days' AND u.last_seen_at > now()-interval '7 days') x)::int AS returning_week`),
    audit(), rows("SELECT l.id,l.action,l.target,l.detail,l.at,u.username AS admin FROM audit_log l JOIN users u ON u.id=l.admin_id ORDER BY l.id DESC LIMIT 30"),
  ]);
  return { stats: n, ledger, trail };
}
export const findUsers = (q: string) => rows(`SELECT u.id,u.username,u.role,u.status,u.status_reason,u.rating,u.ranked_games,u.wins,u.losses,u.created_at,u.last_seen_at,a.balance,
    (SELECT count(*)::int FROM flags f WHERE (f.user_id=u.id OR f.other_id=u.id) AND f.status<>'dismissed') AS flags
  FROM users u JOIN accounts a ON a.user_id=u.id WHERE strpos(lower(u.username), lower($1)) > 0 OR $1='' ORDER BY u.last_seen_at DESC LIMIT 50`, [q]);

export async function manageUser(admin: User, id: string, a: { action: "suspend" | "restore" | "points" | "recovery" | "two-step"; reason?: string; amount?: number; key?: string }) {
  const u = await one("SELECT id,username,role FROM users WHERE id=$1", [id]);
  if (!u) throw new AppError(404, "That player does not exist.");
  if (a.action === "suspend") {
    if (u.role === "admin") throw new AppError(409, "Admin accounts cannot be suspended here.");
    if (await one("SELECT 1 FROM agents WHERE user_id=$1 AND status<>'removed'", [id])) throw new AppError(409, "This is an agent. Suspend them under Agents, so their cash stays on record.");
    if (!a.reason) throw new AppError(400, "Give a reason. The player will see it.");
    await tx(async (db) => {
      await db.query("UPDATE users SET status='suspended', status_reason=$2 WHERE id=$1", [id, a.reason]);
      await db.query("DELETE FROM sessions WHERE user_id=$1", [id]);
      await db.query("DELETE FROM room_members WHERE user_id=$1", [id]);
    });
    await log(admin, "Suspended player", u.username, a.reason);
  } else if (a.action === "restore") {
    await rows("UPDATE users SET status='active', status_reason=NULL WHERE id=$1", [id]);
    await log(admin, "Restored player", u.username);
  } else if (a.action === "points") {
    if (!a.amount || !a.reason || !a.key) throw new AppError(400, "Enter an amount and a reason.");
    const done = await tx((db) => post(db, { kind: "adjustment", ref: `adjust:${a.key}`, memo: `Admin: ${a.reason}`, by: admin.id, legs: [[ISSUE, -a.amount!], [userAccount(id), a.amount!]] }));
    if (done) await log(admin, "Adjusted coins", u.username, `${a.amount > 0 ? "+" : ""}${a.amount}: ${a.reason}`);
  } else if (a.action === "two-step") {
    if (u.role === "admin") throw new AppError(409, "Admins turn this off themselves, with a code.");
    if (!a.reason) throw new AppError(400, "Say how you checked who they are.");
    await rows("UPDATE users SET totp_on=false, totp_secret=NULL WHERE id=$1", [id]);
    await rows("DELETE FROM sessions WHERE user_id=$1", [id]);
    await log(admin, "Reset two-step login", u.username, a.reason);
  } else {
    if (u.role === "admin" && u.id !== admin.id) throw new AppError(409, "Admins must recover their own accounts.");
    const recovery = await resetRecovery(id);
    await log(admin, "Issued recovery code", u.username);
    return { recovery };
  }
  return { ok: true };
}
export const listFlags = (status: string) => rows(`SELECT f.id,f.kind,f.severity,f.detail,f.status,f.created_at,f.match_id,f.user_id,u.username,o.username AS other,r.username AS reviewer
  FROM flags f JOIN users u ON u.id=f.user_id LEFT JOIN users o ON o.id=f.other_id LEFT JOIN users r ON r.id=f.reviewed_by
  WHERE f.status=$1 ORDER BY f.severity DESC, f.id DESC LIMIT 100`, [status]);
export async function reviewFlag(admin: User, id: string, status: "dismissed" | "confirmed") {
  const f = await one("UPDATE flags SET status=$2, reviewed_by=$3, reviewed_at=now() WHERE id=$1 RETURNING id,kind", [id, status, admin.id]);
  if (!f) throw new AppError(404, "That flag does not exist.");
  await log(admin, status === "confirmed" ? "Confirmed flag" : "Dismissed flag", `#${id}`, f.kind);
}
export const listMatches = (status: string) => rows(`SELECT m.id,m.game,m.kind,m.mode,m.stake,m.currency,m.status,m.end_reason,m.created_at,
    (SELECT json_agg(json_build_object('seat',p.seat,'name',u.username,'out',p.out_at IS NOT NULL) ORDER BY p.seat) FROM match_players p JOIN users u ON u.id=p.user_id WHERE p.match_id=m.id) AS players
  FROM matches m WHERE m.status=$1 ORDER BY m.created_at DESC LIMIT 50`, [status]);
