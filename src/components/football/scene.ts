/** Draws a match with three.js. It only reads the match state, so it can never change a result. */
import * as THREE from "three";
import { ACT, attacks, FIELD, P, PHASE, PL, T } from "@/lib/football/engine";
import type { Kit } from "@/lib/football/teams";
const SKIN = "#9a6a48", HAIR = "#1c1410", TAU = Math.PI * 2, SIZE = 1.22;
const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => { const e = document.createElement("canvas"); e.width = w; e.height = h; draw(e.getContext("2d")!); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return t; };
function pitch() {
  const K = 18, W = 113, H = 76, t = canvas(W * K, H * K, (c) => {
    c.fillStyle = "#2f8a3c"; c.fillRect(0, 0, W * K, H * K);
    for (let i = 0; i < 20; i++) { c.fillStyle = i % 2 ? "#37973f" : "#2d8639"; c.fillRect((4 + i * 5.25) * K, 0, 5.25 * K, H * K); }
    for (let i = 0; i < 16000; i++) { c.fillStyle = i % 2 ? "rgba(255,255,220,.05)" : "rgba(0,30,0,.07)"; c.fillRect(Math.random() * W * K, Math.random() * H * K, 2, 5); }
    c.translate((W / 2) * K, (H / 2) * K); c.scale(K, K); c.strokeStyle = c.fillStyle = "rgba(255,255,255,.92)"; c.lineWidth = 0.14;
    c.strokeRect(-52.5, -34, 105, 68); c.beginPath(); c.moveTo(0, -34); c.lineTo(0, 34); c.stroke();
    const ring = (x: number, y: number, r: number, a = 0, b = TAU, fill = false) => { c.beginPath(); c.arc(x, y, r, a, b); if (fill) c.fill(); else c.stroke(); };
    ring(0, 0, 9.15); ring(0, 0, 0.22, 0, TAU, true);
    for (const s of [-1, 1]) {
      c.strokeRect(s > 0 ? 36 : -52.5, -20.16, 16.5, 40.32); c.strokeRect(s > 0 ? 47 : -52.5, -9.16, 5.5, 18.32); ring(s * 41.5, 0, 0.2, 0, TAU, true);
      const a = Math.acos(5.5 / 9.15); if (s > 0) ring(41.5, 0, 9.15, Math.PI - a, Math.PI + a); else ring(-41.5, 0, 9.15, -a, a);
      for (const y of [-34, 34]) ring(s * 52.5, y, 1, s > 0 ? (y > 0 ? Math.PI : Math.PI / 2) : y > 0 ? -Math.PI / 2 : 0, s > 0 ? (y > 0 ? 1.5 * Math.PI : Math.PI) : y > 0 ? 0 : Math.PI / 2);
    }
  });
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map: t })); m.rotation.x = -Math.PI / 2; return m;
}
function stands(scene: THREE.Scene, home: Kit, away: Kit) {
  const crowd = canvas(512, 256, (c) => {
    c.fillStyle = "#171a33"; c.fillRect(0, 0, 512, 256); const cols = [home.shirt, home.shirt, home.trim, "#e9e4d8", "#c8b89a", "#3a4a7a", "#8a2f3b", "#2b2b36", "#ffc72e", away.shirt];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 42; x++) { if (Math.random() < 0.1) continue; const px = x * 12.2 + (y % 2) * 6 + Math.random() * 2, py = y * 16; c.fillStyle = cols[Math.floor(Math.random() * cols.length)]; c.fillRect(px, py + 7, 9, 9); c.fillStyle = SKIN; c.beginPath(); c.arc(px + 4.5, py + 4.5, 3.4, 0, 7); c.fill(); }
  });
  crowd.wrapS = crowd.wrapT = THREE.RepeatWrapping;
  const boards = canvas(1024, 64, (c) => { [["#ffc72e", "#16142b", "Sitta"], ["#16142b", "#ffc72e", "sittagames"], ["#d62f1f", "#ffffff", "Sitta"], ["#10255f", "#ffffff", "Sitta Football"]].forEach(([b, f, w], i) => { c.fillStyle = b; c.fillRect(i * 256, 0, 256, 64); c.fillStyle = f; c.font = "800 40px 'Rubik Variable', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(w, i * 256 + 128, 35, 236); }); });
  boards.wrapS = THREE.RepeatWrapping;
  const side = (len: number, x: number, z: number, turn: number, low: boolean) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = turn;
    const b = boards.clone(); b.repeat.set(Math.round(len / 24), 1); const ad = new THREE.Mesh(new THREE.PlaneGeometry(len, 1), new THREE.MeshBasicMaterial({ map: b })); ad.position.set(0, 0.5, 0); g.add(ad);
    if (!low) for (const [d, h, s] of [[3, 1.4, 15], [18, 13, 17]]) {
      const m = crowd.clone(); m.repeat.set(len / 26, s / 13); const p = new THREE.Mesh(new THREE.PlaneGeometry(len + d, s), new THREE.MeshBasicMaterial({ map: m, color: d > 5 ? "#8f93a8" : "#c2c4cf" })); p.rotation.x = -0.92; p.position.set(0, h + s * 0.3, -d - s * 0.4); g.add(p);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(len + d, 1.8), new THREE.MeshBasicMaterial({ color: "#23264a" })); w.position.set(0, h - 0.6, -d + 0.2); g.add(w);
    }
    scene.add(g);
  };
  side(114, 0, -38.5, 0, false); side(78, -57.5, 0, Math.PI / 2, false); side(78, 57.5, 0, -Math.PI / 2, false); side(114, 0, 38.8, Math.PI, true);
  const track = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), new THREE.MeshLambertMaterial({ color: "#1f5a30" })); track.rotation.x = -Math.PI / 2; track.position.y = -0.05; scene.add(track);
}
function goals(scene: THREE.Scene) {
  const white = new THREE.MeshLambertMaterial({ color: "#ffffff" }), post = (x: number, y: number, z: number, l: number, axis: "y" | "z") => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, l, 8), white); m.position.set(x, y, z); if (axis === "z") m.rotation.x = Math.PI / 2; scene.add(m); };
  const pts: number[] = [], w = FIELD.post, h = FIELD.bar;
  for (const s of [-1, 1]) {
    const x = s * FIELD.x, back = x + s * 2; post(x, h / 2, -w, h, "y"); post(x, h / 2, w, h, "y"); post(x, h, 0, w * 2 + 0.14, "z");
    for (let z = -w; z <= w + 0.01; z += w / 9) pts.push(x, h, z, x + s * 0.9, h, z, x + s * 0.9, h, z, back, 0, z);
    for (let k = 0; k <= 8; k++) { const y = h - (h * k) / 8, bx = x + s * (0.9 + (1.1 * k) / 8); pts.push(bx, y, -w, bx, y, w); for (const z of [-w, w]) pts.push(x, y, z, bx, y, z); }
    for (const z of [-w, w]) for (let k = 1; k < 4; k++) pts.push(x + s * 0.45 * k, 0, z, x + s * 0.3 * k, h, z);
    for (const z of [-FIELD.y, FIELD.y]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 5), white); f.position.set(x, 0.75, z); scene.add(f); const c = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.35), new THREE.MeshBasicMaterial({ color: "#d62f1f", side: 2 })); c.position.set(x - s * 0.25, 1.3, z); scene.add(c); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.45 })));
}
/** Body parts, each drawn for all players in one go. */
const PARTS = ["torso", "head", "hair", "sleeve", "arm", "shorts", "thigh", "shin", "boot"] as const; type Part = (typeof PARTS)[number];
const PER: Record<Part, number> = { torso: 1, head: 1, hair: 1, sleeve: 2, arm: 2, shorts: 2, thigh: 2, shin: 2, boot: 2 };
export interface Look { kits: [Kit, Kit]; numbers: [number[], number[]]; seat: 0 | 1 }
export class Scene {
  private r: THREE.WebGLRenderer; private s = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(27, 2, 1, 260); private mesh = {} as Record<Part, THREE.InstancedMesh>;
  private shadow: THREE.InstancedMesh; private digits: THREE.InstancedMesh; private ball: THREE.Mesh; private mark: THREE.Mesh; private ring: THREE.Mesh; private aim: THREE.Mesh;
  private pos = new Float32Array(22 * 5); private gait = new Float32Array(22); private b = new THREE.Vector3(); private look = new THREE.Vector3(0, 0, 0); private fresh = true; private spin = new THREE.Vector3(); private ratio: number; private slow = 0; private frames = 0;
  constructor(private el: HTMLCanvasElement, private d: Look) {
    this.ratio = Math.min(devicePixelRatio || 1, 2);
    this.r = new THREE.WebGLRenderer({ canvas: el, antialias: this.ratio < 2, powerPreference: "high-performance" }); this.r.setPixelRatio(this.ratio);
    const s = this.s; s.background = new THREE.Color("#0c1433"); s.fog = new THREE.Fog("#0c1433", 90, 190);
    s.add(new THREE.HemisphereLight("#f3f6ff", "#3c6b3a", 2.1)); const sun = new THREE.DirectionalLight("#fff6de", 1.9); sun.position.set(-30, 60, 40); s.add(sun);
    s.add(pitch()); stands(s, d.kits[0], d.kits[1]); goals(s);
    const geo: Record<Part, THREE.BufferGeometry> = {
      torso: new THREE.CylinderGeometry(0.235, 0.17, 0.6, 10).scale(1, 1, 0.62), head: new THREE.SphereGeometry(0.125, 10, 8).scale(0.92, 1.1, 1), hair: new THREE.SphereGeometry(0.134, 10, 6, 0, TAU, 0, Math.PI * 0.52).scale(0.95, 1.1, 1.02),
      sleeve: new THREE.CylinderGeometry(0.075, 0.07, 0.26, 7).translate(0, -0.12, 0), arm: new THREE.CylinderGeometry(0.048, 0.036, 0.3, 6).translate(0, -0.15, 0),
      shorts: new THREE.CylinderGeometry(0.115, 0.125, 0.3, 8).translate(0, -0.12, 0), thigh: new THREE.CylinderGeometry(0.082, 0.062, 0.24, 7).translate(0, -0.34, 0), shin: new THREE.CylinderGeometry(0.066, 0.045, 0.42, 7).translate(0, -0.2, 0), boot: new THREE.BoxGeometry(0.1, 0.085, 0.27).translate(0, -0.42, 0.06),
    };
    const keepers = ["#1fc979", "#ff8a1f"], mat = () => new THREE.MeshLambertMaterial();
    for (const k of PARTS) {
      const m = (this.mesh[k] = new THREE.InstancedMesh(geo[k], mat(), 22 * PER[k])); m.frustumCulled = false; s.add(m);
      for (let i = 0; i < 22; i++) for (let j = 0; j < PER[k]; j++) { const t = i < 11 ? 0 : 1, kit = d.kits[t], gk = i % 11 === 0, c = k === "torso" || k === "sleeve" ? (gk ? keepers[t] : kit.shirt) : k === "shorts" ? (gk ? "#16142b" : kit.trim) : k === "shin" ? (gk ? keepers[t] : kit.shirt) : k === "boot" ? "#111118" : k === "hair" ? HAIR : gk && k === "arm" ? keepers[t] : SKIN; m.setColorAt(i * PER[k] + j, new THREE.Color(c)); }
    }
    this.shadow = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#04140a", transparent: true, opacity: 0.32, depthWrite: false }), 23); this.shadow.frustumCulled = false; s.add(this.shadow);
    const atlas = canvas(640, 640, (c) => { c.fillStyle = "#fff"; c.font = "800 46px 'Rubik Variable', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; for (let n = 0; n < 100; n++) c.fillText(String(n), (n % 10) * 64 + 32, Math.floor(n / 10) * 64 + 35); });
    const plane = new THREE.PlaneGeometry(0.34, 0.34), off = new Float32Array(44); for (let i = 0; i < 22; i++) { const n = d.numbers[i < 11 ? 0 : 1][i % 11] % 100; off[i * 2] = (n % 10) / 10; off[i * 2 + 1] = 0.9 - Math.floor(n / 10) / 10; }
    plane.setAttribute("aOff", new THREE.InstancedBufferAttribute(off, 2));
    const dm = new THREE.MeshBasicMaterial({ map: atlas, transparent: true, alphaTest: 0.35 }); dm.onBeforeCompile = (x) => { x.vertexShader = "attribute vec2 aOff;\n" + x.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vMapUv * 0.1 + aOff;"); };
    this.digits = new THREE.InstancedMesh(plane, dm, 22); this.digits.frustumCulled = false; for (let i = 0; i < 22; i++) this.digits.setColorAt(i, new THREE.Color(i % 11 === 0 ? "#16142b" : d.kits[i < 11 ? 0 : 1].trim)); s.add(this.digits);
    const skin = canvas(256, 128, (c) => { c.fillStyle = "#fff"; c.fillRect(0, 0, 256, 128); c.fillStyle = "#16142b"; for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) { c.beginPath(); for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; c.lineTo(x * 51 + 25 + (y % 2) * 25 + Math.cos(a) * 12, 22 + y * 42 + Math.sin(a) * 11); } c.fill(); } });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshLambertMaterial({ map: skin })); s.add(this.ball);
    this.mark = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: "#ffc72e" })); s.add(this.mark);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55 })); s.add(this.ring);
    const arrow = new THREE.Shape([[0, -0.18], [2.6, -0.18], [2.6, -0.55], [3.8, 0], [2.6, 0.55], [2.6, 0.18], [0, 0.18]].map(([x, y]) => new THREE.Vector2(x, y))); this.aim = new THREE.Mesh(new THREE.ShapeGeometry(arrow).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffc72e", transparent: true, opacity: 0.85, side: 2 })); s.add(this.aim);
  }
  size(w: number, h: number) { this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = this.cam.aspect > 1.9 ? 27 : this.cam.aspect > 1.4 ? 31 : 40; this.cam.updateProjectionMatrix(); }
  jump() { this.fresh = true; }
  /** Draws the match. dt is seconds since the last picture. */
  draw(a: Float64Array, z: Float64Array, k: number, dt: number) {
    const m = new THREE.Matrix4(), root = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), tick = z[T.tick] + k, ph = z[T.phase], full = new THREE.Matrix4();
    const mix = (i: number) => a[i] + (z[i] - a[i]) * k;
    const put = (part: Part, i: number, j: number, parent: THREE.Matrix4, x: number, y: number, zz: number, rx: number, rz = 0) => { m.compose(v.set(x, y, zz), q.setFromEuler(e.set(rx, 0, rz)), one); full.multiplyMatrices(parent, m); this.mesh[part].setMatrixAt(i * PER[part] + j, full); return full; };
    for (let i = 0; i < 22; i++) {
      const p = P(i), o = i * 5, act = z[p + PL.act], t = z[p + PL.t], tx = mix(p), tz = mix(p + 1), lag = this.fresh || Math.abs(tx - this.pos[o]) + Math.abs(tz - this.pos[o + 1]) > 3 ? 1 : 1 - Math.pow(0.00001, dt * 1.6);
      this.pos[o] += (tx - this.pos[o]) * lag; this.pos[o + 1] += (tz - this.pos[o + 1]) * lag;
      const sp = Math.sqrt(z[p + PL.vx] ** 2 + z[p + PL.vy] ** 2), want = Math.atan2(z[p + PL.fx], z[p + PL.fy]); let da = (want - this.pos[o + 2]) % TAU; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU; this.pos[o + 2] += da * (this.fresh ? 1 : Math.min(1, dt * 16));
      this.pos[o + 3] += (Math.min(sp / 7, 1.2) - this.pos[o + 3]) * Math.min(1, dt * 10); const run = this.pos[o + 3]; this.gait[i] += dt * (4 + sp * 1.55) * (sp > 0.4 ? 1 : 0.0);
      const g = this.gait[i], sw = Math.sin(g) * run * 0.95; let lean = run * 0.2, h = 0.9 + Math.abs(Math.cos(g)) * 0.05 * run, roll = 0, legR = sw, legL = -sw, kneeR = Math.max(0, -Math.cos(g)) * run * 1.5 + 0.08, kneeL = Math.max(0, Math.cos(g)) * run * 1.5 + 0.08, armR = -sw * 0.9, armL = sw * 0.9, out = 0.12, bend = 0.25 + run * 1.1;
      if (act === ACT.kick) { const w = 1 - t / 9; legR = w < 0.35 ? 0.6 : -1.5 + w * 0.7; kneeR = w < 0.35 ? 1.2 : 0.1; lean = -0.12; out = 0.7; armL = -0.8; }
      else if (act === ACT.tackle) { legR = -1.1; kneeR = 0.1; legL = 0.5; kneeL = 0.7; lean = -0.15; out = 0.6; }
      else if (act === ACT.slide) { h = 0.28; lean = -1.15; legR = -1.55 + 1.15; kneeR = 0.05; legL = -0.5; kneeL = 1.3; out = 0.9; armR = armL = 0.6; }
      else if (act === ACT.down) { const w = Math.min(1, t / 8); h = 0.9 - 0.7 * w; lean = 1.35 * w; legR = 0.25; legL = -0.1; kneeR = 0.6 * w; kneeL = 0.3; out = 0.5; }
      else if (act === ACT.dive) { const w = Math.sin(Math.min(1, (16 - t) / 11) * Math.PI * 0.5); const fz = z[p + PL.ay] * (Math.sin(want) >= 0 ? 1 : -1); roll = -fz * 1.35 * w; h = 0.9 + Math.sin(Math.min(1, (16 - t) / 14) * Math.PI) * 0.35 - w * 0.25; armR = armL = -2.9; out = 0.15; bend = 0; legR = 0.2; legL = -0.3; }
      else if (act === ACT.hold) { armR = armL = -1.15; bend = 0.7; out = 0; }
      else if (act === ACT.joy) { armR = armL = -2.7 + Math.sin(tick * 0.3) * 0.2; out = 0.45; bend = 0.2; }
      else if (act === ACT.head) { h += Math.sin((t / 10) * Math.PI) * 0.55; lean = 0.3; out = 0.6; }
      else if (i % 11 === 0 && ph !== PHASE.full) { armR = armL = -0.35 + sw * 0.3; out = 0.45; bend = 0.5; legR += 0.12; legL -= 0.12; h -= 0.05; }
      if ((ph === PHASE.throwIn || (z[T.free] === 1 && z[T.kicker] === i && z[T.age] < 7 && Math.abs(z[T.by]) > 30)) && i === z[T.taker]) { armR = armL = -2.8; out = 0.1; bend = 0.4; legR = 0.15; legL = -0.2; }
      if (z[p + PL.off]) h = -50;
      m.compose(v.set(this.pos[o], 0, this.pos[o + 1]), q.setFromAxisAngle(up, this.pos[o + 2]), one).scale(v.set(SIZE, SIZE, SIZE)); root.copy(m); m.compose(v.set(0, h, 0), q.setFromEuler(e.set(lean, 0, roll, "ZXY")), one); e.order = "XYZ"; root.multiply(m);
      const body = root.clone(); put("torso", i, 0, body, 0, 0.31, 0, 0); put("head", i, 0, body, 0, 0.79, 0.02, -lean * 0.6); put("hair", i, 0, body, 0, 0.81, 0, -lean * 0.6 - 0.25);
      m.compose(v.set(0, 0.36, -0.165), q.setFromAxisAngle(up, Math.PI), one); this.digits.setMatrixAt(i, full.multiplyMatrices(body, m));
      for (const s of [0, 1]) {
        const x = s ? 1 : -1, arm = put("sleeve", i, s, body, x * 0.255, 0.55, 0, s ? armR : armL, x * out).clone(); put("arm", i, s, arm, 0, -0.24, 0, -bend);
        const leg = put("shorts", i, s, body, x * 0.1, 0.04, 0, (s ? legR : legL) - lean, x * 0.04).clone(); put("thigh", i, s, leg, 0, 0, 0, 0); const shin = put("shin", i, s, leg, 0, -0.44, 0, s ? kneeR : kneeL).clone(); put("boot", i, s, shin, 0, 0, 0, 0);
      }
      const lying = act === ACT.down || act === ACT.slide || act === ACT.dive ? 1.7 : 1; m.compose(v.set(this.pos[o] + 0.18, z[p + PL.off] ? -9 : 0.02, this.pos[o + 1] - 0.12), q.identity(), one).scale(v.set(0.42 * lying, 1, 0.34 * lying)); this.shadow.setMatrixAt(i, m);
    }
    const bx = mix(T.bx), bz = mix(T.by), by = mix(T.bz) + 0.2, near = this.fresh || Math.abs(bx - this.b.x) + Math.abs(bz - this.b.z) > 4 ? 1 : 1 - Math.pow(0.000001, dt * 2); this.b.set(this.b.x + (bx - this.b.x) * near, this.b.y + (by - this.b.y) * near, this.b.z + (bz - this.b.z) * near);
    this.ball.position.copy(this.b); this.spin.set(z[T.bvy], 0, -z[T.bvx]); const w = this.spin.length(); if (w > 0.1) this.ball.rotateOnWorldAxis(this.spin.divideScalar(w), w * dt * 3);
    const far = 1 + this.b.y * 0.16; m.makeScale(0.2 * far, 1, 0.17 * far).setPosition(this.b.x + this.b.y * 0.25, 0.021, this.b.z - this.b.y * 0.15); this.shadow.setMatrixAt(22, m);
    for (const k2 of PARTS) this.mesh[k2].instanceMatrix.needsUpdate = true; this.shadow.instanceMatrix.needsUpdate = this.digits.instanceMatrix.needsUpdate = true;
    const me = z[T.active + this.d.seat], you = z[T.active + 1 - this.d.seat], show = ph !== PHASE.goal && ph !== PHASE.half && ph !== PHASE.full;
    this.mark.visible = show; this.mark.position.set(this.pos[me * 5], 2.75 + Math.sin(tick * 0.2) * 0.07, this.pos[me * 5 + 1]); this.mark.rotation.y = tick * 0.05; this.ring.visible = show; this.ring.position.set(this.pos[you * 5], 0.03, this.pos[you * 5 + 1]);
    const aiming = ph >= PHASE.throwIn && ph <= PHASE.penalty && z[T.side] === this.d.seat && z[T.penKick] === 0; this.aim.visible = aiming; if (aiming) { const p = P(z[T.taker]); this.aim.position.set(z[T.sx], 0.05, z[T.sy]); this.aim.rotation.y = -Math.atan2(z[p + PL.fy], z[p + PL.fx]); }
    // A side-on television camera that follows the ball and leans towards the attack.
    const pens = ph === PHASE.shootout, end = Math.sign(z[T.sx]) || 1, lead = z[T.owner] >= 0 ? attacks(z, z[T.owner] < 11 ? 0 : 1) * 3 : 0, tx = pens ? end * 45 : Math.max(-38, Math.min(38, this.b.x + lead)), tz = pens ? 0 : Math.max(-21, Math.min(17, this.b.z * 0.72)), f = this.fresh ? 1 : 1 - Math.pow(0.06, dt * 1.3); this.look.x += (tx - this.look.x) * f; this.look.z += (tz - this.look.z) * f;
    if (pens) { this.cam.position.set(end * 27, 6.5, 0.01); this.cam.lookAt(end * 50, 1, 0); } else { this.cam.position.set(this.look.x * 0.93, 25, this.look.z + 44); this.cam.lookAt(this.look.x, 0, this.look.z - 1.5); }
    this.fresh = false; this.r.render(this.s, this.cam);
    // Drop the resolution on phones that cannot keep up.
    if (dt < 0.2 && ++this.frames > 40) { this.slow += (dt > 0.028 ? 1 : -0.6) * 1; if (this.slow < 0) this.slow = 0; if (this.slow > 60 && this.ratio > 0.8) { this.ratio = Math.max(0.75, this.ratio * 0.8); this.r.setPixelRatio(this.ratio); this.slow = 0; const c = this.el; this.size(c.clientWidth, c.clientHeight); } }
  }
  /** Where a point on the pitch is on the screen, from 0 to 1. */
  project(x: number, y: number, z: number) { const v = new THREE.Vector3(x, y, z).project(this.cam); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 }; }
  dispose() { this.s.traverse((o: any) => { o.geometry?.dispose?.(); const m = o.material; if (m) { m.map?.dispose?.(); m.dispose?.(); } }); this.r.dispose(); }
}
