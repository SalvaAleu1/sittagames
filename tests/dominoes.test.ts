import { expect, it } from "vitest";
import { applyDomino, dominoOut, endsFor, newDominoes, pips, playable, suggestDomino, TILES, type DominoState } from "@/lib/dominoes";
const shuffle = () => { const d = Array.from({ length: 28 }, (_, i) => i); for (let i = 27; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; };
it("has 28 tiles and opens with the highest double", () => {
  expect(TILES.length).toBe(28); expect(TILES[27]).toEqual([6, 6]);
  const s = newDominoes("classic", 4, () => Array.from({ length: 28 }, (_, i) => i));
  expect(s).toMatchObject({ turn: 3, must: 27, stock: [] });
  expect(playable(s)).toEqual([27]);
});
it("matches ends, offers both ends when both fit, and draws only when stuck", () => {
  const base = newDominoes("quick", 2, shuffle), id = (a: number, b: number) => TILES.findIndex((t) => t[0] === a && t[1] === b);
  const s: DominoState = { ...base, must: null, turn: 0, line: [{ t: id(5, 2), a: 5, b: 2 }], hands: [[id(5, 2) + 0, id(6, 5), id(2, 0), id(4, 3)].slice(1), [id(1, 1)]], stock: [id(6, 6), id(5, 5), id(0, 0)] };
  expect(endsFor(s, id(6, 5))).toEqual(["l"]); expect(endsFor(s, id(2, 0))).toEqual(["r"]); expect(endsFor(s, id(4, 3))).toEqual([]);
  expect(endsFor({ ...s, line: [{ t: 0, a: 5, b: 2 }] }, id(5, 2))).toEqual(["l", "r"]);
  expect(() => applyDomino(s, { type: "draw" }, shuffle)).toThrow();
  const p = applyDomino(s, { type: "play", tile: id(6, 5) }, shuffle).state;
  expect(p.line[0]).toMatchObject({ a: 6, b: 5 }); expect(p.turn).toBe(1);
  const d = applyDomino(p, { type: "draw" }, shuffle); // 6-6 fits the left end
  expect(d.events).toEqual([{ t: "draw", seat: 1, n: 1 }]); expect(d.state.turn).toBe(1);
});
it("scores the tiles left in other hands", () => {
  const base = newDominoes("classic", 3, shuffle);
  const s: DominoState = { ...base, must: null, turn: 1, line: [{ t: 27, a: 6, b: 6 }], hands: [[27 - 1], [21 + 3], [0, 1]], stock: [] };
  const want = pips(26) + pips(0) + pips(1), r = applyDomino(s, { type: "play", tile: 24 }, shuffle);
  expect(r.state.scores).toEqual([0, want, 0]); expect(r.state).toMatchObject({ hand: 2, turn: 1 });
});
it("finishes 1,500 games with every tile accounted for", () => {
  for (const n of [2, 3, 4]) for (let g = 0; g < 500; g++) {
    let s = newDominoes("classic", n, shuffle), moves = 0;
    while (s.winner === null) {
      if (g % 9 === 0 && moves === 20 && n > 2) s = dominoOut(s, s.turn, "left").state;
      else s = applyDomino(s, suggestDomino(s), shuffle).state;
      const all = [...s.hands.flat(), ...s.stock, ...s.line.map((l) => l.t)];
      if (new Set(all).size !== all.length || (!s.left.length && s.winner === null && all.length !== 28)) throw new Error("tiles lost");
      for (let i = 1; i < s.line.length; i++) if (s.line[i].a !== s.line[i - 1].b) throw new Error("ends do not match");
      if (++moves > 3000) throw new Error("endless");
    }
    if (s.scores[s.winner] < 100 && s.left.length < n - 1) throw new Error("ended early");
  }
});
