"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { headline, Scores } from "@/components/DominoMatch";
import { DominoTable } from "@/components/DominoTable";
import { applyDomino, endsFor, newDominoes, playable, suggestDomino, type DominoAction, type DominoState } from "@/lib/dominoes";
const shuffle = () => { const d = Array.from({ length: 28 }, (_, i) => i), r = crypto.getRandomValues(new Uint32Array(27)); for (let i = 27; i > 0; i--) { const j = r[i - 1] % (i + 1); [d[i], d[j]] = [d[j], d[i]]; } return d; };
const NAMES = ["You", "Bot 1", "Bot 2", "Bot 3"];
/** Runs in the browser, so it needs no account and no connection. */
export default function Practice() {
  const [count, setCount] = useState(4), [s, setS] = useState<DominoState | null>(null), [picked, setPicked] = useState<number | null>(null), [note, setNote] = useState("");
  const start = (n: number) => { setCount(n); setPicked(null); setNote(""); setS(newDominoes("classic", n, shuffle)); };
  useEffect(() => { start(4); }, []);
  const play = (from: DominoState, a: DominoAction) => { const r = applyDomino(from, a, shuffle); setS(r.state); setPicked(null); setNote(headline(r.events, NAMES, 0)); };
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(""), 1900); return () => clearTimeout(t); }, [note, s]);
  useEffect(() => { if (!s || s.winner !== null || s.turn === 0) return; const t = setTimeout(() => play(s, suggestDomino(s)), note.includes("points") || note.includes("Blocked") ? 2000 : 800); return () => clearTimeout(t); }, [s]); // eslint-disable-line
  if (!s) return null;
  const mine = s.winner === null && s.turn === 0, tap = (t: number) => { const e = endsFor(s, t); if (e.length > 1) setPicked(picked === t ? null : t); else play(s, { type: "play", tile: t, end: e[0] }); };
  return <>
    <div className="gamebar"><Link href="/dominoes">Leave practice</Link><select aria-label="Players" value={count} onChange={(e) => start(Number(e.target.value))}>{[2, 3, 4].map((n) => <option key={n} value={n}>{n} players</option>)}</select></div>
    <DominoTable s={s} hands={s.hands.map((h, i) => (i === 0 ? h : null))} counts={s.hands.map((h) => h.length)} stock={s.stock.length} seat={0} players={NAMES.slice(0, count).map((name) => ({ name }))} canPlay={mine} picked={picked} onTile={tap} onEnd={(end) => play(s, { type: "play", tile: picked!, end })} note={note} />
    {s.winner !== null ? <section className="panel result"><h1>{s.winner === 0 ? "You won" : `${NAMES[s.winner]} won`}</h1><Scores names={NAMES} scores={s.scores} places={s.places} left={s.left} /><div className="row"><button className="btn red" onClick={() => start(count)}>Practise again</button><Link className="btn line" href="/dominoes">Find a game</Link></div></section>
      : mine && !playable(s).length ? <button className="btn red big" onClick={() => play(s, { type: "draw" })}>{s.stock.length ? "Draw" : "Pass"}</button>
      : <p className="status" role="status">{mine ? (picked !== null ? "Choose an end." : "Your turn. Tap a tile.") : `${NAMES[s.turn]} is playing.`}</p>}
  </>;
}
