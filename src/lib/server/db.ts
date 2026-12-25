import { connectionOptions } from "../../../db/connection.mjs";
import { Pool, types, type PoolClient } from "pg";
types.setTypeParser(20, (v) => Number(v)); // bigint; points stay far below 2^53

export type Db = Pick<PoolClient, "query">;
const g = globalThis as unknown as { __pool?: Pool };

export const dbUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
export function pool(): Pool {
  if (!dbUrl()) throw new AppError(503, "The game server is not connected to its database yet.");
  if (!g.__pool) {
    g.__pool = new Pool({ ...connectionOptions(dbUrl()), max: 5, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 });
    g.__pool.on("error", (e) => console.error("idle db client", e.message));
  }
  return g.__pool;
}
export async function rows<T = any>(sql: string, args: unknown[] = [], db: Db = pool()): Promise<T[]> {
  return (await db.query(sql, args)).rows as T[];
}
export async function one<T = any>(sql: string, args: unknown[] = [], db: Db = pool()): Promise<T | undefined> {
  return (await rows<T>(sql, args, db))[0];
}
/** Runs fn in a transaction and retries on deadlock or serialization failure. */
export async function tx<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const c = await pool().connect();
    let broken: Error | undefined;
    try {
      await c.query("BEGIN");
      const out = await fn(c);
      await c.query("COMMIT");
      return out;
    } catch (e: any) {
      await c.query("ROLLBACK").catch((x) => { broken = x; });
      if ((e?.code === "40P01" || e?.code === "40001") && attempt < 3) continue;
      throw e;
    } finally { c.release(broken); }
  }
}

/** An error whose message is safe to show to the player. */
export class AppError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
