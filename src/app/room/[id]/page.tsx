"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loading, Problem, useAction, useMe } from "@/components/Shell";
import { PawnPic } from "@/components/Seats";
import { call, modeOf, money, num, startsIn, when } from "@/lib/client";
import { prizeFor } from "@/lib/rules";
import type { RoomView } from "@/lib/server/rooms";

const span = (ms: number) => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), p = (n: number) => String(n).padStart(2, "0"); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; };
export default function Room() {
  const { id } = useParams<{ id: string }>(), router = useRouter(), { me, refresh } = useMe(), a = useAction();
  const [r, setR] = useState<RoomView | null>(null), [got, setGot] = useState(0), [now, setNow] = useState(0), [error, setError] = useState(""), [copied, setCopied] = useState(false);
  const gone = useRef(false);
  const take = useCallback((v: RoomView) => {
    if (gone.current) return;
    if (v.matchId) { gone.current = true; router.push(`/match/${v.matchId}`); return; }
    setR(v); setGot(Date.now()); setNow(Date.now()); setError("");
  }, [router]);
  useEffect(() => {
    let on = true, t: ReturnType<typeof setTimeout>;
    gone.current = false;
    const poll = async () => {
      let wait = 2500;
      try { const v: RoomView = await call(`rooms/${id}`); if (!on) return; take(v); if (v.status === "closed") return; wait = v.kickoffInMs !== null ? Math.min(1500, v.kickoffInMs + 150) : v.opensInMs > 120000 ? 10000 : 2500; }
      catch (e: any) { if (!on) return; setError(e.message); if (e.status === 404) return; }
      if (on) t = setTimeout(poll, wait);
    };
    poll();
    const clock = setInterval(() => setNow(Date.now()), 500), back = () => { if (!document.hidden) { clearTimeout(t); poll(); } };
    document.addEventListener("visibilitychange", back);
    return () => { on = false; clearTimeout(t); clearInterval(clock); document.removeEventListener("visibilitychange", back); };
  }, [id, take]);
  if (!r) return error ? <div className="panel narrow"><h1>{error}</h1><Link className="btn" href="/">Back to games</Link></div> : <Loading />;
  const act = (action: string) => a.run(async () => { take(await call(`rooms/${id}`, "POST", { action })); refresh(); });
  const opens = Math.max(0, r.opensInMs - (now - got)), kick = r.kickoffInMs === null ? null : Math.max(0, r.kickoffInMs - (now - got));
  const mine = r.members.find((m) => m.me), ready = r.members.filter((m) => m.ready).length, closed = r.status === "closed", playing = r.status === "playing", free = r.seats - r.members.length, need = r.min - ready;
  const share = () => { const link = `${location.origin}/room/${id}`; return { link, text: `Play ${r.game} with me on Sitta. ${r.stake ? `${money(r.stake, r.currency)} a round` : "Friendly game"}, ${opens ? `starting ${when(r.startsAt)}` : "starting now"}: ${link}` }; };
  return (
    <div className="narrow" style={{ display: "grid", gap: "1rem" }}>
      <section className="panel">
        <h1>{r.stake ? `${money(r.stake, r.currency)} a round` : "Friendly game"}</h1>
        {r.currency === "TEST" && <p className="testing">Training money. It is not real and cannot be paid out.</p>}
        <p className="soft">{r.stake > 0 && `Winner gets up to ${money(prizeFor(r.stake, r.seats), r.currency)}, after the 10% fee. `}{r.game === "ludo" ? "Ludo" : "Dominoes"}, {modeOf(r.game, r.mode).name.toLowerCase()} game for {r.seats} players{r.min < r.seats ? `, can start with ${r.min}` : ""}.{r.private && " Only people with the link can find it."}</p>
        {closed ? <><h2>This game has closed</h2><Link className="btn red" href={`/${r.game}`}>Find another game</Link></>
          : playing ? <p role="status"><b>Round {r.round} is being played.</b> {mine ? "You can play the next one." : "You can join when it ends."}</p>
          : opens > 0 ? <div><p>Waiting room opens {startsIn(r.startsAt).toLowerCase()}</p><p className="timer" role="timer">{span(opens)}</p></div>
          : kick !== null ? <div role="status"><p>Round {r.round + 1} starts in</p><p className="timer">{Math.ceil(kick / 1000)}</p></div>
          : <p role="status"><b>{ready === 0 ? "The waiting room is open." : need > 0 ? `${need} more ${need === 1 ? "player" : "players"} must be ready to start.` : "Enough players are ready."}</b>{r.round > 0 && ` ${r.round} ${r.round === 1 ? "round" : "rounds"} played so far.`}</p>}
        <Problem text={a.error || error} />{/wallet/i.test(a.error) && <Link href="/wallet">Open my wallet</Link>}
        {!closed && (!me?.user ? <Link className="btn red big" href={`/signup?next=/room/${id}`}>Create account to join</Link>
          : !mine ? <button className="btn red big" disabled={a.busy || playing || free <= 0} onClick={() => act("join")}>{playing ? "Round in progress" : free <= 0 ? "Game is full" : "Take a seat"}</button>
          : playing ? null
          : opens > 0 ? <p className="up">You have a seat. Come back at the start time. Your stake is only taken when a round starts.</p>
          : <>{mine.ready ? <button className="btn line" disabled={a.busy} onClick={() => act("unready")}>Not ready</button> : <button className="btn red big" disabled={a.busy} onClick={() => act("ready")}>{r.stake ? `Ready, stake ${r.currency === "points" ? num(r.stake) : money(r.stake, r.currency)}` : "Ready"}</button>}
            {mine.ready && kick === null && need <= 0 && <button className="btn red big" disabled={a.busy} onClick={() => act("start")}>Start with {ready} players</button>}</>)}
      </section>
      {!closed && <section className="panel"><h2>Players</h2>
        <ul className="list waiting">{r.members.map((m, i) => <li key={m.username}><PawnPic corner={i} className="pawnpic" /><span className="name">{m.username}{m.me && " (you)"}<small>{m.rating}{m.username === r.host && ", host"}</small></span><span className={m.ready ? "up" : "soft"}>{m.ready ? "Ready" : opens > 0 ? "Seat taken" : m.here ? "Here" : "Not here yet"}</span></li>)}
          {Array.from({ length: Math.max(0, free) }, (_, i) => <li key={i}><span className="soft">Free seat</span></li>)}</ul>
        {free > 0 && <div className="row"><a className="btn" href="#" onClick={(e) => { e.preventDefault(); window.open(`https://wa.me/?text=${encodeURIComponent(share().text)}`, "_blank", "noopener"); }}>Invite on WhatsApp</a><button className="btn line" onClick={() => navigator.clipboard?.writeText(share().link).then(() => setCopied(true), () => {})}>{copied ? "Link copied" : "Copy link"}</button></div>}
        {mine && <button className="link" disabled={a.busy} onClick={() => a.run(async () => { await call(`rooms/${id}`, "POST", { action: "leave" }); await refresh(); router.push(`/${r.game}`); })}>{r.members.length === 1 ? "Close this game" : "Give up my seat"}</button>}
      </section>}
      {r.past.length > 0 && <section className="panel"><h2>Rounds played</h2><div className="list">{r.past.map((p) => { const text = <><span>Round {p.round}<small>{p.winner ? `Won by ${p.winner}` : "Cancelled"}</small></span>{p.winner && p.prize > 0 && <span className="up">{num(p.prize)}</span>}</>; return me?.user && r.game === "ludo" ? <Link key={p.id} href={`/replay/${p.id}`}>{text}</Link> : <div key={p.id} className="split">{text}</div>; })}</div></section>}
    </div>
  );
}
