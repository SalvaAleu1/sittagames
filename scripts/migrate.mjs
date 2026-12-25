// Applies db/migrations/*.sql in order, each once. Safe to run again.
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { connectionOptions } from "../db/connection.mjs";

const deploy = process.argv.includes("--deploy");
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (deploy && process.env.VERCEL && process.env.VERCEL_ENV !== "production") {
  console.log("Preview build: migrations skipped.");
  process.exit(0);
}
if (!url) {
  if (deploy) { console.log("No DATABASE_URL: migrations skipped."); process.exit(0); }
  console.error("DATABASE_URL is not set"); process.exit(1);
}
const client = new pg.Client(connectionOptions(url));
await client.connect();
try {
  await client.query("SELECT pg_advisory_lock(726001)");
  await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())");
  const done = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
  const dir = path.join(process.cwd(), "db/migrations");
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    await client.query("BEGIN");
    try {
      await client.query(fs.readFileSync(path.join(dir, f), "utf8"));
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [f]);
      await client.query("COMMIT");
      console.log("Applied", f);
    } catch (e) { await client.query("ROLLBACK"); throw e; }
  }
  console.log("Database is up to date.");
} finally { await client.end(); }
