/** One smooth low-detail footballer, built here in code, that the graphics chip bends for every player at once. */
import * as THREE from "three";
export const MAX = 24;
export const BONES = 13;
export const BONE = { hips: 0, chest: 1, head: 2, armL: 3, armR: 4, foreL: 5, foreR: 6, thighL: 7, thighR: 8, shinL: 9, shinR: 10, footL: 11, footR: 12 } as const;
/** Where each joint sits when the body stands at rest. */
export const REST: [number, number, number][] = [[0, 0.96, 0], [0, 1.13, 0], [0, 1.5, 0.005], [-0.185, 1.42, 0], [0.185, 1.42, 0], [-0.215, 1.15, 0], [0.215, 1.15, 0], [-0.092, 0.92, 0], [0.092, 0.92, 0], [-0.098, 0.5, 0], [0.098, 0.5, 0], [-0.1, 0.09, 0], [0.1, 0.09, 0]];
export const MAT = { skin: 0, shirt: 1, trim: 2, shorts: 3, socks: 4, boots: 5, hair: 6, glove: 7 } as const;
type Ring = [y: number, rx: number, rz: number, cz?: number, cx?: number, bone?: number, bone2?: number, mix?: number];
function geometry() {
  const pos: number[] = [], bone: number[] = [], mat: number[] = [], idx: number[] = [];
  const loft = (m: number, seg: number, rings: Ring[], b: number, cap = true) => {
    const from = pos.length / 3;
    for (const [y, rx, rz, cz = 0, cx = 0, b1 = b, b2 = b1, k = 0] of rings) for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz); bone.push(b1, b2, k); mat.push(m); }
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < seg; i++) { const a = from + r * seg + i, c = from + r * seg + ((i + 1) % seg), up = rings[r + 1][0] > rings[r][0]; if (up) idx.push(a, a + seg, c, c, a + seg, c + seg); else idx.push(a, c, a + seg, c, c + seg, a + seg); }
    if (cap) for (const e of [0, rings.length - 1]) { const [y, , , cz = 0, cx = 0, b1 = b, b2 = b1, k = 0] = rings[e], at = pos.length / 3; pos.push(cx, y, cz); bone.push(b1, b2, k); mat.push(m); const up = rings[1][0] > rings[0][0]; for (let i = 0; i < seg; i++) { const a = from + e * seg + i, c = from + e * seg + ((i + 1) % seg); if ((e === 0) === up) idx.push(at, a, c); else idx.push(at, c, a); } }
  };
  const { hips, chest, head } = BONE;
  loft(MAT.shorts, 12, [[0.8, 0.13, 0.105], [0.88, 0.168, 0.12], [1.0, 0.15, 0.108]], hips);
  loft(MAT.shirt, 14, [[0.87, 0.172, 0.124, 0, 0, hips], [0.96, 0.158, 0.114, 0, 0, hips, chest, 0.15], [1.06, 0.152, 0.108, 0, 0, hips, chest, 0.5], [1.18, 0.17, 0.118, 0.004, 0, chest], [1.3, 0.188, 0.124, 0.006, 0, chest], [1.39, 0.192, 0.106, 0, 0, chest], [1.445, 0.145, 0.082, -0.004, 0, chest], [1.475, 0.078, 0.066, -0.004, 0, chest]], chest, false);
  loft(MAT.trim, 10, [[1.468, 0.082, 0.07, -0.004], [1.49, 0.066, 0.062, -0.002]], chest, false);
  loft(MAT.skin, 8, [[1.44, 0.055, 0.055], [1.5, 0.049, 0.052, 0, 0, chest, head, 0.5], [1.56, 0.05, 0.056, 0.004, 0, head]], chest, false);
  loft(MAT.skin, 12, [[1.525, 0.034, 0.04, 0.034], [1.545, 0.052, 0.062, 0.022], [1.585, 0.067, 0.083, 0.012], [1.63, 0.075, 0.094, 0.006], [1.68, 0.077, 0.096, 0.002], [1.725, 0.07, 0.086, -0.002], [1.76, 0.045, 0.056, -0.006]], head);
  loft(MAT.skin, 4, [[1.598, 0.012, 0.012, 0.1], [1.64, 0.007, 0.01, 0.096]], head); // nose
  loft(MAT.hair, 12, [[1.6, 0.07, 0.07, -0.036], [1.65, 0.082, 0.088, -0.022], [1.695, 0.084, 0.1, -0.006], [1.74, 0.074, 0.09, -0.004], [1.772, 0.05, 0.062, -0.006], [1.787, 0.014, 0.018, -0.006]], head);
  for (const s of [-1, 1]) {
    const arm = s < 0 ? BONE.armL : BONE.armR, fore = arm + 2, th = arm + 4, shin = arm + 6, foot = arm + 8;
    loft(MAT.shirt, 9, [[1.452, 0.038, 0.05, 0, s * 0.165, chest, arm, 0.4], [1.42, 0.062, 0.068, 0, s * 0.188, arm, chest, 0.35], [1.34, 0.064, 0.067, 0, s * 0.2, arm], [1.235, 0.066, 0.068, 0, s * 0.21, arm]], arm, false);
    loft(MAT.trim, 9, [[1.24, 0.067, 0.069, 0, s * 0.21], [1.218, 0.067, 0.069, 0, s * 0.212]], arm, false);
    loft(MAT.skin, 8, [[1.27, 0.045, 0.048, 0, s * 0.208], [1.19, 0.041, 0.043, 0, s * 0.213, arm, fore, 0.2], [1.15, 0.037, 0.039, 0, s * 0.215, arm, fore, 0.5], [1.1, 0.038, 0.038, 0, s * 0.217, fore], [0.99, 0.028, 0.03, 0.002, s * 0.22, fore], [0.93, 0.023, 0.025, 0.004, s * 0.222, fore]], arm, false);
    loft(MAT.glove, 7, [[0.945, 0.024, 0.027, 0.004, s * 0.222], [0.905, 0.02, 0.041, 0.01, s * 0.222], [0.86, 0.017, 0.038, 0.014, s * 0.22], [0.825, 0.011, 0.022, 0.018, s * 0.218]], fore);
    loft(MAT.shorts, 11, [[0.97, 0.082, 0.1, 0, s * 0.082, hips, th, 0.3], [0.88, 0.104, 0.12, 0, s * 0.094, th, hips, 0.25], [0.76, 0.108, 0.121, 0, s * 0.1, th], [0.655, 0.112, 0.124, 0, s * 0.103, th]], th, false);
    loft(MAT.skin, 9, [[0.74, 0.079, 0.087, 0, s * 0.097, th], [0.6, 0.066, 0.073, 0, s * 0.098, th], [0.54, 0.055, 0.061, 0.004, s * 0.098, th, shin, 0.25], [0.5, 0.053, 0.058, 0.006, s * 0.098, th, shin, 0.5], [0.45, 0.05, 0.054, 0, s * 0.098, shin]], th, false);
    loft(MAT.trim, 9, [[0.462, 0.055, 0.059, -0.001, s * 0.098], [0.435, 0.057, 0.061, -0.004, s * 0.098]], shin, false);
    loft(MAT.socks, 9, [[0.437, 0.056, 0.06, -0.004, s * 0.098], [0.36, 0.059, 0.066, -0.013, s * 0.098], [0.27, 0.049, 0.054, -0.01, s * 0.099], [0.16, 0.037, 0.041, -0.002, s * 0.1], [0.1, 0.037, 0.043, 0, s * 0.1, shin, foot, 0.5]], shin, false);
    // The boot is lofted from sole to ankle.
    loft(MAT.boots, 10, [[0.0, 0.036, 0.118, 0.052, s * 0.102], [0.028, 0.045, 0.132, 0.055, s * 0.102], [0.058, 0.044, 0.112, 0.042, s * 0.102], [0.088, 0.041, 0.066, 0.012, s * 0.101], [0.112, 0.041, 0.048, 0, s * 0.1]], foot);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("bone", new THREE.Float32BufferAttribute(bone, 3)); g.setAttribute("mat", new THREE.Float32BufferAttribute(mat, 1)); g.setIndex(idx); g.computeVertexNormals(); g.instanceCount = MAX; return g;
}
const VERTEX = `
precision highp sampler2D;
attribute vec3 bone; attribute float mat; uniform sampler2D bones; uniform sampler2D palette; uniform vec3 sun; uniform float flat_;
varying vec3 vN; varying vec3 vCol; varying vec3 vP; varying vec2 vBack; varying vec3 vInk; varying float vNum; varying float vFog; varying vec3 vView;
mat4 bm(float b){ int x = int(b + 0.5) * 3; vec4 a = texelFetch(bones, ivec2(x, gl_InstanceID), 0), c = texelFetch(bones, ivec2(x + 1, gl_InstanceID), 0), d = texelFetch(bones, ivec2(x + 2, gl_InstanceID), 0); return mat4(a.x, c.x, d.x, 0., a.y, c.y, d.y, 0., a.z, c.z, d.z, 0., a.w, c.w, d.w, 1.); }
void main(){
  mat4 m = bm(bone.x) * (1. - bone.z) + bm(bone.y) * bone.z; vec4 w = m * vec4(position, 1.);
  int k = int(mat + 0.5); vCol = texelFetch(palette, ivec2(k, gl_InstanceID), 0).rgb; vInk = texelFetch(palette, ivec2(8, gl_InstanceID), 0).rgb; vNum = texelFetch(palette, ivec2(9, gl_InstanceID), 0).r * 255.;
  vN = normalize(mat3(m) * normal); vP = position; vBack = k == 1 && normal.z < -0.25 ? vec2(-position.x / 0.25 + 0.5, (position.y - 1.24) / 0.27 + 0.5) : vec2(-1.);
  if (flat_ > 0.5) { float h = max(w.y, 0.); w.xz -= sun.xz / sun.y * h; w.y = 0.022; }
  vec4 v = viewMatrix * w; vFog = -v.z; vView = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * v;
}`;
const FRAGMENT = `
precision highp float; uniform sampler2D digits; uniform vec3 sun; varying vec3 vN; varying vec3 vCol; varying vec3 vP; varying vec2 vBack; varying vec3 vInk; varying float vNum; varying float vFog; varying vec3 vView;
void main(){
  vec3 c = vCol;
  if (vBack.x > 0. && vBack.x < 1. && vBack.y > 0. && vBack.y < 1.) { float n = floor(vNum + 0.5), t = floor(n / 10.); vec2 uv = vec2(mod(n, 10.) + vBack.x, 9. - t + vBack.y) / 10.; c = mix(c, vInk, texture2D(digits, uv).a); }
  c = pow(c, vec3(2.2)); vec3 n = normalize(vN);
  float d = max(dot(n, sun), 0.), up = n.y * 0.5 + 0.5, rim = pow(1. - max(dot(n, vView), 0.), 3.), fill = max(dot(n, normalize(vec3(0.5, 0.35, 0.8))), 0.);
  c *= mix(vec3(0.16, 0.24, 0.16), vec3(0.62, 0.66, 0.78), up) + vec3(1.05, 1., 0.9) * d + vec3(0.32) * fill; c += rim * 0.07;
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;
export class Squad {
  readonly mesh: THREE.Mesh; readonly shadow: THREE.Mesh; private bones: THREE.DataTexture; private palette: THREE.DataTexture; private data = new Float32Array(BONES * 3 * 4 * MAX); private colours = new Uint8Array(10 * 4 * MAX);
  constructor(digits: THREE.Texture) {
    const g = geometry(); this.bones = new THREE.DataTexture(this.data, BONES * 3, MAX, THREE.RGBAFormat, THREE.FloatType); this.palette = new THREE.DataTexture(this.colours, 10, MAX, THREE.RGBAFormat, THREE.UnsignedByteType);
    const sun = new THREE.Vector3(-0.45, 1, 0.42).normalize(), u = () => ({ bones: { value: this.bones }, palette: { value: this.palette }, digits: { value: digits }, sun: { value: sun }, flat_: { value: 0 } });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: u() })); this.mesh.frustumCulled = false;
    const dark = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: "void main(){ gl_FragColor = vec4(0.005, 0.04, 0.012, 0.42); }", uniforms: u(), transparent: true, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp }); dark.uniforms.flat_.value = 1;
    this.shadow = new THREE.Mesh(g, dark); this.shadow.frustumCulled = false; this.shadow.renderOrder = 1;
  }
  /** Colours for one player, in the order of MAT, then the number's colour and the number. */
  dress(i: number, colours: string[], ink: string, number: number) { const c = new THREE.Color(); [...colours, ink].forEach((h, k) => { c.set(h).convertLinearToSRGB(); this.colours.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255], (i * 10 + k) * 4); }); this.colours.set([number, 0, 0, 255], (i * 10 + 9) * 4); this.palette.needsUpdate = true; }
  bone(i: number, b: number, m: THREE.Matrix4) { const [x, y, z] = REST[b], e = m.elements, o = (i * BONES * 3 + b * 3) * 4, d = this.data; for (let r = 0; r < 3; r++) { const a = e[r], c = e[r + 4], f = e[r + 8]; d[o + r * 4] = a; d[o + r * 4 + 1] = c; d[o + r * 4 + 2] = f; d[o + r * 4 + 3] = e[r + 12] - a * x - c * y - f * z; } }
  commit() { this.bones.needsUpdate = true; }
}
