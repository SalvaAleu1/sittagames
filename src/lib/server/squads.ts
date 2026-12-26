import { parseSquad, type Player } from "../football/squad";
import { team as findTeam, TEAMS } from "../football/teams";
import { AppError, one, rows } from "./db";
const FRESH_HOURS = 20;
const AGENT = "SittaGames/1.0 (https://sittagames.vercel.app; squads for a football game)";
interface Page { title: string; missing?: boolean; revisions?: { revid: number; timestamp: string; slots: { main: { content: string } } }[] }
/** Reads several articles in one request, as Wikipedia asks of automated readers. */
async function pages(titles: string[]): Promise<Map<string, Page>> {
  const q = new URLSearchParams({ action: "query", prop: "revisions", rvprop: "content|ids|timestamp", rvslots: "main", redirects: "1", format: "json", formatversion: "2", titles: titles.join("|") });
  const res = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { headers: { "User-Agent": AGENT, "Api-User-Agent": AGENT }, signal: AbortSignal.timeout(20000), cache: "no-store" });
  if (!res.ok) throw new Error(`Wikipedia answered ${res.status}`);
  const d: any = (await res.json()).query, to = new Map<string, string>();
  for (const x of [...(d?.normalized ?? []), ...(d?.redirects ?? [])]) to.set(x.from, x.to);
  const by = new Map<string, Page>((d?.pages ?? []).map((p: Page) => [p.title, p]));
  return new Map(titles.flatMap((t) => { let n = t; for (let i = 0; i < 4 && to.has(n); i++) n = to.get(n)!; const p = by.get(n); return p ? [[t, p] as const] : []; }));
}
/** Refreshes these teams. A squad that cannot be read is left as it was, with the reason stored. */
export async function refreshSquads(ids: string[], read = pages): Promise<{ updated: number; problems: Record<string, string> }> {
  const problems: Record<string, string> = {}; let updated = 0;
  for (let i = 0; i < ids.length; i += 4) {
    const some = ids.slice(i, i + 4).map((id) => findTeam(id)!), got = await read(some.map((t) => t.page)).catch((e) => String(e.message ?? e));
    for (const t of some) {
      const p = typeof got === "string" ? undefined : got.get(t.page), rev = p?.revisions?.[0], list = rev ? parseSquad(rev.slots.main.content) : null;
      const problem = typeof got === "string" ? got : !rev ? "Article not found" : !list ? "Squad list not found in the article" : null;
      await rows(`INSERT INTO squads (team,page,players,revision,edited_at,updated_at,tried_at,problem) VALUES ($1,$2,$3,$4,$5,CASE WHEN $6::text IS NULL THEN now() END,now(),$6)
        ON CONFLICT (team) DO UPDATE SET page=$2, tried_at=now(), problem=$6, players=CASE WHEN $6::text IS NULL THEN $3 ELSE squads.players END, revision=coalesce($4,squads.revision), edited_at=coalesce($5,squads.edited_at), updated_at=CASE WHEN $6::text IS NULL THEN now() ELSE squads.updated_at END`,
        [t.id, t.page, JSON.stringify(list ?? []), list ? rev!.revid : null, list ? rev!.timestamp : null, problem]);
      if (problem) problems[t.id] = problem; else updated++;
    }
  }
  return { updated, problems };
}
export interface Squad { team: string; players: Player[]; updatedAt: Date; page: string }
/** A team's squad, brought up to date first if it is more than a day old. */
export async function squad(id: string): Promise<Squad> {
  if (!findTeam(id)) throw new AppError(404, "That team is not in the game.");
  const get = () => one(`SELECT team,players,page,updated_at AS "updatedAt",(coalesce(tried_at,'epoch') < now()-interval '${FRESH_HOURS} hours') AS stale FROM squads WHERE team=$1`, [id]);
  let s = await get();
  if (!s || s.stale) { await refreshSquads([id]).catch((e) => console.error("squad", id, e)); s = await get(); }
  if (!s?.players.length) throw new AppError(503, `The squad for ${findTeam(id)!.name} could not be loaded. Choose another team or try again later.`);
  return { team: s.team, players: s.players, updatedAt: s.updatedAt, page: s.page };
}
/** Refreshes the squads that were checked longest ago. Run daily for all of them. */
export async function refreshStale(limit = TEAMS.length, olderThanHours = FRESH_HOURS) {
  const seen = new Map((await rows("SELECT team,tried_at FROM squads")).map((r) => [r.team, +new Date(r.tried_at)])), cut = Date.now() - olderThanHours * 3600000;
  const due = TEAMS.map((t) => t.id).filter((id) => (seen.get(id) ?? 0) < cut).sort((a, b) => (seen.get(a) ?? 0) - (seen.get(b) ?? 0)).slice(0, limit);
  return due.length ? refreshSquads(due) : { updated: 0, problems: {} };
}
