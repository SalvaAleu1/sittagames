"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Table } from "@/components/Board";
import { useMe } from "@/components/Shell";
import { usePlayback } from "@/components/usePlayback";
import { applyMove, applyRoll, newGame, suggestMove, type GameState } from "@/lib/engine";
import { DAILY_POINTS, WELCOME_POINTS } from "@/lib/rules";

/** The board on the front page plays itself, slowly. It holds still when reduced motion is on. */
function Demo() {
  const { tokens, dice, rolling, play } = usePlayback([[21, 4], [30, 9]]);
  const state = useRef<GameState>({ ...newGame("quick", 0), tokens: [[21, 4], [30, 9]] });
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let on = true;
    (async () => {
      while (on) {
        await new Promise((r) => setTimeout(r, 900));
        if (!on || document.hidden) continue;
        let s = state.current;
        const r = applyRoll(s, 1 + Math.floor(Math.random() * 6)); s = r.state;
        const ev = [...r.events];
        if (s.phase === "move") { const m = applyMove(s, suggestMove(s)); s = m.state; ev.push(...m.events); }
        if (s.winner !== null) return;
        state.current = s;
        await play(ev);
      }
    })();
    return () => { on = false; };
  }, [play]);
  return <Table tokens={tokens} view={0} dice={dice} rolling={rolling} turn={null} players={[{ name: "You" }, { name: "Your friend" }]} />;
}
export default function Home() {
  const { me } = useMe();
  return (
    <>
      <section className="hero">
        <div className="say">
          <h1><span>Roll a six.</span> <span>Bring them home.</span></h1>
          <p>Ludo against real people, one on one. Play a quick game, climb the table, or enter the Saturday Cup.</p>
          <div className="row">
            {me?.user ? <Link className="btn red big" href="/play">Go to play</Link> : <Link className="btn red big" href="/signup">Create free account</Link>}
            <Link className="btn line big" href="/practice">Practise first</Link>
          </div>
        </div>
        <Demo />
      </section>
      <section className="trio">
        <div className="panel"><h2>Dice you can check</h2><p>Every match locks its dice before the first roll. When it ends, you can recompute each one yourself.</p><Link href="/fair-dice">How fair dice work</Link></div>
        <div className="panel"><h2>Bad network, no panic</h2><p>If your connection drops, your turns are played for you while you get back. Miss three in a row and the match ends.</p></div>
        <div className="panel"><h2>Points, not money</h2><p>You start with {WELCOME_POINTS.toLocaleString("en-GB")} points and can collect {DAILY_POINTS} more each day. Points cannot be bought, sold or cashed out.</p></div>
      </section>
    </>
  );
}
