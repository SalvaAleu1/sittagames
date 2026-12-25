import type { PoolClient } from "pg";
import type { Mode } from "../engine";
import { PAIR_LIMIT_PER_DAY } from "../rules";
import type { User } from "./auth";
import { AppError, one, rows, tx } from "./db";
import { userAccount } from "./ledger";
import { activeMatch, createMatch } from "./matches";

const balance = async (db: PoolClient, id: string) => (await one("SELECT balance FROM accounts WHERE id=$1 FOR UPDATE", [userAccount(id)], db)).balance as number;

/**
 * Joins the queue, or keeps the place alive when already in it, and pairs the
 * player if a fair opponent is waiting. The rating gap allowed grows with waiting time.
 */
export async function search(user: User, mode: Mode, stake: number): Promise<{ matchId?: string; waited: number; online: number }> {
  const out = await tx(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(726002)");
    const busy = await activeMatch(user.id, db);
    if (busy?.status === "active") {
      await db.query("DELETE FROM queue WHERE user_id=$1", [user.id]);
      return { matchId: busy.id, waited: 0 };
    }
    if (busy) await db.query("UPDATE matches SET status='cancelled', end_reason='replaced', finished_at=now() WHERE id=$1", [busy.id]);
    const t = await one(`SELECT t.name FROM tournament_players p JOIN tournaments t ON t.id=p.tournament_id
      WHERE p.user_id=$1 AND ((t.status='open' AND t.starts_at < now() + interval '15 minutes') OR (t.status='running' AND p.out_round IS NULL)) LIMIT 1`, [user.id], db);
    if (t) throw new AppError(409, `You are playing in ${t.name}. Stay ready for your tournament match.`);
    if ((await balance(db, user.id)) < stake) throw new AppError(409, `You need ${stake} points for this table.`, "points");
    const me = await one(`INSERT INTO queue (user_id,mode,stake,rating,device_id) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (user_id) DO UPDATE SET mode=excluded.mode, stake=excluded.stake, rating=excluded.rating, device_id=excluded.device_id, heartbeat_at=now(),
        joined_at = CASE WHEN queue.mode=excluded.mode AND queue.stake=excluded.stake AND queue.heartbeat_at > now() - interval '15 seconds' THEN queue.joined_at ELSE now() END
      RETURNING *, extract(epoch FROM now()-joined_at)::int AS waited`, [user.id, mode, stake, user.rating, user.device_id], db);
    await db.query("DELETE FROM queue WHERE heartbeat_at < now() - interval '15 seconds'");
    const foes = await rows(`SELECT q.user_id FROM queue q JOIN users u ON u.id=q.user_id AND u.status='active'
      WHERE q.user_id<>$1 AND q.mode=$2 AND q.stake=$3 AND q.device_id<>$4
        AND NOT EXISTS (SELECT 1 FROM user_devices a JOIN user_devices b ON a.device_id=b.device_id WHERE a.user_id=$1 AND b.user_id=q.user_id)
        AND abs(q.rating-$5) <= 150 + 15*greatest($6, extract(epoch FROM now()-q.joined_at))
        AND (SELECT count(*) FROM matches m WHERE m.kind='ranked' AND m.created_at > now()-interval '24 hours'
             AND ((m.p0=$1 AND m.p1=q.user_id) OR (m.p1=$1 AND m.p0=q.user_id))) < ${PAIR_LIMIT_PER_DAY}
      ORDER BY abs(q.rating-$5), q.joined_at`, [user.id, mode, stake, user.device_id, user.rating, me.waited], db);
    for (const f of foes) {
      const foeBusy = await activeMatch(f.user_id, db);
      if (foeBusy || (await balance(db, f.user_id)) < stake) { await db.query("DELETE FROM queue WHERE user_id=$1", [f.user_id]); continue; }
      const m = await createMatch(db, { kind: "ranked", mode, stake, p0: f.user_id, p1: user.id });
      await db.query("DELETE FROM queue WHERE user_id = ANY($1)", [[user.id, f.user_id]]);
      return { matchId: m.id, waited: me.waited };
    }
    return { waited: me.waited as number };
  });
  const n = out.matchId ? 0 : (await one("SELECT count(*)::int AS n FROM queue WHERE user_id<>$1 AND heartbeat_at > now()-interval '15 seconds'", [user.id])).n;
  return { ...out, online: n };
}
export const leaveQueue = (userId: string) => rows("DELETE FROM queue WHERE user_id=$1", [userId]);
