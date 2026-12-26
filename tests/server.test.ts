/** Runs the real services against a real Postgres. Set TEST_DATABASE_URL to an empty database. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;
if (url) process.env.DATABASE_URL = url;
const { pool, rows, one, tx } = await import("@/lib/server/db");
const auth = await import("@/lib/server/auth");
const M = await import("@/lib/server/matches");
const R = await import("@/lib/server/rooms");
const T = await import("@/lib/server/tournaments");
const L = await import("@/lib/server/ledger");
const P = await import("@/lib/server/players");
const { dieFor, hashSeed } = await import("@/lib/server/dice");
const { legalMoves, pointsFor } = await import("@/lib/engine");

let n = 0;
async function player(device = crypto.randomUUID()) {
  const name = `p${++n}_${Math.random().toString(36).slice(2, 8)}`;
  const { token, recovery } = await auth.signUp(name, "password123", { ip: `10.0.${n >> 8}.${n & 255}`, device });
  return { ...(await auth.userFromToken(token))!, token, recovery };
}
type P = Awaited<ReturnType<typeof player>>;
const bal = async (p: { id: string }) => (await one("SELECT balance FROM accounts WHERE id=$1", [`user:${p.id}`])).balance;
const get = async (id: string) => ({ ...(await one<any>("SELECT * FROM matches WHERE id=$1", [id])), ids: (await rows("SELECT user_id FROM match_players WHERE match_id=$1 ORDER BY seat", [id])).map((r) => r.user_id as string) });
async function playOut(id: string) {
  for (let i = 0; i < 9000; i++) {
    const m = await one<any>("SELECT m.status, m.state, m.seq, p.user_id FROM matches m JOIN match_players p ON p.match_id=m.id AND p.seat=(m.state->>'turn')::int WHERE m.id=$1", [id]);
    if (m.status !== "active") return get(id);
    await M.act(m.user_id, id, m.state.phase === "roll" ? { type: "roll", seq: m.seq } : { type: "move", token: legalMoves(m.state)[0], seq: m.seq });
  }
  throw new Error("match did not finish");
}
const make = (host: P, o: Partial<Parameters<typeof R.createRoom>[1]> = {}) => R.createRoom(host, { mode: "quick", seats: 2, min: 2, stake: 50, private: false, ...o }).then((r) => r.id);
/** Runs the countdown down and lets every phone ask at once, as they do in the waiting room. */
async function kick(room: string, ps: P[]) {
  await rows("UPDATE rooms SET kickoff_at=now() WHERE id=$1 AND kickoff_at IS NOT NULL", [room]);
  const v = await Promise.all(ps.map((p) => R.viewRoom(room, p)));
  return (await R.viewRoom(room, ps[0])).matchId ?? v.find((x) => x.matchId)?.matchId ?? null;
}
async function game(ps: P[], stake = 50, mode: "quick" | "classic" = "quick") {
  const room = await make(ps[0], { seats: Math.max(2, ps.length), stake, mode });
  for (const p of ps.slice(1)) await R.joinRoom(p, room);
  for (const p of ps) await R.setReady(p, room, true);
  return { room, id: (await kick(room, ps))! };
}
const ranked = async (a: P, b: P, stake = 50) => (await game([a, b], stake)).id;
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
    const m = await playOut(id);
    expect(m.status).toBe("finished");
    const w = m.ids[m.winner_seat], l = w === a.id ? b.id : a.id;
    expect(await bal({ id: w })).toBe(1040);
    expect(await bal({ id: l })).toBe(950);
    expect((await rows("SELECT sum(delta)::int AS n FROM match_players WHERE match_id=$1", [id]))[0].n).toBe(0);
    expect(hashSeed(m.seed)).toBe(m.seed_hash);
    const rolls = await rows("SELECT data FROM match_events WHERE match_id=$1 AND data->>'t'='roll' ORDER BY seq", [id]);
    rolls.forEach((r, i) => expect(r.data.die).toBe(dieFor(m.seed, i)));
    expect((await P.leaderboard("week", w)).find((x) => x.me)).toMatchObject({ wins: 1 });
  });

  it("ignores double taps, wrong turns and outsiders", async () => {
    const a = await player(), b = await player(), c = await player(), id = await ranked(a, b);
    const m = await get(id), mover = m.ids[m.state.turn], waiter = mover === a.id ? b.id : a.id;
    await M.act(waiter, id, { type: "roll", seq: 0 });
    expect((await get(id)).seq).toBe(0);
    await Promise.all(Array.from({ length: 6 }, () => M.act(mover, id, { type: "roll", seq: 0 })));
    expect((await get(id)).state.rolls).toBe(1);
    await expect(M.act(c.id, id, { type: "roll", seq: 0 })).rejects.toThrow("does not exist");
    await expect(M.viewMatch(id, c, 0)).rejects.toThrow("does not exist");
    await M.resign(a.id, id);
    expect(await get(id)).toMatchObject({ status: "finished", end_reason: "resigned" });
  });

  it("plays for a missing player, then the others carry on without them", async () => {
    const ps = [await player(), await player(), await player()], { id, room } = await game(ps);
    let m = await get(id);
    const gone = m.state.turn, watcher = ps.find((p) => p.id !== m.ids[gone])!;
    for (let i = 0; i < 300 && !m.state.out[gone]; i++) {
      if (m.state.turn === gone) { await late(id, 2); await M.viewMatch(id, watcher, 0); }
      else await M.act(m.ids[m.state.turn], id, m.state.phase === "roll" ? { type: "roll", seq: m.seq } : { type: "move", token: legalMoves(m.state)[0], seq: m.seq });
      m = await get(id);
      expect(m.status).toBe("active");
    }
    expect(m.state.out[gone]).toBe(true);
    expect(await M.activeMatch(m.ids[gone])).toBeUndefined();
    m = await playOut(id);
    expect(m.state.scores.length).toBe(3);
    expect(m.winner_seat).not.toBe(gone);
    expect(await bal({ id: m.ids[m.winner_seat] })).toBe(1000 - 50 + 135);
    expect((await R.viewRoom(room, ps[0])).status).toBe("open");
  });

  it("refunds both players when both leave", async () => {
    const a = await player(), b = await player(), id = await ranked(a, b, 200);
    await rows("UPDATE matches SET turn_deadline=now()-interval '1 hour', turn_since=now() WHERE id=$1", [id]);
    await rows("UPDATE match_players SET seen_at=now()-interval '1 hour' WHERE match_id=$1", [id]);
    await M.sweepMatches();
    expect(await get(id)).toMatchObject({ status: "cancelled", end_reason: "all-left" });
    expect([await bal(a), await bal(b)]).toEqual([1000, 1000]);
  });

  it("schedules a game that others can find, join and leave, with stakes taken only at kickoff", async () => {
    const [a, b, c, d] = [await player(), await player(), await player(), await player()];
    const room = await make(a, { seats: 3, stake: 137, startsAt: new Date(Date.now() + 3600000).toISOString() });
    const seen = async (p: P, f = {}) => (await R.listRooms(f, p.id)).rooms.find((r) => r.id === room);
    expect(await seen(b)).toMatchObject({ stake: 137, seats: 3, players: 1, host: a.username });
    expect(await seen(a)).toBeUndefined(); // it is under "your games" instead
    expect((await R.myRooms(a.id)).map((r) => r.id)).toContain(room);
    expect(await seen(b, { seats: 2 })).toBeUndefined();
    expect(await seen(b, { max: 100 })).toBeUndefined();
    await R.joinRoom(b, room); await R.joinRoom(b, room); await R.joinRoom(c, room);
    await expect(R.joinRoom(d, room)).rejects.toThrow("full");
    expect(await seen(d)).toBeUndefined();
    await expect(R.setReady(b, room, true)).rejects.toThrow("opens at the start time");
    await R.leaveRoom(c, room);
    expect(await bal(b)).toBe(1000);
    await R.leaveRoom(a, room);
    expect((await R.viewRoom(room, b)).host).toBe(b.username);
    await R.leaveRoom(b, room);
    expect((await R.viewRoom(room, b)).status).toBe("closed");
  });

  it("starts at the minimum, lets a late player in during the wait, and shuts the door at kickoff", async () => {
    const [a, b, c, d] = [await player(), await player(), await player(), await player()];
    const room = await make(a, { seats: 4, min: 2 });
    await R.joinRoom(b, room);
    await R.setReady(a, room, true);
    await expect(R.startRoom(a, room)).rejects.toThrow("at least 2");
    await R.setReady(b, room, true);
    await R.startRoom(b, room);
    expect((await R.viewRoom(room, a)).kickoffInMs).toBeGreaterThan(5000);
    await R.joinRoom(c, room); await R.setReady(c, room, true); // late, but still in time
    const id = (await kick(room, [a, b, c]))!;
    expect((await get(id)).ids.sort()).toEqual([a.id, b.id, c.id].sort());
    expect([await bal(a), await bal(b), await bal(c)]).toEqual([950, 950, 950]);
    await expect(R.joinRoom(d, room)).rejects.toThrow("has started");
    expect((await one("SELECT count(*)::int AS n FROM matches WHERE room_id=$1", [room])).n).toBe(1);
    await expect(R.leaveRoom(a, room)).rejects.toThrow("Resign first");
  });

  it("stops the countdown when someone changes their mind", async () => {
    const [a, b] = [await player(), await player()], room = await make(a, { seats: 3 });
    await R.joinRoom(b, room); await R.setReady(a, room, true); await R.setReady(b, room, true); await R.startRoom(a, room);
    await R.setReady(b, room, false);
    expect((await R.viewRoom(room, a)).kickoffInMs).toBeNull();
    expect(await bal(a)).toBe(1000);
  });

  it("plays round after round in one room, staking each time, with a newcomer between rounds", async () => {
    const [a, b, c] = [await player(), await player(), await player()], room = await make(a, { seats: 3 });
    await R.joinRoom(b, room);
    let expected = 3000;
    for (let round = 1; round <= 7; round++) {
      const here = round < 3 ? [a, b] : [a, b, c];
      if (round === 3) await R.joinRoom(c, room);
      for (const p of here) await R.setReady(p, room, true);
      if (here.length < 3) await R.startRoom(a, room);
      const id = (await kick(room, here))!, m = await get(id);
      expect(m).toMatchObject({ round, status: "active", rated: round <= 5 });
      expect(m.ids.length).toBe(here.length);
      await M.resign(m.ids[0], id);
      if (here.length === 3) await M.resign(m.ids[1], id);
      expected -= m.fee;
      const v = await R.viewRoom(room, a);
      expect(v).toMatchObject({ status: "open", round, matchId: null });
      expect(v.members.every((x) => !x.ready)).toBe(true);
    }
    expect(await bal(a) + await bal(b) + await bal(c)).toBe(expected);
    expect((await R.viewRoom(room, a)).past.length).toBe(7);
  });

  it("leaves out players who cannot pay, are busy or have gone", async () => {
    const [a, b, c, d] = [await player(), await player(), await player(), await player()], room = await make(a, { seats: 4, stake: 900 });
    for (const p of [b, c, d]) await R.joinRoom(p, room);
    for (const p of [a, b, c, d]) await R.setReady(p, room, true);
    await rows("UPDATE accounts SET balance=balance WHERE id='sys:fees'");
    await P.manageUser(a, b.id, { action: "points", amount: -500, reason: "Test", key: crypto.randomUUID() });
    await rows("UPDATE room_members SET seen_at=now()-interval '5 minutes' WHERE room_id=$1 AND user_id=$2", [room, c.id]);
    const id = (await kick(room, [a, d]))!;
    expect((await get(id)).ids.sort()).toEqual([a.id, d.id].sort());
    expect([await bal(b), await bal(c)]).toEqual([500, 1000]);
    await expect(make(b, { stake: 600 })).rejects.toThrow("You need 600");
    const other = await make(b, { stake: 0 });
    await R.joinRoom(a, other);
    await expect(R.setReady(a, other, true)).rejects.toThrow("Finish your current game");
  });

  it("keeps one phone to one seat in staked games, and flags one-sided pairs", async () => {
    const dev = crypto.randomUUID(), a = await player(dev), b = await player(dev);
    const staked = await make(a), friendly = await make(a, { stake: 0 });
    await expect(R.joinRoom(b, staked)).rejects.toThrow("One account per phone");
    await R.joinRoom(b, friendly);
    const [x, y] = [await player(), await player()], { room, id } = await game([x, y]);
    await M.resign(x.id, id);
    for (let i = 0; i < 5; i++) { await R.setReady(x, room, true); await R.setReady(y, room, true); await M.resign(x.id, (await kick(room, [x, y]))!); }
    const kinds = (await rows("SELECT kind FROM flags WHERE user_id = ANY($1)", [[x.id, y.id]])).map((f) => f.kind).sort();
    expect(kinds).toEqual(["early-losses", "one-sided-pair"]);
  });

  it("plays full 3 and 4 player games and pays the winner", async () => {
    for (const n of [3, 4]) {
      const ps = await Promise.all(Array.from({ length: n }, () => player())), { id } = await game(ps, 1000, n === 4 ? "classic" : "quick");
      const m = await playOut(id), all = await Promise.all(ps.map(bal));
      expect(all.sort((p, q) => q - p)).toEqual([n * 900, ...Array(n - 1).fill(0)]);
      const rolls = await rows("SELECT data FROM match_events WHERE match_id=$1 AND data->>'t'='roll' ORDER BY seq", [id]);
      rolls.forEach((r, i) => expect(r.data.die).toBe(dieFor(m.seed, i)));
    }
  });

  it("pays the winner at once, frees them, and lets the others play for 2nd place", async () => {
    const ps = await Promise.all(Array.from({ length: 3 }, () => player())), { id, room } = await game(ps, 100);
    let m = await get(id);
    for (let i = 0; i < 9000 && m.status === "active" && !m.state.places.length; i++) {
      await M.act(m.ids[m.state.turn], id, m.state.phase === "roll" ? { type: "roll", seq: m.seq } : { type: "move", token: legalMoves(m.state)[0], seq: m.seq });
      m = await get(id);
    }
    const first = m.ids[m.state.places[0]], rest = m.ids.filter((x: string) => x !== first);
    expect(m.status).toBe("active");
    expect(await bal({ id: first })).toBe(1170);
    expect(await M.activeMatch(first)).toBeUndefined();
    await M.resign(first, id); // nothing to give up any more
    await expect(M.adminCancel(id)).rejects.toThrow("already home");
    await expect(M.adminAward(id, 0)).rejects.toThrow("already home");
    await M.resign(rest[0], id);
    m = await get(id);
    expect(m).toMatchObject({ status: "finished", end_reason: "home" });
    expect(m.ids[m.winner_seat]).toBe(first);
    const pl = await rows("SELECT user_id,place,score FROM match_players WHERE match_id=$1 ORDER BY place", [id]);
    expect(pl.map((p) => p.user_id)).toEqual([first, rest[1], rest[0]]);
    expect(await Promise.all(rest.map((x: string) => bal({ id: x })))).toEqual([900, 900]);
    const ev = await rows("SELECT data FROM match_events WHERE match_id=$1", [id]);
    for (const p of pl) expect(p.score).toBe(ev.filter((e) => m.ids[e.data.seat] === p.user_id).reduce((n, e) => n + pointsFor(e.data), p.user_id === rest[0] ? 0 : 4 - p.place));
    expect((await one("SELECT score FROM users WHERE id=$1", [first])).score).toBe(pl[0].score);
    expect((await P.leaderboard("week", first)).find((x) => x.me)!.score).toBe(pl[0].score);
    expect((await R.viewRoom(room, ps[0])).status).toBe("open");
  });

  it("finishes without refunds if everyone walks away after the winner is home", async () => {
    const ps = await Promise.all(Array.from({ length: 3 }, () => player())), { id } = await game(ps, 100);
    let m = await get(id);
    while (!m.state.places.length) { await M.act(m.ids[m.state.turn], id, m.state.phase === "roll" ? { type: "roll", seq: m.seq } : { type: "move", token: legalMoves(m.state)[0], seq: m.seq }); m = await get(id); }
    await rows("UPDATE matches SET turn_deadline=now()-interval '1 hour' WHERE id=$1", [id]);
    await rows("UPDATE match_players SET seen_at=now()-interval '1 hour' WHERE match_id=$1", [id]);
    await M.sweepMatches();
    expect((await get(id)).status).toBe("finished");
    expect((await Promise.all(ps.map(bal))).sort((a, b) => a - b)).toEqual([900, 900, 1170]);
  });

  it("plays a friendly game without points or rating", async () => {
    const a = await player(), b = await player(), id = await ranked(a, b, 0), m = await playOut(id);
    expect(m.rated).toBe(false);
    expect([await bal(a), await bal(b)]).toEqual([1000, 1000]);
    expect((await auth.userFromToken(a.token))!.rating).toBe(1000);
  });

  it("plays dominoes online, hides other hands, pays the winner and can be checked from the seed", async () => {
    const D = await import("@/lib/dominoes"), { deckFor } = await import("@/lib/server/dice");
    const ps = await Promise.all(Array.from({ length: 3 }, () => player())), room = await make(ps[0], { game: "dominoes", seats: 3, stake: 100 });
    for (const p of ps.slice(1)) await R.joinRoom(p, room);
    for (const p of ps) await R.setReady(p, room, true);
    const id = (await kick(room, ps))!;
    let m = await get(id);
    const v = await M.viewMatch(id, ps.find((p) => p.id === m.ids[0])!, 0);
    expect(v.state).toBeNull();
    expect(v.dominoes!.hands).toEqual([m.state.hands[0], null, null]);
    expect(v.dominoes!.stock).toBe(7);
    expect(JSON.stringify(v)).not.toContain(m.seed);
    expect(m.state.hands[1]).toEqual(deckFor(m.seed, 1).slice(7, 14));
    await expect(M.act(m.ids[m.state.turn], id, { type: "play", tile: m.state.hands[(m.state.turn + 1) % 3][0], seq: 0 })).rejects.toThrow("does not fit");
    for (let i = 0; i < 900 && m.status === "active"; i++) {
      if (i === 3) { await late(id, 2); await M.viewMatch(id, ps.find((p) => p.id !== m.ids[m.state.turn])!, 0); }
      else await M.act(m.ids[m.state.turn], id, { ...D.suggestDomino(m.state), seq: m.seq } as any);
      m = await get(id);
    }
    expect(m).toMatchObject({ status: "finished", end_reason: "home", rated: false });
    expect(m.state.scores[m.winner_seat]).toBeGreaterThanOrEqual(50);
    expect((await Promise.all(ps.map(bal))).sort((a, b) => a - b)).toEqual([900, 900, 1170]);
    expect((await P.leaderboard("week", ps[0].id, "dominoes")).length).toBeGreaterThan(0);
    expect((await one("SELECT score FROM users WHERE id=$1", [ps[0].id])).score).toBe(0);
  });

  it("does not let a crowd overfill a game", async () => {
    const host = await player(), crowd = await Promise.all(Array.from({ length: 12 }, () => player())), room = await make(host, { seats: 4 });
    const r = await Promise.allSettled(crowd.map((p) => R.joinRoom(p, room)));
    expect(r.filter((x) => x.status === "fulfilled").length).toBe(3);
  });

  it("closes games nobody came to and lists 20,000 games quickly", async () => {
    const a = await player(), dead = await make(a);
    await rows("UPDATE rooms SET starts_at=now()-interval '1 hour' WHERE id=$1", [dead]);
    await rows("UPDATE room_members SET seen_at=now()-interval '1 hour' WHERE room_id=$1", [dead]);
    expect((await R.listRooms({})).rooms.some((r) => r.id === dead)).toBe(false);
    await R.sweepRooms();
    expect((await R.viewRoom(dead, a)).status).toBe("closed");
    await rows("INSERT INTO rooms (host,mode,seats,min_players,stake,starts_at) SELECT $1,'classic',2+i%3,2,50*(1+i%9),now()+i*interval '20 seconds' FROM generate_series(1,20000) i", [a.id]);
    await rows("INSERT INTO room_members (room_id,user_id) SELECT id,host FROM rooms WHERE host=$1 AND status='open'", [a.id]);
    await rows("ANALYZE rooms"); await rows("ANALYZE room_members");
    const seen = new Set<string>(); let after: string | undefined, worst = 0;
    for (let i = 0; i < 20; i++) {
      const t = performance.now(), r = await R.listRooms({ after });
      worst = Math.max(worst, performance.now() - t);
      for (const x of r.rooms) { expect(seen.has(x.id)).toBe(false); seen.add(x.id); }
      after = r.next!;
    }
    console.log("slowest page of 20,000 scheduled games:", Math.round(worst), "ms");
    expect(seen.size).toBe(600);
    expect(worst).toBeLessThan(150);
    await rows("DELETE FROM rooms WHERE host=$1", [a.id]);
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
      await Promise.all(live.map((m) => playOut(m.id)));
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
    expect((await P.overview()).trail.filter((t: any) => t.admin === admin.username).length).toBe(3);
    await P.me(admin); await P.profile(p); await P.findUsers("p"); await P.listTournaments(p.id); await P.leaderboard("rating");
  });

  it("plays a friendly from squads read from an article, checks the score and moves cups on", async () => {
    const F = await import("@/lib/server/football"), Q = await import("@/lib/server/squads"), { Hub } = await import("@/lib/server/relay");
    const { botInput } = await import("@/lib/football/bot"), { newMatch, step, T, PHASE } = await import("@/lib/football/engine"), { configOf, pack } = await import("@/lib/football/log"), { COMPETITIONS } = await import("@/lib/football/teams");
    const ids = COMPETITIONS[1].teams.slice(0, 5), article = (t: string) => `===First-team squad===\n{{Fs start}}\n${Array.from({ length: 20 }, (_, i) => `{{Fs player|no=${i + 1}|nat=ENG|pos=${i < 2 ? "GK" : ["DF", "MF", "FW"][i % 3]}|name=[[${t} ${i}]]}}`).join("\n")}\n{{Fs end}}`;
    const read = async (titles: string[]) => new Map(titles.map((t) => [t, { title: t, revisions: [{ revid: 7, timestamp: "2026-12-01T00:00:00Z", slots: { main: { content: article(t) } } }] }]));
    expect(await Q.refreshSquads(ids, read)).toMatchObject({ updated: 5, problems: {} });
    // A page that can no longer be read keeps the last good squad.
    const bad = await Q.refreshSquads([ids[0]], async (t) => new Map(t.map((x) => [x, { title: x, revisions: [{ revid: 8, timestamp: "2026-12-02T00:00:00Z", slots: { main: { content: "==History==" } } }] }])));
    expect(bad.updated).toBe(0); expect((await Q.squad(ids[0])).players.length).toBe(20);
    const ps = await Promise.all(Array.from({ length: 5 }, () => player()));
    const base = { form: "4-3-3", half: 1, private: false }, { id } = await F.createGame(ps[0], { ...base, team: ids[0], knockout: false });
    expect((await F.listGames()).some((g) => g.id === id)).toBe(true);
    await F.joinGame(ps[1], id, { team: ids[1], form: "4-4-2" });
    await expect(F.joinGame(ps[2], id, { team: ids[2], form: "4-4-2" })).rejects.toThrow("already joined");
    expect((await F.viewGame(id, ps[2])).seed).toBeNull();
    const play = async (gid: string) => { const g = await one<any>("SELECT * FROM football_games WHERE id=$1", [gid]), c = configOf(g), s = newMatch(g.seed, c), a: number[] = [], b: number[] = []; while (s[T.phase] !== PHASE.full) { const x = botInput(s, 0, 1), y = botInput(s, 1, 1); a.push(x); b.push(y); step(s, c, x, y); } return { s, logs: [pack(a), pack(b)] as [string, string] }; };
    await F.viewGame(id, ps[0]); let v = await F.viewGame(id, ps[1]);
    expect(v.status).toBe("live"); expect(v.seat).toBe(1); expect(v.home.line[0].pos).toBe("GK");
    await expect(F.report(ps[0], id, ["5*10", "5*10"])).rejects.toThrow("full time");
    await expect(F.claim(ps[0], id)).rejects.toThrow("still connected");
    const { s, logs } = await play(id);
    await F.report(ps[0], id, logs); expect((await F.viewGame(id, ps[0])).status).toBe("live");
    await F.report(ps[1], id, logs); v = await F.viewGame(id, ps[1]);
    expect(v).toMatchObject({ status: "done", result: { home: s[T.score], away: s[T.score + 1] } });
    // Someone who disappears loses, once they have been gone long enough.
    const two = await F.createGame(ps[0], { ...base, team: ids[0], knockout: false }); await F.joinGame(ps[1], two.id, { team: ids[1], form: "4-4-2" }); await F.viewGame(two.id, ps[0]); await F.viewGame(two.id, ps[1]);
    await rows("UPDATE football_games SET started_at=now()-interval '1 minute', away_seen=now()-interval '30 seconds' WHERE id=$1", [two.id]); await F.claim(ps[0], two.id);
    expect((await F.viewGame(two.id, ps[0])).result).toMatchObject({ home: 3, away: 0, winner: 0 });
    // A cup of four.
    const cup = await F.createCup(ps[0], { competition: "england", size: 4, half: 1, private: false, team: ids[0] });
    await expect(F.joinCup(ps[1], cup.id, ids[0])).rejects.toThrow("already has");
    for (let i = 1; i < 4; i++) await F.joinCup(ps[i], cup.id, ids[i]);
    await expect(F.joinCup(ps[4], cup.id, ids[4])).rejects.toThrow("full");
    for (let r = 1; r <= 2; r++) for (const g of await rows("SELECT id,home,away FROM football_games WHERE cup_id=$1 AND round=$2", [cup.id, r])) {
      const h = ps.find((p) => p.id === g.home)!, a = ps.find((p) => p.id === g.away)!; await F.viewGame(g.id, h); await F.viewGame(g.id, a); await F.viewGame(g.id, h);
      const x = await play(g.id); await F.report(h, g.id, x.logs); await F.report(a, g.id, x.logs);
    }
    const c = await F.viewCup(cup.id, ps[0].id); expect(c).toMatchObject({ status: "finished" }); expect(c.winner).toBeTruthy(); expect(c.games.length).toBe(3);
    expect((await F.footballLeaders(ps[0].id)).length).toBeGreaterThan(0);
    // A saved competition.
    const k = await F.startCampaign(ps[0], { competition: "england", team: ids[0], level: 1, half: 2, twice: false }); await F.recordCampaign(ps[0], k.id, 0, [1, 0]); await F.recordCampaign(ps[0], k.id, 0, [9, 0]);
    const st = (await F.campaign(ps[0], k.id)).state; expect(st.rounds[0].filter((f) => f.score).length).toBe(10); expect(JSON.stringify(st.rounds[0])).not.toContain("[9,0]");
    await expect(F.campaign(ps[1], k.id)).rejects.toThrow();
    // Messages pass within one server instance and between two.
    const A = new Hub(url!), B = new Hub(url!), got: string[] = [], sock = (n: string) => ({ send: (t: string) => got.push(`${n}:${t}`), close: () => got.push(`${n} closed`) }), wait = () => new Promise((r) => setTimeout(r, 120));
    const h1 = sock("h"), a1 = sock("a"), a2 = sock("a2"); await A.join("g", 0, h1); await B.join("g", 1, a1); await wait(); A.pass("g", 0, "one|x\ny"); B.pass("g", 1, "two"); await wait();
    await A.join("g", 1, a2); await wait(); A.pass("g", 0, "three"); await wait();
    expect(got.slice(0, 2).sort()).toEqual(["a:one|x\ny", "h:two"]); expect(got.slice(2)).toEqual(["a closed", "a2:three"]); A.leave("g", 0, h1); A.leave("g", 1, a2); B.leave("g", 1, a1); (B as any).client?.end();
  });
});
