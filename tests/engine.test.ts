import { describe, expect, it } from "vitest";
import { applyMove, applyOut, applyRoll, forcedMove, HOME, legalMoves, newGame, suggestMove, trackSquare, pointsFor, ranking, upgradeEvent, upgradeState, type GameState, type Mode } from "@/lib/engine";
import { dieFor, hashSeed, newSeed } from "@/lib/server/dice";

const at = (a: number[], b: number[], over: Partial<GameState> = {}): GameState => ({ ...newGame("classic", 2, 0), tokens: [a, b], ...over });

describe("ludo rules", () => {
  it("needs a six to leave base", () => {
    const r = applyRoll(newGame("classic", 2, 0), 5);
    expect(r.state.turn).toBe(1);
    expect(r.events[1]).toMatchObject({ t: "pass", why: "no-move" });
    const six = applyRoll(newGame("classic", 2, 0), 6).state;
    const m = applyMove(six, 2).state;
    expect(m.tokens[0]).toEqual([-1, -1, 0, -1]);
    expect(m).toMatchObject({ turn: 0, phase: "roll" });
  });
  it("captures on an open square and gives another roll", () => {
    // seat 1 at relative 30 is square 4; seat 0 moves 1 -> 4
    const s = applyRoll(at([1, -1, -1, -1], [30, -1, -1, -1]), 3).state;
    const m = applyMove(s, 0);
    expect(m.state.tokens[1][0]).toBe(-1);
    expect(m.state.turn).toBe(0);
    expect(m.events[0]).toMatchObject({ captured: [[1, 0]] });
  });
  it("does not capture on a safe square", () => {
    const s = applyRoll(at([5, -1, -1, -1], [34, -1, -1, -1]), 3).state;
    const m = applyMove(s, 0).state;
    expect(trackSquare(0, 8)).toBe(trackSquare(2, 34));
    expect(m.tokens[1][0]).toBe(34);
    expect(m.turn).toBe(1);
  });
  it("needs an exact roll to reach home", () => {
    expect(applyRoll(at([54, HOME, HOME, HOME], [-1, -1, -1, -1]), 3).state.turn).toBe(1);
    const m = applyMove(applyRoll(at([54, HOME, HOME, HOME], [-1, -1, -1, -1]), 2).state, 0).state;
    expect(m.winner).toBe(0);
  });
  it("ends the turn on a third six", () => {
    let s = at([0, 0, 0, 0], [-1, -1, -1, -1]);
    for (let i = 0; i < 2; i++) s = applyMove(applyRoll(s, 6).state, 0).state;
    const r = applyRoll(s, 6);
    expect(r.state.turn).toBe(1);
    expect(r.state.tokens[0][0]).toBe(12);
  });
  it("rejects illegal moves and out-of-phase actions", () => {
    const s = applyRoll(at([1, -1, -1, -1], [-1, -1, -1, -1]), 2).state;
    expect(() => applyMove(s, 1)).toThrow();
    expect(() => applyRoll(s, 2)).toThrow();
    expect(() => applyRoll(newGame("quick", 2, 0), 7)).toThrow();
  });
  it("keeps two tokens of one colour off the same open square, but lets them share a safe one", () => {
    let s = applyRoll(at([1, 4, -1, -1], [-1, -1, -1, -1]), 3).state;
    expect(legalMoves(s)).toEqual([1]);
    s = applyRoll(at([5, 8, -1, -1], [-1, -1, -1, -1]), 3).state;
    expect(legalMoves(s)).toEqual([0, 1]);
    expect(applyRoll(at([1, 4, HOME, HOME], [-1, -1, -1, -1]), 3).state.phase).toBe("move");
    s = applyRoll(at([3, 9, -1, -1], [35, 33, -1, -1]), 6).state; // passing and joining others is allowed
    expect(legalMoves(s)).toContain(1);
  });
  it("only forces a move when there is no real choice", () => {
    expect(forcedMove(applyRoll(newGame("classic", 2, 0), 6).state)).toBe(0);
    expect(forcedMove(applyRoll(newGame("quick", 2, 0), 6).state)).toBe(null);
    expect(forcedMove(applyRoll(newGame("quick", 2, 0), 3).state)).toBe(0);
  });
  it("passes the turn round four players and captures several tokens at once", () => {
    let s = newGame("classic", 4, 3);
    s = applyRoll(s, 2).state; expect(s.turn).toBe(0);
    s = applyRoll(s, 2).state; expect(s.turn).toBe(1);
    // Seat 0 lands on square 4. Seat 1 is there at 43 (13+43=56), seat 2 at 30 (26+30=56).
    s = { ...newGame("classic", 4, 0), tokens: [[1, -1, -1, -1], [43, -1, -1, -1], [30, 30, -1, -1], [-1, -1, -1, -1]] };
    const m = applyMove(applyRoll(s, 3).state, 0);
    expect(m.events[0]).toMatchObject({ captured: [[1, 0], [2, 0], [2, 1]] });
    expect(m.state.turn).toBe(0);
  });
  it("plays on when someone leaves, skips them, and the last player wins", () => {
    let s = newGame("classic", 3, 1);
    s = applyOut(s, 1, "left").state; expect(s.turn).toBe(2);
    s = applyRoll(s, 1).state; expect(s.turn).toBe(0);
    s = applyRoll(s, 1).state; expect(s.turn).toBe(2);
    s = applyOut(s, 0, "resigned").state; expect(s.winner).toBe(2);
  });
  it("plays on for the places after the first player is home", () => {
    let s: GameState = { ...newGame("classic", 3, 0), tokens: [[55, HOME, HOME, HOME], [3, -1, -1, -1], [55, HOME, HOME, HOME]] };
    s = applyMove(applyRoll(s, 1).state, 0).state;
    expect(s).toMatchObject({ places: [0], winner: null, turn: 1 });
    s = applyRoll(s, 6).state; s = applyMove(s, 1).state; // a six, so seat 1 rolls again
    s = applyMove(applyRoll(s, 2).state, 0).state;
    expect(s.turn).toBe(2);
    s = applyMove(applyRoll(s, 1).state, 0).state;
    expect(s).toMatchObject({ places: [0, 2, 1], winner: 0, scores: [10 + 3, 1, 10 + 2] });
  });
  it("skips finished players, and ranks those who leave last", () => {
    let s: GameState = { ...newGame("classic", 4, 0), tokens: [[55, HOME, HOME, HOME], [3, -1, -1, -1], [9, -1, -1, -1], [30, -1, -1, -1]] };
    s = applyMove(applyRoll(s, 1).state, 0).state;
    expect(ranking(s)).toEqual([0, 3, 2, 1]);
    s = applyOut(s, 3, "left").state;
    s = applyRoll(s, 1).state; s = applyMove(s, 0).state; s = applyMove(applyRoll(s, 1).state, 0).state;
    expect(s.turn).toBe(1); // seat 3 left and seat 0 is home
    s = applyOut(s, 1, "resigned").state;
    expect(s).toMatchObject({ winner: 0, places: [0, 2] });
    expect(ranking(s)).toEqual([0, 2, 1, 3]);
    expect(() => applyOut(s, 0, "left")).toThrow();
  });
  it("counts points like offline ludo: 2 a hit, 10 a token home, and points for places", () => {
    expect(pointsFor({ t: "move", seat: 0, token: 0, from: -1, to: 0, captured: [] })).toBe(0);
    expect(pointsFor({ t: "move", seat: 0, token: 0, from: 1, to: 4, captured: [[1, 0], [2, 1]] })).toBe(4);
    expect(pointsFor({ t: "move", seat: 0, token: 0, from: 54, to: HOME, captured: [] })).toBe(10);
    const s = applyMove(applyRoll(at([1, -1, -1, -1], [30, -1, -1, -1]), 3).state, 0).state;
    expect(s.scores).toEqual([2, 0]);
  });
  it("still reads two-player matches stored before", () => {
    expect(upgradeState({ tokens: [[0], [1]] })).toMatchObject({ corners: [0, 2], out: [false, false] });
    expect(upgradeEvent({ t: "move", seat: 0, token: 0, from: 1, to: 4, captured: [2] })).toMatchObject({ captured: [[1, 2]] });
  });
  it("always finishes, stays on the board and is fair to every seat, over 2,400 games", () => {
    for (const mode of ["quick", "classic"] as Mode[]) for (const n of [2, 3, 4]) {
      let rolls = 0; const wins = Array(n).fill(0);
      for (let g = 0; g < 400; g++) {
        let s = newGame(mode, n, g % n);
        while (s.winner === null) {
          s = applyRoll(s, 1 + Math.floor(Math.random() * 6)).state;
          if (s.phase === "move") {
            const legal = legalMoves(s);
            s = applyMove(s, Math.random() < 0.5 ? suggestMove(s) : legal[Math.floor(Math.random() * legal.length)]).state;
          }
          for (const [c, row] of s.tokens.entries()) for (const p of row) if (row.filter((q) => q === p).length > 1 && trackSquare(s.corners[c], p) !== null && ![0, 8, 13, 21, 26, 34, 39, 47].includes(trackSquare(s.corners[c], p)!)) throw new Error("two of one colour on an open square");
          for (const p of s.tokens.flat()) if (p < -1 || p > HOME) throw new Error("off the board");
          if (s.rolls > 9000) throw new Error("endless game");
        }
        if (new Set(s.places).size !== n || s.places[0] !== s.winner || s.scores[s.winner] < (mode === "quick" ? 2 : 4) * 10 + n) throw new Error("bad result");
        rolls += s.rolls; wins[s.winner]++;
      }
      console.log(mode, n, "players, average rolls", Math.round(rolls / 400), "wins by seat", wins.join(" "));
      for (const w of wins) expect(Math.abs(w / 400 - 1 / n)).toBeLessThan(0.13);
    }
  });
});

describe("dice", () => {
  it("is even over 60,000 rolls and repeatable from the seed", () => {
    const seed = newSeed(), n = Array(7).fill(0);
    for (let i = 0; i < 60000; i++) n[dieFor(seed, i)]++;
    for (let d = 1; d <= 6; d++) expect(Math.abs(n[d] - 10000)).toBeLessThan(500);
    expect(dieFor(seed, 7)).toBe(dieFor(seed, 7));
    expect(hashSeed(seed)).toHaveLength(64);
  });
});
