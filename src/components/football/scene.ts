/** Draws a match with three.js. It only reads the match state, so it can never change a result. */
import * as THREE from "three";
import { ACT, attacks, FIELD, P, PHASE, PL, RATE, T } from "@/lib/football/engine";
import type { Kit } from "@/lib/football/teams";
import { BONE, REST, Squad } from "./body";
const SKIN = "#8d5b3c", HAIR = "#17100c", TAU = Math.PI * 2, SIZE = 1.16, REF = 22;
const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => { const e = document.createElement("canvas"); e.width = w; e.height = h; draw(e.getContext("2d")!); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return t; };
function pitch(max: number) {
  const W = 113, H = 76, K = Math.min(18, Math.floor(max / W)), t = canvas(W * K, H * K, (c) => {
    c.fillStyle = "#2c7d35"; c.fillRect(0, 0, W * K, H * K);
    for (let i = 0; i < 20; i++) for (let j = 0; j < 7; j++) { c.fillStyle = (i + 0) % 2 ? (j % 2 ? "#3b9742" : "#38923f") : j % 2 ? "#2f8538" : "#2c8035"; c.fillRect((4 + i * 5.25) * K, j * (H / 7) * K, 5.25 * K + 1, (H / 7) * K + 1); }
    for (let i = 0; i < 26000; i++) { c.fillStyle = ["rgba(255,255,190,.05)", "rgba(0,35,0,.08)", "rgba(120,200,90,.06)"][i % 3]; c.fillRect(Math.random() * W * K, Math.random() * H * K, 1.5, 4 + Math.random() * 4); }
    // Worn grass in the goal mouths and the centre.
    for (const [x, r] of [[-51, 4], [51, 4], [0, 3]]) { const g = c.createRadialGradient((W / 2 + x) * K, (H / 2) * K, 0, (W / 2 + x) * K, (H / 2) * K, r * K); g.addColorStop(0, "rgba(150,140,80,.28)"); g.addColorStop(1, "rgba(150,140,80,0)"); c.fillStyle = g; c.fillRect((W / 2 + x - r) * K, (H / 2 - r) * K, r * 2 * K, r * 2 * K); }
    c.translate((W / 2) * K, (H / 2) * K); c.scale(K, K); c.strokeStyle = c.fillStyle = "rgba(250,255,250,.93)"; c.lineWidth = 0.15;
    c.strokeRect(-52.5, -34, 105, 68); c.beginPath(); c.moveTo(0, -34); c.lineTo(0, 34); c.stroke();
    const ring = (x: number, y: number, r: number, a = 0, b = TAU, fill = false) => { c.beginPath(); c.arc(x, y, r, a, b); if (fill) c.fill(); else c.stroke(); };
    ring(0, 0, 9.15); ring(0, 0, 0.24, 0, TAU, true);
    for (const s of [-1, 1]) {
      c.strokeRect(s > 0 ? 36 : -52.5, -20.16, 16.5, 40.32); c.strokeRect(s > 0 ? 47 : -52.5, -9.16, 5.5, 18.32); ring(s * 41.5, 0, 0.22, 0, TAU, true);
      const a = Math.acos(5.5 / 9.15); if (s > 0) ring(41.5, 0, 9.15, Math.PI - a, Math.PI + a); else ring(-41.5, 0, 9.15, -a, a);
      for (const y of [-34, 34]) ring(s * 52.5, y, 1, s > 0 ? (y > 0 ? Math.PI : Math.PI / 2) : y > 0 ? -Math.PI / 2 : 0, s > 0 ? (y > 0 ? 1.5 * Math.PI : Math.PI) : y > 0 ? 0 : Math.PI / 2);
    }
  });
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map: t })); m.rotation.x = -Math.PI / 2; return m;
}
function stadium(scene: THREE.Scene, home: Kit, away: Kit): THREE.Texture[] {
  const crowd = canvas(512, 256, (c) => {
    c.fillStyle = "#12142b"; c.fillRect(0, 0, 512, 256); const cols = [home.shirt, home.shirt, home.shirt, home.trim, "#e9e4d8", "#b8a88c", "#3a4a7a", "#7a2f3b", "#2b2b36", "#d9a93a", away.shirt];
    for (let y = 0; y < 14; y++) for (let x = 0; x < 38; x++) { if (Math.random() < 0.07) continue; const px = x * 13.5 + (y % 2) * 6.5 + Math.random() * 3, py = y * 18.3 + Math.random() * 3, k = 0.72 + Math.random() * 0.28; c.globalAlpha = 1; c.fillStyle = cols[Math.floor(Math.random() * cols.length)]; c.beginPath(); c.roundRect(px, py + 7.5, 10.5, 11, 3); c.fill(); if (Math.random() < 0.16) c.fillRect(px + (x % 2 ? 9 : -1), py - 1, 2.4, 11); c.fillStyle = ["#8d5b3c", "#6d4128", "#c08a66", "#a56e4b"][Math.floor(Math.random() * 4)]; c.beginPath(); c.arc(px + 5.2, py + 4.4, 3.7, 0, 7); c.fill(); c.fillStyle = "#17100c"; c.beginPath(); c.arc(px + 5.2, py + 3.2, 3.6, Math.PI, 0); c.fill(); c.fillStyle = `rgba(8,10,30,${1 - k})`; c.fillRect(px - 1, py, 13, 19); }
  });
  crowd.wrapS = crowd.wrapT = THREE.RepeatWrapping;
  const boards = canvas(2048, 64, (c) => { [["#ffc72e", "#16142b", "Sitta"], ["#16142b", "#ffc72e", "sittagames.com"], ["#d62f1f", "#ffffff", "Sitta Football"], ["#10255f", "#ffffff", "Play fair"], ["#ffffff", "#16142b", "Sitta"], ["#0b6b34", "#ffffff", "Sitta Ludo"], ["#16142b", "#ffffff", "Sitta Dominoes"], ["#ffc72e", "#d62f1f", "Sitta"]].forEach(([b, f, w], i) => { c.fillStyle = b; c.fillRect(i * 256, 0, 256, 64); c.fillStyle = f; c.font = "800 40px 'Rubik Variable', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(w, i * 256 + 128, 35, 232); }); });
  boards.wrapS = THREE.RepeatWrapping; const tiers: THREE.Texture[] = [];
  const side = (len: number, x: number, z: number, turn: number, low: boolean) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = turn;
    const b = boards.clone(); b.repeat.set(len / 52, 1); b.offset.x = (x + z) * 0.01; const ad = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.05), new THREE.MeshBasicMaterial({ map: b })); ad.position.set(0, 0.53, 0); g.add(ad);
    if (!low) {
      for (const [d, h, s] of [[3, 1.5, 15], [17.5, 13.5, 18]]) {
        const m = crowd.clone(); m.repeat.set(len / 22, s / 11); tiers.push(m); const p = new THREE.Mesh(new THREE.PlaneGeometry(len + d * 1.7, s), new THREE.MeshBasicMaterial({ map: m, color: d > 5 ? "#8086a0" : "#b9bdcb" })); p.rotation.x = -0.9; p.position.set(0, h + s * 0.31, -d - s * 0.39); g.add(p);
        const w = new THREE.Mesh(new THREE.PlaneGeometry(len + d * 1.7, 2.2), new THREE.MeshBasicMaterial({ color: "#1b1f42" })); w.position.set(0, h - 0.8, -d + 0.2); g.add(w);
        const light = new THREE.Mesh(new THREE.PlaneGeometry(len + d * 1.7, 0.16), new THREE.MeshBasicMaterial({ color: "#ffd66b" })); light.position.set(0, h + 0.35, -d + 0.25); g.add(light);
      }
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(len + 40, 20), new THREE.MeshBasicMaterial({ color: "#0a0e26", side: 2 })); roof.rotation.x = Math.PI / 2 - 0.1; roof.position.set(0, 29, -27); g.add(roof);
      const lamps = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.92, 0.7), new THREE.MeshBasicMaterial({ color: "#fffbe8" })); lamps.position.set(0, 27.6, -17.4); g.add(lamps);
    }
    scene.add(g);
  };
  side(114, 0, -38.6, 0, false); side(78, -57.6, 0, Math.PI / 2, false); side(78, 57.6, 0, -Math.PI / 2, false); side(114, 0, 38.9, Math.PI, true);
  const glow = canvas(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,252,235,1)"); g.addColorStop(0.25, "rgba(255,250,225,.55)"); g.addColorStop(1, "rgba(255,250,225,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  for (const x of [-44, -15, 15, 44]) { const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); l.position.set(x, 27, -55); l.scale.set(15, 15, 1); scene.add(l); }
  const track = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), new THREE.MeshLambertMaterial({ color: "#20603a" })); track.rotation.x = -Math.PI / 2; track.position.y = -0.05; scene.add(track);
  for (const x of [-12, 12]) { const b = new THREE.Mesh(new THREE.BoxGeometry(9, 2, 1.4), new THREE.MeshLambertMaterial({ color: x < 0 ? home.shirt : away.shirt })); b.position.set(x, 1, -37.4); b.scale.z = 0.6; void b; }
  return tiers;
}
function goals(scene: THREE.Scene) {
  const white = new THREE.MeshLambertMaterial({ color: "#ffffff", emissive: "#666666" }), post = (x: number, y: number, z: number, l: number, axis: "y" | "z") => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, l, 10), white); m.position.set(x, y, z); if (axis === "z") m.rotation.x = Math.PI / 2; scene.add(m); };
  const nets: THREE.LineSegments[] = [], w = FIELD.post, h = FIELD.bar;
  for (const s of [-1, 1]) {
    const x = s * FIELD.x, pts: number[] = []; post(x, h / 2, -w, h, "y"); post(x, h / 2, w, h, "y"); post(x, h, 0, w * 2 + 0.15, "z");
    for (let z = -w; z <= w + 0.01; z += w / 13) pts.push(0, h, z, s * 0.9, h, z, s * 0.9, h, z, s * 2, 0, z);
    for (let k = 0; k <= 11; k++) { const y = h - (h * k) / 11, bx = s * (0.9 + (1.1 * k) / 11); pts.push(bx, y, -w, bx, y, w); for (const z of [-w, w]) pts.push(0, y, z, bx, y, z); }
    for (const z of [-w, w]) for (let k = 1; k < 5; k++) pts.push(s * 0.4 * k, 0, z, s * 0.22 * k, h, z);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); const net = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.42 })); net.position.x = x; scene.add(net); nets.push(net);
    for (const z of [-FIELD.y, FIELD.y]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 5), white); f.position.set(x, 0.75, z); scene.add(f); const c = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.35), new THREE.MeshBasicMaterial({ color: "#ffc72e", side: 2 })); c.position.set(x - s * 0.25, 1.3, z); scene.add(c); }
  }
  return nets;
}
export interface Look { kits: [Kit, Kit]; numbers: [number[], number[]]; seat: 0 | 1 }
export type View = "play" | "scorer" | "replay";
export class Scene {
  private r: THREE.WebGLRenderer; private s = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(27, 2, 1, 260); private men: Squad; private nets: THREE.LineSegments[]; private tiers: THREE.Texture[];
  private ball: THREE.Mesh; private ballShadow: THREE.Mesh; private trail: THREE.Mesh; private trailAt: THREE.Vector3[] = []; private mark: THREE.Mesh; private ring: THREE.Mesh; private foe: THREE.Mesh; private aim: THREE.Mesh; private card: THREE.Mesh;
  private pos = new Float32Array(23 * 5); private gait = new Float32Array(23); private who = new Int16Array(22).fill(-1); private b = new THREE.Vector3(); private look = new THREE.Vector3(); private eye = new THREE.Vector3(); private fresh = true; private spin = new THREE.Vector3(); ratio: number; private slow = 0; private frames = 0; private zoom = 1; private bulge = [0, 0]; private view: View = "play";
  fps = 60;
  constructor(private el: HTMLCanvasElement, private d: Look) {
    this.ratio = Math.min(devicePixelRatio || 1, 2);
    this.r = new THREE.WebGLRenderer({ canvas: el, antialias: true, stencil: true, powerPreference: "high-performance" }); this.r.setPixelRatio(this.ratio);
    const s = this.s; s.background = new THREE.Color("#080d27"); s.fog = new THREE.Fog("#0c1433", 95, 210);
    s.add(new THREE.HemisphereLight("#f3f6ff", "#3c6b3a", 2.3)); const sun = new THREE.DirectionalLight("#fff6de", 1.9); sun.position.set(-30, 60, 40); s.add(sun);
    s.add(pitch(this.r.capabilities.maxTextureSize)); this.tiers = stadium(s, d.kits[0], d.kits[1]); this.nets = goals(s);
    const digits = canvas(1280, 1280, (c) => { c.fillStyle = "#fff"; c.font = "800 100px 'Rubik Variable', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; for (let n = 1; n < 100; n++) c.fillText(String(n), (n % 10) * 128 + 64, Math.floor(n / 10) * 128 + 70, 112); }); digits.colorSpace = THREE.NoColorSpace;
    this.men = new Squad(digits); s.add(this.men.shadow, this.men.mesh);
    this.men.dress(REF, [SKIN, "#111116", "#e8e8e8", "#111116", "#111116", "#111116", HAIR, SKIN], "#111116", 0);
    const skin = canvas(256, 128, (c) => { c.fillStyle = "#fff"; c.fillRect(0, 0, 256, 128); c.fillStyle = "#16142b"; for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) { c.beginPath(); for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; c.lineTo(x * 51 + 25 + (y % 2) * 25 + Math.cos(a) * 11, 22 + y * 42 + Math.sin(a) * 10); } c.fill(); } });
    const flat = (g: THREE.BufferGeometry, color: string, opacity: number) => { const m = new THREE.Mesh(g.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: 2 })); m.renderOrder = 2; s.add(m); return m; };
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 14), new THREE.MeshLambertMaterial({ map: skin, emissive: "#555555", emissiveMap: skin })); s.add(this.ball); this.ballShadow = flat(new THREE.CircleGeometry(0.2, 16), "#02120a", 0.5);
    this.trail = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.3, side: 2, depthWrite: false })); this.trail.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12 * 2 * 3), 3)); this.trail.geometry.setIndex(Array.from({ length: 11 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat()); this.trail.frustumCulled = false; s.add(this.trail);
    this.mark = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.48, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: "#ffc72e" })); s.add(this.mark);
    this.ring = flat(new THREE.RingGeometry(0.62, 0.82, 28), "#ffc72e", 0.95); this.foe = flat(new THREE.RingGeometry(0.6, 0.72, 24), "#ffffff", 0.5);
    const arrow = new THREE.Shape([[0.6, -0.16], [2.8, -0.16], [2.8, -0.5], [3.9, 0], [2.8, 0.5], [2.8, 0.16], [0.6, 0.16]].map(([x, y]) => new THREE.Vector2(x, y))); this.aim = flat(new THREE.ShapeGeometry(arrow), "#ffc72e", 0.85);
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.28), new THREE.MeshBasicMaterial({ color: "#ffd400", side: 2 })); this.card.visible = false; s.add(this.card);
  }
  size(w: number, h: number) { this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  jump() { this.fresh = true; this.trailAt = []; }
  setView(v: View) { if (v !== this.view) { this.view = v; this.fresh = true; } }
  /** Puts a player in the right shirt. Called again when a substitute comes on. */
  private dress(i: number, who: number) {
    const t = i < 11 ? 0 : 1, kit = this.d.kits[t], gk = i % 11 === 0, top = gk ? ["#27d17f", "#ff8a1f"][t] : kit.shirt; this.who[i] = who;
    this.men.dress(i, [SKIN, top, gk ? "#16142b" : kit.trim, gk ? "#16142b" : kit.trim, top, ["#e8e8ee", "#ffd447", "#ff5a3c", "#1a1a22", "#6be0ff"][(who * 7 + t) % 5], HAIR, gk ? "#f4f4f4" : SKIN], gk ? "#16142b" : kit.trim, this.d.numbers[t][who] ?? who + 1);
  }
  /** Draws the match. dt is seconds since the last picture. */
  draw(a: Float64Array, z: Float64Array, k: number, dt: number) {
    const M = () => new THREE.Matrix4(), root = M(), hips = M(), chest = M(), m = M(), n = M(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), tick = z[T.tick] + k, ph = z[T.phase], mix = (i: number) => a[i] + (z[i] - a[i]) * k, fast = Math.min(1, dt * 16);
    const joint = (out: THREE.Matrix4, parent: THREE.Matrix4, b: number, from: number, rx: number, ry: number, rz: number) => { m.compose(v.set(REST[b][0] - REST[from][0], REST[b][1] - REST[from][1], REST[b][2] - REST[from][2]), q.setFromEuler(e.set(rx, ry, rz, "YXZ")), one); return out.multiplyMatrices(parent, m); };
    const refX = z[T.bx] * 0.86 - 6 * Math.sign(z[T.bx] || 1), refY = z[T.by] * 0.6 + (z[T.by] > 0 ? -7 : 7);
    for (let i = 0; i < 23; i++) {
      const ref = i === REF, p = P(i), o = i * 5; let act = ref ? 0 : z[p + PL.act]; const t = ref ? 0 : z[p + PL.t] - k;
      if (!ref && this.who[i] !== z[p + PL.who]) { this.dress(i, z[p + PL.who]); }
      const tx = ref ? refX : mix(p), tz = ref ? refY : mix(p + 1), far = Math.abs(tx - this.pos[o]) + Math.abs(tz - this.pos[o + 1]), jump = this.fresh || far > (ref ? 30 : 4), px = this.pos[o], pz = this.pos[o + 1], lag = jump ? 1 : ref ? Math.min(1, dt * 1.1) : 1 - Math.pow(0.000001, dt * 1.7);
      this.pos[o] += (tx - px) * lag; this.pos[o + 1] += (tz - pz) * lag;
      const sp = ref ? (jump || dt <= 0 ? 0 : Math.min(8, Math.hypot(this.pos[o] - px, this.pos[o + 1] - pz) / dt)) : Math.sqrt(z[p + PL.vx] ** 2 + z[p + PL.vy] ** 2), want = ref ? Math.atan2(z[T.bx] - this.pos[o], z[T.by] - this.pos[o + 1]) : Math.atan2(z[p + PL.fx], z[p + PL.fy]);
      let da = (want - this.pos[o + 2]) % TAU; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU; this.pos[o + 2] += da * (jump ? 1 : fast);
      this.pos[o + 3] += (Math.min(sp / 8.5, 1.25) - this.pos[o + 3]) * Math.min(1, dt * 9); const run = this.pos[o + 3]; if (sp > 0.4) this.gait[i] += dt * (5.2 + sp * 1.32);
      const g = this.gait[i], S = Math.sin(g), C = Math.cos(g), idle = 1 - Math.min(1, run * 3), breath = Math.sin(tick * 0.09 + i) * idle;
      // Running: the knee folds as the leg swings through and straightens to land, and the arms go the other way.
      let lean = 0.04 + run * 0.24, h = 0.96 - 0.02 * run + Math.abs(C) * 0.055 * run, roll = 0, twist = S * 0.22 * run, bank = Math.max(-0.35, Math.min(0.35, -da * run * 0.8)), legR = -S * run * 0.98 - run * 0.12, legL = S * run * 0.98 - run * 0.12, kneeR = 0.1 + run * (0.35 + Math.max(0, C) * 1.45), kneeL = 0.1 + run * (0.35 + Math.max(0, -C) * 1.45), armR = S * run * 1.05, armL = -S * run * 1.05, out = 0.14 + run * 0.05, bend = 0.22 + run * 1.25, toe = 0.15 * run, spine = 0.05 + breath * 0.015, nod = -lean * 0.55, wide = 0.05 + idle * 0.05, side = 0;
      if (act === ACT.kick) { const w = Math.min(1, Math.max(0, 1 - t / 9)); if (w < 0.3) { legR = 0.95 * (w / 0.3); kneeR = 1.6 * (w / 0.3); } else { const u = (w - 0.3) / 0.7; legR = 0.95 - 2.35 * Math.min(1, u * 1.7) + Math.max(0, u - 0.6) * 1.6; kneeR = Math.max(0.05, 1.6 - u * 3.4); } legL = 0.15; kneeL = 0.25; lean = -0.12 + w * 0.25; twist = 0.5 - w * 0.95; out = 0.85; armL = -1.0; armR = 0.7; bend = 0.45; }
      else if (act === ACT.tackle) { legR = -1.05; kneeR = 0.15; legL = 0.55; kneeL = 0.85; lean = 0.1; out = 0.75; h = 0.82; armR = 0.6; armL = -0.5; }
      else if (act === ACT.slide) { h = 0.3; lean = -0.95; legR = -0.62; kneeR = 0.05; legL = -0.95; kneeL = 1.9; out = 0.7; armR = 0.9; armL = 0.9; bend = 0.3; nod = 0.6; }
      else if (act === ACT.down) { const w = Math.min(1, Math.max(0, t) / 9); h = 0.96 - 0.8 * w; lean = 1.42 * w; legR = 0.2 * w; legL = -0.35 * w; kneeR = 0.4 * w; kneeL = 1.1 * w; out = 0.6; armR = armL = -1.9 * w; bend = 1.1; }
      else if (act === ACT.dive) { const w = Math.sin(Math.min(1, (16 - t) / 8) * Math.PI * 0.5), f = z[p + PL.ay] * (Math.sin(want) >= 0 ? 1 : -1); roll = -f * 1.42 * w; h = 0.9 + Math.sin(Math.min(1, (16 - t) / 15) * Math.PI) * 0.5 - w * 0.42; armR = armL = -3.0; out = 0.05; bend = 0; legR = 0.25; legL = -0.45; kneeL = 0.9; kneeR = 0.15; lean = 0.05; }
      else if (act === ACT.hold) { armR = armL = -0.85; bend = 1.15; out = -0.12; }
      else if (act === ACT.joy) { const w = Math.sin(tick * 0.25); armR = -2.75 + w * 0.2; armL = -2.75 - w * 0.2; out = 0.55; bend = 0.25; nod = -0.35; }
      else if (act === ACT.head) { h += Math.sin((Math.max(0, t) / 10) * Math.PI) * 0.6; lean = 0.32 - (t / 10) * 0.6; nod = 0.35; out = 0.8; kneeR = kneeL = 0.7; }
      else if (i % 11 === 0 && !ref && sp < 3) { h -= 0.1; lean = 0.24; legR = legL = -0.42; kneeR = kneeL = 0.75; armR = armL = -0.45; out = 0.5; bend = 0.65; wide = 0.18; nod = -0.15; }
      if (!ref && ph === PHASE.goal && act !== ACT.joy && (i < 11 ? 0 : 1) === z[T.side]) { nod = 0.5; armR = armL = 0.1; } // the side that conceded
      if (!ref && i === z[T.taker] && (ph === PHASE.throwIn || (z[T.kicker] === i && z[T.age] < 8 && Math.abs(a[P(i) + 1]) > 32.5))) { armR = armL = ph === PHASE.throwIn ? -2.95 : -1.9; out = -0.1; bend = 0.45; spine = -0.15; act = -1; }
      if (!ref && z[p + PL.off]) h = -60;
      root.compose(v.set(this.pos[o], 0, this.pos[o + 1]), q.setFromEuler(e.set(0, this.pos[o + 2], 0)), one); root.scale(v.set(SIZE, SIZE, SIZE));
      m.compose(v.set(side, h, 0), q.setFromEuler(e.set(lean, twist * -0.4, roll + bank, "ZXY")), one); hips.multiplyMatrices(root, m); this.men.bone(i, 0, hips);
      joint(chest, hips, 1, 0, spine, twist, 0); this.men.bone(i, 1, chest); this.men.bone(i, 2, joint(n, chest, 2, 1, nod, -twist * 0.8, 0));
      for (const r of [0, 1]) {
        const x = r ? 1 : -1, arm = M(), leg = M(); this.men.bone(i, BONE.armL + r, joint(arm, chest, BONE.armL + r, 1, r ? armR : armL, 0, x * out)); this.men.bone(i, BONE.foreL + r, joint(n, arm, BONE.foreL + r, BONE.armL + r, -bend, 0, 0));
        this.men.bone(i, BONE.thighL + r, joint(leg, hips, BONE.thighL + r, 0, (r ? legR : legL) - lean * 0.75, 0, x * wide)); const shin = joint(n, leg, BONE.shinL + r, BONE.thighL + r, r ? kneeR : kneeL, 0, 0).clone(); this.men.bone(i, BONE.shinL + r, shin); this.men.bone(i, BONE.footL + r, joint(n, shin, BONE.footL + r, BONE.shinL + r, toe - ((r ? legR : legL) + (r ? kneeR : kneeL)) * 0.45, 0, 0));
      }
    }
    m.makeScale(0, 0, 0); for (let b = 0; b < 13; b++) this.men.bone(23, b, m); this.men.commit();
    const bx = mix(T.bx), bz = mix(T.by), by = mix(T.bz) + 0.18, near = this.fresh || Math.abs(bx - this.b.x) + Math.abs(bz - this.b.z) > 5 ? 1 : 1 - Math.pow(0.0000001, dt * 2.2); this.b.set(this.b.x + (bx - this.b.x) * near, this.b.y + (by - this.b.y) * near, this.b.z + (bz - this.b.z) * near);
    this.ball.position.copy(this.b); this.spin.set(z[T.bvy], 0, -z[T.bvx]); const w = this.spin.length(); if (w > 0.1) this.ball.rotateOnWorldAxis(this.spin.divideScalar(w), w * dt * 3);
    const up = this.b.y - 0.18; this.ballShadow.position.set(this.b.x + up * 0.45, 0.024, this.b.z - up * 0.42); this.ballShadow.scale.setScalar(1 + up * 0.08); (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = 0.5 / (1 + up * 0.25);
    // A streak behind a hard shot.
    this.trailAt.unshift(this.b.clone()); this.trailAt.length = Math.min(this.trailAt.length, 12); const hot = z[T.owner] < 0 && w > 20 && this.trailAt.length > 3; this.trail.visible = hot; if (hot) { const at = this.trail.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < 12; i++) { const c = this.trailAt[Math.min(i, this.trailAt.length - 1)], r = 0.16 * (1 - i / 12); at.setXYZ(i * 2, c.x, c.y + r, c.z); at.setXYZ(i * 2 + 1, c.x, c.y - r, c.z); } at.needsUpdate = true; }
    for (const s of [0, 1]) { const end = s ? 1 : -1; if (ph === PHASE.goal && Math.sign(z[T.bx]) === end && z[T.timer] < 3) this.bulge[s] = 1; this.bulge[s] *= Math.pow(0.12, dt); this.nets[s].scale.x = 1 + this.bulge[s] * 0.35 * (1 + Math.sin(tick * 0.9) * 0.3); }
    const excited = ph === PHASE.goal; this.tiers.forEach((x, i) => { x.offset.y = excited ? Math.abs(Math.sin(tick * 0.22 + i)) * 0.035 : Math.sin(tick * 0.03 + i) * 0.002; });
    const live = this.view === "play", me = z[T.active + this.d.seat], you = z[T.active + 1 - this.d.seat], show = live && ph !== PHASE.goal && ph !== PHASE.half && ph !== PHASE.full;
    this.mark.visible = this.ring.visible = this.foe.visible = show; this.mark.position.set(this.pos[me * 5], 2.62 + Math.sin(tick * 0.2) * 0.06, this.pos[me * 5 + 1]); this.mark.rotation.y = tick * 0.05; this.ring.position.set(this.pos[me * 5], 0.028, this.pos[me * 5 + 1]); this.foe.position.set(this.pos[you * 5], 0.027, this.pos[you * 5 + 1]);
    const aiming = live && ph >= PHASE.throwIn && ph <= PHASE.penalty && z[T.side] === this.d.seat && z[T.penKick] === 0; this.aim.visible = aiming; if (aiming) { const p = P(z[T.taker]); this.aim.position.set(z[T.sx], 0.05, z[T.sy]); this.aim.rotation.y = -Math.atan2(z[p + PL.fy], z[p + PL.fx]); }
    this.camera(z, ph, dt); this.fresh = false; this.r.render(this.s, this.cam);
    // Drop the resolution on phones that cannot keep up, so the match stays smooth.
    if (dt > 0 && dt < 0.2) { this.fps += (1 / dt - this.fps) * 0.03; if (++this.frames > 30) { this.slow += dt > 0.024 ? 1 : -0.7; if (this.slow < 0) this.slow = 0; if (this.slow > 35 && this.ratio > 0.8) { this.ratio = Math.max(0.75, this.ratio * 0.78); this.r.setPixelRatio(this.ratio); this.slow = 0; this.size(this.el.clientWidth, this.el.clientHeight); } } }
  }
  private camera(z: Float64Array, ph: number, dt: number) {
    const end = Math.sign(z[T.sx]) || 1, wide = this.cam.aspect > 1.9 ? 1 : this.cam.aspect > 1.4 ? 1.12 : 1.4; let fov = 25 * wide;
    if (this.view === "scorer") { const i = z[T.eventBy] >= 0 && z[T.eventBy] < 22 ? z[T.eventBy] : 9, x = this.pos[i * 5], y = this.pos[i * 5 + 1], c = Math.sign(x) || 1; this.eye.set(x + c * 5.5, 2.1, y + 6.5); const f = this.fresh ? 1 : Math.min(1, dt * 4); this.look.x += (x - this.look.x) * f; this.look.y += (1.35 - this.look.y) * f; this.look.z += (y - this.look.z) * f; this.cam.position.copy(this.eye); this.cam.lookAt(this.look); fov = 30 * wide; }
    else if (this.view === "replay") { const c = Math.sign(this.b.x) || 1; const f = this.fresh ? 1 : Math.min(1, dt * 7); this.look.x += (this.b.x - this.look.x) * f; this.look.y += (Math.min(this.b.y, 2) - this.look.y) * f; this.look.z += (this.b.z - this.look.z) * f; this.cam.position.set(c * 62, 7.5, -13); this.cam.lookAt(this.look); fov = 24 * wide; }
    else if (ph === PHASE.shootout) { this.cam.position.set(end * 27, 5.2, 0.01); this.cam.lookAt(end * 50, 0.9, 0); fov = 27 * wide; }
    else {
      const lead = z[T.owner] >= 0 ? attacks(z, z[T.owner] < 11 ? 0 : 1) * 3.5 : 0, tx = Math.max(-39, Math.min(39, this.b.x + lead)), tz = Math.max(-22, Math.min(18, this.b.z * 0.78)), f = this.fresh ? 1 : 1 - Math.pow(0.03, dt * 1.6), box = Math.max(0, Math.abs(this.b.x) - 26) / 26; this.look.x += (tx - this.look.x) * f; this.look.z += (tz - this.look.z) * f; this.look.y = 0; this.zoom += (1 - box * 0.14 - this.zoom) * Math.min(1, dt * 1.5);
      this.cam.position.set(this.look.x * 0.95, 20.5, this.look.z + 36.5); this.cam.lookAt(this.look.x, 0, this.look.z - 1.6); fov = 25.5 * wide * this.zoom;
    }
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }
  dispose() { this.s.traverse((o: any) => { o.geometry?.dispose?.(); const m = o.material; if (m) { m.map?.dispose?.(); m.dispose?.(); } }); this.r.dispose(); this.r.forceContextLoss(); }
}
void RATE;
