import { randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import { DEPOSIT_CODE_HOURS, WITHDRAW_CODE_DAYS, withdrawFee, type Cash, type Currency } from "../rules";
import { checkPassword, limit, type User } from "./auth";
import { AppError, one, rows, tx, type Db } from "./db";
import { agentCash, audit, post, wallet, withdrawHold } from "./ledger";

/**
 * Cash in and out through agent counters.
 *
 * Signs in the ledger: cash the business holds (hq, agent) is negative, what it owes
 * players is positive, and everything always adds up to zero. So at any moment
 *   cash at head office + cash at counters = owed to players + net margin + owner's capital.
 */
export interface Settings {
  stage: Cash; open: boolean; licence_no: string | null; licence_by: string | null; licence_until: Date | null; live_at: Date | null;
  min_deposit: number; max_deposit: number; min_withdraw: number; min_stake: number; max_stake: number; tax_percent: number;
  football: boolean; support_phone: string | null; support_whatsapp: string | null; support_email: string | null; hosting_paid: boolean;
}
export const settings = async (db?: Db) => (await one<Settings>("SELECT * FROM cash_settings", [], db))!;
const say = (n: number) => `SSP ${Math.abs(n).toLocaleString("en-GB")}`;
const bal = async (id: string, db?: Db) => ((await one("SELECT balance FROM accounts WHERE id=$1", [id], db))?.balance ?? 0) as number;
const receipt = async (db: Db, kind: "D" | "W" | "F" | "H", cur: Cash) => `${cur === "TEST" ? "TEST-" : ""}${kind}${(await one("SELECT nextval('receipt_no') AS n", [], db)).n}`;
const digits = (n: number) => Array.from({ length: n }, () => randomInt(10)).join("");
const trail = (db: Db, by: string, action: string, target: string, detail?: string) =>
  db.query("INSERT INTO audit_log (admin_id,action,target,detail) VALUES ($1,$2,$3,$4)", [by, action, target, detail ?? null]);
export async function confirmPassword(user: User, password: string) {
  await limit(`confirm:${user.id}`, 10, 900);
  const u = await one("SELECT password_hash FROM users WHERE id=$1", [user.id]);
  if (!(await checkPassword(password, u.password_hash))) throw new AppError(401, "Your password is wrong.");
}

// ---- Players ----
interface Profile { user_id: string; full_name: string; phone: string; checked_at: Date | null; day_limit: number | null; day_limit_next: number | null; day_limit_from: Date | null; break_until: Date | null }
const profileOf = (id: string, db?: Db) => one<Profile>("SELECT * FROM cash_profiles WHERE user_id=$1", [id], db);
/** Staff handle the money, so they may not play with it. */
async function notStaff(userId: string, db?: Db) {
  if (await one("SELECT 1 FROM users u LEFT JOIN agents a ON a.user_id=u.id AND a.status<>'removed' WHERE u.id=$1 AND (u.role='admin' OR a.user_id IS NOT NULL)", [userId], db))
    throw new AppError(403, "Agent and admin accounts cannot hold or play for cash. Use free games.");
}
async function mustBeOpen(cur: Currency | null, db?: Db) {
  const s = await settings(db);
  if (!s.open || (cur && s.stage !== cur)) throw new AppError(409, "Cash games are closed at the moment. Free games are open.");
  if (s.stage === "SSP" && s.licence_until! < new Date(Date.now() - 86400000)) throw new AppError(409, "Cash games are paused.");
  return s;
}
const breakOver = (p: Profile) => { if (p.break_until && p.break_until > new Date()) throw new AppError(409, `You are taking a break from cash until ${p.break_until.toISOString().slice(0, 10)}. You can still withdraw.`); };
export async function canPlayCash(userId: string, cur: Currency, db: Db) {
  await mustBeOpen(cur, db);
  await notStaff(userId, db);
  const p = await profileOf(userId, db);
  if (!p) throw new AppError(409, "Set up your cash wallet first.", "wallet");
  breakOver(p);
}
export async function openWallet(user: User, name: string, phone: string) {
  await mustBeOpen(null); await notStaff(user.id);
  try { await rows("INSERT INTO cash_profiles (user_id,full_name,phone) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO NOTHING", [user.id, name, phone]); }
  catch (e: any) { if (e?.constraint === "cash_profiles_phone") throw new AppError(409, "That phone number already belongs to another wallet."); throw e; }
}
const dayLimit = (p: Profile) => (p.day_limit_from && p.day_limit_from <= new Date() ? p.day_limit_next : p.day_limit);
/** A lower limit starts now. A higher one, or none, waits a day so it is not a decision made mid-game. */
export async function setDayLimit(user: User, max: number | null) {
  const p = await profileOf(user.id);
  if (!p) throw new AppError(409, "Set up your cash wallet first.");
  const now = dayLimit(p), lower = max !== null && (now === null || max <= now);
  await rows(lower ? "UPDATE cash_profiles SET day_limit=$2, day_limit_next=NULL, day_limit_from=NULL WHERE user_id=$1"
    : `UPDATE cash_profiles SET day_limit=${now ?? "NULL"}, day_limit_next=$2, day_limit_from=now()+interval '24 hours' WHERE user_id=$1`, [user.id, max]);
}
export async function takeBreak(user: User, days: number) {
  await rows("UPDATE cash_profiles SET break_until=greatest(coalesce(break_until,now()), now()+make_interval(days => $2)) WHERE user_id=$1", [user.id, days]);
  await rows("UPDATE deposits SET status='cancelled' WHERE user_id=$1 AND status='waiting'", [user.id]);
}

export async function requestDeposit(user: User, amount: number) {
  return tx(async (db) => {
    const s = await mustBeOpen(null, db); await notStaff(user.id, db);
    const p = await one<Profile>("SELECT * FROM cash_profiles WHERE user_id=$1 FOR UPDATE", [user.id], db);
    if (!p) throw new AppError(409, "Set up your cash wallet first.");
    breakOver(p);
    if (amount < s.min_deposit || amount > s.max_deposit) throw new AppError(400, `Deposits are from ${say(s.min_deposit)} to ${say(s.max_deposit)}.`);
    await db.query("UPDATE deposits SET status='expired' WHERE user_id=$1 AND status='waiting' AND expires_at < now()", [user.id]);
    const { n, today } = await one(`SELECT count(*) FILTER (WHERE status='waiting')::int AS n,
      coalesce(sum(amount) FILTER (WHERE status='waiting' OR (status='paid' AND paid_at > now()-interval '24 hours')),0)::bigint AS today FROM deposits WHERE user_id=$1 AND currency=$2`, [user.id, s.stage], db);
    if (n >= 3) throw new AppError(409, "You already have 3 unused deposit codes. Use or cancel one first.");
    const max = dayLimit(p);
    if (max !== null && today + amount > max) throw new AppError(409, `This would pass your own limit of ${say(max)} a day.`);
    for (let i = 0; i < 6; i++) {
      const d = await one(`INSERT INTO deposits (currency,user_id,amount,code,expires_at) VALUES ($1,$2,$3,$4,now()+interval '${DEPOSIT_CODE_HOURS} hours')
        ON CONFLICT DO NOTHING RETURNING id,code`, [s.stage, user.id, amount, digits(8)], db);
      if (d) return d;
    }
    throw new Error("no free deposit code");
  });
}
export async function requestWithdrawal(user: User, amount: number, password: string) {
  await confirmPassword(user, password);
  return tx(async (db) => {
    const s = await settings(db); // stays available when cash games are closed: it is the player's money
    if (!(await profileOf(user.id, db))) throw new AppError(409, "Set up your cash wallet first.");
    if (amount < s.min_withdraw) throw new AppError(400, `The smallest withdrawal is ${say(s.min_withdraw)}.`);
    await db.query("SELECT 1 FROM users WHERE id=$1 FOR UPDATE", [user.id]);
    const { n } = await one("SELECT count(*)::int AS n FROM withdrawals WHERE user_id=$1 AND status='waiting'", [user.id], db);
    if (n >= 3) throw new AppError(409, "You already have 3 unused withdrawal codes. Use or cancel one first.");
    let w;
    for (let i = 0; i < 6 && !w; i++) w = await one(`INSERT INTO withdrawals (currency,user_id,amount,fee,code,expires_at) VALUES ($1,$2,$3,$4,$5,now()+interval '${WITHDRAW_CODE_DAYS} days')
      ON CONFLICT DO NOTHING RETURNING id,code`, [s.stage, user.id, amount, withdrawFee(amount), digits(10)], db);
    if (!w) throw new Error("no free withdrawal code");
    await post(db, { kind: "withdraw-hold", ref: `wd:${w.id}:hold`, memo: "Withdrawal requested", by: user.id, currency: s.stage, legs: [[wallet(s.stage, user.id), -amount], [withdrawHold(w.id), amount]] });
    return w;
  });
}
async function returnWithdrawal(db: PoolClient, w: any, status: "cancelled" | "expired") {
  await db.query("UPDATE withdrawals SET status=$2 WHERE id=$1", [w.id, status]);
  await post(db, { kind: "withdraw-return", ref: `wd:${w.id}:end`, memo: status === "expired" ? "Withdrawal code expired" : "Withdrawal cancelled", currency: w.currency, legs: [[withdrawHold(w.id), -w.amount], [wallet(w.currency, w.user_id), w.amount]] });
}
export async function cancelCode(user: User, id: string) {
  await tx(async (db) => {
    const w = await one("SELECT * FROM withdrawals WHERE id=$1 AND user_id=$2 FOR UPDATE", [id, user.id], db);
    if (w) { if (w.status !== "waiting") throw new AppError(409, "That code has already been used."); return returnWithdrawal(db, w, "cancelled"); }
    const d = await one("SELECT * FROM deposits WHERE id=$1 AND user_id=$2 FOR UPDATE", [id, user.id], db);
    if (!d || d.status !== "waiting") throw new AppError(409, "That code has already been used.");
    await db.query("UPDATE deposits SET status='cancelled' WHERE id=$1", [id]);
  });
}
/** Gives back the money behind withdrawal codes nobody used. */
export async function sweepCash() {
  await rows("UPDATE deposits SET status='expired' WHERE status='waiting' AND expires_at < now()");
  for (const { id } of await rows("SELECT id FROM withdrawals WHERE status='waiting' AND expires_at < now() LIMIT 50"))
    await tx(async (db) => { const w = await one("SELECT * FROM withdrawals WHERE id=$1 AND status='waiting' AND expires_at < now() FOR UPDATE", [id], db); if (w) await returnWithdrawal(db, w, "expired"); });
}
export async function walletView(user: User) {
  const s = await settings(), cur = s.stage;
  const [p, balance, staff, codes, activity, counters] = await Promise.all([
    profileOf(user.id), bal(wallet(cur, user.id)), notStaff(user.id).then(() => false, () => true),
    rows(`SELECT id,'deposit' AS type,amount,0 AS fee,code,expires_at FROM deposits WHERE user_id=$1 AND currency=$2 AND status='waiting' AND expires_at > now()
      UNION ALL SELECT id,'withdrawal',amount,fee,code,expires_at FROM withdrawals WHERE user_id=$1 AND currency=$2 AND status='waiting' ORDER BY expires_at`, [user.id, cur]),
    rows(`SELECT e.id,t.memo,e.amount,e.balance_after,t.created_at,coalesce(d.receipt,w.receipt) AS receipt, coalesce(g.counter || ', ' || g.town, h.counter || ', ' || h.town) AS counter
      FROM ledger_entries e JOIN ledger_tx t ON t.id=e.tx_id
      LEFT JOIN deposits d ON t.kind IN ('deposit','deposit-reversed') AND d.id::text=split_part(t.ref,':',2) LEFT JOIN agents g ON g.user_id=d.agent_id
      LEFT JOIN withdrawals w ON t.kind='withdraw-hold' AND w.id::text=split_part(t.ref,':',2) LEFT JOIN agents h ON h.user_id=w.agent_id
      WHERE e.account_id=$1 ORDER BY e.id DESC LIMIT 60`, [wallet(cur, user.id)]),
    listCounters(),
  ]);
  return { stage: cur, open: s.open, staff, balance, limits: { minDeposit: s.min_deposit, maxDeposit: s.max_deposit, minWithdraw: s.min_withdraw, minStake: s.min_stake, maxStake: s.max_stake },
    profile: p ? { name: p.full_name, phone: p.phone, checked: !!p.checked_at, dayLimit: dayLimit(p), nextLimit: p.day_limit_from && p.day_limit_from > new Date() ? { max: p.day_limit_next, from: p.day_limit_from } : null, breakUntil: p.break_until && p.break_until > new Date() ? p.break_until : null } : null,
    codes, activity, counters };
}
export const listCounters = () => rows("SELECT counter,town,address,phone FROM agents WHERE status='active' ORDER BY town, counter");
/** What the menus need: whether cash is on, and which side of the counter this person is on. */
export async function cashStatus(userId?: string) {
  const s = await settings();
  if (!userId) return { stage: s.stage, open: s.open, football: s.football, balance: 0, agent: false, wallet: false, limits: [s.min_stake, s.max_stake] };
  const r = await one(`SELECT (SELECT balance FROM accounts WHERE id=$2) AS balance, EXISTS (SELECT 1 FROM agents WHERE user_id=$1 AND status<>'removed') AS agent, EXISTS (SELECT 1 FROM cash_profiles WHERE user_id=$1) AS wallet`, [userId, wallet(s.stage, userId)]);
  return { stage: s.stage, open: s.open, football: s.football, limits: [s.min_stake, s.max_stake], balance: r.balance ?? 0, agent: r.agent as boolean, wallet: r.wallet as boolean };
}

// ---- Agents ----
export interface Agent { user_id: string; full_name: string; counter: string; town: string; address: string; phone: string; status: "active" | "suspended" | "removed"; status_reason: string | null; cash_limit: number }
/** Checked on every request, so a suspension works at once. */
async function agentOf(user: User, db?: Db, working = true) {
  const a = await one<Agent>(`SELECT * FROM agents WHERE user_id=$1${db && working ? " FOR UPDATE" : ""}`, [user.id], db);
  if (!a || a.status === "removed") throw new AppError(404, "Not found.");
  if (working && (await one("SELECT (c.stage='SSP' AND NOT u.totp_on) AS bare FROM cash_settings c, users u WHERE u.id=$1", [user.id], db)).bare) throw new AppError(403, "Turn on two-step login under You before you handle real money.", "totp-needed");
  if (working && a.status !== "active") throw new AppError(403, `Your counter is suspended${a.status_reason ? `: ${a.status_reason}` : ""}. Contact head office.`);
  return a;
}
const held = async (cur: Cash, id: string, db?: Db) => 0 - (await bal(agentCash(cur, id), db));
const tidy = (code: string) => code.replace(/\D/g, "");

/** Shows the agent who a code belongs to and what to do, before any money moves. */
export async function lookUp(user: User, raw: string) {
  await agentOf(user);
  await limit(`code:${user.id}`, 40, 600);
  const code = tidy(raw), s = await settings();
  const pick = "u.username, p.full_name, p.phone, (p.checked_at IS NOT NULL) AS checked, p.id_type";
  if (code.length === 8) {
    const d = await one(`SELECT d.id,d.amount,d.user_id,d.expires_at < now() AS late,${pick} FROM deposits d JOIN users u ON u.id=d.user_id JOIN cash_profiles p ON p.user_id=u.id WHERE d.code=$1 AND d.status='waiting' AND d.currency=$2`, [code, s.stage]);
    if (d && !d.late) return { type: "deposit" as const, id: d.id, amount: d.amount, take: d.amount, fee: 0, username: d.username, name: d.full_name, phone: d.phone, checked: d.checked, idType: d.id_type };
    if (d) throw new AppError(409, "This code has expired. Ask the player to make a new one.");
  } else if (code.length === 10) {
    const w = await one(`SELECT w.id,w.amount,w.fee,w.user_id,w.expires_at < now() AS late,${pick} FROM withdrawals w JOIN users u ON u.id=w.user_id JOIN cash_profiles p ON p.user_id=u.id WHERE w.code=$1 AND w.status='waiting' AND w.currency=$2`, [code, s.stage]);
    if (w && !w.late) return { type: "withdrawal" as const, id: w.id, amount: w.amount, take: w.amount - w.fee, fee: w.fee, username: w.username, name: w.full_name, phone: w.phone, checked: w.checked, idType: w.id_type };
    if (w) throw new AppError(409, "This code has expired. The money goes back to the player's wallet.");
  } else throw new AppError(400, "Deposit codes have 8 digits and withdrawal codes have 10.");
  throw new AppError(404, "No unused code matches. Check the digits with the player.");
}
/** Records that cash changed hands. The first visit also records the ID check. */
export async function settle(user: User, r: { type: "deposit" | "withdrawal"; code: string; idType?: string; idLast4?: string }) {
  return tx(async (db) => {
    const a = await agentOf(user, db), s = await settings(db), cur = s.stage, code = tidy(r.code);
    const row = await one(`SELECT * FROM ${r.type === "deposit" ? "deposits" : "withdrawals"} WHERE code=$1 AND status='waiting' AND currency=$2 AND expires_at > now() FOR UPDATE`, [code, cur], db);
    if (!row) throw new AppError(409, "This code has already been used or has expired.");
    if (row.user_id === user.id) throw new AppError(403, "You cannot serve your own account.");
    const u = await one("SELECT u.username,u.status,p.* FROM users u JOIN cash_profiles p ON p.user_id=u.id WHERE u.id=$1 FOR UPDATE OF u", [row.user_id], db);
    if (u.status !== "active") throw new AppError(409, "This player's account is suspended. Send them to head office.");
    if (!u.checked_at || r.type === "withdrawal") {
      if (!r.idType || !/^[A-Za-z0-9]{4}$/.test(r.idLast4 ?? "")) throw new AppError(400, "Check the player's ID, then enter its type and last 4 characters.");
      if (!u.checked_at) await db.query("UPDATE cash_profiles SET checked_by=$2, checked_at=now(), id_type=$3, id_last4=$4 WHERE user_id=$1", [row.user_id, user.id, r.idType, r.idLast4!.toUpperCase()]);
      else if (u.id_type === r.idType && u.id_last4 !== r.idLast4!.toUpperCase()) throw new AppError(409, "This ID does not match the one shown before. Do not pay. Contact head office.");
    }
    const no = await receipt(db, r.type === "deposit" ? "D" : "W", cur), place = `${a.counter}, ${a.town}`;
    if (r.type === "deposit") {
      await mustBeOpen(cur, db);
      const cash = await held(cur, user.id, db);
      if (cash + row.amount > a.cash_limit) throw new AppError(409, `You hold ${say(cash)} and your limit is ${say(a.cash_limit)}. Hand over cash to head office first.`);
      await db.query("UPDATE deposits SET status='paid', agent_id=$2, receipt=$3, paid_at=now() WHERE id=$1", [row.id, user.id, no]);
      await post(db, { kind: "deposit", ref: `dep:${row.id}`, memo: `Deposit at ${place}`, by: user.id, currency: cur, legs: [[agentCash(cur, user.id), -row.amount], [wallet(cur, row.user_id), row.amount]] });
    } else {
      await db.query("UPDATE withdrawals SET status='paid', agent_id=$2, receipt=$3, paid_at=now() WHERE id=$1", [row.id, user.id, no]);
      await post(db, { kind: "withdraw-paid", ref: `wd:${row.id}:end`, memo: `Withdrawal at ${place}`, by: user.id, currency: cur, legs: [[withdrawHold(row.id), -row.amount], [agentCash(cur, user.id), row.amount - row.fee], [`fees:${cur}:withdraw`, row.fee]] });
    }
    return { receipt: no, type: r.type, username: u.username as string, name: u.full_name as string, amount: row.amount as number, fee: (row.fee ?? 0) as number, cash: r.type === "deposit" ? row.amount : row.amount - row.fee, counter: place, agent: a.full_name, at: new Date(), test: cur === "TEST" };
  });
}
export async function agentView(user: User) {
  const a = await agentOf(user, undefined, false), s = await settings(), cur = s.stage;
  const [cash, today, moves, counts] = await Promise.all([
    held(cur, user.id),
    one(`SELECT coalesce(sum(CASE WHEN e.amount<0 THEN -e.amount END) FILTER (WHERE t.kind='deposit'),0)::bigint AS deposits, count(*) FILTER (WHERE t.kind='deposit')::int AS deposit_n,
      coalesce(sum(e.amount) FILTER (WHERE t.kind='withdraw-paid'),0)::bigint AS paid, count(*) FILTER (WHERE t.kind='withdraw-paid')::int AS paid_n
      FROM ledger_entries e JOIN ledger_tx t ON t.id=e.tx_id WHERE e.account_id=$1 AND t.created_at >= date_trunc('day', now() AT TIME ZONE 'Africa/Juba') AT TIME ZONE 'Africa/Juba'`, [agentCash(cur, user.id)]),
    rows("SELECT id,kind,amount,note,status,receipt,created_at FROM cash_moves WHERE agent_id=$1 AND currency=$2 ORDER BY created_at DESC LIMIT 10", [user.id, cur]),
    rows("SELECT id,expected,counted,note,at FROM cash_counts WHERE agent_id=$1 AND currency=$2 ORDER BY at DESC LIMIT 5", [user.id, cur]),
  ]);
  return { stage: cur, open: s.open, agent: { name: a.full_name, counter: a.counter, town: a.town, status: a.status, reason: a.status_reason, limit: a.cash_limit }, cash, today, moves, counts };
}
export async function handOver(user: User, amount: number, note?: string) {
  await tx(async (db) => {
    await agentOf(user, db); const cur = (await settings(db)).stage;
    const { n } = await one("SELECT coalesce(sum(amount),0)::bigint AS n FROM cash_moves WHERE agent_id=$1 AND currency=$2 AND kind='handover' AND status='waiting'", [user.id, cur], db);
    if (n + amount > (await held(cur, user.id, db))) throw new AppError(409, "That is more cash than you hold.");
    await db.query("INSERT INTO cash_moves (currency,agent_id,kind,amount,note,created_by) VALUES ($1,$2,'handover',$3,$4,$2)", [cur, user.id, amount, note || null]);
  });
}
export async function countCash(user: User, counted: number, note?: string) {
  return tx(async (db) => {
    await agentOf(user, db); const cur = (await settings(db)).stage, expected = await held(cur, user.id, db);
    if (counted !== expected && !note) throw new AppError(400, `The system expects ${say(expected)}. Count again, or explain the difference of ${say(counted - expected)}.`);
    await db.query("INSERT INTO cash_counts (currency,agent_id,expected,counted,note) VALUES ($1,$2,$3,$4,$5)", [cur, user.id, expected, counted, note || null]);
    return { expected, counted };
  });
}

// ---- Cash between head office and counters ----
/** Whoever did not record the movement must confirm it. Only then does the ledger change. */
export async function closeMove(user: User, id: string, answer: "confirmed" | "refused" | "cancelled") {
  await tx(async (db) => {
    const m = await one("SELECT * FROM cash_moves WHERE id=$1 FOR UPDATE", [id], db);
    const office = user.role === "admin", mine = m?.agent_id === user.id;
    if (!m || (!office && !mine)) throw new AppError(404, "Not found.");
    if (m.status !== "waiting") throw new AppError(409, "This has already been dealt with.");
    const receiver = m.kind === "float" ? mine : office;
    if (answer === "cancelled" ? m.created_by !== user.id : !receiver || m.created_by === user.id) throw new AppError(403, "The other side has to confirm this.");
    const no = answer === "confirmed" ? await receipt(db, m.kind === "float" ? "F" : "H", m.currency) : null;
    await db.query("UPDATE cash_moves SET status=$2, receipt=$3, closed_by=$4, closed_at=now() WHERE id=$1", [id, answer, no, user.id]);
    if (answer === "confirmed") {
      const sign = m.kind === "float" ? 1 : -1, a = await one("SELECT counter,town FROM agents WHERE user_id=$1", [m.agent_id], db);
      await post(db, { kind: m.kind, ref: `move:${id}`, memo: `${m.kind === "float" ? "Cash sent to" : "Cash received from"} ${a.counter}, ${a.town}`, by: user.id, currency: m.currency, legs: [[`hq:${m.currency}`, sign * m.amount], [agentCash(m.currency, m.agent_id), -sign * m.amount]] });
    }
    if (office) await trail(db, user.id, `${answer === "confirmed" ? "Confirmed" : answer === "refused" ? "Refused" : "Cancelled"} cash ${m.kind}`, no ?? id, say(m.amount));
  });
}
export async function sendFloat(admin: User, agentId: string, amount: number, note?: string) {
  await tx(async (db) => {
    const cur = (await settings(db)).stage, a = await one<Agent>("SELECT * FROM agents WHERE user_id=$1 FOR UPDATE", [agentId], db);
    if (!a || a.status !== "active") throw new AppError(409, "Only an active agent can receive cash.");
    const { n } = await one("SELECT coalesce(sum(amount),0)::bigint AS n FROM cash_moves WHERE currency=$1 AND kind='float' AND status='waiting'", [cur], db);
    if (n + amount > -(await bal(`hq:${cur}`, db))) throw new AppError(409, "Head office does not hold that much cash. Record the money you put in first.");
    await db.query("INSERT INTO cash_moves (currency,agent_id,kind,amount,note,created_by) VALUES ($1,$2,'float',$3,$4,$5)", [cur, agentId, amount, note || null, admin.id]);
    await trail(db, admin.id, "Sent cash to counter", a.counter, say(amount));
  });
}

// ---- Super admin ----
export async function addAgent(admin: User, r: { username: string; name: string; counter: string; town: string; address: string; phone: string; limit: number }) {
  await tx(async (db) => {
    const u = await one("SELECT id,username,role,status FROM users WHERE lower(username)=lower($1) FOR UPDATE", [r.username], db);
    if (!u) throw new AppError(404, "No account has that username. Ask the agent to create one first.");
    if (u.role === "admin" || u.status !== "active") throw new AppError(409, "That account cannot be an agent.");
    for (const cur of ["TEST", "SSP"] as const) if (await bal(wallet(cur, u.id), db) || await one("SELECT 1 FROM withdrawals WHERE user_id=$1 AND status='waiting'", [u.id], db))
      throw new AppError(409, "That account still has cash in its wallet. It must be withdrawn before they become an agent.");
    const old = await one("SELECT status FROM agents WHERE user_id=$1", [u.id], db);
    if (old && old.status !== "removed") throw new AppError(409, "That person is already an agent.");
    await db.query(`INSERT INTO agents (user_id,full_name,counter,town,address,phone,cash_limit,added_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (user_id) DO UPDATE SET full_name=$2,counter=$3,town=$4,address=$5,phone=$6,cash_limit=$7,added_by=$8,status='active',status_reason=NULL,added_at=now()`, [u.id, r.name, r.counter, r.town, r.address, r.phone, r.limit, admin.id]);
    await db.query("UPDATE deposits SET status='cancelled' WHERE user_id=$1 AND status='waiting'", [u.id]);
    await trail(db, admin.id, "Added agent", u.username, `${r.counter}, ${r.town}`);
  });
}
export async function changeAgent(admin: User, id: string, r: { action: "suspend" | "restore" | "remove" | "limit"; reason?: string; limit?: number }) {
  await tx(async (db) => {
    const a = await one<Agent>("SELECT * FROM agents WHERE user_id=$1 FOR UPDATE", [id], db);
    if (!a || a.status === "removed") throw new AppError(404, "That agent does not exist.");
    if (r.action === "limit") {
      if (!r.limit) throw new AppError(400, "Enter a cash limit.");
      await db.query("UPDATE agents SET cash_limit=$2 WHERE user_id=$1", [id, r.limit]);
    } else if (r.action === "restore") await db.query("UPDATE agents SET status='active', status_reason=NULL WHERE user_id=$1", [id]);
    else {
      if (!r.reason) throw new AppError(400, "Give a reason. It stays on record.");
      if (r.action === "remove") {
        for (const cur of ["TEST", "SSP"] as const) { const c = await held(cur, id, db); if (cur === "SSP" && c) throw new AppError(409, `This agent still holds ${say(c)}. Suspend them, collect the cash and confirm the handover, then remove them.`); }
        if (await one("SELECT 1 FROM cash_moves WHERE agent_id=$1 AND status='waiting' AND currency='SSP'", [id], db)) throw new AppError(409, "A cash movement with this agent is still waiting to be confirmed.");
      }
      await db.query("UPDATE agents SET status=$2, status_reason=$3 WHERE user_id=$1", [id, r.action === "remove" ? "removed" : "suspended", r.reason]);
    }
    await trail(db, admin.id, { suspend: "Suspended agent", restore: "Restored agent", remove: "Removed agent", limit: "Changed agent cash limit" }[r.action], `${a.counter}, ${a.town}`, r.reason ?? (r.limit ? say(r.limit) : undefined));
  });
}
/** A suspended agent cannot record the cash they give back, so head office does, and the reason is kept. */
export async function collectFromSuspended(admin: User, id: string, amount: number, note: string) {
  await tx(async (db) => {
    const a = await one<Agent>("SELECT * FROM agents WHERE user_id=$1 FOR UPDATE", [id], db), cur = (await settings(db)).stage;
    if (!a || a.status !== "suspended") throw new AppError(409, "Only use this for a suspended agent. Active agents record their own handovers.");
    if (amount > (await held(cur, id, db))) throw new AppError(409, "That is more cash than this agent holds.");
    const m = await one("INSERT INTO cash_moves (currency,agent_id,kind,amount,note,created_by,one_sided) VALUES ($1,$2,'handover',$3,$4,$5,true) RETURNING id", [cur, id, amount, `Collected by head office without the agent: ${note}`, admin.id], db);
    const no = await receipt(db, "H", cur);
    await db.query("UPDATE cash_moves SET status='confirmed', receipt=$2, closed_by=$3, closed_at=now() WHERE id=$1", [m.id, no, admin.id]);
    await post(db, { kind: "handover", ref: `move:${m.id}`, memo: `Cash received from ${a.counter}, ${a.town}`, by: admin.id, currency: cur, legs: [[`hq:${cur}`, -amount], [agentCash(cur, id), amount]] });
    await trail(db, admin.id, "Collected cash from suspended agent", no, `${say(amount)}: ${note}`);
  });
}
export async function reverseDeposit(admin: User, no: string, reason: string) {
  await tx(async (db) => {
    const d = await one("SELECT * FROM deposits WHERE receipt=$1 FOR UPDATE", [no.trim().toUpperCase()], db);
    if (!d) throw new AppError(404, "No deposit has that receipt number.");
    if (d.status !== "paid") throw new AppError(409, "That deposit has already been reversed.");
    if ((await bal(wallet(d.currency, d.user_id), db)) < d.amount) throw new AppError(409, "The player has already used part of this money, so it cannot be reversed.");
    await db.query("UPDATE deposits SET status='reversed', reversed_by=$2, reversed_at=now(), reverse_reason=$3 WHERE id=$1", [d.id, admin.id, reason]);
    await post(db, { kind: "deposit-reversed", ref: `rev:${d.id}`, memo: `Deposit ${d.receipt} reversed`, by: admin.id, currency: d.currency, legs: [[wallet(d.currency, d.user_id), -d.amount], [agentCash(d.currency, d.agent_id), d.amount]] });
    await trail(db, admin.id, "Reversed deposit", d.receipt, `${say(d.amount)}: ${reason}`);
  });
}

export async function position(cur: Cash, db?: Db) {
  const r = await one(`SELECT coalesce(-sum(balance) FILTER (WHERE id='hq:'||$1),0)::bigint AS hq, coalesce(-sum(balance) FILTER (WHERE id LIKE 'agent:%'),0)::bigint AS counters,
      coalesce(sum(balance) FILTER (WHERE id LIKE 'cash:%'),0)::bigint AS wallets, coalesce(sum(balance) FILTER (WHERE id LIKE 'escrow:match:%'),0)::bigint AS games, coalesce(sum(balance) FILTER (WHERE id LIKE 'escrow:withdrawal:%'),0)::bigint AS withdrawals,
      coalesce(sum(balance) FILTER (WHERE id='fees:'||$1||':game'),0)::bigint AS game_fees, coalesce(sum(balance) FILTER (WHERE id='fees:'||$1||':withdraw'),0)::bigint AS withdraw_fees,
      coalesce(-sum(balance) FILTER (WHERE id='spent:'||$1),0)::bigint AS spent, coalesce(-sum(balance) FILTER (WHERE id='drawn:'||$1),0)::bigint AS drawn, coalesce(sum(balance) FILTER (WHERE id='capital:'||$1),0)::bigint AS capital
    FROM accounts WHERE currency=$1`, [cur], db);
  const cash = r.hq + r.counters, owed = r.wallets + r.games + r.withdrawals, fees = r.game_fees + r.withdraw_fees, margin = fees - r.spent;
  return { ...r, cash, owed, fees, margin, available: margin - r.drawn, covered: cash >= owed, gap: cash - owed - (margin - r.drawn) - r.capital } as Record<"hq" | "counters" | "wallets" | "games" | "withdrawals" | "game_fees" | "withdraw_fees" | "spent" | "drawn" | "capital" | "cash" | "owed" | "fees" | "margin" | "available" | "gap", number> & { covered: boolean };
}
/** Owner's money in and out, taxes, commissions and costs. None of it may eat into what players are owed. */
export async function officeEntry(admin: User, r: { kind: "capital-in" | "capital-out" | "tax" | "commission" | "expense" | "profit"; amount: number; note: string; password: string }) {
  await confirmPassword(admin, r.password);
  await tx(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(726010)");
    const cur = (await settings(db)).stage, p = await position(cur, db), own = p.available + p.capital;
    if (r.kind === "profit" && r.amount > p.available) throw new AppError(409, `The margin you can take is ${say(Math.max(0, p.available))}. The rest belongs to players or is your capital.`);
    if (r.kind === "capital-out" && r.amount > Math.min(p.capital, own)) throw new AppError(409, `You can take back up to ${say(Math.max(0, Math.min(p.capital, own)))} of your capital.`);
    if (["tax", "commission", "expense"].includes(r.kind) && r.amount > own) throw new AppError(409, "That is more than your margin and capital. The rest is players' money. Put capital in first.");
    const e = await one("INSERT INTO office_entries (currency,kind,amount,note,by_user) VALUES ($1,$2,$3,$4,$5) RETURNING id", [cur, r.kind, r.amount, r.note, admin.id], db);
    const against = r.kind.startsWith("capital") ? "capital" : r.kind === "profit" ? "drawn" : "spent", into = r.kind === "capital-in" ? -1 : 1;
    await post(db, { kind: r.kind, ref: `office:${e.id}`, memo: r.note, by: admin.id, currency: cur, legs: [[`hq:${cur}`, into * r.amount], [`${against}:${cur}`, -into * r.amount]] });
    await trail(db, admin.id, { "capital-in": "Put capital in", "capital-out": "Took capital back", tax: "Paid tax", commission: "Paid agent commission", expense: "Paid expense", profit: "Took profit" }[r.kind], `#${e.id}`, `${say(r.amount)}: ${r.note}`);
  });
}
export async function changeSettings(admin: User, r: Partial<Record<"min_deposit" | "max_deposit" | "min_withdraw" | "min_stake" | "max_stake" | "tax_percent", number>> & Partial<Record<"support_phone" | "support_whatsapp" | "support_email", string | null>> & { open?: boolean; football?: boolean; hosting_paid?: boolean }) {
  const s = await settings();
  if (r.open && s.stage === "SSP" && s.licence_until! < new Date()) throw new AppError(409, "The licence date has passed. Record the renewed licence first.");
  const n = { ...s, ...r };
  if (n.min_deposit > n.max_deposit || n.min_stake > n.max_stake) throw new AppError(400, "A minimum cannot be above its maximum.");
  await tx(async (db) => {
    await db.query("UPDATE cash_settings SET open=$1,min_deposit=$2,max_deposit=$3,min_withdraw=$4,min_stake=$5,max_stake=$6,tax_percent=$7,football=$8,hosting_paid=$9,support_phone=$10,support_whatsapp=$11,support_email=$12", [n.open, n.min_deposit, n.max_deposit, n.min_withdraw, n.min_stake, n.max_stake, n.tax_percent, n.football, n.hosting_paid, n.support_phone || null, n.support_whatsapp || null, n.support_email || null]);
    await trail(db, admin.id, r.open === undefined ? "Changed cash settings" : r.open ? "Opened cash" : "Closed cash", s.stage === "TEST" ? "Test money" : "Real money", JSON.stringify(r));
  });
}
/** What must be true before real money can be turned on. */
export async function readiness() {
  const s = await settings(), r = await one(`SELECT (SELECT count(*) FROM agents WHERE status='active')::int AS agents, (SELECT bool_and(totp_on) FROM users WHERE role='admin') AS owner, (SELECT count(*) FROM agents a JOIN users u ON u.id=a.user_id WHERE a.status='active' AND NOT u.totp_on)::int AS bare, (SELECT max(at) FROM backups) AS backup`);
  const books = [await audit("points"), await audit("TEST"), await audit("SSP")].every((x) => x.ok), site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  return [
    { key: "owner", label: "Two-step login is on for you", ok: !!r.owner, must: true, how: "Turn it on under You." },
    { key: "agents", label: r.agents ? `${r.agents} active ${r.agents === 1 ? "agent" : "agents"}` : "At least one active agent", ok: r.agents > 0, must: true, how: "Add one under Agents." },
    { key: "support", label: "A support phone number players can call", ok: !!s.support_phone, must: true, how: "Add it under Contacts below." },
    { key: "hosting", label: "Paid hosting for a business", ok: s.hosting_paid, must: true, how: "Vercel's free plan is not for commercial use. Upgrade Vercel and Neon, then tick this under Contacts below." },
    { key: "backup", label: "A backup from the last 7 days", ok: !!r.backup && Date.now() - +new Date(r.backup) < 7 * 86400000, must: true, how: "Download one below and keep it somewhere safe." },
    { key: "books", label: "All books balance", ok: books, must: true, how: "Stop and investigate." },
    { key: "bare", label: "Two-step login is on for every agent", ok: r.agents > 0 && r.bare === 0, must: false, how: "Agents cannot serve real money until they turn it on." },
    { key: "domain", label: "Your own domain is connected", ok: !!site && !/vercel\.app/.test(site), must: false, how: "Buy sittagames.com, add it in Vercel and set NEXT_PUBLIC_SITE_URL." },
    { key: "football", label: "Cash football is allowed", ok: s.football, must: false, how: "Read the note beside its switch first." },
  ];
}
/** Switches from test money to real pounds, once, with a licence on record. Test money does not carry over. */
export async function goLive(admin: User, r: { licenceNo: string; licenceBy: string; licenceUntil: string; password: string }) {
  await confirmPassword(admin, r.password);
  if ((await settings()).stage === "TEST") { const missing = (await readiness()).filter((x) => x.must && !x.ok); if (missing.length) throw new AppError(409, `Not ready yet: ${missing.map((x) => x.label.toLowerCase()).join(", ")}.`); }
  if (new Date(r.licenceUntil) <= new Date()) throw new AppError(400, "The licence must still be valid.");
  await tx(async (db) => {
    const s = await one<Settings>("SELECT * FROM cash_settings FOR UPDATE", [], db);
    if (s!.stage === "SSP") { await db.query("UPDATE cash_settings SET licence_no=$1,licence_by=$2,licence_until=$3", [r.licenceNo, r.licenceBy, r.licenceUntil]); return trail(db, admin.id, "Updated licence", r.licenceNo, `${r.licenceBy}, until ${r.licenceUntil}`); }
    if (await one("SELECT 1 FROM matches WHERE status='active' AND currency='TEST' UNION ALL SELECT 1 FROM football_games WHERE status='live' AND currency='TEST' UNION ALL SELECT 1 FROM football_cups WHERE status='running' AND currency='TEST'", [], db)) throw new AppError(409, "A test-money game is still running. Wait for it to finish.");
    for (const w of await rows("SELECT * FROM withdrawals WHERE status='waiting' FOR UPDATE", [], db)) await returnWithdrawal(db, w, "cancelled");
    await db.query("UPDATE deposits SET status='cancelled' WHERE status='waiting'");
    await db.query("UPDATE cash_moves SET status='cancelled', closed_by=$1, closed_at=now() WHERE status='waiting'", [admin.id]);
    await db.query("UPDATE rooms SET status='closed', closed_at=now(), kickoff_at=NULL WHERE currency='TEST' AND status<>'closed'");
    await db.query("UPDATE football_games SET status='void', end_reason='closed', finished_at=now() WHERE currency='TEST' AND status IN ('open','ready')");
    await db.query("UPDATE football_cups SET status='cancelled', finished_at=now() WHERE currency='TEST' AND status='open'");
    // Real money starts with a fresh ID check for everyone.
    await db.query("UPDATE cash_profiles SET checked_at=NULL, checked_by=NULL, id_type=NULL, id_last4=NULL");
    await db.query("UPDATE cash_settings SET stage='SSP', open=true, licence_no=$1,licence_by=$2,licence_until=$3, live_at=now(), live_by=$4", [r.licenceNo, r.licenceBy, r.licenceUntil, admin.id]);
    await trail(db, admin.id, "Switched to real money", r.licenceNo, `${r.licenceBy}, until ${r.licenceUntil}`);
  });
}
/** The live picture for the owner. */
export async function dashboard() {
  const s = await settings(), cur = s.stage;
  const [ready, p, check, agents, feed, moves, counts, office] = await Promise.all([
    readiness(),
    position(cur), audit(cur),
    rows(`SELECT a.user_id AS id,u.username,a.full_name,a.counter,a.town,a.address,a.phone,a.status,a.status_reason,a.cash_limit,coalesce(-x.balance,0)::bigint AS cash,
        coalesce(d.n,0)::int AS deposit_n,coalesce(d.total,0)::bigint AS deposits,coalesce(w.n,0)::int AS paid_n,coalesce(w.total,0)::bigint AS paid,
        (SELECT json_build_object('expected',c.expected,'counted',c.counted,'at',c.at) FROM cash_counts c WHERE c.agent_id=a.user_id AND c.currency=$1 ORDER BY c.at DESC LIMIT 1) AS last_count
      FROM agents a JOIN users u ON u.id=a.user_id LEFT JOIN accounts x ON x.id='agent:'||$1||':'||a.user_id
      LEFT JOIN LATERAL (SELECT count(*) AS n,sum(amount) AS total FROM deposits WHERE agent_id=a.user_id AND currency=$1 AND status='paid' AND paid_at >= date_trunc('day', now() AT TIME ZONE 'Africa/Juba') AT TIME ZONE 'Africa/Juba') d ON true
      LEFT JOIN LATERAL (SELECT count(*) AS n,sum(amount-fee) AS total FROM withdrawals WHERE agent_id=a.user_id AND currency=$1 AND paid_at >= date_trunc('day', now() AT TIME ZONE 'Africa/Juba') AT TIME ZONE 'Africa/Juba') w ON true
      WHERE a.status<>'removed' ORDER BY a.town,a.counter`, [cur]),
    activity(cur, {}, 40),
    rows(`SELECT m.id,m.kind,m.amount,m.note,m.created_at,a.counter,a.town,a.full_name FROM cash_moves m JOIN agents a ON a.user_id=m.agent_id WHERE m.status='waiting' AND m.currency=$1 ORDER BY m.created_at`, [cur]),
    rows(`SELECT c.id,c.expected,c.counted,c.note,c.at,a.counter,a.town,a.full_name FROM cash_counts c JOIN agents a ON a.user_id=c.agent_id WHERE c.currency=$1 AND c.expected<>c.counted AND c.seen_at IS NULL ORDER BY c.at DESC`, [cur]),
    rows("SELECT id,kind,amount,note,at FROM office_entries WHERE currency=$1 ORDER BY id DESC LIMIT 15", [cur]),
  ]);
  return { settings: s, ready, position: p, check, taxGuide: Math.round((p.fees * s.tax_percent) / 100), agents, feed, moves, counts, office };
}
export async function seenCount(admin: User, id: number, note: string) {
  await tx(async (db) => {
    const c = await one("UPDATE cash_counts SET seen_by=$2, seen_at=now() WHERE id=$1 AND seen_at IS NULL RETURNING expected,counted", [id, admin.id], db);
    if (!c) throw new AppError(404, "Not found.");
    await trail(db, admin.id, "Reviewed cash difference", `#${id}`, `${say(c.counted - c.expected)} ${c.counted < c.expected ? "short" : "over"}: ${note}`);
  });
}
/** Every time cash changed hands, newest first. */
export const activity = (cur: Cash, f: { agent?: string; from?: Date; to?: Date }, max: number) => rows(`SELECT * FROM (
    SELECT d.paid_at AS at,'Deposit' AS type,d.receipt,u.username AS player,p.full_name AS name,d.amount AS cash_in,0 AS cash_out,0 AS fee,a.counter,a.town,a.full_name AS agent,a.user_id AS agent_id,(d.status='reversed') AS reversed
      FROM deposits d JOIN users u ON u.id=d.user_id JOIN cash_profiles p ON p.user_id=u.id JOIN agents a ON a.user_id=d.agent_id WHERE d.currency=$1 AND d.paid_at IS NOT NULL
    UNION ALL SELECT d.reversed_at,'Deposit reversed',d.receipt,u.username,p.full_name,-d.amount,0,0,a.counter,a.town,a.full_name,a.user_id,false
      FROM deposits d JOIN users u ON u.id=d.user_id JOIN cash_profiles p ON p.user_id=u.id JOIN agents a ON a.user_id=d.agent_id WHERE d.currency=$1 AND d.status='reversed'
    UNION ALL SELECT w.paid_at,'Withdrawal',w.receipt,u.username,p.full_name,0,w.amount-w.fee,w.fee,a.counter,a.town,a.full_name,a.user_id,false
      FROM withdrawals w JOIN users u ON u.id=w.user_id JOIN cash_profiles p ON p.user_id=u.id JOIN agents a ON a.user_id=w.agent_id WHERE w.currency=$1 AND w.status='paid'
    UNION ALL SELECT m.closed_at,CASE m.kind WHEN 'float' THEN 'Cash from head office' ELSE 'Handed to head office' END,m.receipt,NULL,NULL,CASE m.kind WHEN 'float' THEN m.amount ELSE 0 END,CASE m.kind WHEN 'handover' THEN m.amount ELSE 0 END,0,a.counter,a.town,a.full_name,a.user_id,false
      FROM cash_moves m JOIN agents a ON a.user_id=m.agent_id WHERE m.currency=$1 AND m.status='confirmed'
  ) x WHERE ($2::uuid IS NULL OR agent_id=$2) AND ($3::timestamptz IS NULL OR at >= $3) AND ($4::timestamptz IS NULL OR at < $4) ORDER BY at DESC LIMIT ${max}`, [cur, f.agent ?? null, f.from ?? null, f.to ?? null]);

const MAX_LINES = 5000;
/** A statement for one counter or all of them. Totals come from the ledger and are checked against the receipts. */
export async function report(user: User, r: { from: string; to: string; agent?: string }) {
  const office = user.role === "admin";
  if (!office) { await agentOf(user, undefined, false); r = { ...r, agent: user.id }; }
  const s = await settings(), cur = s.stage;
  const range = await one(`SELECT ($1::date)::timestamp AT TIME ZONE 'Africa/Juba' AS a, ($2::date + 1)::timestamp AT TIME ZONE 'Africa/Juba' AS b`, [r.from, r.to]);
  if (range.b <= range.a) throw new AppError(400, "The end date is before the start date.");
  if (range.b - range.a > 367 * 86400000) throw new AppError(400, "Choose a period of up to a year.");
  const agents = await rows(`SELECT a.user_id AS id,a.full_name,a.counter,a.town,a.status,
      coalesce(-sum(e.amount) FILTER (WHERE t.created_at < $2),0)::bigint AS opening,
      coalesce(-sum(e.amount) FILTER (WHERE t.kind IN ('deposit','deposit-reversed') AND t.created_at >= $2),0)::bigint AS deposits,
      coalesce(sum(e.amount) FILTER (WHERE t.kind='withdraw-paid' AND t.created_at >= $2),0)::bigint AS paid,
      coalesce(-sum(e.amount) FILTER (WHERE t.kind='float' AND t.created_at >= $2),0)::bigint AS received,
      coalesce(sum(e.amount) FILTER (WHERE t.kind='handover' AND t.created_at >= $2),0)::bigint AS handed,
      coalesce(-sum(e.amount),0)::bigint AS closing
    FROM agents a LEFT JOIN ledger_entries e ON e.account_id='agent:'||$1||':'||a.user_id AND EXISTS (SELECT 1 FROM ledger_tx x WHERE x.id=e.tx_id AND x.created_at < $3) LEFT JOIN ledger_tx t ON t.id=e.tx_id
    WHERE ($4::uuid IS NULL OR a.user_id=$4) GROUP BY a.user_id HAVING a.status<>'removed' OR count(e.id)>0 ORDER BY a.town,a.counter`, [cur, range.a, range.b, r.agent ?? null]);
  if (r.agent && !agents.length) throw new AppError(404, "That agent does not exist.");
  const lines = (await activity(cur, { agent: r.agent, from: range.a, to: range.b }, MAX_LINES)).reverse();
  const sum = (k: string, l: any[] = agents) => l.reduce((n, x) => n + Number(x[k]), 0);
  const total = { opening: sum("opening"), deposits: sum("deposits"), paid: sum("paid"), received: sum("received"), handed: sum("handed"), closing: sum("closing"), withdrawFees: sum("fee", lines) };
  const matches = total.opening + total.deposits + total.received - total.paid - total.handed === total.closing
    && (lines.length === MAX_LINES || sum("cash_in", lines) - sum("cash_out", lines) === total.closing - total.opening);
  const counts = await rows("SELECT c.at,c.expected,c.counted,c.note,a.counter,a.town FROM cash_counts c JOIN agents a ON a.user_id=c.agent_id WHERE c.currency=$1 AND ($2::uuid IS NULL OR c.agent_id=$2) AND c.at >= $3 AND c.at < $4 ORDER BY c.at", [cur, r.agent ?? null, range.a, range.b]);
  let business = null;
  if (office && !r.agent) {
    const b = await one(`SELECT coalesce(sum(e.amount) FILTER (WHERE e.account_id='fees:'||$1||':game'),0)::bigint AS game_fees, coalesce(sum(e.amount) FILTER (WHERE e.account_id='fees:'||$1||':withdraw'),0)::bigint AS withdraw_fees,
        coalesce(-sum(e.amount) FILTER (WHERE t.kind='tax' AND e.account_id='spent:'||$1),0)::bigint AS tax, coalesce(-sum(e.amount) FILTER (WHERE t.kind='commission' AND e.account_id='spent:'||$1),0)::bigint AS commission,
        coalesce(-sum(e.amount) FILTER (WHERE t.kind='expense' AND e.account_id='spent:'||$1),0)::bigint AS expense, coalesce(-sum(e.amount) FILTER (WHERE e.account_id='drawn:'||$1),0)::bigint AS profit_taken
      FROM ledger_entries e JOIN ledger_tx t ON t.id=e.tx_id WHERE t.created_at >= $2 AND t.created_at < $3 AND (e.account_id LIKE 'fees:%' OR e.account_id LIKE 'spent:%' OR e.account_id LIKE 'drawn:%')`, [cur, range.a, range.b]);
    const { n } = await one("SELECT (SELECT count(*) FROM matches WHERE currency=$1 AND status='finished' AND finished_at >= $2 AND finished_at < $3)::int + (SELECT count(*) FROM football_games WHERE currency=$1 AND stake>0 AND status='done' AND finished_at >= $2 AND finished_at < $3)::int AS n", [cur, range.a, range.b]);
    business = { ...b, rounds: n, margin: b.game_fees + b.withdraw_fees - b.tax - b.commission - b.expense };
  }
  const by = await one("SELECT username FROM users WHERE id=$1", [user.id]);
  await rows("INSERT INTO audit_log (admin_id,action,target,detail) VALUES ($1,'Made report',$2,$3)", [user.id, r.agent ? agents[0].counter : "All counters", `${r.from} to ${r.to}`]);
  return { stage: cur, from: r.from, to: r.to, madeAt: new Date(), madeBy: by.username as string, agents, total, lines, cut: lines.length === MAX_LINES, matches, counts, business };
}
