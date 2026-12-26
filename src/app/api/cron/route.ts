import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { rows } from "@/lib/server/db";
import { refreshStale } from "@/lib/server/squads";
import { tick } from "@/lib/server/players";
export const maxDuration = 300;
/** Daily upkeep from Vercel Cron. An outside scheduler may call it more often with the same token. */
export async function GET(req: NextRequest) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ""}`), got = Buffer.from(req.headers.get("authorization") ?? "");
  if (!process.env.CRON_SECRET || want.length !== got.length || !timingSafeEqual(want, got)) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  await tick(true);
  await rows("DELETE FROM sessions WHERE expires_at < now()");
  await rows("DELETE FROM rate_limits WHERE bucket * split_part(key, ':', -1)::bigint < extract(epoch FROM now()) - 86400");
  const squads = await refreshStale().catch((e) => ({ updated: 0, problems: { all: String(e) } }));
  return NextResponse.json({ ok: true, squads });
}
