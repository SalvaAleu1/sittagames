"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LineupPicker, Shirt, TeamPicker, type Lineup } from "@/components/football/Picker";
import { Controls, Stage, Summary, type Driver, type Speed } from "@/components/football/Stage";
import { goFull } from "@/components/football/useComputer";
import { Loading, Problem, useAction, useMe } from "@/components/Shell";
import { ApiError, call, money } from "@/lib/client";
import { configOf } from "@/lib/football/log";
import { Session } from "@/lib/football/net";
import { team } from "@/lib/football/teams";
import { Line } from "@/lib/football/transport";
import type { GameView } from "@/lib/server/football";
export default function Online() {
  const { id } = useParams<{ id: string }>(), router = useRouter(), { me, refresh } = useMe(), a = useAction(), [v, setV] = useState<GameView | null>(null), [error, setError] = useState(""), [mine, setMine] = useState(""), [xi, setXi] = useState<Lineup | null>(null), [copied, setCopied] = useState(false), [setup, setSetup] = useState(false);
  const load = useCallback(async () => { try { setV(await call(`football/games/${id}`)); setError(""); } catch (e: any) { if (e instanceof ApiError && e.status === 404) setError(e.message); } }, [id]);
  const over = v?.status === "done" || v?.status === "void";
  useEffect(() => { load(); if (over) { refresh(); return; } const t = setInterval(load, v?.status === "live" ? 5000 : 2500); return () => clearInterval(t); }, [load, v?.status, over, refresh]);
  if (error) return <div className="panel narrow"><h1>{error}</h1><Link className="btn" href="/football">Back to football</Link></div>;
  if (!v) return <Loading />;
  const act = (b: object) => a.run(async () => setV(await call(`football/games/${id}`, "POST", b)));
  const teams: [string, string] = [v.home.team, v.away?.team ?? v.home.team];
  if ((v.status === "live" || v.status === "done") && v.seat !== null && v.away && v.seed && (v.status === "live" || (window as any).__played === id)) return <Live key={v.seed} v={v} reload={load} />;
  const back = v.cup ? `/football/cup/${v.cup}` : "/football";
  if (v.status === "done") return <div className="panel narrow result"><Summary teams={teams} lines={[v.home.line, v.away!.line]} result={v.result} />{v.endReason === "left" && <p>One player left the game.</p>}<Link className="btn" href={back}>Back</Link></div>;
  if (v.status === "void") return <div className="panel narrow"><h1>{v.endReason === "funds" ? "Someone could no longer cover the stake" : "This game was closed"}</h1>{v.stake > 0 && <p>No stake was lost.</p>}<Link className="btn" href={back}>Back to football</Link></div>;
  if (v.status === "live") return <div className="panel narrow"><h1>This game is being played</h1><Link className="btn" href={back}>Back to football</Link></div>;
  const share = async () => { try { if (navigator.share) await navigator.share({ title: "Sitta Football", text: `Play me at football on Sitta. I am ${team(v.home.team)!.name}.`, url: location.href }); else { await navigator.clipboard.writeText(location.href); setCopied(true); } } catch { /* closed */ } };
  if (v.seat === null) {
    if (v.status !== "open") return <div className="panel narrow"><h1>Someone else has already joined this game</h1><Link className="btn" href="/football">See other games</Link></div>;
    return <section className="panel stack"><h1>Play {v.home.name}</h1><p className="lead"><Shirt id={v.home.team} size={40} /> {team(v.home.team)!.name}, {v.half * 2} minutes</p>
      {v.stake > 0 && <p>Each player stakes <b>{money(v.stake, v.currency)}</b>. The winner gets {money(v.prize, v.currency)}. A draw goes to extra time and penalties.</p>}
      {!me?.user ? <div className="row"><Link className="btn red" href={`/signup?next=/football/play/${id}`}>Create account</Link><Link className="btn line" href={`/login?next=/football/play/${id}`}>Log in</Link></div> : !mine ? <><h2>Choose your team</h2><TeamPicker value={mine} onPick={setMine} /></> : <><button className="team-now" onClick={() => setMine("")}><Shirt id={mine} size={44} /><b>{team(mine)!.name}</b><small>Change</small></button><LineupPicker id={mine} onChange={setXi} /><Problem text={a.error} /><button className="btn red big" disabled={!xi || a.busy} onClick={() => act({ action: "join", team: mine, form: xi!.form, line: xi!.line.map((p) => p.name) })}>{v.stake ? `Play for ${money(v.stake, v.currency)}` : "Play"}</button></>}</section>;
  }
  const other = v.seat ? v.home : v.away, my = v.seat ? v.away! : v.home;
  return <section className="panel stack"><h1>{other ? (other.here ? "Starting" : `Waiting for ${other.name}`) : "Waiting for an opponent"}</h1>
    <div className="versus"><Shirt id={v.home.team} size={48} /><b>{team(v.home.team)!.name}</b><i>v</i>{v.away ? <><b>{team(v.away.team)!.name}</b><Shirt id={v.away.team} size={48} /></> : <b className="soft">Nobody yet</b>}</div>
    {v.stake > 0 && <p>Stake {money(v.stake, v.currency)} each. The winner gets {money(v.prize, v.currency)}.</p>}
    <p>The match starts when you are both on this screen. Keep it open.</p>
    <Problem text={a.error} /><div className="row"><button className="btn red" onClick={share}>{copied ? "Link copied" : "Send the link"}</button>{v.cup ? <button className="btn line" onClick={() => setSetup(!setup)}>Choose players</button> : null}{v.cup ? <Link className="btn line" href={back}>Back to the cup</Link> : <button className="btn line" onClick={() => a.run(async () => { await call(`football/games/${id}`, "POST", { action: "leave" }); router.push("/football"); })}>Leave</button>}</div>
    {setup && <><LineupPicker id={my.team} onChange={setXi} /><button className="btn" disabled={!xi || a.busy} onClick={() => act({ action: "line", form: xi!.form, line: xi!.line.map((p) => p.name) }).then(() => setSetup(false))}>Use these players</button></>}
    <Controls /></section>;
}
/** The match itself, with the other phone at the end of a line. */
function Live({ v, reload }: { v: GameView; reload: () => Promise<void> }) {
  const seat = v.seat as 0 | 1, cfg = useRef(configOf({ half: v.half, knockout: v.knockout, home_form: v.home.form, away_form: v.away!.form, home_line: v.home.line, away_line: v.away!.line })).current, driver = useRef<Driver | null>(null), session = useRef<Session | null>(null), line = useRef<Line | null>(null), a = useAction();
  const [hold, setHold] = useState("Connecting"), [asking, setAsking] = useState(false), [full, setFull] = useState(false), sent = useRef(false), speed = useRef<Speed>({ fps: 0, ratio: 0, waited: 0 }), done = v.status === "done";
  useEffect(() => {
    (window as any).__played = v.id;
    const l: { x?: Line } = {}, s = (session.current = new Session(v.seed!, cfg, seat, (t, r) => l.x?.send(t, r))); driver.current = s;
    l.x = line.current = new Line(v.id, seat, (t) => s.receive(t), () => s.hello(), !v.strict); goFull();
    let quiet = 0, lastTick = -1;
    const t = setInterval(() => {
      quiet = s.tick === lastTick && !s.done ? quiet + 1 : 0; lastTick = s.tick; s.keepAlive();
      setHold(!s.synced ? "Connecting" : quiet > 3 ? (l.x!.open ? `Waiting for ${(seat ? v.home : v.away!).name}` : "Connection lost. Reconnecting.") : "");
      if (quiet === 0 && l.x!.open === false) l.x!; // it reconnects by itself
      if (quiet > 44 && quiet % 10 === 0) call(`football/games/${v.id}`, "POST", { action: "claim" }).then(reload, () => {});
      if (s.done && !sent.current) { sent.current = true; call(`football/games/${v.id}`, "POST", { action: "report", logs: s.logs(), speed: speed.current }).then(reload, () => { sent.current = false; }); }
    }, 500);
    return () => { clearInterval(t); l.x?.close(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (done) line.current?.close(); }, [done]);
  const teams: [string, string] = [v.home.team, v.away!.team], lines: any = [v.home.line, v.away!.line], back = v.cup ? `/football/cup/${v.cup}` : "/football";
  const leave = () => a.run(async () => { await call(`football/games/${v.id}`, "POST", { action: "leave" }); await reload(); });
  return <>
    <Stage speed={speed} driver={driver} cfg={cfg} seat={seat} teams={teams} lines={lines} names={[v.home.name, v.away!.name]} paused={done && !full} canPause={false} setPaused={() => {}} onFull={() => setFull(true)} hold={!done && !full ? hold : ""}>
      {done ? <><Summary teams={teams} lines={lines} result={v.result} />{v.stake > 0 && v.result && v.result.winner !== null && <p className="lead">{v.result.winner === seat ? `You won ${money(v.prize, v.currency)}` : `You lost ${money(v.stake, v.currency)}`}</p>}{v.endReason === "left" && <p>{v.result?.winner === seat ? "The other player left, so you win." : "You left the game."}</p>}<div className="row"><Link className="btn red" href={back}>Continue</Link></div></>
        : full ? <><Summary s={session.current!.state} teams={teams} lines={lines} /><p>Checking the result.</p></>
        : asking ? <><h1>Leave the match?</h1><p>You will lose 3-0{v.stake ? ` and your ${money(v.stake, v.currency)}` : ""}.</p><Problem text={a.error} /><div className="row"><button className="btn red" disabled={a.busy} onClick={leave}>Leave</button><button className="btn line" onClick={() => setAsking(false)}>Keep playing</button></div></> : null}
    </Stage>
    {!done && !full && !asking && <button className="quit" onClick={() => setAsking(true)}>Leave</button>}
  </>;
}
