/**
 * Sitta Ludo rules for two to four players. Pure functions: no I/O and no randomness.
 * The server uses this for real matches; the browser uses it for practice and replays.
 *
 * A seat is a player's place in the turn order. A corner is where they sit on the board,
 * clockwise from bottom left: 0 green, 1 yellow, 2 blue, 3 red.
 *
 * Token position, counted from the owner's start square:
 *   -1 in base, 0..50 shared track, 51..55 own home column, 56 home.
 */
export type Seat = number;
export type Mode = "quick" | "classic";
export type Phase = "roll" | "move";
export const HOME = 56;
export const LAST_TRACK = 50;
export const TRACK = 52;
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
/** Two players sit opposite each other, as on a real board. */
export const CORNERS: Record<number, number[]> = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };

export interface GameState {
  corners: number[];
  tokens: number[][];
  turn: Seat;
  phase: Phase;
  die: number | null;
  sixes: number;
  rolls: number;
  missed: number[];
  out: boolean[];
  winner: Seat | null;
}
export type GameEvent =
  | { t: "roll"; seat: Seat; die: number }
  | { t: "move"; seat: Seat; token: number; from: number; to: number; captured: [seat: Seat, token: number][] }
  | { t: "pass"; seat: Seat; why: "no-move" | "three-sixes" }
  | { t: "out"; seat: Seat; why: "left" | "resigned" };

/** Square on the shared 52-square track, or null when not on it. */
export const trackSquare = (corner: number, pos: number): number | null =>
  pos < 0 || pos > LAST_TRACK ? null : (pos + corner * 13) % TRACK;
export const isSafeSquare = (sq: number) => SAFE.has(sq);
const square = (s: GameState, seat: Seat, pos: number) => trackSquare(s.corners[seat], pos);

export const startTokens = (mode: Mode, players: number) =>
  Array.from({ length: players }, () => (mode === "quick" ? [0, -1] : [-1, -1, -1, -1]));
export function newGame(mode: Mode, players: number, first: Seat): GameState {
  if (!CORNERS[players]) throw new Error("ludo needs 2, 3 or 4 players");
  return {
    corners: [...CORNERS[players]], tokens: startTokens(mode, players), turn: first, phase: "roll", die: null, sixes: 0, rolls: 0,
    missed: Array(players).fill(0), out: Array(players).fill(false), winner: null,
  };
}
/** Matches stored before three and four player games existed have no corners or out list. */
export const upgradeState = (s: any): GameState => (s.corners ? s : { ...s, corners: [0, 2], out: [false, false] });
export const upgradeEvent = (e: any): GameEvent =>
  e.t === "move" ? { ...e, captured: e.captured.map((c: any) => (typeof c === "number" ? [1 - e.seat, c] : c)) } : e;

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
const clone = (s: GameState): GameState => ({ ...s, tokens: s.tokens.map((r) => [...r]), missed: [...s.missed], out: [...s.out] });
function passTurn(s: GameState) {
  do s.turn = (s.turn + 1) % s.tokens.length; while (s.out[s.turn]);
  s.phase = "roll"; s.die = null; s.sixes = 0;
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
  const seat = s.turn, die = s.die!;
  const from = s.tokens[seat][token];
  const to = destination(from, die)!;
  s.tokens[seat][token] = to;
  const captured: [Seat, number][] = [];
  const sq = square(s, seat, to);
  if (sq !== null && !isSafeSquare(sq)) {
    s.tokens.forEach((row, foe) => {
      if (foe !== seat) row.forEach((p, i) => { if (square(s, foe, p) === sq) { row[i] = -1; captured.push([foe, i]); } });
    });
  }
  const events: GameEvent[] = [{ t: "move", seat, token, from, to, captured }];
  if (s.tokens[seat].every((p) => p === HOME)) {
    s.winner = seat; s.die = null;
  } else if (die === 6 || captured.length > 0 || to === HOME) {
    s.phase = "roll"; s.die = null; // bonus roll
  } else passTurn(s);
  return { state: s, events };
}

/** Takes a player off the board. The last one left wins. */
export function applyOut(prev: GameState, seat: Seat, why: "left" | "resigned"): { state: GameState; events: GameEvent[] } {
  if (prev.winner !== null || prev.out[seat]) throw new Error("player is not in the game");
  const s = clone(prev);
  s.out[seat] = true;
  s.tokens[seat] = s.tokens[seat].map(() => -1);
  const left = s.out.flatMap((o, i) => (o ? [] : [i]));
  if (left.length === 1) { s.winner = left[0]; s.die = null; }
  else if (s.turn === seat) passTurn(s);
  return { state: s, events: [{ t: "out", seat, why }] };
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
  const seat = s.turn, die = s.die!;
  const foes = s.tokens.flatMap((row, f) => (f === seat ? [] : row.map((p) => [f, p] as const)));
  const threatened = (sq: number) => foes.some(([f, p]) => p >= 0 && [1, 2, 3, 4, 5, 6].some((d) => square(s, f, p + d) === sq));
  let best = -1, bestScore = -Infinity;
  for (const i of legalMoves(s)) {
    const from = s.tokens[seat][i], to = destination(from, die)!;
    const sq = square(s, seat, to), was = square(s, seat, from);
    let score = to / 10;
    if (to === HOME) score += 60;
    if (from === -1) score += 40;
    if (sq !== null && !isSafeSquare(sq)) {
      if (foes.some(([f, p]) => square(s, f, p) === sq)) score += 100;
      if (threatened(sq)) score -= 25;
    } else score += 15;
    if (was !== null && !isSafeSquare(was) && threatened(was)) score += 20;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
}
