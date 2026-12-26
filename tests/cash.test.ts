/** Cash at counters, against a real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
const { pool, rows, one, tx } = await import("@/lib/server/db");
const auth = await import("@/lib/server/auth");
const C = await import("@/lib/server/cash");
const R = await import("@/lib/server/rooms");
const M = await import("@/lib/server/matches");
const L = await import("@/lib/server/ledger");
const P = await import("@/lib/server/players");
type U = NonNullable<Awaited<ReturnType<typeof auth.userFromToken>>>;
let n = 0;
async function person(role?: "admin"): Promise<U> {
  const name = `c${++n}_${Math.random().toString(36).slice(2, 8)}`;
  const { token } = await auth.signUp(name, "password123", { ip: `10.9.${n >> 8}.${n & 255}`, device: crypto.randomUUID() });
  if (role) await rows("UPDATE users SET role='admin' WHERE username=$1", [name]);
  return (await auth.userFromToken(token))!;
}
let ph = 0;
const player = async () => { const u = await person(), k = ++ph; await C.openWallet(u, `Test Person ${k}`, `+2119${String(10000000 + k)}`); return u; };
const id4 = { idType: "National ID", idLast4: "A12B" };
let boss: U, konyo: U, wau: U;
const money = async (u: U, cur: "TEST" | "SSP" = "TEST") => (await one("SELECT balance FROM accounts WHERE id=$1", [L.wallet(cur, u.id)]))?.balance ?? 0;
async function pay(u: U, amount: number, agent = konyo) { const d = await C.requestDeposit(u, amount); return C.settle(agent, { type: "deposit", code: d.code, ...id4 }); }
const sound = async (cur: "TEST" | "SSP" = "TEST") => { const p = await C.position(cur); expect(p.gap).toBe(0); expect(p.covered).toBe(true); expect((await L.audit(cur)).ok).toBe(true); return p; };
const today = async () => (await one("SELECT (now() AT TIME ZONE 'Africa/Juba')::date::text AS d")).d as string;

(url ? describe : describe.skip)("cash", () => {
  beforeAll(async () => {
    await pool().query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
    execFileSync("node", ["scripts/migrate.mjs"], { env: { ...process.env, DATABASE_URL: url } });
    boss = await person("admin"); konyo = await person(); wau = await person();
  });
  afterAll(async () => { await sound("TEST"); await sound("SSP"); expect((await L.audit()).ok).toBe(true); await pool().end(); });

  it("is closed until the owner opens it, and starts with test money", async () => {
    const u = await person();
    await expect(C.openWallet(u, "Some Person", "+211911111111")).rejects.toThrow("closed");
    expect(await C.cashStatus(u.id)).toMatchObject({ stage: "TEST", open: false });
    await C.changeSettings(boss, { open: true });
    await C.addAgent(boss, { username: konyo.username, name: "John Lado", counter: "Konyo Konyo", town: "Juba", address: "Market road", phone: "0911", limit: 100000 });
    await C.addAgent(boss, { username: wau.username, name: "Mary Akech", counter: "Wau Central", town: "Wau", address: "Main street", phone: "0922", limit: 50000 });
    expect((await C.listCounters()).length).toBe(2);
  });

  it("takes a deposit by code once, with an ID check and a receipt", async () => {
    const u = await player(), d = await C.requestDeposit(u, 5000);
    expect(d.code).toMatch(/^\d{8}$/);
    expect(await money(u)).toBe(0);
    expect(await C.lookUp(konyo, `${d.code.slice(0, 4)} ${d.code.slice(4)}`)).toMatchObject({ type: "deposit", amount: 5000, username: u.username, checked: false });
    await expect(C.settle(konyo, { type: "deposit", code: d.code })).rejects.toThrow("ID");
    const done = await Promise.allSettled([konyo, wau, konyo].map((a) => C.settle(a, { type: "deposit", code: d.code, ...id4 })));
    expect(done.filter((x) => x.status === "fulfilled").length).toBe(1);
    expect(await money(u)).toBe(5000);
    await expect(C.lookUp(konyo, d.code)).rejects.toThrow("No unused code");
    await expect(C.lookUp(u, d.code)).rejects.toThrow("Not found");
    const v = await C.walletView(u);
    expect(v.activity[0]).toMatchObject({ amount: 5000, balance_after: 5000 });
    expect(v.activity[0].receipt).toMatch(/^TEST-D\d+$/);
    expect(v.profile!.checked).toBe(true);
    await sound();
  });

  it("holds a withdrawal, pays 90% and keeps the 10% fee", async () => {
    const u = await player(), before = await C.position("TEST");
    await pay(u, 20000);
    await expect(C.requestWithdrawal(u, 10000, "wrong")).rejects.toThrow("password");
    await expect(C.requestWithdrawal(u, 30000, "password123")).rejects.toThrow("Not enough money");
    const w = await C.requestWithdrawal(u, 10000, "password123");
    expect(await money(u)).toBe(10000);
    expect(await C.lookUp(konyo, w.code)).toMatchObject({ type: "withdrawal", take: 9000, fee: 1000, checked: true });
    await expect(C.settle(konyo, { type: "withdrawal", code: w.code, idType: "National ID", idLast4: "ZZZZ" })).rejects.toThrow("does not match");
    await expect(C.settle(wau, { type: "withdrawal", code: w.code, ...id4 })).rejects.toThrow("does not hold enough cash");
    expect(await C.settle(konyo, { type: "withdrawal", code: w.code, ...id4 })).toMatchObject({ cash: 9000, fee: 1000 });
    const p = await sound();
    expect(p.withdraw_fees - before.withdraw_fees).toBe(1000);
    expect(p.counters - before.counters).toBe(11000);
    expect(p.owed - before.owed).toBe(10000);
  });

  it("gives money back when a withdrawal is cancelled or its code expires", async () => {
    const u = await player(); await pay(u, 8000);
    const a = await C.requestWithdrawal(u, 3000, "password123"), b = await C.requestWithdrawal(u, 4000, "password123");
    await C.cancelCode(u, a.id);
    await expect(C.cancelCode(u, a.id)).rejects.toThrow("already");
    await rows("UPDATE withdrawals SET expires_at=now()-interval '1 minute' WHERE id=$1", [b.id]);
    await expect(C.lookUp(konyo, b.code)).rejects.toThrow("expired");
    await C.sweepCash(); await C.sweepCash();
    expect(await money(u)).toBe(8000);
    await sound();
  });

  it("plays a cash game: winner pays 10%, points are untouched, money and points never mix", async () => {
    const [a, b] = [await player(), await player()]; await pay(a, 10000); await pay(b, 10000);
    const before = await C.position("TEST");
    const room = (await R.createRoom(a, { mode: "quick", seats: 2, min: 2, stake: 4000, currency: "TEST", private: false })).id;
    expect((await R.listRooms({ money: "cash" }, b.id)).rooms.map((r) => r.id)).toContain(room);
    expect((await R.listRooms({ money: "points" }, b.id)).rooms.map((r) => r.id)).not.toContain(room);
    await R.joinRoom(b, room);
    for (const p of [a, b]) await R.setReady(p, room, true);
    await rows("UPDATE rooms SET kickoff_at=now() WHERE id=$1", [room]);
    const id = (await R.viewRoom(room, a)).matchId!;
    expect(await C.position("TEST")).toMatchObject({ games: before.games + 8000, wallets: before.wallets - 8000 });
    await M.resign(a.id, id);
    expect([await money(a), await money(b)]).toEqual([6000, 13200]);
    const p = await sound();
    expect(p.game_fees - before.game_fees).toBe(800);
    expect((await one("SELECT balance FROM accounts WHERE user_id=$1", [b.id])).balance).toBe(1000);
    await expect(tx((db) => L.post(db, { kind: "x", ref: "mix", currency: "TEST", legs: [[`cash:TEST:${b.id}`, 5], [`user:${b.id}`, -5]] }))).rejects.toThrow("unknown account");
    await expect(R.createRoom(b, { mode: "quick", seats: 2, min: 2, stake: 4000, currency: "SSP", private: false })).rejects.toThrow("closed");
    await expect(R.createRoom(b, { mode: "quick", seats: 2, min: 2, stake: 20, currency: "TEST", private: false })).rejects.toThrow("Cash stakes");
  });

  it("keeps staff away from cash play and from their own accounts", async () => {
    for (const s of [konyo, boss]) { await expect(C.openWallet(s, "Staff Person", "+211999999999")).rejects.toThrow("cannot hold"); await expect(C.requestDeposit(s, 5000)).rejects.toThrow("cannot hold"); }
    const rich = await player(); await pay(rich, 5000);
    await expect(C.addAgent(boss, { username: rich.username, name: "Rich", counter: "X1", town: "Juba", address: "Here", phone: "1", limit: 5000 })).rejects.toThrow("still has cash");
  });

  it("moves cash between head office and counters only when the other side confirms", async () => {
    await expect(C.sendFloat(boss, wau.id, 10000)).rejects.toThrow("Head office does not hold");
    await C.officeEntry(boss, { kind: "capital-in", amount: 40000, note: "Opening money", password: "password123" });
    await C.sendFloat(boss, wau.id, 10000, "Float");
    await expect(C.sendFloat(boss, wau.id, 35000)).rejects.toThrow("Head office does not hold");
    const m = (await C.agentView(wau)).moves[0];
    expect((await C.agentView(wau)).cash).toBe(0);
    await expect(C.closeMove(boss, m.id, "confirmed")).rejects.toThrow("other side");
    await expect(C.closeMove(konyo, m.id, "confirmed")).rejects.toThrow("Not found");
    await C.closeMove(wau, m.id, "confirmed");
    await expect(C.closeMove(wau, m.id, "confirmed")).rejects.toThrow("already");
    expect((await C.agentView(wau)).cash).toBe(10000);
    await expect(C.handOver(wau, 10001)).rejects.toThrow("more cash than you hold");
    await C.handOver(wau, 6000);
    const h = (await C.agentView(wau)).moves[0];
    await expect(C.closeMove(wau, h.id, "confirmed")).rejects.toThrow("other side");
    await C.closeMove(boss, h.id, "confirmed");
    expect((await C.agentView(wau)).cash).toBe(4000);
    expect((await sound()).hq).toBe(36000);
  });

  it("stops deposits above the counter's cash limit, and asks for a reason when a count is wrong", async () => {
    const u = await player(), d = await C.requestDeposit(u, 48000);
    await expect(C.settle(wau, { type: "deposit", code: d.code, ...id4 })).rejects.toThrow("Hand over cash");
    await expect(C.countCash(wau, 3500)).rejects.toThrow("explain the difference");
    await C.countCash(wau, 3500, "Gave wrong change");
    await C.countCash(wau, 4000);
    const c = (await C.dashboard()).counts;
    expect(c).toHaveLength(1);
    await C.seenCount(boss, c[0].id, "Spoke to Mary");
    expect((await C.dashboard()).counts).toHaveLength(0);
  });

  it("suspends at once, and will not remove an agent who still holds real cash", async () => {
    const u = await player(), d = await C.requestDeposit(u, 2000);
    await expect(P.manageUser(boss, wau.id, { action: "suspend", reason: "x" })).rejects.toThrow("under Agents");
    await C.changeAgent(boss, wau.id, { action: "suspend", reason: "Missing cash" });
    await expect(C.settle(wau, { type: "deposit", code: d.code, ...id4 })).rejects.toThrow("suspended: Missing cash");
    expect((await C.listCounters()).length).toBe(1);
    await expect(C.collectFromSuspended(boss, wau.id, 4001, "Visit")).rejects.toThrow("more cash");
    await C.collectFromSuspended(boss, wau.id, 4000, "Visit to Wau");
    await C.changeAgent(boss, wau.id, { action: "restore" });
    await sound();
  });

  it("reverses a mistaken deposit once, and only while the money is still there", async () => {
    const u = await player(), r = await pay(u, 7000);
    await C.reverseDeposit(boss, r.receipt.toLowerCase(), "Agent typed for the wrong person");
    expect(await money(u)).toBe(0);
    await expect(C.reverseDeposit(boss, r.receipt, "Again")).rejects.toThrow("already");
    const v = await player(), q = await pay(v, 7000); await C.requestWithdrawal(v, 5000, "password123");
    await expect(C.reverseDeposit(boss, q.receipt, "Too late")).rejects.toThrow("already used part");
    await sound();
  });

  it("never lets head office spend players' money", async () => {
    const p = await C.position("TEST");
    await expect(C.officeEntry(boss, { kind: "profit", amount: p.available + 1, note: "Too much", password: "password123" })).rejects.toThrow("margin you can take");
    await expect(C.officeEntry(boss, { kind: "expense", amount: p.available + p.capital + 1, note: "Too much", password: "password123" })).rejects.toThrow("players' money");
    await expect(C.officeEntry(boss, { kind: "profit", amount: 1, note: "Bad password", password: "nope" })).rejects.toThrow("password");
    await C.officeEntry(boss, { kind: "commission", amount: 500, note: "Pay John", password: "password123" });
    await C.officeEntry(boss, { kind: "profit", amount: p.available - 500, note: "Owner's share", password: "password123" });
    const q = await sound();
    expect(q).toMatchObject({ available: 0, owed: p.owed, margin: p.margin - 500 });
  });

  it("makes a report that matches the ledger, for the agent alone or for everyone", async () => {
    const d = await today(), mine = await C.report(konyo, { from: d, to: d, agent: wau.id });
    expect(mine.agents.map((a) => a.counter)).toEqual(["Konyo Konyo"]);
    expect(mine.business).toBeNull();
    expect(mine.matches).toBe(true);
    expect(mine.total.closing).toBe((await C.agentView(konyo)).cash);
    const all = await C.report(boss, { from: d, to: d }), p = await C.position("TEST");
    expect(all.matches).toBe(true);
    expect(all.total.closing).toBe(p.counters);
    expect(all.business).toMatchObject({ game_fees: p.game_fees, withdraw_fees: p.withdraw_fees, margin: p.margin });
    expect(all.lines.some((l) => l.type === "Deposit reversed")).toBe(true);
    const past = await C.report(boss, { from: "2026-01-01", to: "2026-01-02" });
    expect(past.total).toMatchObject({ opening: 0, closing: 0 });
    await expect(C.report(await person(), { from: d, to: d })).rejects.toThrow("Not found");
  });

  it("protects finished records in the database itself", async () => {
    await expect(rows("UPDATE deposits SET agent_id=NULL WHERE status='paid'")).rejects.toThrow("cannot change");
    await expect(rows("DELETE FROM withdrawals")).rejects.toThrow("cannot be deleted");
    await expect(rows("UPDATE deposits SET amount=amount*2 WHERE status='waiting'")).rejects.toThrow("cannot change");
    await expect(rows("UPDATE cash_moves SET amount=1 WHERE status='confirmed'")).rejects.toThrow("cannot change");
    await expect(rows("UPDATE cash_settings SET stage='SSP'")).rejects.toThrow("check constraint");
  });

  it("respects breaks and personal limits, but always allows withdrawals", async () => {
    const u = await player(); await pay(u, 10000);
    await C.setDayLimit(u, 12000);
    await expect(C.requestDeposit(u, 3000)).rejects.toThrow("your own limit");
    await C.setDayLimit(u, 50000);
    await expect(C.requestDeposit(u, 3000)).rejects.toThrow("your own limit"); // raising waits a day
    await C.takeBreak(u, 7);
    await expect(C.requestDeposit(u, 1000)).rejects.toThrow("taking a break");
    await expect(R.createRoom(u, { mode: "quick", seats: 2, min: 2, stake: 500, currency: "TEST", private: false })).rejects.toThrow("taking a break");
    await C.changeSettings(boss, { open: false });
    const w = await C.requestWithdrawal(u, 5000, "password123");
    await C.settle(konyo, { type: "withdrawal", code: w.code, ...id4 });
    expect(await money(u)).toBe(5000);
    await C.changeSettings(boss, { open: true });
  });

  it("survives a busy counter: 60 deposits, withdrawals and double scans at once", async () => {
    await C.changeAgent(boss, konyo.id, { action: "limit", limit: 5000000 });
    const us = await Promise.all(Array.from({ length: 20 }, player)), before = await C.position("TEST");
    const ds = await Promise.all(us.map((u) => C.requestDeposit(u, 10000)));
    await Promise.allSettled([...ds, ...ds].map((d) => C.settle(konyo, { type: "deposit", code: d.code, ...id4 })));
    const ws = await Promise.all(us.map((u) => C.requestWithdrawal(u, 10000, "password123")));
    await Promise.allSettled([...ws, ...ws].map((w) => C.settle(konyo, { type: "withdrawal", code: w.code, ...id4 })));
    const p = await sound();
    expect(p.owed).toBe(before.owed);
    expect(p.withdraw_fees - before.withdraw_fees).toBe(20000);
  });

  it("runs cash football only when it is allowed, and pays from the server's own record", async () => {
    const F = await import("@/lib/server/football"), Q = await import("@/lib/server/squads"), { Recorder } = await import("@/lib/server/relay"), { botInput } = await import("@/lib/football/bot"), { newMatch, step, T, PHASE, result } = await import("@/lib/football/engine"), { configOf, pack } = await import("@/lib/football/log"), { COMPETITIONS } = await import("@/lib/football/teams");
    const ids = COMPETITIONS[1].teams.slice(0, 4), article = `===First-team squad===\n{{Fs start}}\n${Array.from({ length: 24 }, (_, i) => `{{Fs player|no=${i + 1}|pos=${i < 2 ? "GK" : ["DF", "MF", "FW"][i % 3]}|name=[[Man ${i}]]}}`).join("\n")}\n{{Fs end}}`;
    await Q.refreshSquads(ids, async (t) => new Map(t.map((x) => [x, { title: x, revisions: [{ revid: 1, timestamp: "2026-12-01T00:00:00Z", slots: { main: { content: article } } }] }])));
    const a = await player(), b = await player(); await pay(a, 5000); await pay(b, 5000);
    const make = { team: ids[0], form: "4-3-3", half: 1, knockout: false, private: false, stake: 2000, currency: "TEST" as const };
    await expect(F.createGame(a, make)).rejects.toThrow("not open"); await C.changeSettings(boss, { football: true });
    await expect(F.createGame(a, { ...make, stake: 9000 })).rejects.toThrow("need 9000");
    const open = async () => { const { id } = await F.createGame(a, make); await F.joinGame(b, id, { team: ids[1], form: "4-4-2" }); expect(await money(a)).toBe(await money(a)); await F.viewGame(id, a); await F.viewGame(id, b); return id; };
    const record = async (id: string, upTo = [1e9, 1e9]) => { const g = await one<any>("SELECT * FROM football_games WHERE id=$1", [id]), c = configOf(g), s = newMatch(g.seed, c), logs: [number[], number[]] = [[], []]; while (s[T.phase] !== PHASE.full) { const x = botInput(s, 0, 1), y = botInput(s, 1, 1); logs[0].push(x); logs[1].push(y); step(s, c, x, y); }
      for (const k of [0, 1] as const) { const r = new Recorder(id, k, 0, async (start, len, data) => { await rows("INSERT INTO football_inputs (game_id,seat,start,len,data) VALUES ($1,$2,$3,$4,$5)", [id, k, start, len, data]); }), all = logs[k].slice(0, upTo[k]); for (let i = 0; i < all.length; i += 40) { r.hear(`i|${Math.max(0, i - 6)}|0|0|0|${pack(all, Math.min(i + 40, all.length), Math.max(0, i - 6))}`); if (i % 400 === 0) await r.flush(); } r.hear("i|0|0|0|0|1*9"); await r.flush(); } return { r: result(s), logs }; };
    let id = await open(); expect(await money(a)).toBe(3000); expect((await C.position("TEST")).games).toBe(4000); expect((await F.viewGame(id, a)).knockout).toBe(true);
    // A typed-in result changes nothing: only the server's record counts.
    await F.report(a, id, ["1*9", "1*9"]); expect((await F.viewGame(id, a)).status).toBe("live");
    const { r } = await record(id); const v = await F.viewGame(id, b); expect(v).toMatchObject({ status: "done", result: { home: r.home, away: r.away, winner: r.winner } });
    expect([await money(a), await money(b)]).toEqual(r.winner === 0 ? [6600, 3000] : [3000, 6600]); await sound();
    // Going quiet while losing does not save the stake.
    id = await open(); await record(id, [900, 860]); const before = await money(a);
    await expect(F.claim(a, id)).rejects.toThrow("still connected");
    await rows("UPDATE football_games SET started_at=now()-interval '3 minutes' WHERE id=$1", [id]); await rows("UPDATE football_inputs SET at=now()-interval '1 minute' WHERE game_id=$1 AND seat=1", [id]);
    await expect(F.claim(b, id)).rejects.toThrow("still connected"); await F.claim(a, id); await F.claim(a, id);
    expect((await F.viewGame(id, a)).result).toMatchObject({ home: 3, away: 0, winner: 0 }); expect(await money(a)).toBe(before + 3600); await sound();
    // If both lines died together, both stakes go back.
    await pay(b, 5000); id = await open(); const was = await money(a); await record(id, [500, 498]); await rows("UPDATE football_games SET started_at=now()-interval '3 minutes' WHERE id=$1", [id]); await rows("UPDATE football_inputs SET at=now()-interval '1 minute' WHERE game_id=$1", [id]);
    expect((await F.viewGame(id, a)).status).toBe("void"); expect(await money(a)).toBe(was + 2000); await sound();
    // A cup for four: everyone pays when it fills, the winner takes the pot less 10%.
    const four = [a, b, await player(), await player()]; for (const p of four.slice(2)) await pay(p, 5000); const start = await Promise.all(four.map((p) => money(p)));
    const cup = await F.createCup(a, { competition: "england", size: 4, half: 1, private: false, team: ids[0], stake: 1000, currency: "TEST" }); for (let i = 1; i < 4; i++) await F.joinCup(four[i], cup.id, ids[i]);
    expect(await Promise.all(four.map((p) => money(p)))).toEqual(start.map((x) => x - 1000));
    for (let round = 1; round <= 2; round++) for (const g of await rows("SELECT id,home,away FROM football_games WHERE cup_id=$1 AND round=$2", [cup.id, round])) { const h = four.find((p) => p.id === g.home)!, w = four.find((p) => p.id === g.away)!; await F.viewGame(g.id, h); await F.viewGame(g.id, w); await record(g.id); await F.report(h, g.id, ["", ""]); expect((await F.viewGame(g.id, h)).status).toBe("done"); }
    const end = await Promise.all(four.map((p) => money(p))); expect(end.map((x, i) => x - start[i]).sort((x, y) => x - y)).toEqual([-1000, -1000, -1000, 2600]); await sound();
    // Leaving gives the other player the win.
    id = await open(); const w = await money(b); await F.leaveGame(a, id); expect(await money(b)).toBe(w + 3600); await sound();
    expect((await C.report(boss, { from: await today(), to: await today() })).business!.rounds).toBeGreaterThanOrEqual(3);
  }, 60000);

  it("goes live only with a licence, starts from zero and leaves test money behind", async () => {
    const u = await player(); await pay(u, 9000);
    const lic = { licenceNo: "NCA-1", licenceBy: "Authority", licenceUntil: "2030-01-01", password: "password123" };
    // Every item on the checklist must be done first.
    await expect(C.goLive(boss, lic)).rejects.toThrow("Not ready yet");
    process.env.APP_SECRET ??= "test-secret"; const T = await import("@/lib/server/totp"), B = await import("@/lib/server/backup"), step = () => Math.floor(Date.now() / 30000);
    const on = async (x: U) => { const { secret } = await T.begin(x.id, x.username); await expect(T.confirm(x.id, "000000")).rejects.toThrow("wrong"); await T.confirm(x.id, T.codeAt(secret, step())); return secret; };
    const secret = await on(boss);
    await expect(auth.logIn(boss.username, "password123", { ip: "10.1.1.1", device: crypto.randomUUID() })).rejects.toThrow("6-digit");
    await expect(auth.logIn(boss.username, "password123", { ip: "10.1.1.1", device: crypto.randomUUID() }, T.codeAt(secret, step()))).rejects.toThrow("already used");
    await rows("UPDATE users SET totp_step=0 WHERE id=$1", [boss.id]); expect(await auth.logIn(boss.username, "password123", { ip: "10.1.1.1", device: crypto.randomUUID() }, T.codeAt(secret, step()))).toBeTruthy();
    expect((await one("SELECT totp_secret FROM users WHERE id=$1", [boss.id])).totp_secret).not.toContain(secret);
    await expect(B.backup(boss, "wrong")).rejects.toThrow("wrong"); const { gunzipSync } = await import("node:zlib"), saved = JSON.parse(gunzipSync(await B.backup(boss, "password123")).toString()); expect(saved.tables.ledger_entries.length).toBeGreaterThan(20); expect(saved.tables.sessions).toBeUndefined();
    await C.changeSettings(boss, { support_phone: "+211 912 000 000", hosting_paid: true });
    expect((await C.readiness()).filter((x) => x.must && !x.ok)).toEqual([]);
    await rows("DELETE FROM rate_limits");
    await expect(C.goLive(boss, { ...lic, licenceUntil: "2020-01-01" })).rejects.toThrow("still be valid");
    await C.goLive(boss, lic);
    expect(await C.settings()).toMatchObject({ stage: "SSP", open: true });
    const first = await C.requestDeposit(u, 1000); await expect(C.settle(konyo, { type: "deposit", code: first.code, ...id4 })).rejects.toThrow("two-step"); await C.cancelCode(u, first.id); await on(konyo);
    expect(await money(u, "SSP")).toBe(0);
    expect(await C.position("SSP")).toMatchObject({ cash: 0, owed: 0, margin: 0, gap: 0 });
    const r = await pay(u, 9000);
    expect(r.receipt).toMatch(/^D\d+$/);
    await expect(C.changeAgent(boss, konyo.id, { action: "remove", reason: "Left" })).rejects.toThrow("still holds SSP 9,000");
    await C.handOver(konyo, 9000); await C.closeMove(boss, (await C.agentView(konyo)).moves[0].id, "confirmed");
    await C.changeAgent(boss, konyo.id, { action: "remove", reason: "Left" });
    await expect(C.agentView(konyo)).rejects.toThrow("Not found");
    expect((await C.report(boss, { from: await today(), to: await today() })).agents.map((a) => a.counter)).toContain("Konyo Konyo");
    await rows("UPDATE cash_settings SET licence_until=now()-interval '3 days'");
    await expect(C.requestDeposit(u, 5000)).rejects.toThrow("paused");
  });
});
