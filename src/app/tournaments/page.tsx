"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Loading, Problem } from "@/components/Shell";
import { call, MODES, num, when } from "@/lib/client";
export default function Tournaments() {
  const [list, setList] = useState<any[] | null>(null), [error, setError] = useState("");
  useEffect(() => { call("tournaments").then((r) => setList(r.tournaments), (e) => setError(e.message)); }, []);
  if (error) return <Problem text={error} />;
  if (!list) return <Loading />;
  const open = list.filter((t) => t.status === "open" || t.status === "running"), past = list.filter((t) => !open.includes(t));
  return (
    <>
      <h1>Tournaments</h1>
      {open.map((t) => (
        <section className="panel" key={t.id}><div className="split"><h2>{t.name}</h2>{t.joined && <b className="up">You are in</b>}</div>
          <p>{t.status === "running" ? `Round ${t.round} of ${t.rounds} is being played.` : `Starts ${when(t.starts_at)}`}</p>
          <dl className="facts"><div><dt>Entry</dt><dd>{t.entry ? num(t.entry) : "Free"}</dd></div><div><dt>Prize pool</dt><dd>{num(t.entry * t.players + t.bonus)}</dd></div><div><dt>Players</dt><dd>{t.players} of {t.max_players}</dd></div></dl>
          <p className="soft">{MODES[t.mode as "quick"].name} games, knockout.</p><Link className="btn red" href={`/tournaments/${t.id}`}>{t.status === "running" ? "View bracket" : t.joined ? "View tournament" : "View and enter"}</Link></section>))}
      {!open.length && <section className="panel"><p>No tournament is open. The Saturday Cup opens every week.</p></section>}
      {past.length > 0 && <section className="panel"><h2>Past tournaments</h2><div className="list">{past.map((t) => <Link key={t.id} href={`/tournaments/${t.id}`}><span>{t.name}<small>{when(t.starts_at)}</small></span><span>{t.winner ? `Won by ${t.winner}` : "Called off"}</span></Link>)}</div></section>}
    </>
  );
}
