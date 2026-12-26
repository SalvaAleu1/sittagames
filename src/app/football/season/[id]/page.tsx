"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LEVELS, LineupPicker, Shirt } from "@/components/football/Picker";
import { ComputerMatch } from "@/components/football/useComputer";
import { Loading, Members, Problem, useAction } from "@/components/Shell";
import { call } from "@/lib/client";
import { nextFixture, roundName, table, winnerOf, type Campaign, type Fixture } from "@/lib/football/campaign";
import { result } from "@/lib/football/engine";
import { COMPETITIONS, team } from "@/lib/football/teams";
export default () => <Members why="Log in to see this competition"><Season /></Members>;
const Match = ({ f, me }: { f: Fixture; me: string }) => <li className={f.home === me || f.away === me ? "me" : ""}><span>{team(f.home)!.name}</span><b>{f.score ? `${f.score[0]} - ${f.score[1]}${f.pens ? ` (${f.pens[0]}-${f.pens[1]})` : ""}` : "v"}</b><span>{team(f.away)!.name}</span></li>;
function Season() {
  const { id } = useParams<{ id: string }>(), router = useRouter(), a = useAction(), [c, setC] = useState<Campaign | null>(null), [error, setError] = useState(""), [on, setOn] = useState(false), [sent, setSent] = useState(false), [quit, setQuit] = useState(false), [all, setAll] = useState(false);
  useEffect(() => { call(`football/campaigns/${id}`).then((r) => setC(r.state), (e) => setError(e.message)); }, [id]);
  if (error) return <div className="panel narrow"><h1>{error}</h1><Link className="btn" href="/football">Back to football</Link></div>;
  if (!c) return <Loading />;
  const next = nextFixture(c), comp = COMPETITIONS.find((x) => x.id === c.comp)!, group = Math.max(0, c.groups.findIndex((g) => g.includes(c.team))), rows = table(c, group), at = rows.findIndex((r) => r.team === c.team);
  if (on && next) {
    const f = next.fixture, seat = f.home === c.team ? 0 : 1, save = (s: Float64Array) => a.run(async () => { const r = result(s); await call(`football/campaigns/${id}`, "POST", { round: next.round, score: [r.home, r.away], pens: r.pens ?? undefined }); setSent(true); });
    return <ComputerMatch teams={[f.home, f.away]} seat={seat} half={c.half} level={c.level} knockout={next.knockout} onEnd={save} after={(s) => <><Problem text={a.error} /><div className="row">{sent ? <button className="btn red" onClick={async () => { setC((await call(`football/campaigns/${id}`)).state); setOn(false); setSent(false); }}>Continue</button> : <button className="btn red" disabled={a.busy} onClick={() => save(s)}>{a.busy ? "Saving" : "Save the result"}</button>}</div></>} />;
  }
  const played = [...c.rounds, ...c.ko].filter((r) => r[0].score), last = played[played.length - 1], shown = rows.length > 8 && !all ? rows.slice(Math.max(0, Math.min(at - 3, rows.length - 7)), Math.max(7, at + 4)) : rows;
  return <>
    <section className="panel stack"><h1>{comp.name}</h1>
      {c.champion ? <p className="lead"><Shirt id={c.champion} size={40} /> {c.champion === c.team ? "You are the champions." : `${team(c.champion)!.name} are the champions.`}</p> : next ? <><h2>{next.knockout ? roundName(c.ko[c.ko.length - 1].length) : `Game ${next.round + 1} of ${c.rounds.length}`}</h2><div className="versus"><Shirt id={next.fixture.home} size={48} /><b>{team(next.fixture.home)!.name}</b><i>v</i><b>{team(next.fixture.away)!.name}</b><Shirt id={next.fixture.away} size={48} /></div><button className="btn red big" onClick={() => setOn(true)}>Play</button><small className="soft">{LEVELS[c.level]}, {c.half * 2} minutes</small></> : null}
    </section>
    <section className="panel"><h2>{c.groups.length > 1 ? `Group ${"ABCDEFGHIJKL"[group]}` : "Table"}</h2><table className="leaders league"><thead><tr><th className="l"></th><th className="l">Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>+/-</th><th>Pts</th></tr></thead><tbody>{shown.map((r) => <tr key={r.team} className={r.team === c.team ? "me" : ""}><td className="l">{rows.indexOf(r) + 1}</td><td className="l">{team(r.team)!.name}</td><td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td><td>{r.gf - r.ga}</td><td><b>{r.pts}</b></td></tr>)}</tbody></table>{rows.length > 8 && <button className="link" onClick={() => setAll(!all)}>{all ? "Show less" : "Full table"}</button>}</section>
    {c.ko.map((r, i) => <section className="panel" key={i}><h2>{roundName(r.length)}</h2><ul className="results">{r.map((f, k) => <Match key={k} f={f} me={c.team} />)}</ul></section>).reverse()}
    {last && !c.ko.length && <section className="panel"><h2>Last results</h2><ul className="results">{last.map((f, k) => <Match key={k} f={f} me={c.team} />)}</ul></section>}
    {!c.champion && next && <section className="panel"><h2>Your eleven</h2><LineupPicker id={c.team} onChange={() => {}} /></section>}
    <p>{quit ? <span className="row"><button className="btn small red" onClick={() => a.run(async () => { await call(`football/campaigns/${id}`, "DELETE"); router.push("/football"); })}>Delete it</button><button className="btn small line" onClick={() => setQuit(false)}>Keep it</button></span> : <button className="link" onClick={() => setQuit(true)}>Delete this competition</button>}</p>
  </>;
}
void winnerOf;
