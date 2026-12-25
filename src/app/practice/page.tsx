"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Table } from "@/components/Board";
import { usePlayback } from "@/components/usePlayback";
import { MODES } from "@/lib/client";
import { applyMove, applyRoll, forcedMove, legalMoves, newGame, suggestMove, type GameState, type Mode } from "@/lib/engine";

const die = () => { const b = new Uint8Array(1); do crypto.getRandomValues(b); while (b[0] >= 252); return (b[0] % 6) + 1; };
/** Runs entirely in the browser, so it works without an account or a connection. */
export default function Practice() {
  const [mode, setMode] = useState<Mode>("quick"), [s, setS] = useState<GameState>(() => newGame("quick", 0));
  const board = usePlayback(s.tokens), { play, reset, busy } = board, game = useRef(0);
  const restart = (m: Mode) => { game.current++; const n = newGame(m, 0); setMode(m); setS(n); reset(n.tokens, [6, 6]); };
  const roll = (from: GameState) => { const r = applyRoll(from, die()); let n = r.state; const ev = [...r.events]; const f = forcedMove(n); if (f !== null) { const m = applyMove(n, f); n = m.state; ev.push(...m.events); } setS(n); play(ev); };
  const move = (from: GameState, i: number) => { const m = applyMove(from, i); setS(m.state); play(m.events); };
  useEffect(() => {
    if (busy || s.winner !== null || s.turn !== 1) return;
    const t = setTimeout(() => (s.phase === "roll" ? roll(s) : move(s, suggestMove(s))), 450);
    return () => clearTimeout(t);
  });
  const mine = s.turn === 0 && !busy && s.winner === null, done = s.winner !== null && !busy;
  return (
    <>
      <div className="gamebar"><Link href="/play">Leave practice</Link><button className="link" onClick={() => restart(mode === "quick" ? "classic" : "quick")}>Switch to {MODES[mode === "quick" ? "classic" : "quick"].name.toLowerCase()}</button></div>
      <Table tokens={board.tokens} view={0} dice={board.dice} rolling={board.rolling} note={board.note} turn={s.winner === null ? s.turn : null} players={[{ name: "You" }, { name: "Computer" }]}
        legal={mine ? legalMoves(s) : []} onMove={(i) => move(s, i)} canRoll={mine && s.phase === "roll"} onRoll={() => roll(s)} />
      {done ? <section className="panel result"><h1>{s.winner === 0 ? "You won" : "The computer won"}</h1><p>{s.winner === 0 ? "Ready for a real opponent?" : "Another go?"}</p><div className="row"><button className="btn red" onClick={() => restart(mode)}>Practise again</button><Link className="btn line" href="/play">Find opponent</Link></div></section>
        : <p className="status" role="status">{s.turn === 1 ? "The computer is playing." : s.phase === "roll" ? "Your turn. Roll the die." : "Choose a token to move."}</p>}
    </>
  );
}
