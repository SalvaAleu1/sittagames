/** The computer's thumbs. It reads the match and presses the same buttons a person would. */
import { ACT, B, BENCH, DX, DY, FIELD, P, PHASE, PL, T, attacks, dirTo, READY, substitute } from "./engine";
export type Level = 0 | 1 | 2;
/** Repeatable chance that does not touch the match state. */
const roll = (n: number, salt: number) => { let x = (Math.imul(n + 1, 374761393) + Math.imul(salt + 7, 668265263)) | 0; x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
export function botInput(s: Float64Array, t: 0 | 1, level: Level): number {
  const tick = s[T.tick], a = s[T.active + t], p = P(a), g = attacks(s, t), o = s[T.owner], ph = s[T.phase], X = s[p], Y = s[p + 1];
  const chance = roll(Math.floor(tick / 6), t * 31 + s[T.score] * 5 + s[T.score + 1] * 11);
  const held = s[T.chargeBtn + t], c = s[T.charge + t];
  if (ph === PHASE.penalty || ph === PHASE.shootout) {
    const w = roll(Math.floor(s[T.shots] + s[T.shots + 1] + s[T.pens] * 3 + s[T.pens + 1] * 5), t + 40 + Math.floor(tick / 300)), d = w < 0.4 ? 5 : w < 0.8 ? 13 : 0;
    if (s[T.side] !== t) return d;
    return s[T.timer] > 70 && s[T.penKick] === 0 && c < 4 + w * 7 ? d | B.shot : d;
  }
  if (ph !== PHASE.play) {
    if (s[T.side] !== t || s[T.timer] < 45 + (2 - level) * 8) return 0;
    const near = Math.abs(FIELD.x * g - s[T.bx]);
    if (ph === PHASE.corner) return c < 8 ? B.lob : 0;
    if (ph === PHASE.freeKick && near < 28 && Math.abs(s[T.by]) < 18) return (c < 9 ? B.long : 0) | (chance < 0.5 ? 5 : 13);
    if (ph === PHASE.goalKick) return (tick % 3 ? 0 : chance < 0.5 ? B.lob : B.pass) | dirTo(g, chance - 0.5);
    return (tick % 3 ? 0 : B.pass) | dirTo(g * (ph === PHASE.kickoff ? -0.3 : 0.7), s[T.by] > 0 ? -0.7 : 0.7);
  }
  if (o === a) {
    const gx = FIELD.x * g - X, d = Math.sqrt(gx * gx + Y * Y);
    if (a % 11 === 0) return s[T.age] > 24 && tick % 3 === 0 ? (chance < 0.6 ? B.pass : B.lob) | dirTo(g, chance > 0.5 ? 0.7 : -0.7) : 0;
    // Finish what was started.
    if (held === B.shot || held === B.long) return c < 3 + roll(tick >> 4, 3) * 7 ? held | (roll(tick >> 4, 4) < 0.5 ? 5 : 13) : roll(tick >> 4, 4) < 0.5 ? 5 : 13;
    let ax = 0, ay = 0, close = 99;
    for (let i = (1 - t) * 11; i < (1 - t) * 11 + 11; i++) { const q = P(i), x = s[q] - X, y = s[q + 1] - Y, l = Math.sqrt(x * x + y * y); if (s[q + PL.off] || l > 6) continue; if (l < close) close = l; if (x * g > -1) { ax -= (x / l) * (6 - l) * 0.35; ay -= (y / l) * (6 - l) * 0.45; } }
    if ((d < 14 && chance < 0.25 + level * 0.25) || (d < 19 + level * 2 && Math.abs(Y) < 14 && chance < 0.05 + level * 0.06)) return B.shot | (chance < 0.5 ? 5 : 13);
    if (d < 29 && Math.abs(Y) < 12 && chance < 0.05 + level * 0.03 && close > 2) return B.long;
    if (Math.abs(Y) > 17 && Math.abs(gx) < 14 && chance < 0.5) return (c < 5 ? B.lob : 0) | (Y > 0 ? 13 : 5);
    if (held) return (c < 4 + chance * 5 ? held : 0) | dirTo(DX[s[T.prev + t] & 31], DY[s[T.prev + t] & 31]);
    if ((close < 2.6 + level * 0.5 && chance < 0.5 + level * 0.12) || chance < 0.09 + level * 0.03) {
      // Look for the most useful free team-mate.
      let best = -1, v = -99;
      for (let i = t * 11 + 1; i < t * 11 + 11; i++) {
        const q = P(i); if (i === a || s[q + PL.off]) continue;
        const x = s[q] - X, y = s[q + 1] - Y, l = Math.sqrt(x * x + y * y); if (l < 5 || l > 34) continue;
        let free = 9; for (let k = (1 - t) * 11; k < (1 - t) * 11 + 11; k++) { const r = P(k), m = Math.sqrt((s[r] - s[q]) ** 2 + (s[r + 1] - s[q + 1]) ** 2); if (m < free) free = m; }
        const w = x * g * 0.45 + free * 1.7 - l * 0.12 + roll(tick >> 3, i) * 4; if (w > v) { v = w; best = i; }
      }
      if (best >= 0) { const q = P(best), through = level > 0 && (s[q] - X) * g > 6 && chance < 0.2; return tick % 2 ? 0 : dirTo(s[q] - X, s[q + 1] - Y) | (through ? B.through : B.pass); }
    }
    const wide = Math.abs(gx) < 22 ? -Y * 0.05 : 0, dir = dirTo(g + ax, ay + wide + (roll(tick >> 5, a) - 0.5) * 0.5);
    return dir | (close > 3.5 && level > 0 ? B.sprint : 0);
  }
  if (o < 0) {
    const mine = s[T.last] >= 0 && (s[T.last] < 11 ? 0 : 1) === t;
    if (mine && s[T.target] >= 0) return 0; // the receiver runs on by himself
    const x = s[T.bx] + s[T.bvx] * 0.4 - X, y = s[T.by] + s[T.bvy] * 0.4 - Y; return dirTo(x, y) | (level > 0 ? B.sprint : 0);
  }
  if ((o < 11 ? 0 : 1) === t) return 0;
  // Defending: get goal side, then challenge.
  const q = P(o), dx = -FIELD.x * g - s[q], dy = -s[q + 1], l = Math.sqrt(dx * dx + dy * dy) + 0.01, x = s[q] + s[q + PL.vx] * 0.3 + (dx / l) * 1.1 - X, y = s[q + 1] + s[q + PL.vy] * 0.3 + (dy / l) * 1.1 - Y, dist = Math.sqrt((s[T.bx] - X) ** 2 + (s[T.by] - Y) ** 2);
  if (dist > 14 && tick % 24 === t * 7) return B.pass;
  const free = s[p + PL.cd] === 0 && s[p + PL.act] === ACT.run;
  // Easier levels wait off the ball for longer before they go in.
  if (dist < 7 && chance < 0.16 + level * 0.24) return dirTo(x, y) | B.shot;
  if (free && dist < 2.8 && dist > 1.8 && chance > 0.985 - level * 0.01) return B.lob;
  return dirTo(x, y) | (dist > 4.5 && level > 0 ? B.sprint : 0) | (level === 2 && dist < 9 ? B.through : 0);
}
/** The computer's bench: fresh legs for tired players in the second half. Returns an instruction, or 0. */
export function botSub(s: Float64Array, t: 0 | 1, squad: { pos: string }[], half: number): number {
  if (s[T.phase] === PHASE.half && !s[T.ready + t] && s[T.timer] > 5 && s[T.timer] % 9 === 0) return READY;
  if (s[T.half] !== 1 || s[T.clock] < half * 0.35 || s[T.tick] % 211 !== t * 50 || s[T.queued + t] || s[T.subs + t] >= 3 || s[T.clock] < half * (0.35 + 0.2 * s[T.subs + t])) return 0;
  let out = -1, low = 0.85; for (let k = 1; k < 11; k++) { const p = P(t * 11 + k); if (!s[p + PL.off] && s[p + PL.who] < 11 && s[p + PL.fit] < low) { low = s[p + PL.fit]; out = k; } }
  if (out < 0) return 0;
  const pos = squad[s[P(t * 11 + out) + PL.who]]?.pos;
  for (let b = 0; b + 11 < squad.length && b < BENCH; b++) if (squad[b + 11].pos === pos && !(s[T.benchUsed + t] & (1 << b))) return substitute(out, b);
  return 0;
}
