import { AppError, one, type Db } from "./db";

export const userAccount = (id: string) => `user:${id}`;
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
  t: { kind: string; ref: string; memo?: string; by?: string; legs: [account: string, amount: number][] },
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
    if (account.startsWith("escrow:")) await db.query("INSERT INTO accounts (id) VALUES ($1) ON CONFLICT DO NOTHING", [account]);
    let acc;
    try {
      acc = await one("UPDATE accounts SET balance = balance + $2 WHERE id = $1 RETURNING balance", [account, amount], db);
    } catch (e: any) {
      if (e?.constraint === "accounts_not_negative") throw new AppError(409, "Not enough points.", "points");
      throw e;
    }
    if (!acc) throw new Error(`unknown account ${account}`);
    await db.query("INSERT INTO ledger_entries (tx_id, account_id, amount, balance_after) VALUES ($1,$2,$3,$4)",
      [row.id, account, amount, acc.balance]);
  }
  return true;
}

/** True when every cached balance equals the sum of its entries and all entries sum to zero. */
export async function audit(): Promise<{ ok: boolean; mismatched: number; total: number; issued: number; fees: number }> {
  const r = await one(`
    WITH s AS (SELECT account_id, sum(amount) AS n FROM ledger_entries GROUP BY 1)
    SELECT count(*) FILTER (WHERE a.balance <> coalesce(s.n,0))::int AS mismatched, sum(a.balance)::bigint AS total,
      -sum(a.balance) FILTER (WHERE a.id='${ISSUE}')::bigint AS issued, sum(a.balance) FILTER (WHERE a.id='${FEES}')::bigint AS fees
    FROM accounts a LEFT JOIN s ON s.account_id = a.id`);
  return { ok: r.mismatched === 0 && r.total === 0, ...r };
}
