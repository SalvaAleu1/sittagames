"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Table } from "@/components/Board";
import { Loading, Members, Problem, useAction, useMe } from "@/components/Shell";
import { usePlayback } from "@/components/usePlayback";
import { ApiError, call, MODES, num, signed } from "@/lib/client";
import { legalMoves, type Seat } from "@/lib/engine";
import { TURN_SECONDS } from "@/lib/rules";
import type { MatchView } from "@/lib/server/matches";

export default () => <Members why="Log in to open this match"><Match /></Members>;
function Match() {
  const { id } = useParams<{ id: string }>(), router = useRouter(), { refresh } = useMe();
  const [view, setView] = useState<MatchView | null>(null), [clockAt, setClockAt] = useState(0), [offline, setOffline] = useState(false), [error, setError] = useState(""), [sending, setSending] = useState(false);
  const board = usePlayback([[], []]), { play, reset, setRolling } = board;
  const seq = useRef(-1), latest = useRef<MatchView | null>(null), resign = useAction(), [asking, setAsking] = useState(false);

  const take = useCallback((v: MatchView) => {
    if (v.seq < seq.current) return; // an older reply arriving late
    const first = latest.current === null || (latest.current.state === null && v.state !== null);
    const fresh = v.events.filter((e) => e.seq > seq.current);
    if (first && v.state) reset(v.state.tokens, v.state.die ? (v.state.turn === 0 ? [v.state.die, 6] : [6, v.state.die]) : [6, 6]);
    else if (fresh.length) play(fresh).then(() => { if (seq.current === v.seq && v.state) reset(v.state.tokens); });
    const turned = latest.current?.seq !== v.seq || latest.current?.clockMs === null;
    seq.current = v.seq; latest.current = v; setView(v);
    if (turned || first) setClockAt(Date.now());
    if (turned && !first && v.state?.turn === v.seat && v.state?.phase === "roll") navigator.vibrate?.(40);
  }, [play, reset]);

  useEffect(() => {
    let on = true, t: ReturnType<typeof setTimeout>;
    const poll = async () => {
      let next = 1300;
      try {
        const v: MatchView = await call(`matches/${id}?since=${seq.current < 0 ? 1e9 : seq.current}`);
        if (!on) return;
        take(v); setOffline(false);
        if (v.status === "finished" || v.status === "cancelled") return;
        next = document.hidden ? 6000 : v.status === "waiting" ? 2500 : v.state!.turn === v.seat ? 4000 : 1300;
      } catch (e: any) {
        if (!on) return;
        if (e instanceof ApiError && (e.status === 404 || e.status === 401)) { setError(e.message); return; }
        setOffline(true); next = 2000;
      }
      t = setTimeout(poll, next);
    };
    poll();
    const back = () => { if (!document.hidden) { clearTimeout(t); const s = latest.current?.status; if (s !== "finished" && s !== "cancelled") poll(); } };
    document.addEventListener("visibilitychange", back);
    return () => { on = false; clearTimeout(t); document.removeEventListener("visibilitychange", back); };
  }, [id, take]);

  const ended = view?.status === "finished" || view?.status === "cancelled";
  useEffect(() => { if (ended) refresh(); }, [ended, refresh]);
  if (error) return <div className="panel narrow"><h1>{error}</h1><Link className="btn" href="/play">Back to play</Link></div>;
  if (!view) return <Loading />;
  if (view.status === "waiting") return <Waiting view={view} />;
  if (!view.state) return <div className="panel narrow"><h1>This game was closed</h1><p>Nobody joined in time, or the host closed it.</p><Link className="btn red" href="/play">Back to play</Link></div>;

  const s = view.state, seat = (view.seat ?? 0) as Seat, over = view.status !== "active", foe = view.players[seat === 0 ? 1 : 0], ready = !over && !board.busy && !sending;
  const mine = view.seat !== null && s.turn === view.seat, legal = ready && mine ? legalMoves(s) : [], canRoll = ready && mine && s.phase === "roll";
  const send = async (body: { type: "roll" | "move"; token?: number }) => {
    if (sending) return;
    setSending(true);
    if (body.type === "roll") setRolling(seat);
    const before = seq.current;
    try { take(await call(`matches/${id}/act`, "POST", { ...body, seq: seq.current })); setOffline(false); if (seq.current === before) setRolling(null); }
    catch (e: any) { setRolling(null); setOffline(e.status === 0 || e.status >= 500); }
    finally { setSending(false); }
  };
  const total = Math.max(view.clockMs ?? 0, TURN_SECONDS * 1000);
  const showOver = over && !board.busy;
  const status = offline ? "Connection lost. Reconnecting." : mine ? (s.phase === "roll" ? "Your turn. Roll the die." : "Choose a token to move.") : `${view.players[s.turn]?.username} is playing.`;
  return (
    <>
      <div className="gamebar"><span>{view.kind === "tournament" ? `Tournament, round ${view.round}` : view.kind === "friend" ? "Friendly game" : `${MODES[view.mode].name}, ${num(view.prize)} to the winner`}</span>
        {!over && view.seat !== null && <button className="link" onClick={() => setAsking(true)}>Resign</button>}</div>
      {asking && !over && <div className="panel result"><h2>Resign this match?</h2><p>{foe?.username} will be given the win.</p><Problem text={resign.error} /><div className="row"><button className="btn red" disabled={resign.busy} onClick={() => resign.run(async () => { await call(`matches/${id}/resign`, "POST"); take(await call(`matches/${id}?since=${seq.current}`)); setAsking(false); })}>Resign</button><button className="btn line" onClick={() => setAsking(false)}>Keep playing</button></div></div>}
      <Table tokens={board.tokens} view={seat} dice={board.dice} rolling={board.rolling} turn={over ? null : s.turn} note={board.note}
        players={[0, 1].map((i) => ({ name: view.players[i]?.username ?? "", rating: view.players[i]?.rating, note: i !== seat && view.opponentAway ? "Away" : undefined })) as any}
        legal={legal} onMove={(token) => send({ type: "move", token })} canRoll={canRoll} onRoll={() => send({ type: "roll" })}
        clock={over || view.clockMs === null ? null : { ms: view.clockMs, total, key: `${view.seq}-${clockAt}` }} />
      {showOver ? <Result view={view} again={() => { refresh(); router.push(view.tournamentId ? `/tournaments/${view.tournamentId}` : "/play"); }} /> : <p className="status" role="status">{over ? "" : status}</p>}
      {!over && s.missed[seat] > 0 && view.seat !== null && <p>You missed {s.missed[seat]} {s.missed[seat] === 1 ? "turn" : "turns"}. Miss 3 in a row and the match ends.</p>}
    </>
  );
}
function Result({ view, again }: { view: MatchView; again: () => void }) {
  const seat = view.seat, won = seat !== null && view.winner === seat, foe = view.players[seat === 0 ? 1 : 0]?.username, delta = seat === null ? null : view.players[seat]?.delta;
  const who = view.winner === null ? "" : view.players[view.winner]?.username;
  const why = view.status === "cancelled" ? (view.stake ? "The match was cancelled and both entries were returned." : "The match was cancelled.")
    : view.endReason === "resigned" ? (won ? `${foe} resigned.` : seat === null ? "The other player resigned." : "You resigned.")
    : view.endReason === "left" ? (won ? `${foe} missed three turns in a row.` : seat === null ? "The other player missed three turns." : "You missed three turns in a row.")
    : view.endReason === "admin" ? "An admin decided this match." : won ? "All your tokens are home." : `${who} brought every token home first.`;
  return (
    <section className="panel result" aria-live="polite">
      <h1>{view.status === "cancelled" ? "Match cancelled" : won ? "You won" : seat === null ? `${who} won` : `${who} won`}</h1><p>{why}</p>
      {view.kind === "ranked" && view.status === "finished" && seat !== null && <dl className="facts"><div><dt>Points</dt><dd className={won ? "up" : "down"}>{signed(won ? view.prize - view.stake : -view.stake)}</dd></div>{delta !== null && delta !== undefined && <div><dt>Rating</dt><dd className={delta >= 0 ? "up" : "down"}>{signed(delta)}</dd></div>}</dl>}
      <div className="row"><button className="btn red" onClick={again}>{view.tournamentId ? "Back to tournament" : "Play again"}</button><Link className="btn line" href={`/replay/${view.id}`}>Replay and check dice</Link></div>
    </section>
  );
}
function Waiting({ view }: { view: MatchView }) {
  const router = useRouter(), a = useAction(), [copied, setCopied] = useState(false), [link, setLink] = useState("");
  useEffect(() => setLink(`${location.origin}/join?code=${view.code}`), [view.code]);
  const text = `Play me at Sitta Ludo. Code ${view.code}: ${link}`;
  return (
    <section className="panel narrow"><h1>Invite your friend</h1><p>Send this code. The {MODES[view.mode].name.toLowerCase()} game starts as soon as they join.</p><div className="code">{view.code}</div>
      <a className="btn red big" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Send on WhatsApp</a>
      <button className="btn line" onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {})}>{copied ? "Link copied" : "Copy link"}</button>
      <p className="soft" role="status">Waiting for your friend. The code works for 30 minutes.</p><Problem text={a.error} />
      <button className="link" disabled={a.busy} onClick={() => a.run(async () => { await call(`matches/${view.id}/resign`, "POST"); router.push("/play"); })}>Close this game</button></section>);
}
