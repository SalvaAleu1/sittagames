"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Shirt, TeamPicker } from "@/components/football/Picker";
import { Loading, Problem, useAction, useMe } from "@/components/Shell";
import { call, money } from "@/lib/client";
import { roundName } from "@/lib/football/campaign";
import { COMPETITIONS, team } from "@/lib/football/teams";
export default function Cup() {
  const { id } = useParams<{ id: string }>(), { me } = useMe(), a = useAction(), [c, setC] = useState<any>(null), [error, setError] = useState(""), [pick, setPick] = useState(false), [copied, setCopied] = useState(false);
  const load = useCallback(() => call(`football/cups/${id}`).then(setC, (e) => setError(e.message)), [id]);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 6000); return () => clearInterval(t); }, [load]);
  if (!c) return error ? <div className="panel narrow"><h1>{error}</h1><Link className="btn" href="/football">Back to football</Link></div> : <Loading />;
  const mine = c.players.some((p: any) => p.me), rounds = [...new Set<number>(c.games.map((g: any) => g.round))].sort((x, y) => y - x), act = (b: object) => a.run(async () => { setC(await call(`football/cups/${id}`, "POST", b)); setPick(false); });
  const share = async () => { const url = location.href; try { if (navigator.share) await navigator.share({ title: "Sitta Football", text: "Join my football cup on Sitta", url }); else { await navigator.clipboard.writeText(url); setCopied(true); } } catch { /* closed */ } };
  return <>
    <section className="panel stack"><h1>{COMPETITIONS.find((x) => x.id === c.competition)?.name}</h1><p>{c.size} players, {c.half * 2} minute games.{c.stake > 0 && ` Entry ${money(c.stake, c.currency)}, paid when the cup is full. The winner gets ${money(c.stake * c.size - c.fee, c.currency)}.`}{c.status === "open" && ` ${c.size - c.players.length} more to start.`}</p>
      {c.status === "finished" && <p className="lead">{c.winner} won the cup.</p>}{c.status === "cancelled" && <p>This cup was cancelled.</p>}
      <Problem text={a.error} />{c.status === "open" && <div className="row">{!me?.user ? <Link className="btn red" href={`/login?next=/football/cup/${id}`}>Log in to join</Link> : !mine ? <button className="btn red" onClick={() => setPick(!pick)}>Join</button> : <button className="btn line" disabled={a.busy} onClick={() => act({ action: "leave" })}>{c.host ? "Cancel cup" : "Leave"}</button>}<button className="btn" onClick={share}>{copied ? "Link copied" : "Send the link"}</button></div>}
      {pick && <><h2>Choose your team</h2><TeamPicker value="" only={c.competition} taken={c.players.map((p: any) => p.team)} onPick={(t) => act({ action: "join", team: t })} /></>}</section>
    {rounds.map((r) => { const gs = c.games.filter((g: any) => g.round === r); return <section className="panel stack" key={r}><h2>{roundName(c.size / 2 ** r)}</h2>{gs.map((g: any) => <div className={`tie ${g.mine ? "me" : ""}`} key={g.id}><Shirt id={g.home_team} /><span><b>{team(g.home_team)?.name}</b><small>{g.home}</small></span><strong>{g.status === "done" ? `${g.home_goals} - ${g.away_goals}${g.pens ? ` (${g.pens[0]}-${g.pens[1]})` : ""}` : "v"}</strong><span className="end"><b>{team(g.away_team)?.name}</b><small>{g.away}</small></span><Shirt id={g.away_team} />{g.mine && g.status !== "done" && <Link className="btn red" href={`/football/play/${g.id}`}>Play your match</Link>}</div>)}</section>; })}
    <section className="panel"><h2>Players</h2><ul className="results two">{c.players.map((p: any) => <li key={p.username} className={p.me ? "me" : ""}><span>{p.username}</span><span>{team(p.team)?.name}</span></li>)}</ul></section>
  </>;
}
