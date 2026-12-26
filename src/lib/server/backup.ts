import { gzipSync } from "node:zlib";
import type { User } from "./auth";
import { rows, tx } from "./db";
import { confirmPassword } from "./cash";
/** Everything needed to rebuild the site, from one moment, as compressed JSON. Log-in sessions are left out. */
export async function backup(admin: User, password: string) {
  await confirmPassword(admin, password);
  const { text, n } = await tx(async (db) => {
    await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const tables = (await rows("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('sessions','rate_limits','football_inputs') ORDER BY tablename", [], db)).map((r) => r.tablename as string), out: Record<string, unknown[]> = {}; let n = 0;
    for (const t of tables) { out[t] = (await rows(`SELECT to_jsonb(x) AS r FROM "${t.replace(/"/g, "")}" x`, [], db)).map((r) => r.r); n += out[t].length; }
    return { text: JSON.stringify({ made: new Date().toISOString(), tables: out }), n };
  });
  const file = gzipSync(text);
  await rows("INSERT INTO backups (by_user,rows,bytes) VALUES ($1,$2,$3)", [admin.id, n, file.length]);
  await rows("INSERT INTO audit_log (admin_id,action,target,detail) VALUES ($1,'Downloaded backup',$2,$3)", [admin.id, `${n} rows`, null]);
  return file;
}
