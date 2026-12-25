/** Runs the real services against a real Postgres. Set TEST_DATABASE_URL to an empty database. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;
if (url) process.env.DATABASE_URL = url;
const { pool, rows, one, tx } = await import("@/lib/server/db");
const auth = await import("@/lib/server/auth");
const M = await import("@/lib/server/matches");
const Q = await import("@/lib/server/queue");
const T = await import("@/lib/server/tournaments");
const L = await import("@/lib/server/ledger");
const P = await import("@/lib/server/players");
const { dieFor, hashSeed } = await import("@/lib/server/dice");
const { legalMoves } = await import("@/lib/engine");

let n = 0;
async function player(device = crypto.randomUUID()) {
  const name = `p${++n}_${Math.random().toString(36).slice(2, 8)}`;
  const { token, recovery } = await auth.signUp(name, "password123", { ip: `10.0.${n >> 8}.${n & 255}`, device });
  return { ...(await auth.userFromToken(token))!, token, recovery };
}
type P = Awaited<ReturnType<typeof player>>;
const bal = async (p: { id: string }) => (await one("SELECT balance FROM accounts WHERE id=$1", [`user:${p.id}`])).balance;
const get = (id: string) => one<any>("SELECT * FROM matches WHERE id=$1", [id]);
async function playOut(id: string, ps: P[]) {
  for (let i = 0; i < 3000; i++) {
    const m = await get(id);
    if (m.status !== "active") return m;
    const user = m.state.turn === 0 ? m.p0 : m.p1;
    expect(ps.some((p) => p.id === user)).toBe(true);
    await M.act(user, id, m.state.phase === "roll" ? { type: "roll", seq: m.seq } : { type: "move", token: legalMoves(m.state)[0], seq: m.seq });
  }
  throw new Error("match did not finish");
}
async function ranked(a: P, b: P, stake = 50) {
  expect((await Q.search(a, "quick", stake)).matchId).toBeUndefined();
  return (await Q.search(b, "quick", stake)).matchId!;
}
const late = (id: string, secs: number) => rows("UPDATE matches SET turn_deadline = now() - make_interval(secs => $2) WHERE id=$1", [id, secs]);

run("server", () => {
  beforeAll(async () => {
    await pool().query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
    execFileSync("node", ["scripts/migrate.mjs"], { env: { ...process.env, DATABASE_URL: url } });
    execFileSync("node", ["scripts/migrate.mjs"], { env: { ...process.env, DATABASE_URL: url } });
  });
  afterAll(async () => { const a = await L.audit(); expect(a.ok).toBe(true); await pool().end(); });

  it("signs up, logs in and recovers accounts", async () => {
    const p = await player(), o = { ip: "1.1.1.1", device: crypto.randomUUID() };
    expect(await bal(p)).toBe(1000);
    await expect(auth.signUp(p.username.toUpperCase(), "password123", o)).rejects.toThrow("taken");
    await expect(auth.logIn(p.username, "wrong", o)).rejects.toThrow("wrong");
    expect(await auth.userFromToken(await auth.logIn(p.username, "password123", o))).toBeTruthy();
    const r = await auth.recover(p.username, p.recovery.toLowerCase(), "newpassword", o);
    expect(await auth.userFromToken(p.token)).toBeNull();
    expect(await auth.userFromToken(r.token)).toBeTruthy();
    await expect(auth.recover(p.username, p.recovery, "another123", o)).rejects.toThrow("wrong");
    for (let i = 0; i < 8; i++) await auth.logIn(p.username, "bad", o).catch(() => {});
    await expect(auth.logIn(p.username, "newpassword", o)).rejects.toThrow("Too many");
  });

  it("gives daily points once", async () => {
    const p = await player();
    await P.claimDaily(p);
    await expect(P.claimDaily(p)).rejects.toThrow("already");
    expect(await bal(p)).toBe(1200);
  });

  it("plays a ranked match, settles points and rating, and the dice can be verified", async () => {
    const a = await player(), b = await player(), id = await ranked(a, b);
    expect(await bal(a)).toBe(950);
    const hidden = await M.viewMatch(id, a, 0);
    expect(hidden.seed).toBeNull();
    expect(JSON.stringify(hidden)).not.toContain((await get(id)).seed);
    const m = await playOut(id, [a, b]);
    expect(m.status).toBe("finished");
    const w = m.winner_seat === 0 ? m.p0 : m.p1, l = w === a.id ? b.id : a.id;
    expect(await bal({ id: w })).toBe(1040);
    expect(await bal({ id: l })).toBe(950);
    expect(m.delta0 + m.delta1).toBe(0);
    expect(hashSeed(m.seed)).toBe(m.seed_hash);
    const rolls = await rows("SELECT data FROM match_events WHERE match_id=$1 AND data->>'t'='roll' ORDER BY seq", [id]);
    rolls.forEach((r, i) => expect(r.data.die).toBe(dieFor(m.seed, i)));
    expect((await P.leaderboard("week", w)).find((x) => x.me)).toMatchObject({ wins: 1 });
  });

  it("ignores double taps, wrong turns and outsiders", async () => {
    const a = await player(), b = await player(), c = await player(), id = await ranked(a, b);
    const m = await get(id), mover = m.state.turn === 0 ? m.p0 : m.p1, waiter = mover === a.id ? b.id : a.id;
    await M.act(waiter, id, { type: "roll", seq: 0 });
    expect((await get(id)).seq).toBe(0);
    await Promise.all(Array.from({ length: 6 }, () => M.act(mover, id, { type: "roll", seq: 0 })));
    expect((await get(id)).state.rolls).toBe(1);
    await expect(M.act(c.id, id, { type: "roll", seq: 0 })).rejects.toThrow("does not exist");
    await expect(M.viewMatch(id, c, 0)).rejects.toThrow("does not exist");
    await M.resign(a.id, id);
    expect(await get(id)).toMatchObject({ status: "finished", end_reason: "resigned" });
  });

  it("plays for a missing player, then awards the match", async () => {
    const a = await player(), b = await player(), id = await ranked(a, b);
    let m = await get(id);
    const gone = m.state.turn as 0 | 1, stay = gone === 0 ? b.id === m.p1 ? b : a : a.id === m.p0 ? a : b;
    for (let i = 0; i < 200; i++) {
      m = await get(id);
      if (m.status !== "active") break;
      if (m.state.turn === gone) { await late(id, 2); await M.viewMatch(id, stay, 0); }
      else await M.act(stay.id, id, m.state.phase === "roll" ? { type: "roll", seq: m.seq } : { type: "move", token: legalMoves(m.state)[0], seq: m.seq });
    }
    expect(m).toMatchObject({ status: "finished", end_reason: "left", winner_seat: gone === 0 ? 1 : 0 });
  });

  it("refunds both players when both leave", async () => {
    const a = await player(), b = await player(), id = await ranked(a, b, 200);
    await rows("UPDATE matches SET turn_deadline=now()-interval '1 hour', seen0=now()-interval '1 hour', seen1=now()-interval '1 hour' WHERE id=$1", [id]);
    await M.sweepMatches();
    expect(await get(id)).toMatchObject({ status: "cancelled", end_reason: "both-left" });
    expect([await bal(a), await bal(b)]).toEqual([1000, 1000]);
  });

  it("never pairs one phone with itself, or a pair too often", async () => {
    const d = crypto.randomUUID(), a = await player(d), b = await player(d);
    await Q.search(a, "quick", 50);
    expect((await Q.search(b, "quick", 50)).matchId).toBeUndefined();
    await Q.leaveQueue(a.id); await Q.leaveQueue(b.id);
    const x = await player(), y = await player();
    for (let i = 0; i < 5; i++) await M.resign(x.id, await ranked(x, y));
    await Q.search(x, "quick", 50);
    expect((await Q.search(y, "quick", 50)).matchId).toBeUndefined();
    await Q.leaveQueue(x.id); await Q.leaveQueue(y.id);
    const kinds = (await rows("SELECT kind FROM flags WHERE user_id = ANY($1)", [[x.id, y.id]])).map((f) => f.kind).sort();
    expect(kinds).toEqual(["early-losses", "one-sided-pair"]);
  });

  it("pairs 20 people searching at once, each into one match", async () => {
    const ps = await Promise.all(Array.from({ length: 20 }, () => player()));
    await Promise.all(ps.map((p) => Q.search(p, "classic", 1000)));
    for (const p of ps) await Q.search(p, "classic", 1000);
    for (const p of ps) {
      expect((await rows("SELECT 1 FROM matches WHERE status='active' AND (p0=$1 OR p1=$1)", [p.id])).length).toBe(1);
      expect(await bal(p)).toBe(0);
    }
    const broke = ps[0], id = (await M.activeMatch(broke.id))!.id;
    await M.resign(broke.id, id);
    await expect(Q.search(broke, "quick", 50)).rejects.toThrow("points");
  });

  it("runs a friend game without points or rating", async () => {
    const a = await player(), b = await player(), f: any = await M.createFriendMatch(a.id, "quick");
    await M.joinFriendMatch(b.id, f.code.toLowerCase());
    const m = await playOut(f.id, [a, b]);
    expect(m.delta0).toBeNull();
    expect(await bal(a)).toBe(1000);
    await expect(M.joinFriendMatch(b.id, f.code)).rejects.toThrow("No open game");
  });

  it("keeps the ledger append only and balanced", async () => {
    await expect(rows("UPDATE ledger_entries SET amount=1")).rejects.toThrow("append only");
    await expect(rows("DELETE FROM ledger_tx")).rejects.toThrow("append only");
    await expect(tx(async (db) => {
      const t = await one("INSERT INTO ledger_tx (kind,ref) VALUES ('x','x') RETURNING id", [], db);
      await db.query("INSERT INTO ledger_entries (tx_id,account_id,amount,balance_after) VALUES ($1,'sys:fees',5,5)", [t.id]);
    })).rejects.toThrow("does not balance");
  });

  for (const count of [3, 4, 5, 7, 8]) it(`runs a tournament with ${count} players`, async () => {
    const ps = await Promise.all(Array.from({ length: count }, () => player()));
    const t = await one("INSERT INTO tournaments (name,mode,entry,bonus,starts_at) VALUES ('Test','quick',100,500,now()+interval '1 hour') RETURNING id");
    for (const p of ps) await T.joinTournament(p.id, t.id);
    await T.leaveTournament(ps[0].id, t.id); expect(await bal(ps[0])).toBe(1000);
    await T.joinTournament(ps[0].id, t.id); await T.joinTournament(ps[0].id, t.id);
    expect(await bal(ps[0])).toBe(900);
    await rows("UPDATE tournaments SET starts_at=now() WHERE id=$1", [t.id]);
    await Promise.all([T.stepTournament(t.id), T.stepTournament(t.id)]);
    if (count < 4) {
      expect((await one("SELECT status FROM tournaments WHERE id=$1", [t.id])).status).toBe("cancelled");
      for (const p of ps) expect(await bal(p)).toBe(1000);
      return;
    }
    for (let i = 0; i < 20; i++) {
      const live = await rows("SELECT id FROM matches WHERE tournament_id=$1 AND status='active'", [t.id]);
      if (!live.length) break;
      await expect(M.adminCancel(live[0].id)).rejects.toThrow("winner");
      await Promise.all(live.map((m) => playOut(m.id, ps)));
    }
    const done = await one("SELECT * FROM tournaments WHERE id=$1", [t.id]);
    expect(done.status).toBe("finished");
    const all = await Promise.all(ps.map(bal));
    expect(all.reduce((x, y) => x + y, 0)).toBe(count * 1000 + 500);
    const pool = count * 100 + 500, z = T.prizes(pool);
    const prize = (await rows("SELECT prize FROM tournament_players WHERE tournament_id=$1 ORDER BY prize DESC", [t.id])).map((r) => r.prize);
    expect(prize.slice(0, 4)).toEqual([z.first, z.second, z.semi, z.semi]);
    expect((await one("SELECT count(*)::int AS n FROM matches WHERE tournament_id=$1", [t.id])).n).toBe(count - 1);
  });

  it("schedules the Saturday Cup for 19:00 in Juba", () => {
    expect(T.nextWeekly(new Date("2026-12-25T14:00:00Z")).toISOString()).toBe("2026-12-26T17:00:00.000Z");
    expect(T.nextWeekly(new Date("2026-12-26T17:00:00Z")).toISOString()).toBe("2027-01-02T17:00:00.000Z");
  });

  it("lets admins suspend, adjust and restore, with a trail", async () => {
    const admin = await player(), p = await player();
    await P.manageUser(admin, p.id, { action: "suspend", reason: "Testing" });
    expect(await auth.userFromToken(p.token)).toBeNull();
    await expect(auth.logIn(p.username, "password123", { ip: "2.2.2.2", device: crypto.randomUUID() })).rejects.toThrow("Testing");
    await P.manageUser(admin, p.id, { action: "restore" });
    const key = crypto.randomUUID();
    for (let i = 0; i < 2; i++) await P.manageUser(admin, p.id, { action: "points", amount: -300, reason: "Fix", key });
    expect(await bal(p)).toBe(700);
    await expect(P.manageUser(admin, p.id, { action: "points", amount: -5000, reason: "Fix", key: crypto.randomUUID() })).rejects.toThrow("Not enough");
    expect((await P.overview()).trail.length).toBe(3);
    await P.me(admin); await P.profile(p); await P.findUsers("p"); await P.listTournaments(p.id); await P.leaderboard("rating");
  });
});
