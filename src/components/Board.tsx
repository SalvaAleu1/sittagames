"use client";
import { useEffect, useState, type ReactNode } from "react";
import { HOME, LAST_TRACK, isSafeSquare, trackSquare, type Seat } from "@/lib/engine";
import { DieFace } from "./Brand";

/** Grid cells of the 52-square track, starting at seat 0's start square (bottom left). */
const PATH: [number, number][] = [];
const line = (x: number, y: number, dx: number, dy: number, n: number) => { for (let i = 0; i < n; i++) PATH.push([x + dx * i, y + dy * i]); };
line(6, 13, 0, -1, 5); line(5, 8, -1, 0, 6); line(0, 7, 0, 0, 1); line(0, 6, 1, 0, 6); line(6, 5, 0, -1, 6); line(7, 0, 0, 0, 1); line(8, 0, 0, 1, 6);
line(9, 6, 1, 0, 6); line(14, 7, 0, 0, 1); line(14, 8, -1, 0, 6); line(8, 9, 0, 1, 6); line(7, 14, 0, 0, 1); line(6, 14, 0, 0, 1);

const BASE: [number, number][] = [[1.75, 10.75], [3.25, 10.75], [1.75, 12.25], [3.25, 12.25]];
/** Centre point of a token in board units, seen from seat 0's side. */
function spot(seat: Seat, pos: number, i: number, count: number): [number, number] {
  let x, y;
  if (pos === -1) [x, y] = [BASE[i][0] + 0.5, BASE[i][1] + (count === 2 ? 1.25 : 0.5)];
  else if (pos === HOME) [x, y] = [7.5 + (i - 1.5) * 0.62, 8.62 - (i % 2) * 0.12];
  else if (pos > LAST_TRACK) [x, y] = [7.5, 13.5 - (pos - LAST_TRACK - 1)];
  else { const [a, b] = PATH[trackSquare(0, pos)!]; [x, y] = [a + 0.5, b + 0.5]; }
  return seat === 0 ? [x, y] : [15 - x, 15 - y];
}
const Star = ({ x, y }: { x: number; y: number }) => {
  const p = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.14 : 0.33, a = (Math.PI * i) / 5 - Math.PI / 2; return `${x + r * Math.cos(a)},${y + r * Math.sin(a)}`; }).join(" ");
  return <polygon points={p} className="star" />;
};

export interface PlayerInfo { name: string; rating?: number; note?: string }
export interface TableProps {
  tokens: number[][]; view: Seat; players: [PlayerInfo, PlayerInfo]; turn: Seat | null; dice: [number, number]; rolling: Seat | null;
  legal?: number[]; onMove?: (token: number) => void; canRoll?: boolean; onRoll?: () => void; clock?: { ms: number; total: number; key: string } | null; note?: string; children?: ReactNode;
}
/** The board. The two spare corners hold each player's name and die, so your die sits under your thumb. */
export function Table({ tokens, view, players, turn, dice, rolling, legal = [], onMove, canRoll, onRoll, clock, note, children }: TableProps) {
  const flip = view === 1;
  const at = (seat: Seat, pos: number, i: number) => { const [x, y] = spot(seat, pos, i, tokens[seat].length); return flip ? [15 - x, 15 - y] : [x, y]; };
  const all = ([0, 1] as Seat[]).flatMap((seat) => tokens[seat].map((pos, i) => ({ seat, pos, i, key: `${seat}${i}` })));
  const cell = (x: number, y: number, cls = "sq") => { const [a, b] = flip ? [14 - x, 14 - y] : [x, y]; return <rect key={`${cls}${x}-${y}`} x={a} y={b} width="1" height="1" className={cls} />; };
  const foe: Seat = view === 0 ? 1 : 0;
  const mine = (s: Seat) => s === view;
  const corner = (s: Seat) => (
    <div className={`corner ${mine(s) ? "mine" : "theirs"} ${turn === s ? "on" : ""}`}>
      <div className="who"><b>{players[s].name}</b>{players[s].note ? <span className="away">{players[s].note}</span> : players[s].rating !== undefined && <span>{players[s].rating}</span>}</div>
      <Die value={dice[s]} rolling={rolling === s} seat={s} active={turn === s} disabled={!mine(s) || !canRoll} onRoll={mine(s) ? onRoll : undefined} />
      <div className="clock">{turn === s && clock && <i key={clock.key} style={{ animationDuration: `${clock.total}ms`, animationDelay: `${clock.ms - clock.total}ms` }} />}</div>
    </div>
  );
  return (
    <div className="table">
      <svg viewBox="-0.12 -0.12 15.24 15.24" className="board" role="group" aria-label="Ludo board">
        <rect x="-0.12" y="-0.12" width="15.24" height="15.24" rx=".55" className="wood" />
        {([0, 1] as Seat[]).map((s) => { const low = mine(s); const [x, y] = low ? [0, 9] : [9, 0];
          return <g key={s} className={`seat${s}`}><rect x={x + 0.12} y={y + 0.12} width="5.76" height="5.76" rx=".5" className="base" /><rect x={x + 1.1} y={y + 1.1} width="3.8" height="3.8" rx=".5" className="yard" />
            {tokens[s].map((_, i) => { const [a, b] = at(s, -1, i); return <circle key={i} cx={a} cy={b} r=".56" className="slot" />; })}</g>; })}
        {PATH.map(([x, y]) => cell(x, y))}
        {([0, 1] as Seat[]).map((s) => <g key={s} className={`seat${s}`}>{[13, 12, 11, 10, 9].map((y) => (s === 0 ? cell(7, y, "lane") : cell(7, 14 - y, "lane")))}{s === 0 ? cell(6, 13, "lane") : cell(8, 1, "lane")}</g>)}
        {[...Array(5)].flatMap((_, i) => [cell(1 + i, 7, "spare"), cell(9 + i, 7, "spare")])}
        {PATH.map(([x, y], i) => isSafeSquare(i) && i !== 0 && i !== 26 && <Star key={i} x={(flip ? 14 - x : x) + 0.5} y={(flip ? 14 - y : y) + 0.5} />)}
        <g><path d="M6 6L7.5 7.5 6 9z M9 6L7.5 7.5 9 9z" className="mid" /><path d="M6 9L7.5 7.5 9 9z" className={`goal s${view}`} /><path d="M6 6L7.5 7.5 9 6z" className={`goal s${foe}`} /></g>
        {[...all].sort((a, b) => Number(mine(a.seat) && legal.includes(a.i)) - Number(mine(b.seat) && legal.includes(b.i))).map(({ seat, pos, i, key }) => {
          let [x, y] = at(seat, pos, i);
          const here = pos >= 0 && pos < HOME ? all.filter((t) => t.pos >= 0 && t.pos < HOME && (t.seat === seat ? t.pos === pos : trackSquare(seat, pos) !== null && trackSquare(t.seat, t.pos) === trackSquare(seat, pos))) : [];
          let r = pos === HOME ? 0.27 : 0.4;
          if (here.length > 1) { const k = here.findIndex((t) => t.key === key); x += (k - (here.length - 1) / 2) * (0.62 / here.length); y += k % 2 ? 0.1 : -0.1; r = 0.32; }
          const can = mine(seat) && legal.includes(i);
          return (
            <g key={key} className={`token seat${seat} ${can ? "can" : ""}`} style={{ transform: `translate(${x}px, ${y}px)` }}
              {...(can ? { role: "button", tabIndex: 0, "aria-label": `Move token ${i + 1}`, onClick: () => onMove?.(i), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onMove?.(i); } } } : {})}>
              {can && <><circle r=".85" fill="transparent" /><circle r=".5" className="halo" /></>}
              <circle r={r} className="rim" /><circle r={r * 0.78} className="fill" />
              {seat === 0 ? <circle r={r * 0.3} className="dot" /> : <circle r={r * 0.36} className="ring" />}
            </g>
          );
        })}
      </svg>
      {corner(foe)}{corner(view)}
      {note && <div className="note" role="status">{note}</div>}
      {children}
    </div>
  );
}
function Die({ value, rolling, seat, active, disabled, onRoll }: { value: number; rolling: boolean; seat: Seat; active: boolean; disabled: boolean; onRoll?: () => void }) {
  const [face, setFace] = useState(value);
  useEffect(() => {
    if (!rolling) { setFace(value); return; }
    const t = setInterval(() => setFace((f) => (f % 6) + 1), 70);
    return () => clearInterval(t);
  }, [rolling, value]);
  const cls = `die seat${seat} ${rolling ? "rolling" : ""} ${active ? "" : "idle"}`;
  if (!onRoll) return <div className={cls} role="img" aria-label={`Die showing ${value}`}><DieFace value={face} /></div>;
  return <button className={`${cls} ${disabled ? "" : "ready"}`} disabled={disabled} onClick={onRoll} aria-label={disabled ? `Your die, showing ${value}` : "Roll the die"}><DieFace value={face} /></button>;
}
