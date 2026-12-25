"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Loading, Problem, useAction, useMe } from "@/components/Shell";
import { call, MODES, num, when } from "@/lib/client";
import { prizesFor } from "@/lib/prizes";
export default function Tournament() {
  const { id } = useParams<{ id: string }>(), { me, refresh } = useMe(), a = useAction(), [d, setD] = useState<any>(null), [error, setError] = useState("");
  const load = useCallback(() => call(`tournaments/${id}`).then((r) => { setD(r); setError(""); }, (e) => setError(e.message)), [id]);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 6000); return () => clearInterval(t); }, [load]);
  if (!d) return error ? <Problem text={error} /> : <Loading />;
  const t = d.tournament, mine = d.players.find((p: any) => p.me), z = prizesFor(t.entry * d.players.length + t.bonus), myMatch = d.matches.find((m: any) => m.mine && m.status === "active");
  const started = t.status !== "open" || new Date(t.starts_at) <= new Date(), rounds = [...new Set<number>(d.matches.map((m: any) => m.round))];
  const roundName = (r: number) => (r === t.rounds ? "Final" : r === t.rounds - 1 ? "Semi-finals" : `Round ${r}`);
  const act = (method: "POST" | "DELETE") => a.run(async () => { await call(`tournaments/${id}`, method); await Promise.all([load(), refresh()]); });
  return (
    <>
      <section className="panel"><h1>{t.name}</h1>
        <p>{t.status === "open" ? `Starts ${when(t.starts_at)}` : t.status === "running" ? `${roundName(t.round)} in progress` : t.status === "finished" ? `Won by ${t.winner}` : `Called off. It needs at least ${t.min_players} players. Entries were returned.`}</p>
        <dl className="facts"><div><dt>Entry</dt><dd>{t.entry ? num(t.entry) : "Free"}</dd></div><div><dt>First</dt><dd>{num(z.first)}</dd></div><div><dt>Second</dt><dd>{num(z.second)}</dd></div><div><dt>Semi-finalists</dt><dd>{num(z.semi)}</dd></div></dl>
        {t.status === "open" && <p className="soft">{d.players.length} of {t.max_players} places taken. Prizes grow as players enter. {MODES[t.mode as "quick"].name} games, knockout, at least {t.min_players} players.</p>}
        <Problem text={a.error} />
        {myMatch ? <Link className="btn red big" href={`/match/${myMatch.id}`}>Play your match</Link>
          : t.status === "open" && !started ? (!me?.user ? <Link className="btn red big" href={`/login?next=/tournaments/${id}`}>Log in to enter</Link> : mine ? <><p className="up" style={{ whiteSpace: "normal" }}>You are in. Be here when it starts: each match begins straight away.</p><button className="btn line" disabled={a.busy} onClick={() => act("DELETE")}>Leave tournament</button></> : <button className="btn red big" disabled={a.busy} onClick={() => act("POST")}>{t.entry ? `Enter for ${num(t.entry)} points` : "Enter"}</button>)
          : mine && t.status === "running" ? <p><b>{mine.out_round === null ? "You are through. Stay here for your next match." : "You are out. Thanks for playing."}</b></p> : null}
        {mine?.prize > 0 && <p className="up">You won {num(mine.prize)} points.</p>}
      </section>
      {rounds.length > 0 && <section className="panel"><h2>Bracket</h2><div className="bracket">{rounds.map((r) => <div key={r}><h3>{roundName(r)}</h3>{d.matches.filter((m: any) => m.round === r).map((m: any) => {
        const body = [m.a, m.b].map((n: string, i: number) => <span key={i} className={m.winner_seat !== null && m.winner_seat !== i ? "lost" : ""}>{n}</span>);
        return m.status === "finished" && me?.user ? <Link key={m.id} className={`bout ${m.mine ? "mine" : ""}`} href={`/replay/${m.id}`}>{body}</Link> : <div key={m.id} className={`bout ${m.mine ? "mine" : ""}`}>{body}</div>; })}</div>)}</div></section>}
      <section className="panel"><h2>Players</h2>{d.players.length ? <ul className="list">{d.players.map((p: any) => <li key={p.username}><span>{p.username}{p.me && " (you)"}</span><span className="soft">{p.prize ? `${num(p.prize)} points` : p.rating}</span></li>)}</ul> : <p>Nobody has entered yet. Be the first.</p>}</section>
    </>
  );
}
