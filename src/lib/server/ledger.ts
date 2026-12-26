import type { Cash, Currency } from "../rules";
import { AppError, one, type Db } from "./db";

export const userAccount = (id: string) => `user:${id}`;
/** A player's balance in any currency. Points and each kind of cash are separate accounts. */
export const wallet = (cur: Currency, id: string) => (cur === "points" ? userAccount(id) : `cash:${cur}:${id}`);
export const gameFees = (cur: Currency) => (cur === "points" ? FEES : `fees:${cur}:game`);
export const agentCash = (cur: Cash, id: string) => `agent:${cur}:${id}`;
export const withdrawHold = (id: string) => `escrow:withdrawal:${id}`;
export const matchEscrow = (id: string) => `escrow:match:${id}`;
export const tournamentEscrow = (id: string) => `escrow:tournament:${id}`;
export const ISSUE = "sys:issue";
export const FEES = "sys:fees";

/**
 * Posts one balanced transaction. `ref` makes it idempotent: posting the same
 * ref twice does nothing the second time and returns false.
 */
export async function post(
  db: Db,
  t: { kind: string; ref: string; memo?: string; by?: string; currency?: Currency; legs: [account: string, amount: number][] },
): Promise<boolean> {
  const legs = t.legs.filter(([, n]) => n !== 0);
  if (legs.some(([, n]) => !Number.isSafeInteger(n))) throw new Error("ledger amounts must be whole numbers");
  if (legs.reduce((n, [, a]) => n + a, 0) !== 0) throw new Error("ledger transaction does not balance");
  if (!legs.length) return true;
  const row = await one(
    "INSERT INTO ledger_tx (kind, ref, memo, created_by) VALUES ($1,$2,$3,$4) ON CONFLICT (ref) DO NOTHING RETURNING id",
    [t.kind, t.ref, t.memo ?? null, t.by ?? null], db);
  if (!row) return false;
  // Always lock accounts in the same order so two transactions cannot deadlock.
  for (const [account, amount] of legs.sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (/^(escrow|cash|agent):/.test(account)) await db.query("INSERT INTO accounts (id,currency,allow_negative) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [account, t.currency ?? "points", account.startsWith("agent:")]);
    let acc;
    try {
      acc = await one("UPDATE accounts SET balance = balance + $2 WHERE id = $1 AND currency = $3 RETURNING balance", [account, amount, t.currency ?? "points"], db);
    } catch (e: any) {
      if (e?.constraint === "accounts_not_negative") throw new AppError(409, t.currency && t.currency !== "points" ? "Not enough money in the account." : "Not enough points.", "points");
      if (e?.constraint === "accounts_cash_held") throw new AppError(409, account.startsWith("hq:") ? "Head office does not hold that much cash." : "This counter does not hold enough cash.", "cash");
      throw e;
    }
    if (!acc) throw new Error(`unknown account ${account}`);
    await db.query("INSERT INTO ledger_entries (tx_id, account_id, amount, balance_after) VALUES ($1,$2,$3,$4)",
      [row.id, account, amount, acc.balance]);
  }
  return true;
}

/** True when every cached balance equals the sum of its entries and all entries sum to zero. */
export async function audit(currency: Currency = "points"): Promise<{ ok: boolean; mismatched: number; total: number; issued: number; fees: number }> {
  const r = await one(`
    WITH s AS (SELECT account_id, sum(amount) AS n FROM ledger_entries GROUP BY 1)
    SELECT count(*) FILTER (WHERE a.balance <> coalesce(s.n,0))::int AS mismatched, coalesce(sum(a.balance),0)::bigint AS total,
      -sum(a.balance) FILTER (WHERE a.id='${ISSUE}')::bigint AS issued, coalesce(sum(a.balance) FILTER (WHERE a.id='${FEES}'),0)::bigint AS fees
    FROM accounts a LEFT JOIN s ON s.account_id = a.id WHERE a.currency = $1`, [currency]);
  return { ok: r.mismatched === 0 && r.total === 0, ...r };
}
