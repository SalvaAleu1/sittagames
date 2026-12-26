/**
 * Draw dominoes with a double-six set for two to four players. Pure functions.
 * Play hands until someone reaches the target. `deck(hand)` supplies each shuffle.
 */
import type { Mode, Seat } from "./engine";
/** Tile number to its two ends, larger first: 0 = 0|0 ... 27 = 6|6. */
export const TILES: [number, number][] = [];
for (let a = 0; a <= 6; a++) for (let b = 0; b <= a; b++) TILES.push([a, b]);
export const pips = (t: number) => TILES[t][0] + TILES[t][1];
const isDouble = (t: number) => TILES[t][0] === TILES[t][1];
export type End = "l" | "r";
export type Deck = (hand: number) => number[];
export const TARGET: Record<Mode, number> = { classic: 100, quick: 50 };
/** A placed tile, written in the order its ends lie from left to right. */
export interface Placed { t: number; a: number; b: number }
export interface HandResult { winner: Seat | null; points: number; blocked: boolean; hands: number[][] }
export interface DominoState {
  game: "dominoes"; target: number; hand: number; turn: Seat; phase: "play"; must: number | null;
  hands: number[][]; stock: number[]; line: Placed[]; first: number; starter: Seat; passes: number; last: HandResult | null;
  rolls: number; missed: number[]; out: boolean[]; left: Seat[]; places: Seat[]; scores: number[]; winner: Seat | null;
}
export type DominoEvent =
  | { t: "play"; seat: Seat; tile: number; end: End }
  | { t: "draw"; seat: Seat; n: number }
  | { t: "pass"; seat: Seat; why: "no-tile" }
  | { t: "hand"; seat: Seat; winner: Seat | null; points: number; blocked: boolean }
  | { t: "out"; seat: Seat; why: "left" | "resigned" };
export interface DominoAction { type: "play" | "draw"; tile?: number; end?: End }

const clone = (s: DominoState): DominoState => structuredClone(s);
export const inGame = (s: DominoState, seat: Seat) => !s.out[seat];
const next = (s: DominoState, from: Seat) => { let i = from; do i = (i + 1) % s.hands.length; while (s.out[i]); return i; };
export const ends = (s: DominoState): [number, number] | null => (s.line.length ? [s.line[0].a, s.line[s.line.length - 1].b] : null);

function deal(s: DominoState, deck: Deck) {
  const d = deck(s.hand), n = s.hands.length;
  s.hands = s.hands.map((_, i) => (s.out[i] ? [] : d.slice(i * 7, i * 7 + 7)));
  s.stock = d.slice(n * 7); s.line = []; s.first = 0; s.passes = 0; s.must = null;
  if (s.hand === 1) {
    // The highest double opens the first hand, or the heaviest tile if nobody holds a double.
    const all = s.hands.flatMap((h, i) => h.map((t) => [i, t] as const)), dbl = all.filter(([, t]) => isDouble(t));
    const [seat, tile] = (dbl.length ? dbl : all).reduce((x, y) => (pips(y[1]) > pips(x[1]) || (pips(y[1]) === pips(x[1]) && y[1] > x[1]) ? y : x));
    s.starter = seat; s.must = tile;
  } else if (s.out[s.starter]) s.starter = next(s, s.starter);
  s.turn = s.starter;
}
export function newDominoes(mode: Mode, players: number, deck: Deck): DominoState {
  const zero = () => Array(players).fill(0);
  const s: DominoState = { game: "dominoes", target: TARGET[mode], hand: 1, turn: 0, phase: "play", must: null, hands: zero().map(() => []), stock: [], line: [], first: 0, starter: 0, passes: 0, last: null,
    rolls: 0, missed: zero(), out: Array(players).fill(false), left: [], places: [], scores: zero(), winner: null };
  deal(s, deck);
  return s;
}
/** The ends a tile can go on. An empty table takes any tile, once. */
export function endsFor(s: DominoState, t: number): End[] {
  if (s.must !== null && t !== s.must) return [];
  const e = ends(s);
  if (!e) return ["r"];
  const [a, b] = TILES[t], l = a === e[0] || b === e[0], r = a === e[1] || b === e[1];
  return l && r ? (e[0] === e[1] ? ["r"] : ["l", "r"]) : l ? ["l"] : r ? ["r"] : [];
}
export const playable = (s: DominoState) => s.hands[s.turn].filter((t) => endsFor(s, t).length);

function endHand(s: DominoState, winner: Seat | null, blocked: boolean, deck: Deck, events: DominoEvent[]) {
  const sum = (i: Seat) => s.hands[i].reduce((n, t) => n + pips(t), 0);
  const points = winner === null ? 0 : s.hands.reduce((n, _, i) => (i === winner ? n : n + sum(i)), 0);
  if (winner !== null) { s.scores[winner] += points; s.starter = winner; }
  s.last = { winner, points, blocked, hands: s.hands.map((h) => [...h]) };
  events.push({ t: "hand", seat: s.turn, winner, points, blocked });
  if (winner !== null && s.scores[winner] >= s.target) return finish(s);
  s.hand++;
  deal(s, deck);
}
function finish(s: DominoState) {
  s.places = dominoRanking(s).filter((i) => !s.out[i]);
  s.winner = s.places[0];
}
export const dominoRanking = (s: DominoState): Seat[] => [...s.scores.map((_, i) => i).filter((i) => !s.out[i]).sort((a, b) => s.scores[b] - s.scores[a] || a - b), ...[...s.left].reverse()];

export function applyDomino(prev: DominoState, act: DominoAction, deck: Deck): { state: DominoState; events: DominoEvent[] } {
  if (prev.winner !== null) throw new Error("game over");
  const s = clone(prev), seat = s.turn, events: DominoEvent[] = [];
  s.rolls++;
  if (act.type === "play") {
    const t = act.tile ?? -1, can = s.hands[seat].includes(t) ? endsFor(s, t) : [];
    const end = act.end && can.includes(act.end) ? act.end : can.length === 1 && !act.end ? can[0] : null;
    if (!end) throw new Error("illegal tile");
    const [x, y] = TILES[t], e = ends(s);
    if (!e) s.line = [{ t, a: x, b: y }];
    else if (end === "r") s.line.push(x === e[1] ? { t, a: x, b: y } : { t, a: y, b: x });
    else { s.line.unshift(y === e[0] ? { t, a: x, b: y } : { t, a: y, b: x }); s.first++; }
    s.hands[seat] = s.hands[seat].filter((h) => h !== t);
    s.must = null; s.passes = 0;
    events.push({ t: "play", seat, tile: t, end });
    if (!s.hands[seat].length) { endHand(s, seat, false, deck, events); return { state: s, events }; }
  } else {
    if (playable(s).length) throw new Error("you can play");
    let n = 0;
    while (s.stock.length && !playable(s).length) { s.hands[seat].push(s.stock.shift()!); n++; }
    if (n) events.push({ t: "draw", seat, n });
    if (playable(s).length) return { state: s, events }; // still this player's turn
    events.push({ t: "pass", seat, why: "no-tile" });
    s.passes++;
  }
  s.turn = next(s, seat);
  // Blocked: nobody can play and there is nothing left to draw. The lightest hand wins; a tie scores nothing.
  const live = s.hands.map((_, i) => i).filter((i) => !s.out[i]);
  if (!s.stock.length && s.passes >= live.length) {
    const sum = live.map((i) => s.hands[i].reduce((n, t) => n + pips(t), 0)), low = Math.min(...sum), best = live.filter((_, k) => sum[k] === low);
    endHand(s, best.length === 1 ? best[0] : null, true, deck, events);
  }
  return { state: s, events };
}
export function dominoOut(prev: DominoState, seat: Seat, why: "left" | "resigned"): { state: DominoState; events: DominoEvent[] } {
  if (prev.winner !== null || prev.out[seat]) throw new Error("player is not in the game");
  const s = clone(prev);
  s.out[seat] = true; s.left.push(seat); s.hands[seat] = []; s.must = null; s.passes = 0;
  if (s.out.filter((o) => !o).length === 1) finish(s);
  else if (s.turn === seat) s.turn = next(s, seat);
  return { state: s, events: [{ t: "out", seat, why }] };
}
/** Plays doubles and heavy tiles first. Used by the practice bots and when a turn times out. */
export function suggestDomino(s: DominoState): DominoAction {
  const can = playable(s);
  if (!can.length) return { type: "draw" };
  const left = (n: number) => s.hands[s.turn].filter((t) => TILES[t].includes(n)).length;
  const t = can.reduce((x, y) => { const v = (k: number) => pips(k) + (isDouble(k) ? 8 : 0) + left(TILES[k][0]) + left(TILES[k][1]); return v(y) > v(x) ? y : x; });
  return { type: "play", tile: t, end: endsFor(s, t)[0] };
}
/** What one player may see: their own tiles, and only counts for the rest. */
export interface DominoView extends Omit<DominoState, "hands" | "stock"> { hands: (number[] | null)[]; counts: number[]; stock: number }
export const dominoView = (s: DominoState, seat: Seat | null): DominoView => ({ ...s, hands: s.hands.map((h, i) => (i === seat || s.winner !== null ? h : null)), counts: s.hands.map((h) => h.length), stock: s.stock.length });
