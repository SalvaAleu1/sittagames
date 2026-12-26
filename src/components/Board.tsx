"use client";
import { useEffect, useState } from "react";
import { HOME, LAST_TRACK, isSafeSquare, ranking, trackSquare, type GameState, type Seat } from "@/lib/engine";
import { num } from "@/lib/client";
import { DieFace } from "./Brand";

export const PLACE: Record<number, string> = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th" };
export const Medal = () => <svg viewBox="0 0 24 24" className="medal" aria-hidden="true"><path d="M6 1h5l1.500 6L10 10zM18 1h-5l-1.500 6L14 10z" fill="#d32c1c" /><circle cx="12" cy="15.500" r="7.200" fill="#f5b81c" stroke="#9a6a00" /><path d="M12 11.300l1.250 2.600 2.850.4-2.050 2 .48 2.850L12 17.800l-2.530 1.350.48-2.850-2.050-2 2.850-.4z" fill="#fff3c4" /></svg>;
/** Where everyone stands now. */
export const Standings = ({ state, names }: { state: GameState; names: string[] }) => <ol className="standings">{ranking(state).map((s, i) => <li key={s}><b>{PLACE[i + 1]}</b><svg viewBox="-.42 -.56 .84 1.05" aria-hidden="true"><Pawn corner={state.corners[s]} /></svg><span>{names[s]}{state.out[s] ? ", left" : state.places.includes(s) && state.tokens[s].every((p) => p === HOME) ? ", home" : ""}</span><span className="score"><Medal />{num(state.scores[s])}</span></li>)}</ol>;

/** Grid cells of the 52-square track, clockwise from the bottom-left (green) start square. */
const PATH: [number, number][] = [];
const line = (x: number, y: number, dx: number, dy: number, n: number) => { for (let i = 0; i < n; i++) PATH.push([x + dx * i, y + dy * i]); };
line(6, 13, 0, -1, 5); line(5, 8, -1, 0, 6); line(0, 7, 0, 0, 1); line(0, 6, 1, 0, 6); line(6, 5, 0, -1, 6); line(7, 0, 0, 0, 1); line(8, 0, 0, 1, 6);
line(9, 6, 1, 0, 6); line(14, 7, 0, 0, 1); line(14, 8, -1, 0, 6); line(8, 9, 0, 1, 6); line(7, 14, 0, 0, 1); line(6, 14, 0, 0, 1);

type XY = [number, number];
/** Turns a point drawn for the bottom-left corner round to corner c, clockwise. */
const turnTo = ([x, y]: XY, c: number): XY => { for (let i = 0; i < c; i++) [x, y] = [15 - y, x]; return [x, y]; };
const BASE: XY[] = [[2, 11.05], [4, 11.05], [2, 12.95], [4, 12.95]];
/** Centre of a token for the bottom-left player. */
function spot(pos: number, i: number, count: number): XY {
  if (pos === -1) return count === 2 ? [BASE[i][0], 12] : BASE[i];
  if (pos === HOME) return count === 2 ? [7.05 + i * 0.9, 8.5] : [6.72 + i * 0.52, 8.62 - (i === 1 || i === 2 ? 0.28 : 0)];
  if (pos > LAST_TRACK) return [7.5, 13.5 - (pos - LAST_TRACK - 1)];
  const [a, b] = PATH[pos];
  return [a + 0.5, b + 0.5];
}
const Star = ({ x, y }: { x: number; y: number }) => {
  const p = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.17 : 0.38, a = (Math.PI * i) / 5 - Math.PI / 2; return `${x + r * Math.cos(a)},${y + r * Math.sin(a)}`; }).join(" ");
  return <polygon points={p} className="star" />;
};
export const Pawn = ({ corner }: { corner: number }) => (
  <g className={`pawn c${corner}`}>
    <ellipse cx="0" cy=".33" rx=".33" ry=".13" className="foot" />
    <path d="M-.3 .31C-.3 .08 -.12 0 -.1 -.2H.1C.12 0 .3 .08 .3 .31C.2 .42 -.2 .42 -.3 .31Z" className="body" />
    <circle cx="0" cy="-.3" r=".21" className="body" />
    <path d="M-.17 .24C-.16 .1 -.05 .02 -.035 -.1" className="shine" /><circle cx="-.07" cy="-.37" r=".055" className="glint" />
  </g>
);

export interface PlayerInfo { name: string; rating?: number; note?: string; out?: boolean; score?: number; place?: number }
export interface TableProps {
  corners: number[]; tokens: number[][]; view: Seat; players: PlayerInfo[]; turn: Seat | null; dice: number[]; rolling: Seat | null;
  legal?: number[]; onMove?: (token: number) => void; canRoll?: boolean; onRoll?: () => void; clock?: { ms: number; total: number; key: string } | null; note?: string;
}
/** The classic board. Each player's die sits beside their own corner, and you are always at the bottom left. */
export function Table({ corners, tokens, view, players, turn, dice, rolling, legal = [], onMove, canRoll, onRoll, clock, note }: TableProps) {
  const mine = corners[view];
  /** Where a real corner appears on this player's screen: 0 bottom left, then clockwise. */
  const place = (c: number) => (c - mine + 4) % 4;
  const seatAt = (screen: number) => corners.findIndex((c) => place(c) === screen);
  const onTrack = (seat: number, pos: number) => (pos >= 0 && pos <= LAST_TRACK ? `t${trackSquare(corners[seat], pos)}` : pos > LAST_TRACK && pos < HOME ? `h${seat}-${pos}` : "");
  const all = tokens.flatMap((row, seat) => (players[seat]?.out ? [] : row.map((pos, i) => ({ seat, pos, i, key: `${seat}-${i}`, at: onTrack(seat, pos) }))));
  const can = (t: { seat: number; i: number }) => t.seat === view && legal.includes(t.i);
  const cell = (x: number, y: number, cls: string) => <rect key={`${cls}${x}-${y}`} x={x} y={y} width="1" height="1" className={cls} />;
  const panel = (screen: number) => {
    const s = seatAt(screen);
    if (s < 0) return <div key={screen} className={`seat p${screen}`} aria-hidden="true" />;
    const p = players[s], me = s === view;
    return (
      <div key={screen} className={`seat p${screen} c${corners[s]} ${turn === s ? "on" : ""} ${p.out ? "gone" : ""}`}>
        <Die value={dice[s] ?? 6} rolling={rolling === s} disabled={!me || !canRoll} onRoll={me ? onRoll : undefined} active={turn === s} />
        <div className="who"><b>{p.name}</b>{p.score !== undefined && <span className="score"><Medal />{num(p.score)}</span>}{(p.out || p.place || p.note) && <span className={p.place && !p.out ? "place" : "away"}>{p.out ? "Left" : p.place ? PLACE[p.place] : p.note}</span>}</div>
        <div className="clock">{turn === s && clock && <i key={clock.key} style={{ animationDuration: `${clock.total}ms`, animationDelay: `${clock.ms - clock.total}ms` }} />}</div>
      </div>
    );
  };
  return (
    <div className="table">
      <div className="bench">{panel(1)}{panel(2)}</div>
      <div className="square">
        <svg viewBox="-0.14 -0.14 15.28 15.28" className="board" role="group" aria-label="Ludo board">
          <rect x="-0.14" y="-0.14" width="15.28" height="15.28" rx=".3" className="frame" />
          {[0, 1, 2, 3].map((c) => (
            <g key={c} className={`c${c}`} transform={`rotate(${place(c) * 90} 7.5 7.5)`}>
              <rect x="0" y="9" width="6" height="6" className="base" /><rect x="1" y="10" width="4" height="4" className="yard" />
            </g>))}
          {PATH.map(([x, y]) => cell(x, y, "sq"))}
          {[0, 1, 2, 3].map((c) => (
            <g key={c} className={`c${c}`} transform={`rotate(${place(c) * 90} 7.5 7.5)`}>
              {[13, 12, 11, 10, 9].map((y) => cell(7, y, "lane"))}{cell(6, 13, "lane")}
              <path d="M7.5 14.82V14.3M7.28 14.5L7.5 14.24L7.72 14.5" className="arrow" />
              <path d="M6 9L7.5 7.5L9 9Z" className="goal" />
            </g>))}
          {[0, 1, 2, 3].flatMap((c) => [0, 1, 2, 3].map((i) => { const seat = corners.indexOf(c), n = seat < 0 ? tokens[0]?.length : tokens[seat].length; if (i >= (n || 4)) return null;
            const [x, y] = turnTo(spot(-1, i, n || 4), place(c)); return <circle key={`${c}${i}`} cx={x} cy={y} r=".72" className={`slot c${c}`} />; }))}
          {PATH.map(([x, y], i) => isSafeSquare(i) && i % 13 !== 0 && <Star key={i} x={x + 0.5} y={y + 0.5} />)}
          {[...all].map((t) => {
            let [x, y] = turnTo(spot(t.pos, t.i, tokens[t.seat].length), place(corners[t.seat])), size = t.pos === -1 ? 1.5 : t.pos === HOME ? 0.72 : 1.12;
            const here = t.at ? all.filter((o) => o.at === t.at) : [];
            if (here.length > 1) { const k = here.findIndex((o) => o.key === t.key), w = Math.min(0.62, 0.24 * (here.length - 1)); x += -w / 2 + (w * k) / (here.length - 1); y += k % 2 ? 0.1 : -0.06; size = here.length > 3 ? 0.76 : 0.9; }
            return { ...t, x, y, size };
          }).sort((a, b) => Number(can(a)) - Number(can(b)) || a.y - b.y || a.seat - b.seat).map((t) => (
            <g key={t.key} className={`token c${corners[t.seat]} ${can(t) ? "can" : ""}`} style={{ transform: `translate(${t.x}px, ${t.y}px)` }}
              {...(can(t) ? { role: "button", tabIndex: 0, "aria-label": `Move token ${t.i + 1}`, onClick: () => onMove?.(t.i), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onMove?.(t.i); } } } : {})}>
              {can(t) && <><circle r=".85" fill="transparent" /><circle r=".5" className="halo" /></>}
              <g transform={`translate(0 ${t.pos === HOME ? 0 : -0.1}) scale(${t.size})`}><Pawn corner={corners[t.seat]} /></g>
            </g>))}
        </svg>
        {note && <div className="note" role="status">{note}</div>}
      </div>
      <div className="bench">{panel(0)}{panel(3)}</div>
    </div>
  );
}
function Die({ value, rolling, active, disabled, onRoll }: { value: number; rolling: boolean; active: boolean; disabled: boolean; onRoll?: () => void }) {
  const [face, setFace] = useState(value);
  useEffect(() => {
    if (!rolling) { setFace(value); return; }
    const t = setInterval(() => setFace((f) => (f % 6) + 1), 70);
    return () => clearInterval(t);
  }, [rolling, value]);
  const cls = `die ${rolling ? "rolling" : ""} ${active ? "" : "idle"}`;
  if (!onRoll) return <div className={cls} role="img" aria-label={`Die showing ${value}`}><DieFace value={face} /></div>;
  return <button className={`${cls} ${disabled ? "" : "ready"}`} disabled={disabled} onClick={onRoll} aria-label={disabled ? `Your die, showing ${value}` : "Roll the die"}><DieFace value={face} /></button>;
}
