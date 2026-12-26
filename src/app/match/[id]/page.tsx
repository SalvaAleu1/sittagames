"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { PLACE, Standings, Table } from "@/components/Board";
import { Loading, Members, Problem, useAction, useMe } from "@/components/Shell";
import { DominoMatch } from "@/components/DominoMatch";
import { usePlayback } from "@/components/usePlayback";
import { ApiError, call, money, num, signed } from "@/lib/client";
import { isPlaying, legalMoves } from "@/lib/engine";
import { RATED_PER_PAIR, TURN_SECONDS } from "@/lib/rules";
import type { MatchView } from "@/lib/server/matches";

export default () => <Members why="Log in to open this game"><Pick /></Members>;
/** Finds out which game this is, then hands over to it. */
function Pick() {
  const { id } = useParams<{ id: string }>(), [game, setGame] = useState(""), [error, setError] = useState("");
  useEffect(() => { let on = true, t: ReturnType<typeof setTimeout>; const ask = () => call(`matches/${id}?since=1000000000`).then((v) => on && setGame(v.game), (e) => { if (!on) return; if (e.status >= 400 && e.status < 500) setError(e.message); else t = setTimeout(ask, 2000); }); ask(); return () => { on = false; clearTimeout(t); }; }, [id]);
  if (error) return <div className="panel narrow"><h1>{error}</h1><Link className="btn" href="/">Back to games</Link></div>;
  return !game ? <Loading /> : game === "dominoes" ? <DominoMatch id={id} /> : <Match />;
}
function Match() {
  const { id } = useParams<{ id: string }>(), { refresh } = useMe();
  const [view, setView] = useState<MatchView | null>(null), [clockAt, setClockAt] = useState(0), [offline, setOffline] = useState(false), [error, setError] = useState(""), [sending, setSending] = useState(false);
  const board = usePlayback([[], []]), { play, reset, setRolling } = board;
  const seq = useRef(-1), latest = useRef<MatchView | null>(null), resign = useAction(), [asking, setAsking] = useState(false), [rank, setRank] = useState(false);

  const take = useCallback((v: MatchView) => {
    if (v.seq < seq.current) return; // an older reply arriving late
    const first = latest.current === null || (latest.current.state === null && v.state !== null);
    const fresh = v.events.filter((e) => e.seq > seq.current);
    if (first && v.state) reset(v.state.tokens, v.players.map((_, i) => (v.state!.turn === i && v.state!.die) || 6));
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
        next = document.hidden ? 6000 : v.state!.turn === v.seat ? 4000 : 1300;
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
  if (error) return <div className="panel narrow"><h1>{error}</h1><Link className="btn" href="/ludo">Back to play</Link></div>;
  if (!view) return <Loading />;
  if (!view.state) return <div className="panel narrow"><h1>This game was closed</h1><Link className="btn red" href="/ludo">Back to play</Link></div>;

  const s = view.state, seat = view.seat ?? 0, over = view.status !== "active", gone = !over && view.seat !== null && !isPlaying(s, seat), mine1 = s.places.indexOf(seat) + 1, first = s.places[0], ready = !over && !board.busy && !sending;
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
  const home = view.tournamentId ? `/tournaments/${view.tournamentId}` : view.roomId ? `/room/${view.roomId}` : "/ludo";
  return (
    <>
      <div className="gamebar"><span>{view.kind === "tournament" ? `Tournament, round ${view.round}` : view.stake ? `Round ${view.round ?? 1}, ${money(view.prize, view.currency)} to the winner` : `Round ${view.round ?? 1}, friendly`}</span>
        <span className="row">{!over && <button className="link" aria-expanded={rank} onClick={() => setRank(!rank)}>Ranking</button>}{!over && !gone && view.seat !== null && <button className="link" onClick={() => setAsking(true)}>{first === undefined ? "Resign" : "Leave"}</button>}</span></div>
      {asking && !over && !gone && <div className="panel result"><h2>{first === undefined ? "Resign this game?" : "Leave this game?"}</h2><p>{first !== undefined ? "The winner is already home, so you lose nothing more. You will take the last free place." : view.players.filter((p) => !p.out).length > 2 ? "The others will play on without you." : "The other player wins."}{first === undefined && view.stake > 0 && ` You lose your ${money(view.stake, view.currency)}.`}</p><Problem text={resign.error} /><div className="row"><button className="btn red" disabled={resign.busy} onClick={() => resign.run(async () => { await call(`matches/${id}/resign`, "POST"); take(await call(`matches/${id}?since=${seq.current}`)); setAsking(false); })}>{first === undefined ? "Resign" : "Leave"}</button><button className="btn line" onClick={() => setAsking(false)}>Keep playing</button></div></div>}
      <Table corners={s.corners} tokens={board.tokens} view={seat} dice={board.dice} rolling={board.rolling} turn={over ? null : s.turn} note={board.note}
        players={view.players.map((p, i) => ({ name: p.username, score: p.score, place: s.places.indexOf(i) + 1 || undefined, out: p.out, note: p.away ? "Away" : undefined }))}
        legal={legal} onMove={(token) => send({ type: "move", token })} canRoll={canRoll} onRoll={() => send({ type: "roll" })}
        clock={over || view.clockMs === null ? null : { ms: view.clockMs, total, key: `${view.seq}-${clockAt}` }} />
      {rank && !over && <section className="panel result"><h2>Current ranking</h2><Standings state={s} names={view.players.map((p) => p.username)} /></section>}
      {showOver ? <Result view={view} home={home} /> : <p className="status" role="status">{over ? "" : gone ? (mine1 ? `You came ${PLACE[mine1]}${mine1 === 1 && view.stake ? ` and won ${money(view.prize, view.currency)}` : ""}. The others are playing on.` : "You are out. The others are playing on.") : status}</p>}
      {gone && <Link className="btn line" href={home}>{view.roomId ? "Back to the waiting room" : "Back"}</Link>}
      {!over && !gone && s.missed[seat] > 0 && view.seat !== null && <p>You missed {s.missed[seat]} {s.missed[seat] === 1 ? "turn" : "turns"}. Miss 3 in a row and you are out.</p>}
    </>
  );
}
function Result({ view, home }: { view: MatchView; home: string }) {
  const router = useRouter(), a = useAction(), seat = view.seat, won = seat !== null && view.winner === seat, me = seat === null ? null : view.players[seat];
  const who = view.winner === null ? "" : view.players[view.winner].username;
  const why = view.status === "cancelled" ? (view.stake ? "Everyone left, so the stakes were returned." : "Everyone left.")
    : view.endReason === "admin" ? "An admin decided this game." : view.endReason === "home" ? (won ? "All your tokens are home." : `${who} brought every token home first.`)
    : won ? "Everyone else is out of the game." : `${who} was the last player left.`;
  return (
    <section className="panel result" aria-live="polite">
      <h1>{view.status === "cancelled" ? "Game cancelled" : won ? "You won" : `${who} won`}</h1><p>{view.status === "cancelled" && view.endReason === "admin" ? "An admin cancelled this game and returned the stakes." : why}</p>
      {view.status === "finished" && view.state && <Standings state={view.state} names={view.players.map((p) => p.username)} />}
      {view.status === "finished" && me && (view.stake > 0 || me.delta !== null) && <dl className="facts">{view.stake > 0 && <div><dt>{view.currency === "points" ? "Coins" : view.currency === "SSP" ? "SSP" : "Test SSP"}</dt><dd className={won ? "up" : "down"}>{signed(won ? view.prize - view.stake : -view.stake)}</dd></div>}{me.delta !== null && <div><dt>Rating</dt><dd className={me.delta >= 0 ? "up" : "down"}>{signed(me.delta)}</dd></div>}</dl>}
      {view.roomId && view.stake > 0 && !view.rated && <p className="soft">This round did not change ratings. Only the first {RATED_PER_PAIR} between the same players each day do.</p>}
      <Problem text={a.error} />
      <div className="row">
        {view.roomId ? <><button className="btn red" disabled={a.busy} onClick={() => a.run(async () => { await call(`rooms/${view.roomId}`, "POST", { action: "ready" }); router.push(home); })}>{view.stake ? `Play again for ${view.currency === "points" ? num(view.stake) : money(view.stake, view.currency)}` : "Play again"}</button><Link className="btn line" href={home}>Waiting room</Link></> : <Link className="btn red" href={home}>{view.tournamentId ? "Back to tournament" : "Find a game"}</Link>}
        <Link className="btn line" href={`/replay/${view.id}`}>Replay and check dice</Link></div>
    </section>
  );
}
