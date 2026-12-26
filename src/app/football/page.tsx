"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Shirt } from "@/components/football/Picker";
import { Controls } from "@/components/football/Stage";
import { Loading, Problem } from "@/components/Shell";
import { call, money } from "@/lib/client";
import { COMPETITIONS, team } from "@/lib/football/teams";
const comp = (id: string) => COMPETITIONS.find((c) => c.id === id)?.name ?? "Cup";
export default function Football() {
  const [d, setD] = useState<{ games: any[]; cups: any[]; campaigns: any[] } | null>(null), [error, setError] = useState("");
  const load = useCallback(() => call("football").then((x) => { setD(x); setError(""); }, (e) => setError(e.message)), []);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 8000); return () => clearInterval(t); }, [load]);
  return <>
    <h1>Football</h1>
    <div className="modes"><Link href="/football/new?kind=online" className="btn red">Play online</Link><Link href="/football/new?kind=computer" className="btn">Play the computer</Link><Link href="/football/new?kind=season" className="btn line">Start a competition</Link><Link href="/football/new?kind=cup" className="btn line">Make a cup with friends</Link></div>
    <Problem text={error} />{!d && !error && <Loading />}
    {d && <>
      <section className="stack"><h2>Waiting for an opponent</h2>{!d.games.length ? <p>No one is waiting right now. Choose Play online and send the link to a friend.</p> : d.games.map((g) => <Link key={g.id} className="game-row" href={`/football/play/${g.id}`}><Shirt id={g.team} /><span><b>{team(g.team)?.name}</b><small>{g.host}, {g.half * 2} minutes{g.stake ? `, ${money(g.stake, g.currency)}` : ", free"}{g.here ? "" : ", away"}</small></span><i className="btn small red">Play</i></Link>)}</section>
      {d.campaigns.length > 0 && <section className="stack"><h2>Your competitions</h2>{d.campaigns.map((c) => <Link key={c.id} className="game-row" href={`/football/season/${c.id}`}><Shirt id={c.team} /><span><b>{comp(c.competition)}</b><small>{team(c.team)?.name}{c.champion ? `, won by ${team(c.champion)?.name}` : ""}</small></span><i className="btn small line">{c.done ? "See" : "Continue"}</i></Link>)}</section>}
      {d.cups.length > 0 && <section className="stack"><h2>Cups</h2>{d.cups.map((c) => <Link key={c.id} className="game-row" href={`/football/cup/${c.id}`}><span><b>{comp(c.competition)}</b><small>{c.stake ? `${money(c.stake, c.currency)} entry. ` : ""}{c.status === "open" ? `By ${c.host}, ${c.players} of ${c.size} players` : c.status === "running" ? "Running" : `Won by ${c.winner}`}</small></span><i className="btn small line">{c.status === "open" && !c.mine ? "Join" : "See"}</i></Link>)}</section>}
    </>}
    <nav className="more" aria-label="More"><Link href="/leaderboard?game=football">Leaders</Link><Link href="/football/rules">Rules</Link><Link href="/football/check">Test my connection</Link></nav>
    <Controls />
  </>;
}
