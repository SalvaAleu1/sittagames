"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PLACE, Standings, Table } from "@/components/Board";
import { usePlayback } from "@/components/usePlayback";
import { MODES } from "@/lib/client";
import { applyMove, applyRoll, forcedMove, legalMoves, newGame, suggestMove, type GameState, type Mode } from "@/lib/engine";

const NAMES = ["You", "Bot 1", "Bot 2", "Bot 3"];
const die = () => { const b = new Uint8Array(1); do crypto.getRandomValues(b); while (b[0] >= 252); return (b[0] % 6) + 1; };
/** Runs entirely in the browser, so it works without an account or a connection. */
export default function Practice() {
  const [mode, setMode] = useState<Mode>("classic"), [count, setCount] = useState(4), [s, setS] = useState<GameState>(() => newGame("classic", 4, 0));
  const board = usePlayback(s.tokens), { play, reset, busy } = board, game = useRef(0);
  const restart = (m: Mode, c: number) => { game.current++; const n = newGame(m, c, 0); setMode(m); setCount(c); setS(n); reset(n.tokens, [6, 6, 6, 6]); };
  const roll = (from: GameState) => { const r = applyRoll(from, die()); let n = r.state; const ev = [...r.events]; const f = forcedMove(n); if (f !== null) { const m = applyMove(n, f); n = m.state; ev.push(...m.events); } setS(n); play(ev); };
  const move = (from: GameState, i: number) => { const m = applyMove(from, i); setS(m.state); play(m.events); };
  useEffect(() => {
    if (busy || s.winner !== null || s.turn === 0 || s.places.includes(0)) return;
    const t = setTimeout(() => (s.phase === "roll" ? roll(s) : move(s, suggestMove(s))), 300);
    return () => clearTimeout(t);
  });
  const mine = s.turn === 0 && !busy && s.winner === null, home = s.places.indexOf(0) + 1, done = (s.winner !== null || home > 0) && !busy, names = NAMES.slice(0, count);
  return (
    <>
      <div className="gamebar"><Link href="/play">Leave practice</Link><span className="row"><select aria-label="Players" value={count} onChange={(e) => restart(mode, Number(e.target.value))}>{[2, 3, 4].map((n) => <option key={n} value={n}>{n} players</option>)}</select><select aria-label="Game length" value={mode} onChange={(e) => restart(e.target.value as Mode, count)}>{(Object.keys(MODES) as Mode[]).map((m) => <option key={m} value={m}>{MODES[m].name}</option>)}</select></span></div>
      <Table corners={s.corners} tokens={board.tokens} view={0} dice={board.dice} rolling={board.rolling} note={board.note} turn={s.winner === null ? s.turn : null} players={names.map((name, i) => ({ name, score: s.scores[i], place: s.places.indexOf(i) + 1 || undefined }))}
        legal={mine ? legalMoves(s) : []} onMove={(i) => move(s, i)} canRoll={mine && s.phase === "roll"} onRoll={() => roll(s)} />
      {done ? <section className="panel result"><h1>{home === 1 ? "You won" : `You came ${PLACE[home]}`}</h1><Standings state={s} names={names} /><p>{home === 1 ? "Ready for real opponents?" : "Another go?"}</p><div className="row"><button className="btn red" onClick={() => restart(mode, count)}>Practise again</button><Link className="btn line" href="/play">Find a game</Link></div></section>
        : <p className="status" role="status">{s.turn !== 0 ? `${NAMES[s.turn]} is playing.` : s.phase === "roll" ? "Your turn. Roll the die." : "Choose a token to move."}</p>}
    </>
  );
}
