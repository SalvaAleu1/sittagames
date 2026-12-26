"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { endsFor, playable, type DominoAction, type DominoState } from "@/lib/dominoes";
import { ApiError, call, money, num, signed } from "@/lib/client";
import { TURN_SECONDS } from "@/lib/rules";
import type { MatchView } from "@/lib/server/matches";
import { Medal, PLACE } from "./Board";
import { DominoTable } from "./DominoTable";
import { Loading, Problem, useAction, useMe } from "./Shell";

export const Scores = ({ names, scores, places, left }: { names: string[]; scores: number[]; places: number[]; left: number[] }) => <ol className="standings plain">{[...places, ...[...left].reverse()].map((s, i) => <li key={s}><b>{PLACE[i + 1]}</b><span>{names[s]}{left.includes(s) ? ", left" : ""}</span><span className="score"><Medal />{scores[s]}</span></li>)}</ol>;
/** Tells the player what just happened, from the newest events. */
export function headline(events: any[], names: string[], me: number) {
  const who = (s: number) => (s === me ? "You" : names[s]);
  for (const e of [...events].reverse()) {
    if (e.t === "hand") return e.winner === null ? "Blocked. Nobody scores." : `${who(e.winner)} won the hand${e.blocked ? ", blocked" : ""}: ${e.points} points`;
    if (e.t === "pass") return `${who(e.seat)} passed`;
    if (e.t === "draw") return `${who(e.seat)} drew ${e.n}`;
    if (e.t === "out") return `${who(e.seat)} left`;
  }
  return "";
}
export function DominoMatch({ id }: { id: string }) {
  const router = useRouter(), { refresh } = useMe(), a = useAction(), out = useAction();
  const [v, setV] = useState<MatchView | null>(null), [got, setGot] = useState(0), [offline, setOffline] = useState(false), [error, setError] = useState(""), [picked, setPicked] = useState<number | null>(null), [note, setNote] = useState(""), [asking, setAsking] = useState(false), [sending, setSending] = useState(false);
  const seq = useRef(-1), names = useRef<string[]>([]);
  const take = useCallback((n: MatchView) => {
    if (n.seq < seq.current) return;
    const fresh = n.events.filter((e) => e.seq > seq.current), first = seq.current < 0;
    names.current = n.players.map((p) => p.username);
    if (n.seq !== seq.current) { setGot(Date.now()); setPicked(null); if (!first) { const h = headline(fresh, names.current, n.seat ?? -1); setNote(h); if (n.dominoes?.turn === n.seat) navigator.vibrate?.(40); } }
    seq.current = n.seq; setV(n);
  }, []);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(""), 2600); return () => clearTimeout(t); }, [note]);
  useEffect(() => {
    let on = true, t: ReturnType<typeof setTimeout>;
    const poll = async () => {
      let wait = 1300;
      try { const n: MatchView = await call(`matches/${id}?since=${seq.current < 0 ? 1e9 : seq.current}`); if (!on) return; take(n); setOffline(false); if (n.status !== "active") return; wait = document.hidden ? 6000 : n.dominoes!.turn === n.seat ? 4000 : 1300; }
      catch (e: any) { if (!on) return; if (e instanceof ApiError && (e.status === 404 || e.status === 401)) { setError(e.message); return; } setOffline(true); wait = 2000; }
      t = setTimeout(poll, wait);
    };
    poll();
    const back = () => { if (!document.hidden) { clearTimeout(t); poll(); } };
    document.addEventListener("visibilitychange", back);
    return () => { on = false; clearTimeout(t); document.removeEventListener("visibilitychange", back); };
  }, [id, take]);
  const over = v ? v.status !== "active" : false;
  useEffect(() => { if (over) refresh(); }, [over, refresh]);
  if (error) return <div className="panel narrow"><h1>{error}</h1><Link className="btn" href="/dominoes">Back to dominoes</Link></div>;
  if (!v?.dominoes) return <Loading />;
  const d = v.dominoes, seat = v.seat ?? 0, s = { ...d, hands: d.hands.map((h) => h ?? []), stock: [] } as DominoState, gone = !over && (v.seat === null || d.out[seat]), mine = !over && !gone && d.turn === seat && !sending, can = mine ? playable(s) : [];
  const send = async (x: DominoAction) => { if (sending) return; setSending(true); try { take(await call(`matches/${id}/act`, "POST", { ...x, seq: seq.current })); setOffline(false); } catch (e: any) { if (e.status >= 400 && e.status < 500) setNote(e.message); else setOffline(true); } finally { setSending(false); } };
  const tap = (t: number) => { const e = endsFor(s, t); if (e.length > 1) setPicked(picked === t ? null : t); else send({ type: "play", tile: t, end: e[0] }); };
  const home = v.roomId ? `/room/${v.roomId}` : "/dominoes", won = v.winner === v.seat;
  return <>
    <div className="gamebar"><span>{v.stake ? `Round ${v.round ?? 1}, ${money(v.prize, v.currency)} to the winner` : `Round ${v.round ?? 1}, friendly`}</span>{!over && !gone && <button className="link" onClick={() => setAsking(true)}>Resign</button>}</div>
    {asking && !over && <section className="panel result"><h2>Resign this game?</h2><p>{v.players.filter((p) => !p.out).length > 2 ? "The others will play on without you." : "The other player wins."}{v.stake > 0 && ` You lose your ${money(v.stake, v.currency)}.`}</p><Problem text={out.error} /><div className="row"><button className="btn red" disabled={out.busy} onClick={() => out.run(async () => { await call(`matches/${id}/resign`, "POST"); take(await call(`matches/${id}?since=${seq.current}`)); setAsking(false); })}>Resign</button><button className="btn line" onClick={() => setAsking(false)}>Keep playing</button></div></section>}
    <DominoTable s={s} hands={d.hands} counts={d.counts} stock={d.stock} seat={seat} players={v.players.map((p) => ({ name: p.username, out: p.out, note: p.away ? "Away" : undefined }))} canPlay={mine} picked={picked} onTile={tap} onEnd={(end) => send({ type: "play", tile: picked!, end })} note={note}
      clock={over || v.clockMs === null ? null : { ms: v.clockMs, total: Math.max(v.clockMs, TURN_SECONDS * 1000), key: `${v.seq}-${got}` }} />
    {over ? <section className="panel result" aria-live="polite"><h1>{v.status === "cancelled" ? "Game cancelled" : won ? "You won" : `${v.players[v.winner!].username} won`}</h1>
      {v.status === "cancelled" ? <p>{v.stake ? "Everyone left, so the stakes were returned." : "Everyone left."}</p> : <><Scores names={v.players.map((p) => p.username)} scores={d.scores} places={d.places} left={d.left} />{v.stake > 0 && v.seat !== null && <p className={won ? "up" : "down"}>{signed(won ? v.prize - v.stake : -v.stake)} {v.currency === "points" ? "coins" : "SSP"}</p>}</>}
      <Problem text={a.error} /><div className="row">{v.roomId && <button className="btn red" disabled={a.busy} onClick={() => a.run(async () => { await call(`rooms/${v.roomId}`, "POST", { action: "ready" }); router.push(home); })}>{v.stake ? `Play again for ${v.currency === "points" ? num(v.stake) : money(v.stake, v.currency)}` : "Play again"}</button>}<Link className="btn line" href={home}>Waiting room</Link></div></section>
      : mine && !can.length ? <button className="btn red big" onClick={() => send({ type: "draw" })}>{d.stock ? "Draw" : "Pass"}</button>
      : <p className="status" role="status">{offline ? "Connection lost. Reconnecting." : gone ? "You are out. The others are playing on." : mine ? (picked !== null ? "Choose an end." : "Your turn. Tap a tile.") : `${v.players[d.turn].username} is playing.`}</p>}
    {gone && <Link className="btn line" href={home}>Back to the waiting room</Link>}
  </>;
}
