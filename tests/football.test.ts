import { expect, it } from "vitest";
import { botInput } from "@/lib/football/bot";
import { digest, FORMATIONS, newMatch, PHASE, result, SIZE, step, T, type Config } from "@/lib/football/engine";
import { COMPETITIONS, kits, TEAMS } from "@/lib/football/teams";
export function play(seed: number, cfg: Config, a: 0 | 1 | 2, b: 0 | 1 | 2) {
  const s = newMatch(seed, cfg); let n = 0;
  const ph: Record<number, number> = {};
  while (s[T.phase] !== PHASE.full) { step(s, cfg, botInput(s, 0, a), botInput(s, 1, b)); ph[s[T.phase]] = (ph[s[T.phase]] ?? 0) + 1; if (++n > 60000) throw new Error("endless " + s[T.phase]); for (let i = 0; i < SIZE; i++) if (!Number.isFinite(s[i])) throw new Error(`bad number at slot ${i}, tick ${n}, phase ${s[T.phase]}`); }
  return { s, n, ph };
}
it("plays whole matches that look like football", () => {
  const cfg: Config = { half: 30 * 120, knockout: false, forms: ["4-3-3", "4-4-2"] };
  let g = 0, sh = 0, on = 0, co = 0, fo = 0, n = 0, draws = 0; const N = 60, scores: string[] = [], ph: Record<string, number> = {}; const t0 = performance.now();
  for (let i = 0; i < N; i++) { const r = play(i * 7919 + 3, cfg, 1, 1); n += r.n; for (const k in r.ph) ph[k] = (ph[k] ?? 0) + r.ph[k]; const s = r.s; g += s[T.score] + s[T.score + 1]; sh += s[T.shots] + s[T.shots + 1]; on += s[T.onTarget] + s[T.onTarget + 1]; co += s[T.corners] + s[T.corners + 1]; fo += s[T.fouls] + s[T.fouls + 1]; if (s[T.score] === s[T.score + 1]) draws++; scores.push(`${s[T.score]}-${s[T.score + 1]}`); }
  console.log({ goals: g / N, shots: sh / N, on: on / N, corners: co / N, fouls: fo / N, draws, us: ((performance.now() - t0) * 1000) / n, ph: Object.fromEntries(Object.entries(ph).map(([k, v]) => [k, +(v / n).toFixed(3)])) }, scores.join(" "));
  expect(g / N).toBeGreaterThan(1.2); expect(g / N).toBeLessThan(6); expect(on / sh).toBeGreaterThan(0.5);
});
it("always settles a knockout", () => {
  for (let i = 0; i < 60; i++) { const r = result(play(i + 500, { half: 30 * 45, knockout: true, forms: ["4-3-3", "3-5-2"] }, 1, 1).s); expect(r.winner).not.toBeNull(); if (r.pens) expect(r.pens[0]).not.toBe(r.pens[1]); }
});
it("gives the same match from the same inputs, also when rewound", () => {
  const cfg: Config = { half: 1800, knockout: false, forms: ["4-3-3", "5-3-2"] };
  const s = newMatch(99, cfg), log: [number, number][] = [];
  for (let i = 0; i < 1500; i++) { const a = botInput(s, 0, 2), b = botInput(s, 1, 0); log.push([a, b]); step(s, cfg, a, b); }
  const r = newMatch(99, cfg); let saved = r.slice();
  log.forEach(([a, b], i) => { if (i % 50 === 0) { saved = r.slice(); for (let k = 0; k < 9; k++) step(r, cfg, 5, 9); r.set(saved); } step(r, cfg, a, b); });
  expect(digest(r)).toBe(digest(s));
});
it("has valid teams and kits that can be told apart", () => {
  expect(new Set(TEAMS.map((t) => t.id)).size).toBe(TEAMS.length);
  expect(COMPETITIONS.map((c) => c.teams.length)).toEqual([36, 20, 20, 18, 20, 48]);
  for (const f of Object.values(FORMATIONS)) expect(f.length).toBe(11);
  for (const c of COMPETITIONS) for (const a of c.teams) for (const b of c.teams) if (a !== b) { const [x, y] = kits(a, b); expect(x.shirt).not.toBe(y.shirt); }
});
