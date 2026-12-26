/**
 * Football, as a fixed-step simulation.
 *
 * Two phones and the server must reach exactly the same result from the same inputs, so:
 * state is one Float64Array, only + - * / and Math.sqrt are used on it, and chance comes from a generator kept in the state.
 * Units are metres and seconds. The pitch is 105 x 68 with the centre at 0,0.
 */
export const RATE = 30;
const DT = 1 / RATE, GX = 52.5, GY = 34, POST = 3.66, BAR = 2.44, G = 11;
export const FIELD = { x: GX, y: GY, post: POST, bar: BAR };
/** What each input bit means. Bits 0-4 are the direction: 0 for none, 1 to 16 clockwise from right. */
export const B = { pass: 32, through: 64, lob: 128, shot: 256, long: 512, sprint: 1024 } as const;
const BUTTONS = [B.pass, B.through, B.lob, B.shot, B.long];
const c1 = 0.9238795325112867, c2 = 0.7071067811865476, c3 = 0.3826834323650898;
export const DX = [0, 1, c1, c2, c3, 0, -c3, -c2, -c1, -1, -c1, -c2, -c3, 0, c3, c2, c1];
export const DY = [0, 0, c3, c2, c1, 1, c1, c2, c3, 0, -c3, -c2, -c1, -1, -c1, -c2, -c3];
export function dirTo(x: number, y: number): number {
  let best = 0, v = 1e-9;
  for (let i = 1; i <= 16; i++) { const d = x * DX[i] + y * DY[i]; if (d > v) { v = d; best = i; } }
  return best;
}
/** Slots in the state. */
export const T = { tick: 0, phase: 1, timer: 2, half: 3, clock: 4, rng: 5, score: 6, bx: 8, by: 9, bz: 10, bvx: 11, bvy: 12, bvz: 13, owner: 14, last: 15, side: 16, sx: 17, sy: 18, taker: 19, curl: 20, target: 21, age: 22, shotBy: 23, active: 24, charge: 26, chargeBtn: 28, prev: 30, buf: 32, bufPow: 34, bufAge: 36, shots: 38, onTarget: 40, poss: 42, fouls: 44, corners: 46, pens: 48, pensIn: 50, penKick: 52, first: 53, event: 54, eventBy: 55, eventTick: 56, kicker: 57, kickCd: 58, free: 59, goals: 60,
  subs: 61, windows: 63, windowAt: 65, stops: 67, queued: 68, form: 70, added: 72, hands: 73, passed: 74, forfeit: 75, ready: 76, benchUsed: 78, queue: 80, shooter: 90, shotAt: 91 } as const;
/** Substitutes a team may use, and the number of stoppages to use them in. Extra time gives one more of each. */
export const SUBS = 5, WINDOWS = 3, BENCH = 12;
/** Inputs from here up are instructions from the bench, not buttons. */
export const COMMAND = 2048;
export const substitute = (out: number, bench: number) => COMMAND + out * 32 + bench;
export const setFormation = (n: number) => 2432 + n;
export const READY = 2440, MAX_INPUT = 2441;
const GOALS = 92, MAXG = 24, P0 = GOALS + MAXG * 3, W = 17;
export const PL = { x: 0, y: 1, vx: 2, vy: 3, fx: 4, fy: 5, act: 6, t: 7, stam: 8, cd: 9, yellow: 10, off: 11, ax: 12, ay: 13, ofs: 14, fit: 15, who: 16 } as const;
export const SIZE = P0 + 22 * W;
export const P = (i: number) => P0 + i * W;
export const PHASE = { play: 0, kickoff: 1, throwIn: 2, corner: 3, goalKick: 4, freeKick: 5, penalty: 6, goal: 7, half: 8, shootout: 9, full: 10 } as const;
export const ACT = { run: 0, kick: 1, tackle: 2, slide: 3, down: 4, dive: 5, hold: 6, joy: 7, head: 8 } as const;
export const EV = { kick: 1, shot: 2, goal: 3, save: 4, foul: 5, yellow: 6, red: 7, offside: 8, corner: 9, throwIn: 10, goalKick: 11, half: 12, full: 13, post: 14, penalty: 15, tackle: 16, whistle: 17, sub: 18, slow: 19, advantage: 20 } as const;
/** Places by formation, in own terms: x from -1 (own goal) to 1, y from -1 to 1. The first is the keeper. */
export const FORMATIONS: Record<string, [number, number][]> = {
  "4-3-3": [[-1, 0], [-0.62, -0.78], [-0.72, -0.27], [-0.72, 0.27], [-0.62, 0.78], [-0.3, 0], [-0.1, -0.42], [-0.1, 0.42], [0.42, -0.72], [0.55, 0], [0.42, 0.72]],
  "4-4-2": [[-1, 0], [-0.62, -0.78], [-0.72, -0.27], [-0.72, 0.27], [-0.62, 0.78], [-0.15, -0.25], [-0.15, 0.25], [0.02, -0.78], [0.02, 0.78], [0.5, -0.2], [0.5, 0.2]],
  "3-5-2": [[-1, 0], [-0.7, -0.45], [-0.74, 0], [-0.7, 0.45], [-0.3, -0.25], [-0.3, 0.25], [0.05, 0], [-0.05, -0.85], [-0.05, 0.85], [0.5, -0.2], [0.5, 0.2]],
  "5-3-2": [[-1, 0], [-0.55, -0.85], [-0.72, -0.4], [-0.76, 0], [-0.72, 0.4], [-0.55, 0.85], [-0.2, 0], [-0.08, -0.4], [-0.08, 0.4], [0.45, -0.2], [0.45, 0.2]],
};
export const FORM_NAMES = Object.keys(FORMATIONS);
export interface Config { half: number; knockout: boolean; forms: [string, string]; /** Substitutes available to each team. */ bench?: [number, number] }

let S: Float64Array = new Float64Array(SIZE), C: Config, IN = [0, 0];
const rnd = () => { let x = S[T.rng] | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; S[T.rng] = x; return (x >>> 0) / 4294967296; };
const len = (x: number, y: number) => Math.sqrt(x * x + y * y);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const teamOf = (i: number) => (i < 11 ? 0 : 1);
/** Which way a team attacks: 1 is right. Teams change ends at half time. */
export const attacks = (s: Float64Array, t: number) => ((t === 0) === (s[T.half] % 2 === 0 || s[T.half] === 4) ? 1 : -1);
const att = (t: number) => attacks(S, t);
const event = (e: number, by: number) => { S[T.event] = e; S[T.eventBy] = by; S[T.eventTick] = S[T.tick]; };
const act = (p: number, a: number, t: number) => { S[p + PL.act] = a; S[p + PL.t] = t; };
const on = (i: number) => S[P(i) + PL.off] === 0;
const busy = (p: number) => { const a = S[p + PL.act]; return a === ACT.tackle || a === ACT.slide || a === ACT.down || a === ACT.dive || a === ACT.joy; };
const distTo = (p: number, x: number, y: number) => len(S[p] - x, S[p + 1] - y);

export function newMatch(seed: number, cfg: Config): Float64Array {
  S = new Float64Array(SIZE); C = cfg;
  S[T.rng] = (seed | 0) || 1;
  for (let i = 0; i < 8; i++) rnd();
  S[T.first] = rnd() < 0.5 ? 0 : 1;
  for (let i = 0; i < 22; i++) { S[P(i) + PL.stam] = S[P(i) + PL.fit] = 1; S[P(i) + PL.who] = i % 11; S[P(i) + PL.fx] = att(teamOf(i)); }
  for (let t = 0; t < 2; t++) S[T.form + t] = Math.max(0, FORM_NAMES.indexOf(cfg.forms[t]));
  kickoff(S[T.first]);
  for (let i = 0; i < 22; i++) { const [x, y] = spot(i); S[P(i)] = x; S[P(i) + 1] = y; }
  return S;
}
function kickoff(side: number) { restart(PHASE.kickoff, side, 0, 0); S[T.active] = S[T.active + 1] = 0; for (let t = 0; t < 2; t++) S[T.active + t] = t * 11 + 9; }
function restart(phase: number, side: number, x: number, y: number) {
  S[T.phase] = phase; S[T.timer] = 0; S[T.side] = side; S[T.sx] = x; S[T.sy] = y; S[T.owner] = -1; S[T.target] = -1; S[T.free] = 0; S[T.shotBy] = -1;
  S[T.penKick] = 0; S[T.hands] = 0; S[T.passed] = 0; S[T.stops]++;
  let best = -1, d = 1e9;
  if (phase === PHASE.goalKick) best = side * 11;
  else for (let i = side * 11 + (phase === PHASE.kickoff ? 9 : phase === PHASE.throwIn ? 1 : 4); i < side * 11 + 11; i++) if (on(i)) { const v = phase === PHASE.kickoff || phase === PHASE.penalty ? i : distTo(P(i), x, y); if (v < d || (phase === PHASE.penalty && v > S[T.taker])) { d = v; best = i; } }
  if (best < 0) for (let i = side * 11; i < side * 11 + 11; i++) if (on(i)) best = i;
  if (phase === PHASE.penalty) for (let i = side * 11 + 10; i > side * 11; i--) if (on(i)) { best = i; break; }
  S[T.taker] = best; S[T.active + side] = best;
  for (let t = 0; t < 2; t++) { S[T.charge + t] = 0; S[T.chargeBtn + t] = 0; S[T.buf + t] = 0; }
  for (let i = 0; i < 22; i++) { const a = S[P(i) + PL.act]; if (a !== ACT.down) act(P(i), ACT.run, 0); S[P(i) + PL.ofs] = 0; }
}
function setBall(x: number, y: number) { S[T.bx] = x; S[T.by] = y; S[T.bz] = 0; S[T.bvx] = S[T.bvy] = S[T.bvz] = 0; S[T.curl] = 0; }

/** The x beyond which an attacker of team t is offside, in that team's attacking direction. */
function offsideLine(t: number) {
  const s = att(t), o = (1 - t) * 11;
  let a = -99, b = -99;
  for (let i = o; i < o + 11; i++) if (on(i)) { const v = S[P(i)] * s; if (v > a) { b = a; a = v; } else if (v > b) b = v; }
  return Math.max(b, S[T.bx] * s, 0);
}
/** Where a player should be right now if nobody is steering them. */
function spot(i: number): [number, number] {
  const t = teamOf(i), k = i - t * 11, s = att(t), f = FORMATIONS[FORM_NAMES[S[T.form + t]]][k], ph = S[T.phase], mine = S[T.side] === t;
  const bx = S[T.bx] * s, by = S[T.by];
  if (k === 0) {
    if (ph === PHASE.penalty || ph === PHASE.shootout) return [mine && ph === PHASE.shootout ? S[T.sx] * 0.5 : -s * GX * 0.995, mine && ph === PHASE.shootout ? 18 : 0];
    const gx = -GX, dx = bx - gx, d = len(dx, by) + 0.01, carrier = S[T.owner], danger = carrier >= 0 && teamOf(carrier) !== t && d < 17;
    const out = danger ? d * 0.42 : 1 + Math.min(d * 0.13, 9);
    return [(gx + (dx / d) * out) * s, clamp((by / d) * out, -5, 5)];
  }
  if (ph === PHASE.kickoff) {
    if (i === S[T.taker]) return [-0.6 * s, 0];
    if (mine && k === (S[T.taker] - t * 11 === 9 ? 10 : 9)) return [-1 * s, 6 * (k === 9 ? -1 : 1)];
    const x = Math.min(f[0] * 44, -1.5), far = !mine && len(x, f[1] * 29) < 9.6 ? -9.8 : x;
    return [far * s, f[1] * 29];
  }
  if (ph === PHASE.shootout) return [S[T.sx] * 0.2 * (0.6 + (k % 3) * 0.12), (t ? -1 : 1) * (3 + k * 1.3)];
  if (ph === PHASE.penalty) return [(mine ? 1 : -1) * s * (GX - 18 - (k % 4) * 1.6) * (1), (k - 5.5) * 4.2 * (mine ? 1 : 0.86)];
  if (ph === PHASE.corner) {
    if (mine) { if (k < 5) return [(k < 3 ? -4 : 14) * s, f[1] * 20]; return [(GX - 5 - ((k * 7) % 4) * 2.4) * s, -5 + ((k * 5) % 7) * 1.9]; }
    if (k >= 9) return [-14 * s, (k - 9.5) * 16];
    return [(-GX + 2.2 + ((k * 7) % 4) * 2.3) * s, -5 + ((k * 5) % 9) * 1.35];
  }
  if (ph === PHASE.freeKick && !mine) {
    const dx = -GX - bx, d = len(dx, by);
    if (d < 32 && k >= 5 && k <= 7) { const nx = dx / d, ny = -by / d, q = (k - 6) * 0.75; return [(bx + nx * 9.2 - ny * q) * s, by + ny * 9.2 + nx * q]; }
  }
  const have = S[T.owner] >= 0 ? teamOf(S[T.owner]) === t : ph !== PHASE.play ? mine : S[T.last] >= 0 && teamOf(S[T.last]) === t;
  let x = f[0] * 33 + bx * 0.6 + (have ? 9 : -7), y = f[1] * (have ? 29 : 22) + by * (have ? 0.12 : 0.36);
  if (have && k >= 6) { const w = (S[T.tick] + i * 53) % 180; x += (w < 90 ? w : 180 - w) * 0.09 - 3; y += (((S[T.tick] + i * 97) % 240) < 120 ? 1 : -1) * 2.5; }
  if (!have && k < 5) x = Math.min(x, bx - 3);
  x = clamp(x, -46, 45); y = clamp(y, -31, 31);
  if (have) { const line = offsideLine(t) - 0.8; if (x > line) x = line; }
  else if (bx < 18 && k < 9) {
    // Mark the nearest opponent in the area, staying on the goal side.
    let b = -1, bd = 9;
    for (let o = (1 - t) * 11 + 1; o < (1 - t) * 11 + 11; o++) if (on(o) && o !== S[T.owner]) { const d = len(S[P(o)] * s - x, S[P(o) + 1] - y); if (d < bd) { bd = d; b = o; } }
    if (b >= 0) { const ox = S[P(b)] * s, oy = S[P(b) + 1], dx = -GX - ox, dy = -oy, d = len(dx, dy) + 0.01, w = bx < -10 ? 0.8 : 0.5; x += (ox + (dx / d) * 1.7 - x) * w; y += (oy + (dy / d) * 1.7 - y) * w; }
  }
  if (ph !== PHASE.play && !mine) { const dx = x - bx, dy = y - by, d = len(dx, dy) + 0.01; if (d < 9.2) { x = bx + (dx / d) * 9.2 - 1; y = by + (dy / d) * 9.2; } }
  return [x * s, y];
}
function steer(i: number, wx: number, wy: number, speed: number) {
  const p = P(i), k = 0.3;
  S[p + PL.vx] += (wx * speed - S[p + PL.vx]) * k; S[p + PL.vy] += (wy * speed - S[p + PL.vy]) * k;
  const v = len(S[p + PL.vx], S[p + PL.vy]);
  if (v > 0.6) turn(p, S[p + PL.vx] / v, S[p + PL.vy] / v, 0.35);
}
function turn(p: number, x: number, y: number, k: number) {
  let fx = S[p + PL.fx] + (x - S[p + PL.fx]) * k, fy = S[p + PL.fy] + (y - S[p + PL.fy]) * k;
  const l = len(fx, fy);
  if (l < 0.05) { fx = -y; fy = x; } else { fx /= l; fy /= l; }
  S[p + PL.fx] = fx; S[p + PL.fy] = fy;
}
function goTo(i: number, x: number, y: number, speed: number) {
  const p = P(i), dx = x - S[p], dy = y - S[p + 1], d = len(dx, dy);
  if (d < 0.25) { steer(i, 0, 0, 0); return; }
  steer(i, dx / d, dy / d, Math.min(speed, d * 3.4 + 0.4));
}
/** Runs to where a rolling ball can first be reached. */
function chase(i: number, speed: number) {
  const p = P(i); let t = 0;
  for (let k = 0; k < 3; k++) t = distTo(p, S[T.bx] + S[T.bvx] * t * 0.75, S[T.by] + S[T.bvy] * t * 0.75) / (speed + 2.5);
  t = Math.min(t, 1.6);
  const x = clamp(S[T.bx] + S[T.bvx] * t * 0.75, -GX, GX), y = clamp(S[T.by] + S[T.bvy] * t * 0.75, -GY, GY), dx = x - S[p], dy = y - S[p + 1], d = len(dx, dy);
  if (d < 0.05) steer(i, 0, 0, 0); else steer(i, dx / d, dy / d, speed);
}

function kick(i: number, vx: number, vy: number, vz: number, curl: number, e: number) {
  const p = P(i), t = teamOf(i), s = att(t), l = len(vx, vy) + 0.001;
  S[T.owner] = -1; S[T.last] = i; S[T.kicker] = i; S[T.kickCd] = 9; S[T.age] = 0; S[T.target] = -1; S[T.shotBy] = e === EV.shot ? i : -1; S[T.hands] = 0; S[T.passed] = e === EV.kick ? 1 : 0;
  S[T.bvx] = vx; S[T.bvy] = vy; S[T.bvz] = vz; S[T.curl] = curl;
  S[p + PL.fx] = vx / l; S[p + PL.fy] = vy / l;
  if (e === EV.shot) { S[T.shooter] = i; S[T.shotAt] = S[T.tick]; }
  act(p, ACT.kick, 9); event(e, i);
  const line = offsideLine(t) + 0.3;
  for (let j = 0; j < 22; j++) S[P(j) + PL.ofs] = S[T.free] === 0 && teamOf(j) === t && j !== i && on(j) && S[P(j)] * s > line ? 1 : 0;
  S[T.free] = 0;
}
function pass(i: number, dx: number, dy: number, power: number, how: number) {
  const p = P(i), t = teamOf(i), s = att(t), x = S[p], y = S[p + 1], line = offsideLine(t) + 0.2, free = S[T.free] === 1;
  const want = how === B.lob ? 18 + power * 34 : how === B.through ? 19 : 15, max = how === B.lob ? 62 : 46;
  let best = -1, cost = 1e9;
  for (let j = t * 11; j < t * 11 + 11; j++) {
    if (j === i || !on(j)) continue;
    const q = P(j), rx = S[q] - x, ry = S[q + 1] - y, d = len(rx, ry);
    if (d < 2.5 || d > max) continue;
    const cos = (rx * dx + ry * dy) / d;
    if (cos < (how === B.lob ? 0.3 : -0.5)) continue;
    let c = (1 - cos) * 70 + Math.abs(d - want) * (how === B.lob ? 0.55 : d > 26 ? 0.9 : 0.3) - (S[q] - x) * s * 0.08;
    if (!free && S[q] * s > line) c += 50;
    if (j === t * 11) c += 25;
    if (how !== B.lob) for (let o = (1 - t) * 11; o < (1 - t) * 11 + 11; o++) if (on(o)) { const ox = S[P(o)] - x, oy = S[P(o) + 1] - y, a = (ox * rx + oy * ry) / d; if (a > 1 && a < d && Math.abs(ox * ry - oy * rx) / d < 1.6) c += 16; }
    if (c < cost) { cost = c; best = j; }
  }
  let tx = x + dx * want, ty = y + dy * want;
  if (best >= 0) {
    const q = P(best), d = distTo(q, x, y), time = how === B.lob ? 0.85 + d * 0.022 : d / 22;
    tx = S[q] + S[q + PL.vx] * time * 0.75; ty = S[q + 1] + S[q + PL.vy] * time * 0.75;
    if (how === B.through) { const lead = 9; let lx = dx + s, ly = dy; const l = len(lx, ly); if (l < 0.2) { lx = dx; ly = dy; } else { lx /= l; ly /= l; } tx += lx * lead; ty += ly * lead; }
    tx = clamp(tx, -GX + 1, GX - 1); ty = clamp(ty, -GY + 1, GY - 1);
  }
  let rx = tx - S[T.bx], ry = ty - S[T.by];
  const d = len(rx, ry) + 0.01, err = (rnd() - 0.5) * (how === B.lob ? 0.06 : 0.025), ux = rx / d - (ry / d) * err, uy = ry / d + (rx / d) * err;
  rx = ux; ry = uy;
  if (how === B.lob) { const time = 0.9 + d * 0.022, v = (d / time) * 1.07; kick(i, rx * v, ry * v, (G * time) / 2, 0, EV.kick); }
  else { const v = Math.min(d * 0.5 + (how === B.through ? 12 : 14), 36); kick(i, rx * v, ry * v, 0, 0, EV.kick); }
  if (best >= 0) { S[T.target] = best; if (best !== t * 11) S[T.active + t] = best; }
  const o = 1 - t; follow(o);
}
/** Gives a team's player the man nearest the ball, unless the one they have is close enough. */
function follow(t: number, slack = 4) {
  const x = S[T.bx] + S[T.bvx] * 0.5, y = S[T.by] + S[T.bvy] * 0.5; let best = -1, d = 1e9;
  for (let i = t * 11 + 1; i < t * 11 + 11; i++) if (on(i)) { const v = distTo(P(i), x, y) + (S[P(i) + PL.act] === ACT.down ? 8 : 0); if (v < d) { d = v; best = i; } }
  const a = S[T.active + t];
  if (best >= 0 && (a % 11 === 0 || !on(a) || distTo(P(a), x, y) > d + slack)) S[T.active + t] = best;
}
function shoot(i: number, dx: number, dy: number, power: number, long: boolean, head: boolean) {
  const p = P(i), t = teamOf(i), s = att(t), gx = GX * s, x = S[T.bx], y = S[T.by], d = len(gx - x, y), keeper = P((1 - t) * 11);
  let ty = Math.abs(dy) > 0.2 ? dy * 3.2 : S[keeper + 1] > 0.1 ? -2.5 : S[keeper + 1] < -0.1 ? 2.5 : (y > 0 ? -2.5 : 2.5);
  let press = 0;
  for (let o = (1 - t) * 11 + 1; o < (1 - t) * 11 + 11; o++) if (on(o) && distTo(P(o), S[p], S[p + 1]) < 1.5) press = 1;
  const angle = Math.abs(gx - x) / (d + 0.01), far = Math.max(0, d - 17);
  // From inside the box a shot nearly always tests the keeper. Distance, a tight angle and a defender make it harder.
  const err = 0.4 + far * (long ? 0.06 : 0.1) + press * 0.45 + (1 - angle) * 0.7 + (head ? 0.5 : 0);
  ty = clamp(ty, -3.2, 3.2) + (rnd() + rnd() - 1) * err;
  const tz = Math.max(0.15, (long ? 0.5 : 0.3) + power * 1.25 + (rnd() + rnd() - 1) * err * 0.5);
  const v = head ? 19 + power * 5 : long ? 32 + power * 7 : 27 + power * 9, rx = gx - x, ry = ty - y, l = len(rx, ry), time = l / v, curl = long ? (dy !== 0 ? dy : rnd() - 0.5) * 3.2 : 0;
  // Aim off by the bend, so a curled ball still ends where it was meant to.
  const by = ry - curl * time * time * 0.5, l2 = len(rx, by);
  kick(i, (rx / l2) * v * 1.03, (by / l2) * v * 1.03, (tz - S[T.bz] + 0.5 * G * time * time) / time, curl, EV.shot);
  if (head) act(p, ACT.head, 10);
  S[T.shots + t]++; follow(1 - t);
}
function take(i: number) {
  const t = teamOf(i), p = P(i), back = S[T.passed] === 1 && S[T.kicker] !== i && S[T.last] === S[T.kicker] && S[T.kicker] >= 0 && teamOf(S[T.kicker]) === t;
  if (S[p + PL.ofs] === 1 && S[T.last] >= 0 && teamOf(S[T.last]) === t && S[T.last] !== i) { event(EV.offside, i); setBall(clamp(S[p], -48, 48), S[p + 1]); restart(PHASE.freeKick, 1 - t, S[T.bx], S[T.by]); return; }
  if (S[T.owner] !== i) { S[T.age] = 0; follow(1 - t); }
  S[T.owner] = i; S[T.last] = i; S[T.target] = -1; S[T.shotBy] = -1; S[T.active + t] = i; S[T.curl] = 0; S[T.passed] = 0;
  for (let j = 0; j < 22; j++) S[P(j) + PL.ofs] = 0;
  S[T.hands] = 0;
  // A keeper may not use his hands on a team-mate's pass.
  if (i % 11 === 0 && back) { act(p, ACT.run, 0); S[p + PL.t] = 0; }
  else if (i % 11 === 0) { S[T.hands] = 1; act(p, ACT.hold, 0); S[T.charge + t] = S[T.chargeBtn + t] = S[T.buf + t] = 0; }
}
function foul(i: number, victim: number, hard: boolean) {
  const t = teamOf(i), p = P(i), x = S[P(victim)], y = S[P(victim) + 1], s = att(1 - t), box = x * s > GX - 16.5 && Math.abs(y) < 20.15;
  S[T.fouls + t]++;
  let covering = 0, near = 0;
  for (let o = t * 11 + 1; o < t * 11 + 11; o++) if (on(o) && o !== i) { if (S[P(o)] * s > x * s - 1 && Math.abs(S[P(o) + 1] - y) < 16) covering++; if (distTo(P(o), x, y) < 6) near++; }
  const last = !covering && x * s > 12 && Math.abs(y) < 22;
  // Advantage: a light foul on a man running clear is waved on.
  if (!hard && !box && !last && near < 1 && x * s > 0) { event(EV.advantage, victim); return; }
  act(P(victim), ACT.down, 30); event(EV.foul, i);
  // Stopping a clear chance is a red card, or a yellow when it gives a penalty for an attempt to play the ball.
  const red = (last && !box) || (hard && rnd() < 0.05), yellow = !red && (hard || (last && box));
  if (red || yellow) {
    S[T.added] += C.half / 60;
    if (yellow) S[p + PL.yellow]++;
    if (red || S[p + PL.yellow] > 1) { S[p + PL.off] = 1; S[p] = 0; S[p + 1] = GY + 6; S[p + PL.vx] = S[p + PL.vy] = 0; event(EV.red, i); let n = 0; for (let o = t * 11; o < t * 11 + 11; o++) if (on(o)) n++; if (n < 7) { S[T.forfeit] = t + 1; end_(); return; } } else event(EV.yellow, i);
  }
  if (box) { setBall((GX - 11) * s, 0); restart(PHASE.penalty, 1 - t, (GX - 11) * s, 0); if (!red && !yellow) event(EV.penalty, victim); }
  else { setBall(clamp(x, -51, 51), clamp(y, -33, 33)); restart(PHASE.freeKick, 1 - t, S[T.bx], S[T.by]); }
}
function goal(side: number) {
  // A shot that goes in off a keeper or defender belongs to the man who hit it.
  const by = teamOf(S[T.last]) !== side && S[T.tick] - S[T.shotAt] < 75 && S[T.shotAt] > 0 && teamOf(S[T.shooter]) === side ? S[T.shooter] : S[T.last], n = S[T.goals], own = teamOf(by) !== side;
  S[T.score + side]++;
  if (n < MAXG) { S[GOALS + n * 3] = teamOf(by) * 100 + S[P(by) + PL.who]; S[GOALS + n * 3 + 1] = minute(S, C); S[GOALS + n * 3 + 2] = side; S[T.goals]++; }
  S[T.added] += C.half / 60; S[T.stops]++;
  S[T.phase] = PHASE.goal; S[T.timer] = 0; S[T.side] = 1 - side; S[T.owner] = -1; S[T.target] = -1; event(EV.goal, by);
  if (!own) act(P(by), ACT.joy, 100);
}
const START = [0, 45, 90, 105, 120];
/** Length of the current half in steps. Each half of extra time is 15 minutes to a normal half's 45. */
const halfLength = (s: Float64Array, c: Config) => (s[T.half] > 1 ? c.half / 3 : c.half);
export const minute = (s: Float64Array, c: Config) => START[s[T.half]] + Math.min(Math.floor((s[T.clock] / c.half) * 45) + 1, s[T.half] > 1 ? 15 : 45);
/** Minutes of stoppage time, once the normal time of a half is over. */
export const addedTime = (s: Float64Array, c: Config) => (s[T.half] < 4 && s[T.clock] >= halfLength(s, c) ? Math.max(1, Math.round((s[T.added] / c.half) * 45)) : 0);
/** The shirt a goal or a place on the pitch belongs to: 100 for each team, plus the place in its squad list. */
export const personAt = (s: Float64Array, i: number) => (i < 11 ? 0 : 100) + s[P(i) + PL.who];
/** The goals so far: who, in which minute, and for which team. */
export const goalsOf = (s: Float64Array) => Array.from({ length: s[T.goals] }, (_, n) => ({ by: s[GOALS + n * 3], minute: s[GOALS + n * 3 + 1], team: s[GOALS + n * 3 + 2] }));

/** Acts on a released button for the player on the ball. */
function doAction(i: number, btn: number, power: number, dir: number) {
  const p = P(i), dx = dir ? DX[dir] : S[p + PL.fx], dy = dir ? DY[dir] : S[p + PL.fy];
  if (i % 11 === 0 && (btn === B.shot || btn === B.long)) btn = B.lob;
  const d = len(GX * att(teamOf(i)) - S[p], S[p + 1]);
  if (btn === B.shot || btn === B.long) shoot(i, dir ? DX[dir] : 0, dir ? DY[dir] : 0, power, btn === B.long || d > 22, false);
  else pass(i, dx, dy, power, btn === B.pass && IN[teamOf(i)] & B.sprint && dir && i % 11 ? B.through : btn);
}
export const FULL = 14;
function controls(t: number) {
  const now = IN[t], prev = S[T.prev + t], a = S[T.active + t], p = P(a), o = S[T.owner], dir = now & 31, ph = S[T.phase];
  const restartMine = ph >= PHASE.kickoff && ph <= PHASE.freeKick && S[T.side] === t;
  const attacking = restartMine || (o >= 0 ? teamOf(o) === t : S[T.last] >= 0 && teamOf(S[T.last]) === t && S[T.age] < 75);
  S[T.prev + t] = now;
  if (attacking) {
    if (S[T.chargeBtn + t] === 0) { for (const b of BUTTONS) if (now & b && !(prev & b)) { S[T.chargeBtn + t] = b; S[T.charge + t] = 0; break; } }
    const b = S[T.chargeBtn + t];
    if (b) {
      // Passes go at once. Shots and long passes gather power while held, and go by themselves when full.
      if (b !== B.pass && b !== B.through && now & b && S[T.charge + t] < FULL) S[T.charge + t]++;
      else { S[T.buf + t] = b; S[T.bufPow + t] = S[T.charge + t] / FULL; S[T.bufAge + t] = 0; S[T.chargeBtn + t] = 0; S[T.charge + t] = 0; }
    }
    if (S[T.buf + t]) {
      const ready = restartMine ? S[T.timer] >= 24 && distTo(P(S[T.taker]), S[T.sx], S[T.sy]) < 1.6 : o >= 0 && teamOf(o) === t;
      if (ready) {
        const i = restartMine ? S[T.taker] : o, b2 = S[T.buf + t], pow = S[T.bufPow + t]; S[T.buf + t] = 0;
        if (restartMine) takeRestart(b2, pow, dir); else doAction(i, b2, pow, dir);
      } else if (++S[T.bufAge + t] > 30) S[T.buf + t] = 0;
    }
  } else {
    S[T.charge + t] = S[T.chargeBtn + t] = S[T.buf + t] = 0;
    if (ph !== PHASE.play) return;
    if (now & B.pass && !(prev & B.pass)) { // next nearest man to the ball
      let b = -1, d = 1e9;
      for (let i = t * 11 + 1; i < t * 11 + 11; i++) if (i !== a && on(i)) { const v = distTo(P(i), S[T.bx] - att(t) * 3, S[T.by]); if (v < d) { d = v; b = i; } }
      if (b >= 0) S[T.active + t] = b;
    } else {
      // Pressing Tackle gives you the man best placed to win it. Holding it runs him to the ball, and he goes in when close enough.
      if (now & B.shot && !(prev & B.shot)) follow(t, 1.5);
      const a = S[T.active + t], p = P(a);
      if (a % 11 === 0 || busy(p) || S[p + PL.cd] > 0) return;
      const slide = now & B.lob && !(prev & B.lob), tackle = now & B.shot && o >= 0 && o % 11 && distTo(p, S[T.bx], S[T.by]) < 1.9;
      if (slide || tackle) {
        let x = S[T.bx] + S[T.bvx] * 0.15 + (o >= 0 ? S[P(o) + PL.vx] * 0.2 : 0) - S[p], y = S[T.by] + S[T.bvy] * 0.15 + (o >= 0 ? S[P(o) + PL.vy] * 0.2 : 0) - S[p + 1]; const d = len(x, y);
        if (d > 7) { x = S[p + PL.fx]; y = S[p + PL.fy]; } else { x /= d + 0.01; y /= d + 0.01; }
        S[p + PL.ax] = x; S[p + PL.ay] = y; S[p + PL.fx] = x; S[p + PL.fy] = y;
        act(p, slide ? ACT.slide : ACT.tackle, slide ? 15 : 8);
      }
    }
  }
}
function takeRestart(btn: number, power: number, dir: number) {
  const i = S[T.taker], t = teamOf(i), s = att(t), ph = S[T.phase], p = P(i);
  setBall(S[T.sx], S[T.sy]);
  S[T.free] = ph === PHASE.freeKick || ph === PHASE.kickoff ? 0 : 1;
  let dx = dir ? DX[dir] : S[p + PL.fx], dy = dir ? DY[dir] : S[p + PL.fy];
  S[T.phase] = PHASE.play; S[T.timer] = 0;
  if (ph === PHASE.throwIn) { S[T.bz] = 1.8; const y = S[T.sy] > 0 ? -1 : 1; if (dy * y < 0.15) { dy = y * 0.7; dx = dx > 0 ? 0.71 : -0.71; } pass(i, dx, dy, btn === B.lob ? 0.25 : 0, B.lob); S[T.bvz] *= 0.55; S[T.passed] = 0; return; }
  if (ph === PHASE.corner) { if (!dir || btn === B.shot || btn === B.long || btn === B.lob) { // swing it in
      const tx = s * (GX - 7 - rnd() * 4), ty = (S[T.sy] > 0 ? -1 : 1) * (-3 + power * 8) , rx = tx - S[T.bx], ry = ty - S[T.by], d = len(rx, ry), time = 1.55; kick(i, (rx / d) * (d / time) * 1.08, (ry / d) * (d / time) * 1.08, (G * time) / 2 + 0.9, 0, EV.kick); follow(1 - t); S[T.active + t] = t * 11 + 9; if (!on(t * 11 + 9)) follow(t); return; } }
  if ((btn === B.shot || btn === B.long) && ph === PHASE.freeKick && len(GX * s - S[T.bx], S[T.by]) < 40) { shoot(i, DX[dir], DY[dir], Math.min(power, 0.9), true, false); return; }
  if (ph === PHASE.goalKick && !dir) { dx = s; dy = 0; }
  if (ph === PHASE.kickoff && !dir) { dx = -0.4 * s; dy = 0.9; }
  pass(i, dx, dy, power, btn === B.shot || btn === B.long ? B.lob : btn);
}

const DIVE = 9;
function keeper(t: number) {
  const g = t * 11, p = P(g), s = att(t);
  if (!on(g)) return;
  if (S[T.owner] === g && S[T.hands]) {
    steer(g, 0, 0, 0); turn(p, s, 0, 0.1);
    // Eight seconds with the ball in his hands, then it is a corner to the other team.
    if (++S[p + PL.t] > 8 * RATE) { act(p, ACT.run, 0); setBall(-s * (GX - 0.3), (S[p + 1] > 0 ? 1 : -1) * (GY - 0.3)); restart(PHASE.corner, 1 - t, S[T.bx], S[T.by]); S[T.corners + 1 - t]++; event(EV.slow, g); }
    return;
  }
  if (S[T.owner] === g) { const dir = IN[t] & 31; if (dir) steer(g, DX[dir], DY[dir], 6.5); else steer(g, 0, 0, 0); if (S[T.age] > 75) { S[T.free] = 0; pass(g, s, S[p + 1] > 0 ? 0.6 : -0.6, 0.6, B.lob); } return; }
  if (S[p + PL.act] === ACT.dive) { S[p + PL.vx] = 0; S[p + PL.ax] *= S[p + PL.t] < 7 ? 0.7 : 1; S[p + PL.vy] = S[p + PL.ax]; return; }
  if (S[p + PL.act] === ACT.hold) act(p, ACT.run, 0);
  const vx = -S[T.bvx] * s, gap = (S[T.bx] - S[p]) * s; // towards our goal
  if (S[T.owner] < 0 && vx > 8 && gap > -0.5 && S[T.age] > 3) {
    const time = Math.max(gap, 0) / vx, y = S[T.by] + S[T.bvy] * time + S[T.curl] * time * time * 0.5, end = S[T.by] + S[T.bvy] * ((S[T.bx] * s + GX) / vx);
    if (time < 1.6 && Math.abs(end) < 5.2) {
      const dy = y - S[p + 1];
      if (time < 0.4 && Math.abs(dy) > 0.75) { S[p + PL.ay] = dy > 0 ? 1 : -1; S[p + PL.ax] = clamp(dy / Math.max(time, 0.1), -DIVE, DIVE); act(p, ACT.dive, 15); S[p + PL.vy] = S[p + PL.ax]; return; }
      goTo(g, S[p], y, 6.4); turn(p, s, 0, 0.5); return;
    }
  }
  if (S[T.owner] < 0 && len(S[T.bx] + GX * s, S[T.by]) < 17 && len(S[T.bvx], S[T.bvy]) < 14 && !(S[T.last] >= 0 && teamOf(S[T.last]) === t && S[T.target] >= 0)) {
    let other = 1e9; for (let i = (1 - t) * 11; i < (1 - t) * 11 + 11; i++) if (on(i)) other = Math.min(other, distTo(P(i), S[T.bx], S[T.by]));
    if (distTo(p, S[T.bx], S[T.by]) < other + 1) { chase(g, 8.6); return; }
  }
  const [x, y] = spot(g); goTo(g, x, y, 7.2);
  const dx = S[T.bx] - S[p], dy = S[T.by] - S[p + 1], d = len(dx, dy) + 0.01; turn(p, dx / d, dy / d, 0.3);
}

function movePlayers(live: boolean) {
  const o = S[T.owner];
  for (let t = 0; t < 2; t++) {
    const dir = IN[t] & 31, sprint = (IN[t] & B.sprint) !== 0, a = S[T.active + t], ph = S[T.phase], hunt = (IN[t] & B.shot) !== 0 && (o >= 0 ? teamOf(o) !== t && !S[T.hands] : S[T.last] >= 0 && teamOf(S[T.last]) !== t);
    // One helper goes to the ball when nobody has it, or presses the man who does.
    let near = -1, nd = 1e9;
    for (let i = t * 11 + 1; i < t * 11 + 11; i++) if (on(i) && !busy(P(i)) && (i !== a || (o < 0 && dir === 0))) { const d = distTo(P(i), S[T.bx] + S[T.bvx] * 0.35, S[T.by] + S[T.bvy] * 0.35); if (d < nd) { nd = d; near = i; } }
    for (let i = t * 11; i < t * 11 + 11; i++) {
      const p = P(i), k = i - t * 11;
      if (!on(i)) continue;
      if (S[p + PL.cd] > 0) S[p + PL.cd]--;
      if (S[p + PL.t] > 0 && S[p + PL.act] !== ACT.hold && --S[p + PL.t] === 0) {
        const was = S[p + PL.act];
        if (was === ACT.slide) act(p, ACT.down, 10); else if (was === ACT.dive) act(p, ACT.down, 12); else { act(p, ACT.run, 0); if (was === ACT.tackle) S[p + PL.cd] = Math.max(S[p + PL.cd], 8); }
      }
      const ac = S[p + PL.act], tired = (0.9 + 0.1 * S[p + PL.stam]) * (0.86 + 0.14 * S[p + PL.fit]);
      if (ac === ACT.down) { S[p + PL.vx] *= 0.8; S[p + PL.vy] *= 0.8; }
      else if (ac === ACT.joy) { const c = S[p] > 0 ? 1 : -1; goTo(i, c * 47, S[p + 1] > 0 ? 29 : -29, 6.5); }
      else if (ac === ACT.slide || ac === ACT.tackle) { const v = ac === ACT.slide ? 6.5 + S[p + PL.t] * 0.42 : 9.6; S[p + PL.vx] = S[p + PL.ax] * v; S[p + PL.vy] = S[p + PL.ay] * v; }
      else if (k === 0 && live) keeper(t);
      else if (live && i === o) {
        const kicked = ac === ACT.kick ? 0.6 : 1;
        if (dir) steer(i, DX[dir], DY[dir], (sprint ? 10.6 : 8.1) * tired * kicked); else steer(i, 0, 0, 0);
      } else if (live && i === a && hunt) {
        // Holding Tackle: run to where the ball is about to be, from the goal side.
        const q = o >= 0 ? P(o) : 0, lead = o >= 0 ? 0.22 : 0.35, tx = S[T.bx] + (o >= 0 ? S[q + PL.vx] : S[T.bvx]) * lead, ty = S[T.by] + (o >= 0 ? S[q + PL.vy] : S[T.bvy]) * lead, dx = tx - S[p], dy = ty - S[p + 1], d = len(dx, dy) + 0.01;
        steer(i, dx / d, dy / d, Math.min(11.2, d * 6 + 5) * tired);
      } else if (live && i === a && dir) steer(i, DX[dir], DY[dir], (sprint ? 11 : 8.7) * tired);
      else if (live && o < 0 && (i === S[T.target] || (i === near && S[T.target] < 0) || (i === near && teamOf(S[T.last]) !== t))) chase(i, (i === a ? 10 : i === S[T.target] ? 9.6 : 8.8) * tired);
      else if (live && o >= 0 && teamOf(o) !== t && i === near) {
        const q = P(o), s = -att(t), gx = GX * s - S[q], gy = -S[q + 1], d = len(gx, gy) + 0.01, press = (IN[t] & B.through) !== 0, gap = press ? 0.4 : distTo(P(a), S[T.bx], S[T.by]) < 4 ? 4.5 : 2.2;
        goTo(i, S[q] + S[q + PL.vx] * 0.25 + (gx / d) * gap, S[q + 1] + S[q + PL.vy] * 0.25 + (gy / d) * gap, (press ? 10.4 : 8.6) * tired);
      } else {
        const taker = ph !== PHASE.play && i === S[T.taker] && ph <= PHASE.shootout && ph !== PHASE.goal && ph !== PHASE.half;
        const [x, y] = taker ? [S[T.sx] - (ph === PHASE.penalty || ph === PHASE.shootout ? 2.4 * Math.sign(S[T.sx]) : 0), S[T.sy] + (ph === PHASE.throwIn ? 0.4 * Math.sign(S[T.sy]) : 0)] : spot(i);
        goTo(i, x, y, live ? 7.9 * tired : 10.5);
        if (taker && dir && distTo(p, x, y) < 1) turn(p, DX[dir], DY[dir], 0.4);
        else if (len(S[p + PL.vx], S[p + PL.vy]) < 0.7) { const dx = S[T.bx] - S[p], dy = S[T.by] - S[p + 1], d = len(dx, dy) + 0.01; turn(p, dx / d, dy / d, 0.15); }
      }
      const v = len(S[p + PL.vx], S[p + PL.vy]);
      S[p + PL.stam] = clamp(S[p + PL.stam] + (v > 9.2 ? -0.004 : 0.002), 0, 1); S[p + PL.fit] = clamp(S[p + PL.fit] - v / (C.half * 34), 0.2, 1);
      S[p] = clamp(S[p] + S[p + PL.vx] * DT, -GX - 5, GX + 5); S[p + 1] = clamp(S[p + 1] + S[p + PL.vy] * DT, -GY - 5, GY + 5);
    }
  }
  // Players do not stand inside each other.
  for (let i = 0; i < 22; i++) for (let j = i + 1; j < 22; j++) if (on(i) && on(j)) {
    const p = P(i), q = P(j), dx = S[q] - S[p], dy = S[q + 1] - S[p + 1];
    if (dx > 0.8 || dx < -0.8 || dy > 0.8 || dy < -0.8) continue;
    const d = len(dx, dy);
    if (d < 0.8 && d > 0.001) { const m = ((0.8 - d) / d) * 0.25; S[p] -= dx * m; S[p + 1] -= dy * m; S[q] += dx * m; S[q + 1] += dy * m; }
  }
}
function moveBall() {
  const z = S[T.bz];
  S[T.bvy] += S[T.curl] * DT; S[T.curl] *= 0.985;
  S[T.bx] += S[T.bvx] * DT; S[T.by] += S[T.bvy] * DT; S[T.bz] += S[T.bvz] * DT;
  if (z > 0 || S[T.bvz] > 0) {
    S[T.bvz] -= G * DT; S[T.bvx] *= 0.997; S[T.bvy] *= 0.997;
    if (S[T.bz] <= 0) { S[T.bz] = 0; S[T.bvz] = S[T.bvz] < -2 ? -S[T.bvz] * 0.52 : 0; S[T.bvx] *= 0.82; S[T.bvy] *= 0.82; }
  } else { S[T.bvx] *= 0.984; S[T.bvy] *= 0.984; }
}
/** Goal, corner, goal kick or throw-in when the ball leaves the pitch. */
function lines(px: number, py: number) {
  const x = S[T.bx], y = S[T.by];
  if (x > GX || x < -GX) {
    const side = x > 0 ? 1 : -1, k = x === px ? 1 : (side * GX - px) / (x - px), cy = py + (y - py) * k, z = S[T.bz], a = Math.abs(cy);
    const scorer = att(0) === side ? 0 : 1, lastT = S[T.last] >= 0 ? teamOf(S[T.last]) : 0;
    if (a < POST - 0.06 && z < BAR - 0.06) { if (S[T.shotBy] >= 0) S[T.onTarget + teamOf(S[T.shotBy])]++; goal(scorer); return; }
    if ((a < POST + 0.12 && z < BAR + 0.1 && S[T.owner] < 0)) { S[T.bx] = side * (GX - 0.1); S[T.bvx] *= -0.55; S[T.bvy] = S[T.bvy] * 0.6 + (rnd() - 0.5) * 6; S[T.shotBy] = -1; event(EV.post, S[T.last]); return; }
    if (lastT === scorer) { setBall(side * (GX - 5.5), cy > 0 ? 6 : -6); restart(PHASE.goalKick, 1 - scorer, S[T.bx], S[T.by]); event(EV.goalKick, S[T.taker]); }
    else { setBall(side * (GX - 0.3), (cy > 0 ? 1 : -1) * (GY - 0.3)); restart(PHASE.corner, scorer, S[T.bx], S[T.by]); S[T.corners + scorer]++; event(EV.corner, S[T.taker]); }
  } else if (y > GY || y < -GY) {
    const t = S[T.last] >= 0 ? 1 - teamOf(S[T.last]) : 0;
    setBall(clamp(x, -50, 50), y > 0 ? GY : -GY); restart(PHASE.throwIn, t, S[T.bx], S[T.by]); event(EV.throwIn, S[T.taker]);
  }
}
/** Distance from a player to the path the ball took this step. */
function reach(p: number, px: number, py: number) {
  const dx = S[T.bx] - px, dy = S[T.by] - py, l = dx * dx + dy * dy, k = l > 0 ? clamp(((S[p] - px) * dx + (S[p + 1] - py) * dy) / l, 0, 1) : 0;
  return len(S[p] - px - dx * k, S[p + 1] - py - dy * k);
}
function loose(px: number, py: number) {
  const speed = len(S[T.bvx], S[T.bvy]), z = S[T.bz];
  for (let t = 0; t < 2; t++) {
    const g = t * 11, p = P(g);
    if (!on(g) || S[p + PL.act] === ACT.down || (S[T.kicker] === g && S[T.kickCd] > 0) || z > 2.7) continue;
    const box = S[p] * -att(t) > GX - 17, r = S[p + PL.act] === ACT.dive ? 1.55 : 1.1;
    if (!box || reach(p, px, py) > r || (S[T.last] >= 0 && teamOf(S[T.last]) === t && S[T.last] !== g && speed < 6 && z < 0.5 && S[T.target] >= 0 && S[T.target] !== g)) continue;
    if (S[p + PL.cd] > 0) continue;
    const shot = S[T.shotBy] >= 0, chance = shot ? clamp(0.98 - Math.max(0, speed - 18) * 0.026 - (S[p + PL.act] === ACT.dive ? 0.1 : 0) + clamp((distTo(p, S[P(S[T.shotBy])], S[P(S[T.shotBy]) + 1]) - 11) * 0.04, 0, 0.45), 0.62, 0.96) : 0.97;
    S[p + PL.cd] = 10;
    if (rnd() > chance) continue;
    if (shot) { S[T.onTarget + 1 - t]++; event(EV.save, g); }
    if (speed < 18 || rnd() < 0.4) { S[p + PL.cd] = 0; take(g); return; }
    // Pushed away, to the side.
    const side = S[T.by] >= S[p + 1] ? 1 : -1; S[T.last] = g; S[T.shotBy] = -1; S[T.kicker] = g; S[T.kickCd] = 12; S[T.age] = 0;
    S[T.bvx] = att(t) * (1 + rnd() * 5) * (rnd() < 0.35 ? -1 : 1); S[T.bvy] = side * (7 + rnd() * 6); S[T.bvz] = 1 + rnd() * 3; S[T.curl] = 0; S[T.target] = -1; follow(0); follow(1); return;
  }
  const shotAt = S[T.shotBy] >= 0;
  let best = -1, d = 1.15;
  for (let i = 0; i < 22; i++) {
    if (i % 11 === 0 || !on(i) || S[P(i) + PL.act] === ACT.down || (i === S[T.kicker] && S[T.kickCd] > 0) || S[P(i) + PL.cd] > 20) continue;
    let v = reach(P(i), px, py); if (i === S[T.target]) v -= 0.6;
    // A ball at speed has to come close to an opponent before he can get anything on it.
    if (speed > 11 && S[T.last] >= 0 && teamOf(i) !== teamOf(S[T.last])) v += shotAt ? 0.6 : S[T.age] < 5 ? 0.75 : 0.45; if (S[P(i) + PL.act] === ACT.slide || S[P(i) + PL.act] === ACT.tackle) v -= 0.4;
    if (v < d) { d = v; best = i; }
  }
  if (best < 0 || z > 2.35) return;
  const t = teamOf(best), s = att(t), p = P(best), same = S[T.last] >= 0 && teamOf(S[T.last]) === t, shot = S[T.shotBy] >= 0;
  if (z > 1.05) { // in the air
    if (S[T.bvz] > 1.5 && same) return;
    const gd = len(GX * s - S[p], S[p + 1]), b = S[T.buf + t] || S[T.chargeBtn + t];
    if (S[p + PL.ofs] === 1 && same) { take(best); return; }
    if (gd < 17 && (b === B.shot || b === B.long || rnd() < 0.4)) { S[T.buf + t] = S[T.chargeBtn + t] = 0; S[T.last] = best; shoot(best, 0, IN[t] & 31 ? DY[IN[t] & 31] : 0, 0.35 + rnd() * 0.3, false, true); return; }
    if (S[p] * s < -GX + 24 && !same) { S[T.free] = 1; kick(best, s * (9 + rnd() * 5), (S[p + 1] > 0 ? 1 : -1) * (3 + rnd() * 6), 4.5, 0, EV.kick); S[T.free] = 0; act(p, ACT.head, 10); follow(0); follow(1); return; }
    take(best); act(p, ACT.head, 8); return;
  }
  if (shot && same) return;
  // Some shots go through a defender's legs or past his foot.
  if (shot && speed > 16 && rnd() < 0.45) { S[p + PL.cd] = 24; return; }
  if (speed > 16 && best !== S[T.target]) {
    const r = rnd();
    if (r > (same ? 0.85 : 0.5) - (speed - 16) * 0.02) { // only gets a touch
      const a = (rnd() - 0.5) * 1.4, vx = S[T.bvx], vy = S[T.bvy], k = 0.35 + rnd() * 0.25; S[T.bvx] = (vx - vy * a) * k; S[T.bvy] = (vy + vx * a) * k; S[T.bvz] = rnd() * 3; S[T.last] = best; S[T.kicker] = best; S[T.kickCd] = 6; S[T.target] = -1; S[T.shotBy] = -1; S[T.curl] = 0; S[T.age] = 0; return;
    }
  }
  take(best);
}
/** Challenges on the player with the ball. */
function challenges() {
  const o = S[T.owner], t = teamOf(o), q = P(o), s = att(t);
  if (S[T.hands] || S[T.age] < 5) return;
  for (let i = (1 - t) * 11; i < (1 - t) * 11 + 11; i++) {
    const p = P(i), a = S[p + PL.act];
    if (!on(i) || a === ACT.down || S[p + PL.cd] > 0) continue;
    const d = distTo(p, S[T.bx], S[T.by]), dx = S[p] - S[q], dy = S[p + 1] - S[q + 1], l = len(dx, dy) + 0.01, front = (dx * S[q + PL.fx] + dy * S[q + PL.fy]) / l, fast = len(S[q + PL.vx], S[q + PL.vy]) > 9;
    if (i % 11 === 0) { if (d < 1.5 && S[p] * s > GX - 17 && rnd() < 0.13) { take(i); return; } continue; }
    if (a === ACT.slide || a === ACT.tackle) {
      const slide = a === ACT.slide;
      if (d > (slide ? 1.6 : 1.4) && l > 1.1) continue;
      S[p + PL.cd] = slide ? 26 : 15;
      const r = rnd(), behind = front < -0.35, win = behind ? (slide ? 0.35 : 0.5) : slide ? 0.88 : 0.8, bad = behind ? (slide ? 0.5 : 0.14) : slide ? 0.07 : 0.03;
      if (r < win) {
        event(EV.tackle, i);
        if (slide) { S[T.owner] = -1; S[T.last] = i; S[T.kicker] = o; S[T.kickCd] = 16; S[T.age] = 0; S[T.target] = -1; S[T.shotBy] = -1; S[T.bvx] = S[p + PL.ax] * 7 + (rnd() - 0.5) * 5; S[T.bvy] = S[p + PL.ay] * 7 + (rnd() - 0.5) * 5; S[T.bvz] = 0.5; act(q, ACT.down, 14); follow(0); follow(1); }
        else { S[q + PL.cd] = 24; act(p, ACT.run, 0); S[p + PL.cd] = 0; take(i); }
        return;
      }
      if (r < win + bad) { foul(i, o, slide && rnd() < 0.5); return; }
      continue;
    }
    if (d < 1.0) {
      const mine = i === S[T.active + 1 - t] && (IN[1 - t] & 31) !== 0;
      if (rnd() < (mine ? 0.06 : 0.02) * (fast ? 1.6 : 1) * (front < -0.2 ? 0.25 : 1)) { event(EV.tackle, i); S[q + PL.cd] = 20; take(i); return; }
    }
  }
}

/** Penalties: the taker aims with the direction, the keeper dives with theirs just after the kick. */
function penalty(shootout: boolean) {
  const t = S[T.side], i = S[T.taker], p = P(i), g = (1 - t) * 11, k = P(g), end = Math.sign(S[T.sx]);
  if (S[T.penKick] === 0) {
    const now = IN[t], prev = S[T.prev + t], ready = S[T.timer] > 45; let b = 0;
    for (const x of BUTTONS) if (now & x) b = x;
    if (ready && b && S[T.charge + t] < FULL) S[T.charge + t]++;
    const go = ready && ((!b && S[T.charge + t] > 0) || S[T.charge + t] >= FULL || S[T.timer] > 240);
    S[T.prev + t] = now; void prev;
    if (!go) return;
    const pow = S[T.charge + t] / FULL, dir = now & 31, ay = dir ? DY[dir] : 0; S[T.charge + t] = 0;
    const y = (ay > 0.3 ? 2.75 : ay < -0.3 ? -2.75 : 0) + (rnd() + rnd() - 1) * (0.4 + pow * 0.6), v = 22 + pow * 8, d = 11, time = d / v, z = 0.4 + pow * 1.3 + (rnd() - 0.45) * pow * 1.1;
    S[p] = S[T.sx] - end * 0.5; S[p + 1] = 0; S[T.free] = 1;
    kick(i, end * v, (y / d) * v, (z + 0.5 * G * time * time) / time, 0, EV.shot); S[T.shots + t]++;
    S[T.penKick] = 1; return;
  }
  const n = ++S[T.penKick], px = S[T.bx], py = S[T.by];
  if (n === 5) { const dir = IN[1 - t] & 31, w = dir ? DY[dir] : 0; S[k + PL.ay] = w > 0.3 ? 1 : w < -0.3 ? -1 : 0; act(k, S[k + PL.ay] ? ACT.dive : ACT.run, S[k + PL.ay] ? 16 : 0); }
  if (n > 5 && n < 21 && S[k + PL.ay]) S[k + 1] += S[k + PL.ay] * 7.6 * DT;
  if (n < 40) moveBall();
  let done = 0; // 1 scored, 2 missed, 3 saved
  if (px * end < GX - 0.6 && S[T.bx] * end >= GX - 0.6 && S[T.shotBy] >= 0) {
    const dy = Math.abs(S[T.by] - S[k + 1]);
    if (dy < (S[k + PL.ay] ? 1.5 : 0.8) && S[T.bz] < 2.3 && rnd() < 0.8) { done = 3; S[T.bvx] = -end * (3 + rnd() * 4); S[T.bvy] = (rnd() - 0.5) * 12; S[T.last] = g; S[T.shotBy] = -1; S[T.onTarget + t]++; event(EV.save, g); }
  }
  if (S[T.bx] * end > GX && px * end <= GX) { const a = Math.abs(S[T.by]); done = a < POST - 0.06 && S[T.bz] < BAR - 0.06 ? 1 : 2; if (done === 1 && shootout) { S[T.onTarget + t]++; event(EV.goal, i); } else if (done === 2) event(EV.post, i); }
  void py;
  if (!shootout) {
    if (done === 1) { S[T.onTarget + t]++; goal(t); }
    else if (done === 2) { const o = 1 - t; setBall(end * (GX - 5.5), 6); restart(PHASE.goalKick, o, S[T.bx], S[T.by]); event(EV.goalKick, S[T.taker]); }
    else if (done === 3) { S[T.phase] = PHASE.play; S[T.timer] = 0; S[T.kicker] = g; S[T.kickCd] = 12; S[T.age] = 0; follow(0); follow(1); }
    return;
  }
  if (done === 1) S[T.pensIn + t]++;
  if (n > 60) {
    S[T.pens + t]++;
    const a = S[T.pens], b = S[T.pens + 1], x = S[T.pensIn], y = S[T.pensIn + 1], left0 = Math.max(0, 5 - a), left1 = Math.max(0, 5 - b);
    if (x > y + left1 && (a >= 5 || x > y + left1) && (a + b < 10 ? true : a === b) || (y > x + left0 && (a + b < 10 ? true : a === b))) { end_(); return; }
    nextPen(1 - t);
  }
}
function nextPen(t: number) {
  setBall(GX - 11, 0); restart(PHASE.shootout, t, GX - 11, 0);
  let n = S[T.pens + t], i = t * 11 + 10;
  for (let guard = 0; guard < 40; guard++) { if (on(i) && n-- === 0) break; i = i === t * 11 ? t * 11 + 10 : i - 1; }
  S[T.taker] = S[T.active + t] = i; S[T.active + 1 - t] = (1 - t) * 11;
}
function end_() { S[T.phase] = PHASE.full; S[T.timer] = 0; event(EV.full, 0); }

/** Advances the match by one step. Changes `state` in place. */
export function step(state: Float64Array, cfg: Config, a: number, b: number) {
  S = state; C = cfg; IN[0] = order(0, a); IN[1] = order(1, b);
  const ph = S[T.phase];
  if (ph === PHASE.full) return;
  if (ph !== PHASE.play && ph !== PHASE.shootout) { changes(0); changes(1); }
  S[T.tick]++; S[T.timer]++; S[T.age]++;
  if (S[T.kickCd] > 0) S[T.kickCd]--;
  if (ph === PHASE.half) {
    movePlayers(false);
    if (S[T.timer] > 90 && (S[T.timer] > HALF_TIME || (S[T.ready] && S[T.ready + 1]))) { S[T.half]++; S[T.clock] = 0; S[T.added] = 0; S[T.ready] = S[T.ready + 1] = 0; S[T.phase] = PHASE.kickoff; changes(0); changes(1); setBall(0, 0); for (let i = 0; i < 22; i++) S[P(i) + PL.stam] = Math.min(1, S[P(i) + PL.stam] + 0.4); kickoff(S[T.half] % 2 === 1 ? 1 - S[T.first] : S[T.first]); for (let i = 0; i < 22; i++) if (on(i)) { const [x, y] = spot(i); S[P(i)] = x; S[P(i) + 1] = y; } }
    return;
  }
  if (ph === PHASE.goal) {
    movePlayers(false); moveBall();
    // The net stops the ball.
    if (Math.abs(S[T.bx]) > GX) { S[T.by] = clamp(S[T.by], -POST + 0.25, POST - 0.25); if (S[T.bz] > BAR - 0.3) { S[T.bz] = BAR - 0.3; S[T.bvz] = 0; } if (Math.abs(S[T.bx]) > GX + 1.55) { S[T.bx] = Math.sign(S[T.bx]) * (GX + 1.55); S[T.bvx] *= -0.08; S[T.bvy] *= 0.2; } }
    if (S[T.timer] > GOAL_TIME) { const k = S[T.side]; setBall(0, 0); kickoff(k); }
    return;
  }
  if (ph === PHASE.shootout) { movePlayers(false); if (S[T.penKick] === 0) { S[P(S[T.taker])] = S[T.sx] - 2.4; S[P(S[T.taker]) + 1] = 0; const g = P((1 - S[T.side]) * 11); S[g] = GX * 0.995; S[g + 1] = 0; } penalty(true); return; }
  S[T.clock]++;
  if (ph === PHASE.penalty) { movePlayers(false); if (S[T.penKick] === 0) { const end = Math.sign(S[T.sx]), g = P((1 - S[T.side]) * 11); if (S[T.timer] > 25) { S[P(S[T.taker])] = S[T.sx] - end * 2.4; S[P(S[T.taker]) + 1] = 0; S[g] = end * GX * 0.995; S[g + 1] = 0; } } penalty(false); return; }
  controls(0); controls(1);
  if (S[T.phase] !== PHASE.play) {
    movePlayers(false);
    const p = P(S[T.taker]);
    if (S[T.timer] === 40 && distTo(p, S[T.sx], S[T.sy]) > 1.5) { S[p] = S[T.sx]; S[p + 1] = S[T.sy]; }
    if (S[T.phase] === PHASE.throwIn && S[T.timer] > 15) S[T.bz] = 1.9;
    if (S[T.timer] > SLOW) {
      const t = teamOf(S[T.taker]), kind = S[T.phase], y = S[T.sy];
      // Too slow: a throw-in goes to the other team, and a goal kick becomes their corner.
      if (kind === PHASE.throwIn) { restart(PHASE.throwIn, 1 - t, S[T.sx], y); event(EV.slow, S[T.taker]); }
      else if (kind === PHASE.goalKick) { setBall(-att(t) * (GX - 0.3), (y > 0 ? 1 : -1) * (GY - 0.3)); restart(PHASE.corner, 1 - t, S[T.bx], S[T.by]); S[T.corners + 1 - t]++; event(EV.slow, S[T.taker]); }
      else takeRestart(kind === PHASE.corner ? B.lob : B.pass, 0.4, dirTo(att(t), y > 0 ? -0.6 : 0.6));
    }
    return;
  }
  movePlayers(true);
  const px = S[T.bx], py = S[T.by], o = S[T.owner];
  if (o >= 0) {
    const p = P(o), v = len(S[p + PL.vx], S[p + PL.vy]);
    if (S[T.hands]) { S[T.bx] = S[p] + S[p + PL.fx] * 0.35; S[T.by] = S[p + 1] + S[p + PL.fy] * 0.35; S[T.bz] = 1.1; }
    else {
      // Someone walking the ball along the line keeps it in. Sprinting can still carry it out.
      if (!(IN[teamOf(o)] & B.sprint)) { S[p] = clamp(S[p], -GX + 1.2, GX - 1.2); S[p + 1] = clamp(S[p + 1], -GY + 1, GY - 1); }
      // The ball runs a little ahead at each touch, further when sprinting.
      const beat = (S[T.tick] % 10) / 10, ahead = 0.55 + (v > 9 ? 0.7 : 0.35) * 4 * beat * (1 - beat) * Math.min(1, v / 4);
      S[T.bx] += (S[p] + S[p + PL.fx] * ahead - S[T.bx]) * 0.55; S[T.by] += (S[p + 1] + S[p + PL.fy] * ahead - S[T.by]) * 0.55; S[T.bz] *= 0.4; if (S[T.bz] < 0.02) S[T.bz] = 0;
    }
    S[T.bvx] = S[p + PL.vx]; S[T.bvy] = S[p + PL.vy]; S[T.bvz] = 0; S[T.poss + teamOf(o)]++;
    challenges();
  } else { moveBall(); loose(px, py); }
  if (S[T.phase] === PHASE.play) lines(px, py);
  const full = halfLength(S, C);
  if (S[T.clock] >= full && S[T.phase] !== PHASE.goal && S[T.phase] !== PHASE.penalty) {
    const late = S[T.clock] - full - (addedTime(S, C) * C.half) / 45, attack = S[T.phase] === PHASE.play && Math.abs(S[T.bx]) > 28 && S[T.last] >= 0 && Math.sign(S[T.bx]) === att(teamOf(S[T.last]));
    if (late > 0 && (!attack || late > 150)) {
      const tie = S[T.score] === S[T.score + 1], h = S[T.half], more = h === 0 || h === 2 || (h === 1 && C.knockout && tie);
      if (more) { S[T.phase] = PHASE.half; S[T.timer] = 0; S[T.stops]++; S[T.owner] = -1; S[T.hands] = 0; event(EV.half, 0); }
      else if (h === 3 && tie) { S[T.half] = 4; event(EV.whistle, 0); nextPen(S[T.first]); }
      else end_();
    }
  }
}
/** Steps before a delayed restart is lost: three seconds to take it, then a five-second countdown. */
export const SLOW = 8 * RATE, HALF_TIME = 15 * RATE, GOAL_TIME = 7 * RATE;
/** Seconds left on the referee's countdown, or 0 when none is running. */
export function countdown(s: Float64Array): number {
  const ph = s[T.phase], o = s[T.owner], n = ph === PHASE.throwIn || ph === PHASE.goalKick ? s[T.timer] : ph === PHASE.play && s[T.hands] && o >= 0 ? s[P(o) + PL.t] : 0;
  return n > SLOW - 5 * RATE ? Math.max(1, Math.ceil((SLOW - n) / RATE)) : 0;
}
/** Reads an instruction from the bench. Returns the buttons to use for this step. */
function order(t: number, v: number): number {
  if (v < COMMAND) return v;
  if (v === READY) { if (S[T.phase] === PHASE.half) S[T.ready + t] = 1; }
  else if (v >= 2432) { const n = v - 2432; if (n < FORM_NAMES.length) S[T.form + t] = n; }
  else { const n = S[T.queued + t]; if (n < 5) { S[T.queue + t * 5 + n] = v - COMMAND; S[T.queued + t]++; } }
  return S[T.prev + t] & 31;
}
/** Substitutions a team can still make, and stoppages it can still make them in. */
export const subsLeft = (s: Float64Array, t: number) => { const extra = s[T.half] > 1 || (s[T.half] === 1 && s[T.phase] === PHASE.half) ? 1 : 0; return { subs: SUBS + extra - s[T.subs + t] - s[T.queued + t], windows: WINDOWS + extra - s[T.windows + t] }; };
/** Makes the waiting substitutions at a stoppage. Half time does not use up one of the three stoppages. */
function changes(t: number) {
  const n = S[T.queued + t]; if (!n) return;
  const extra = S[T.half] > 1 ? 1 : 0, free = S[T.phase] === PHASE.half || (S[T.phase] === PHASE.kickoff && S[T.clock] === 0);
  S[T.queued + t] = 0;
  for (let k = 0; k < n; k++) {
    const v = S[T.queue + t * 5 + k], out = Math.floor(v / 32), bench = v % 32, p = P(t * 11 + out), bit = 1 << bench;
    if (out > 10 || S[p + PL.off] || bench >= Math.min(BENCH, C.bench ? C.bench[t] : 0) || S[T.benchUsed + t] & bit || S[T.subs + t] >= SUBS + extra) continue;
    if (!free && S[T.windowAt + t] !== S[T.stops]) { if (S[T.windows + t] >= WINDOWS + extra) continue; S[T.windows + t]++; S[T.windowAt + t] = S[T.stops]; }
    S[T.subs + t]++; S[T.benchUsed + t] = S[T.benchUsed + t] | bit; S[p + PL.who] = 11 + bench; S[p + PL.fit] = S[p + PL.stam] = 1; S[p + PL.yellow] = 0; if (!free) S[T.added] += C.half / 90;
    event(EV.sub, t * 11 + out);
  }
}
export interface Result { home: number; away: number; pens: [number, number] | null; winner: 0 | 1 | null }
export function result(s: Float64Array): Result {
  const f = s[T.forfeit], home = f === 1 ? 0 : f === 2 ? Math.max(3, s[T.score]) : s[T.score], away = f === 2 ? 0 : f === 1 ? Math.max(3, s[T.score + 1]) : s[T.score + 1], shoot = s[T.pens] + s[T.pens + 1] > 0, a = s[T.pensIn], b = s[T.pensIn + 1];
  return { home, away, pens: shoot ? [a, b] : null, winner: s[T.forfeit] ? (s[T.forfeit] === 1 ? 1 : 0) : home > away ? 0 : away > home ? 1 : shoot ? (a > b ? 0 : 1) : null };
}
/** A short fingerprint of a state, to check that both phones agree. */
export function digest(s: Float64Array): number {
  const u = new Uint32Array(s.buffer, s.byteOffset, s.length * 2); let h = 2166136261;
  for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619);
  return h >>> 0;
}
