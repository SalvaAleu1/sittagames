/**
 * Sitta Ludo rules for two players. Pure functions: no I/O and no randomness.
 * The server uses this for real matches; the browser uses it for practice and replays.
 *
 * Token position, counted from the owner's start square:
 *   -1 in base, 0..50 shared track, 51..55 own home column, 56 home.
 */
export type Seat = 0 | 1;
export type Mode = "quick" | "classic";
export type Phase = "roll" | "move";
export const HOME = 56;
export const LAST_TRACK = 50;
export const TRACK = 52;
const OFFSET = [0, 26] as const;
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

export interface GameState {
  tokens: [number[], number[]];
  turn: Seat;
  phase: Phase;
  die: number | null;
  sixes: number;
  rolls: number;
  missed: [number, number];
  winner: Seat | null;
}
export type GameEvent =
  | { t: "roll"; seat: Seat; die: number }
  | { t: "move"; seat: Seat; token: number; from: number; to: number; captured: number[] }
  | { t: "pass"; seat: Seat; why: "no-move" | "three-sixes" };

export const other = (s: Seat): Seat => (s === 0 ? 1 : 0);
/** Square on the shared 52-square track, or null when not on it. */
export const trackSquare = (seat: Seat, pos: number): number | null =>
  pos < 0 || pos > LAST_TRACK ? null : (pos + OFFSET[seat]) % TRACK;
export const isSafeSquare = (sq: number) => SAFE.has(sq);

export function newGame(mode: Mode, first: Seat): GameState {
  const row = () => (mode === "quick" ? [0, -1] : [-1, -1, -1, -1]);
  return { tokens: [row(), row()], turn: first, phase: "roll", die: null, sixes: 0, rolls: 0, missed: [0, 0], winner: null };
}

export function destination(pos: number, die: number): number | null {
  if (pos === HOME) return null;
  if (pos === -1) return die === 6 ? 0 : null;
  return pos + die <= HOME ? pos + die : null;
}

export function legalMoves(s: GameState): number[] {
  if (s.phase !== "move" || s.die === null || s.winner !== null) return [];
  const die = s.die;
  return s.tokens[s.turn].flatMap((p, i) => (destination(p, die) === null ? [] : [i]));
}

const clone = (s: GameState): GameState => ({
  ...s, tokens: [[...s.tokens[0]], [...s.tokens[1]]], missed: [...s.missed] as [number, number],
});
function passTurn(s: GameState) {
  s.turn = other(s.turn); s.phase = "roll"; s.die = null; s.sixes = 0;
}

export function applyRoll(prev: GameState, die: number): { state: GameState; events: GameEvent[] } {
  if (prev.winner !== null || prev.phase !== "roll") throw new Error("not in roll phase");
  if (!Number.isInteger(die) || die < 1 || die > 6) throw new Error("bad die");
  const s = clone(prev);
  const seat = s.turn;
  const events: GameEvent[] = [{ t: "roll", seat, die }];
  s.rolls++;
  s.die = die;
  s.sixes = die === 6 ? s.sixes + 1 : 0;
  if (s.sixes === 3) {
    events.push({ t: "pass", seat, why: "three-sixes" });
    passTurn(s);
    return { state: s, events };
  }
  s.phase = "move";
  if (legalMoves(s).length === 0) {
    events.push({ t: "pass", seat, why: "no-move" });
    if (die === 6) { s.phase = "roll"; s.die = null; } else passTurn(s);
  }
  return { state: s, events };
}

export function applyMove(prev: GameState, token: number): { state: GameState; events: GameEvent[] } {
  if (!legalMoves(prev).includes(token)) throw new Error("illegal move");
  const s = clone(prev);
  const seat = s.turn, foe = other(seat), die = s.die!;
  const from = s.tokens[seat][token];
  const to = destination(from, die)!;
  s.tokens[seat][token] = to;
  const captured: number[] = [];
  const sq = trackSquare(seat, to);
  if (sq !== null && !isSafeSquare(sq)) {
    s.tokens[foe].forEach((p, i) => {
      if (trackSquare(foe, p) === sq) { s.tokens[foe][i] = -1; captured.push(i); }
    });
  }
  const events: GameEvent[] = [{ t: "move", seat, token, from, to, captured }];
  if (s.tokens[seat].every((p) => p === HOME)) {
    s.winner = seat; s.die = null;
  } else if (die === 6 || captured.length > 0 || to === HOME) {
    s.phase = "roll"; s.die = null; // bonus roll
    if (die !== 6) s.sixes = 0;
  } else passTurn(s);
  return { state: s, events };
}

/** The token to play when there is no real choice, otherwise null. */
export function forcedMove(s: GameState): number | null {
  const legal = legalMoves(s);
  if (!legal.length) return null;
  const row = s.tokens[s.turn];
  return legal.every((i) => row[i] === row[legal[0]]) ? legal[0] : null;
}

/** Simple sensible move. Used by the practice computer and when a turn times out. */
export function suggestMove(s: GameState): number {
  const seat = s.turn, foe = other(seat), die = s.die!;
  let best = -1, bestScore = -Infinity;
  for (const i of legalMoves(s)) {
    const from = s.tokens[seat][i], to = destination(from, die)!;
    const sq = trackSquare(seat, to), was = trackSquare(seat, from);
    let score = to / 10;
    if (to === HOME) score += 60;
    if (from === -1) score += 40;
    if (sq !== null && !isSafeSquare(sq)) {
      if (s.tokens[foe].some((p) => trackSquare(foe, p) === sq)) score += 100;
      if (threatened(s, foe, sq)) score -= 25;
    } else score += 15;
    if (was !== null && !isSafeSquare(was) && threatened(s, foe, was)) score += 20;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
}
function threatened(s: GameState, foe: Seat, sq: number) {
  return s.tokens[foe].some((p) => {
    for (let d = 1; d <= 6; d++) if (p >= 0 && trackSquare(foe, p + d) === sq) return true;
    return false;
  });
}

/** Total steps taken, used for progress bars. */
export const progress = (row: number[]) => row.reduce((n, p) => n + Math.max(p, 0), 0) / (row.length * HOME);
