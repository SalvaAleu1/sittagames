"use client";
import { endsFor, TILES, type DominoState, type End, type Placed } from "@/lib/dominoes";
import { Medal, PLACE } from "./Board";

const DOTS: [number, number][][] = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
const Pips = ({ n, x, y, turn }: { n: number; x: number; y: number; turn?: boolean }) => <>{DOTS[n].map(([a, b], i) => { const [p, q] = turn ? [b, a] : [a, b]; return <circle key={i} cx={x + p * 0.26} cy={y + q * 0.26} r=".105" className="spot" />; })}</>;
/** One tile, upright: end a above end b. */
export const Tile = ({ a, b }: { a: number; b: number }) => <g><rect x="-.48" y="-.98" width=".96" height="1.96" rx=".16" className="bone" /><path d="M-.36 0H.36" className="split-line" /><circle r=".06" className="pin" /><Pips n={a} x={0} y={-0.5} /><Pips n={b} x={0} y={0.5} /></g>;

const COLS = 7; // half the table's width, in half-tiles
/** Lays the chain out from the first tile: right side bends down, left side bends up. */
function layout(line: Placed[], first: number) {
  const at: { x: number; y: number; r: number }[] = [];
  const run = (idx: number[], dir: 1 | -1) => {
    let dx = dir, x = 0, y = 0, dbl0 = line[first].a === line[first].b;
    x = dir * (dbl0 ? 1 : 1.5); // next free cell beside the first tile
    for (const i of idx) {
      const p = line[i], dbl = p.a === p.b, need = dbl ? 1 : 2, room = COLS - x * dx + 0.5;
      if (room < need) { // turn the corner with an upright tile under (or over) the last one
        const cx = x - dx, vy = y + dir * 1.5;
        at[i] = { x: cx, y: vy, r: (dir === 1) ? 0 : 0 };
        y += dir * 2; dx = -dx as 1 | -1; x = cx + dx;
        continue;
      }
      if (dbl) { at[i] = { x, y, r: 0 }; x += dx; }
      else { at[i] = { x: x + dx * 0.5, y, r: dx === 1 ? -90 : 90 }; x += dx * 2; }
    }
  };
  const f = line[first];
  at[first] = { x: 0, y: 0, r: f.a === f.b ? 0 : -90 };
  run(Array.from({ length: line.length - first - 1 }, (_, i) => first + 1 + i), 1);
  run(Array.from({ length: first }, (_, i) => first - 1 - i), -1);
  return at;
}
export interface Player { name: string; note?: string; out?: boolean }
export function DominoTable({ s, hands, counts, stock, seat, players, canPlay, picked, onTile, onEnd, clock, note }: {
  s: DominoState; hands: (number[] | null)[]; counts: number[]; stock: number; seat: number; players: Player[]; canPlay: boolean; picked: number | null; onTile: (t: number) => void; onEnd: (e: End) => void;
  clock?: { ms: number; total: number; key: string } | null; note?: string;
}) {
  const at = s.line.length ? layout(s.line, s.first) : [], xs = at.map((p) => p.x), ys = at.map((p) => p.y), pad = 1.7;
  const x0 = Math.min(-5, ...xs) - pad, x1 = Math.max(5, ...xs) + pad, y0 = Math.min(-2.2, ...ys) - pad, y1 = Math.max(2.2, ...ys) + pad;
  const mine = hands[seat] ?? [], both = picked === null ? [] : endsFor(s, picked), order = players.map((_, i) => (seat + i) % players.length).slice(1);
  const seatBox = (i: number) => <div key={i} className={`seat2 ${s.turn === i && s.winner === null ? "on" : ""} ${players[i].out ? "gone" : ""}`}><div className="split"><b>{players[i].name}</b><span className="score"><Medal />{s.scores[i]}</span></div>
    {i !== seat && <div className="backs" role="img" aria-label={`${counts[i]} tiles`}>{Array.from({ length: Math.min(counts[i], 14) }, (_, k) => <i key={k} />)}<span>{counts[i]}</span></div>}
    {(players[i].out || players[i].note || (s.winner !== null && s.places.includes(i))) && <small>{players[i].out ? "Left" : s.winner !== null ? PLACE[s.places.indexOf(i) + 1] : players[i].note}</small>}
    <div className="clock">{s.turn === i && s.winner === null && clock && <i key={clock.key} style={{ animationDuration: `${clock.total}ms`, animationDelay: `${clock.ms - clock.total}ms` }} />}</div></div>;
  return (
    <div className="domino">
      <div className="others">{order.map(seatBox)}</div>
      <div className="felt">
        <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} role="img" aria-label={s.line.length ? `Table, open ends ${s.line[0].a} and ${s.line[s.line.length - 1].b}` : "Empty table"}>
          {s.line.map((p, i) => { const q = at[i], up = i < s.first && q.r === 0 && p.a !== p.b; return <g key={p.t} className={i === 0 || i === s.line.length - 1 ? "tip" : ""} transform={`translate(${q.x} ${q.y}) rotate(${q.r})`}><Tile a={p.a} b={p.b} />{up}</g>; })}
        </svg>
        <span className="stock">{stock} to draw</span><span className="hand-no">Hand {s.hand}, first to {s.target}</span>
        {both.length > 1 && <div className="ends"><button className="btn small" onClick={() => onEnd("l")}>Left end, {s.line[0].a}</button><button className="btn small" onClick={() => onEnd("r")}>Right end, {s.line[s.line.length - 1].b}</button></div>}
        {note && <div className="note" role="status">{note}</div>}
      </div>
      {seatBox(seat)}
      <div className="rack">{mine.map((t) => { const ok = canPlay && endsFor(s, t).length > 0; return <button key={t} className={`bone-btn ${ok ? "ok" : ""} ${picked === t ? "picked" : ""}`} disabled={!ok} onClick={() => onTile(t)} aria-label={`Tile ${TILES[t][0]} ${TILES[t][1]}`}><svg viewBox="-.55 -1.05 1.1 2.1"><Tile a={TILES[t][0]} b={TILES[t][1]} /></svg></button>; })}</div>
    </div>
  );
}
