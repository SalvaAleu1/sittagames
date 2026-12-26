/** How the controls feel to someone holding a phone: a beginner's shot, pass and tackle must usually work. */
import { expect, it } from "vitest";
import { botInput } from "@/lib/football/bot";
import { ACT, addedTime, attacks, B, countdown, dirTo, EV, minute, newMatch, P, PHASE, PL, READY, result, setFormation, step, subsLeft, substitute, T, type Config } from "@/lib/football/engine";
const cfg: Config = { half: 3600, knockout: false, forms: ["4-3-3", "4-4-2"], bench: [9, 9] };
/** A running match with everyone in place and the ball at a home player's feet. */
function scene(seed: number, x: number, y: number, set?: (s: Float64Array) => void) {
  const s = newMatch(seed, cfg); s[T.phase] = PHASE.play; const g = attacks(s, 0);
  s[T.bx] = x * g; s[T.by] = y; s[T.owner] = -1; s[T.last] = 9; s[T.taker] = 9; s[T.active] = 9; s[P(9)] = x * g; s[P(9) + 1] = y;
  for (let i = 0; i < 12; i++) { step(s, cfg, 0, 0); if (s[T.phase] !== PHASE.play) return null; s[T.bx] = x * g; s[T.by] = y; s[T.bvx] = s[T.bvy] = s[T.bz] = s[T.bvz] = 0; s[P(9)] = x * g; s[P(9) + 1] = y; s[T.owner] = 9; s[T.last] = 9; s[T.active] = 9; s[T.age] = 6; }
  set?.(s); return s;
}
function shots(x: number, y: number, hold: number) {
  let n = 0, on = 0, goals = 0;
  for (let k = 1; k <= 400; k++) { const s = scene(k * 31, x, y); if (!s) continue; n++; const g = attacks(s, 0), dir = [0, dirTo(g, 0.8), dirTo(g, -0.8)][k % 3], before = s[T.onTarget]; for (let i = 0; i < 70 && s[T.phase] === PHASE.play; i++) step(s, cfg, i < hold ? dir | B.shot : dir, 0); if (s[T.onTarget] > before) on++; if (s[T.score]) goals++; }
  return { n, on: on / n, goals: goals / n };
}
it("scores from the box, on target nearly every time, tapped or held to full", () => {
  const out: Record<string, unknown> = {};
  for (const [name, x, y] of [["six yards", 46, 2], ["penalty spot", 41, 0], ["edge of box", 35, 4], ["wide in box", 42, 13], ["25 metres", 27, 0]] as const) for (const hold of [2, 40]) out[`${name} hold ${hold}`] = shots(x, y, hold);
  console.table(out);
  const o = out as Record<string, { on: number; goals: number }>;
  for (const h of [2, 40]) { expect(o[`penalty spot hold ${h}`].on).toBeGreaterThan(0.75); expect(o[`penalty spot hold ${h}`].goals).toBeGreaterThan(0.4); expect(o[`edge of box hold ${h}`].on).toBeGreaterThan(0.6); expect(o[`25 metres hold ${h}`].goals).toBeGreaterThan(0.03); }
});
it("finds a team-mate with a tap of Pass", () => {
  let ok = 0, n = 0; const why: Record<string, number> = {};
  for (let k = 1; k <= 60; k++) {
    const s = newMatch(k * 71, cfg); let wait = 60;
    for (let i = 0; i < 4000 && s[T.phase] !== PHASE.full; i++) {
      const o = s[T.owner];
      if (s[T.phase] === PHASE.play && o > 0 && o < 11 && --wait < 0 && s[T.age] > 8) {
        const g = attacks(s, 0), d = dirTo(g, ((i % 5) - 2) * 0.5); n++; wait = 40; step(s, cfg, d, botInput(s, 1, 1)); step(s, cfg, d | B.pass, botInput(s, 1, 1)); let got = 0;
        for (let j = 0; j < 90 && !got; j++) { step(s, cfg, 0, botInput(s, 1, 1)); const w = s[T.owner]; if (w >= 0 && !(w === o && j < 3)) got = w < 11 ? 1 : -1; if (s[T.phase] !== PHASE.play) got = -1; }
        if (got > 0) ok++; else { const w = s[T.phase] !== PHASE.play ? `phase ${s[T.phase]}` : "taken"; why[w] = (why[w] ?? 0) + 1; }
      } else step(s, cfg, botInput(s, 0, 1), botInput(s, 1, 1));
    }
  }
  console.log("passes", ok / n, why); expect(ok / n).toBeGreaterThan(0.75);
});
it("wins the ball by holding Tackle, against a computer that is trying to keep it", () => {
  let won = 0, foul = 0, time = 0, n = 0;
  for (let k = 1; k <= 300; k++) { const s = scene(k * 13, 5, (k % 9) * 4 - 16); if (!s) continue; n++; for (let i = 0; i < 150; i++) { step(s, cfg, botInput(s, 0, 0), B.shot); if (s[T.owner] >= 11) { won++; time += i; break; } if (s[T.phase] !== PHASE.play) { if (s[T.event] === EV.foul) foul++; break; } } }
  console.log("tackles", { won: won / n, foul: foul / n, seconds: time / won / 30 }); expect(won / n).toBeGreaterThan(0.6); expect(foul / n).toBeLessThan(0.15); expect(time / won / 30).toBeLessThan(3);
});
it("follows the current laws on time, hands, substitutions and extra time", () => {
  // Eight seconds in the keeper's hands, with a countdown, then a corner.
  let s = scene(5, 0, 0, (s) => { s[T.owner] = 0; s[T.hands] = 1; s[T.active] = 0; s[P(0) + PL.act] = ACT.hold; s[P(0) + PL.t] = 0; })!;
  let seen = 0; for (let i = 0; i < 250 && s[T.phase] === PHASE.play; i++) { step(s, cfg, 0, 0); seen = Math.max(seen, countdown(s)); }
  expect([s[T.phase], s[T.side], seen, s[T.event]]).toEqual([PHASE.corner, 1, 5, EV.slow]);
  // A slow throw-in changes hands; a slow goal kick becomes a corner.
  for (const [ph, want, side] of [[PHASE.throwIn, PHASE.throwIn, 1], [PHASE.goalKick, PHASE.corner, 1]]) { s = scene(6, 0, 0)!; const g = attacks(s, 0); s[T.phase] = ph; s[T.timer] = 0; s[T.side] = 0; s[T.taker] = ph === PHASE.throwIn ? 3 : 0; s[T.sx] = s[T.bx] = ph === PHASE.throwIn ? 0 : -47 * g; s[T.sy] = s[T.by] = ph === PHASE.throwIn ? 34 : 6; s[T.owner] = -1; for (let i = 0; i < 245 && !(s[T.side] === 1); i++) step(s, cfg, 0, 0); expect([s[T.phase], s[T.side]]).toEqual([want, side]); }
  // Substitutions wait for a stoppage, use up one of three stoppages, and a man cannot come back.
  s = scene(7, 0, 0)!; step(s, cfg, substitute(9, 0), 0); step(s, cfg, substitute(10, 1), 0); step(s, cfg, setFormation(2), 0);
  expect(s[P(9) + PL.who]).toBe(9); expect(s[T.form]).toBe(2); expect(subsLeft(s, 0)).toEqual({ subs: 3, windows: 3 });
  s[T.phase] = PHASE.throwIn; s[T.timer] = 0; s[T.side] = 1; s[T.taker] = 14; s[T.sy] = 34; s[T.stops]++; step(s, cfg, 0, 0);
  expect([s[P(9) + PL.who], s[P(10) + PL.who], s[T.subs], s[T.windows]]).toEqual([11, 12, 2, 1]);
  step(s, cfg, substitute(8, 0), 0); step(s, cfg, 0, 0); expect(s[P(8) + PL.who]).toBe(8);
  // A level knockout goes to two halves of extra time, then penalties. No golden goal.
  const k: Config = { ...cfg, half: 600, knockout: true }; s = newMatch(3, k); const halves = new Set<number>(); let added = 0;
  for (let i = 0; i < 40000 && s[T.phase] !== PHASE.full; i++) { if (s[T.half] < 4) s[T.score] = s[T.score + 1] = 1; step(s, k, s[T.phase] === PHASE.half ? READY : s[T.half] === 4 ? botInput(s, 0, 1) : 0, s[T.phase] === PHASE.half ? READY : s[T.half] === 4 ? botInput(s, 1, 1) : 0); halves.add(s[T.half]); added = Math.max(added, addedTime(s, k)); if (s[T.half] < 4) expect(minute(s, k)).toBeLessThanOrEqual(120); }
  expect([...halves]).toEqual([0, 1, 2, 3, 4]); expect(added).toBeGreaterThan(0); expect(result(s).winner).not.toBeNull();
});
