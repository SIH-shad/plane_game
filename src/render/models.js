// You, the cars, the boats and the mini plane, all built from code.
import * as THREE from 'three';
import { Builder, rgb, paintMesh, materials } from './jet.js';
import { COMMON } from './glsl.js';

const DARK = rgb(0x2a2438), GLASS = rgb(0x4a6f9e), GLINT = rgb(0x9cc6e0), WOOD = rgb(0xa8683c), WHITE = rgb(0xe9e3ec), STEEL = rgb(0x8d88a4), RED = rgb(0xd8323a), YELLOW = rgb(0xf2b632);
const PAINTS = [0xd8323a, 0xf2b632, 0x2f8f9e, 0xe9e3ec, 0x5b8a4a, 0xe2762c, 0x6a5aa8].map((c) => rgb(c));
const shape = (fn) => { const b = new Builder(); fn(b); return b.geometry(); };
const cache = {}; const once = (k, fn) => (cache[k] ||= shape(fn));

// ---------- the pilot ----------
export class PersonModel extends THREE.Group {
  constructor(shared, jacket = '#3f93a6') {
    super(); const m = (g) => paintMesh(g, shared); const SUIT = rgb(parseInt(jacket.slice(1), 16)), SUIT2 = rgb(0x33406e), SKIN = rgb(0xc98a5e), HAIR = rgb(0x2b1d2e), SCARF = rgb(0xf4e3c0);
    this.hips = new THREE.Group(); this.add(this.hips);
    this.torso = m(shape((b) => { b.box(0, 0.30, 0, 0.21, 0.29, 0.125, SUIT, SUIT, 1.08); b.box(0, 0.02, 0, 0.205, 0.05, 0.13, DARK); b.box(0, 0.33, 0.2, 0.16, 0.2, 0.08, rgb(0xe07a2c), rgb(0xf2a03c)); b.box(0, 0.61, 0, 0.13, 0.05, 0.13, SCARF); b.box(0.06, 0.5, 0.16, 0.045, 0.16, 0.03, SCARF); })); this.hips.add(this.torso);
    this.head = m(shape((b) => { b.post(0, -0.03, 0.05, 0, 0.055, 0.055, SKIN, 6); b.loft([{ z: -0.12, y: 0.12, w: 0.07, h: 0.09 }, { z: -0.06, y: 0.13, w: 0.105, h: 0.125 }, { z: 0.05, y: 0.14, w: 0.108, h: 0.13 }, { z: 0.10, y: 0.14, w: 0.07, h: 0.09 }], 8, () => SKIN); b.loft([{ z: -0.115, y: 0.215, w: 0.085, h: 0.05 }, { z: -0.07, y: 0.185, w: 0.128, h: 0.105 }, { z: 0.05, y: 0.165, w: 0.138, h: 0.135 }, { z: 0.135, y: 0.155, w: 0.075, h: 0.085 }], 8, (a, i, k) => (k === 1 || k === 2 ? RED : WHITE)); b.box(0, 0.205, -0.115, 0.085, 0.03, 0.025, GLASS, GLINT); b.box(0, 0.055, 0.07, 0.09, 0.05, 0.045, HAIR); })); this.head.position.y = 0.66; this.torso.add(this.head);
    const limb = (len, w, a, c, foot) => shape((b) => { b.box(0, -len / 2, 0, w, len / 2, w * 1.1, a); if (foot) b.box(0, -len + 0.03, -0.05, w * 1.1, 0.06, w * 1.9, c); else b.box(0, -len, 0, w, 0.05, w, c); });
    const joint = (parent, x, y, g) => { const o = m(g); o.position.set(x, y, 0); parent.add(o); return o; };
    const armU = limb(0.29, 0.065, SUIT, SUIT2), armL = limb(0.25, 0.055, SUIT2, SKIN), legU = limb(0.44, 0.09, SUIT2, SUIT2), legL = limb(0.46, 0.075, SUIT2, DARK, true);
    this.arms = [-1, 1].map((s) => { const u = joint(this.torso, s * 0.275, 0.54, armU), l = joint(u, 0, -0.29, armL); return { u, l, s }; });
    this.legs = [-1, 1].map((s) => { const u = joint(this.hips, s * 0.105, 0, legU), l = joint(u, 0, -0.44, legL); return { u, l, s }; });
    this.chute = new THREE.Group(); this.chute.add(paintMesh(shape((b) => { const n = 10, R = [[0, 1.75], [1.6, 1.4], [2.8, 0.5], [3.2, -0.3]]; for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) { const P = (q, [r, y]) => { const a = q / n * Math.PI * 2; return [Math.sin(a) * r, y + 6, Math.cos(a) * r]; }; const c = k % 2 ? RED : WHITE; b.quad(P(k, R[i + 1]), P(k + 1, R[i + 1]), P(k + 1, R[i]), P(k, R[i]), c); b.quad(P(k, R[i]), P(k + 1, R[i]), P(k + 1, R[i + 1]), P(k, R[i + 1]), rgb(0x8a4a5a)); } for (let k = 0; k < n; k += 2) { const a = k / n * Math.PI * 2; b.quad([Math.sin(a) * 3.2, 5.7, Math.cos(a) * 3.2], [Math.sin(a) * 3.2 + 0.03, 5.7, Math.cos(a) * 3.2], [0.03, 0.9, 0], [0, 0.9, 0], WHITE); b.quad([0, 0.9, 0], [0.03, 0.9, 0], [Math.sin(a) * 3.2 + 0.03, 5.7, Math.cos(a) * 3.2], [Math.sin(a) * 3.2, 5.7, Math.cos(a) * 3.2], WHITE); } }), shared, true, false)); this.add(this.chute); this.open = 0;
    this.traverse((o) => { o.frustumCulled = false; });
  }
  dispose() { this.traverse((o) => o.geometry?.dispose()); }
  pose(p, dt, seated = false) {
    const t = p.stride, S = seated ? 'sit' : p.state, k = 1 - Math.exp(-14 * dt), run = S === 'run', to = (o, x, z = 0) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.z += (z - o.rotation.z) * k; };
    let y = 0.92, tip = 0; const a = Math.sin(t);
    this.legs.forEach((l, i) => { const q = i ? a : -a, w = i ? Math.cos(t) : -Math.cos(t);
      if (S === 'walk') { to(l.u, q * 0.55); to(l.l, -Math.max(0, w) * 0.75); } else if (run) { to(l.u, q * 1.05 + 0.15); to(l.l, -0.25 - Math.max(0, w) * 1.5); } else if (S === 'swim') { to(l.u, Math.sin(t * 2 + i * 3.14) * 0.4 - 0.1); to(l.l, -0.2); } else if (S === 'sit') { to(l.u, 1.45); to(l.l, -1.2); } else if (S === 'fall') { to(l.u, i ? 0.7 : -0.1); to(l.l, -0.9); } else if (S === 'chute') { to(l.u, 0.25 + i * 0.15); to(l.l, -0.4); } else { to(l.u, 0); to(l.l, 0); } });
    this.arms.forEach((m, i) => { const q = i ? -a : a;
      if (S === 'walk') { to(m.u, q * 0.5, m.s * 0.08); to(m.l, 0.25); } else if (run) { to(m.u, q * 1.0, m.s * 0.12); to(m.l, 1.5); } else if (S === 'swim') { const r = t * 1.2 + i * Math.PI; m.u.rotation.x = r % (Math.PI * 2); m.u.rotation.z = m.s * 0.25; to(m.l, 0.3); } else if (S === 'sit') { to(m.u, 1.1, -m.s * 0.12); to(m.l, 0.35); } else if (S === 'fall') { to(m.u, 0.5, m.s * 1.3); to(m.l, 0.4); } else if (S === 'chute') { to(m.u, 2.9, m.s * 0.35); to(m.l, 0.2); } else { to(m.u, 0, m.s * 0.07); to(m.l, 0.12); } });
    if (S === 'walk') y -= Math.abs(Math.cos(t)) * 0.03; if (run) { y += Math.abs(Math.sin(t)) * 0.07 - 0.03; tip = -0.24; } if (S === 'swim') { tip = p.speed > 0.6 ? -1.25 : -0.25; y = p.speed > 0.6 ? 0.95 : 0.55; }
    this.hips.position.y += (y - this.hips.position.y) * k; this.hips.rotation.x += (tip - this.hips.rotation.x) * k * 0.7; this.head.rotation.x = -this.hips.rotation.x * 0.75;
    this.open += ((S === 'chute' ? 1 : 0) - this.open) * (1 - Math.exp(-6 * dt)); this.chute.visible = this.open > 0.03; this.chute.scale.set(this.open, 0.3 + 0.7 * this.open, this.open);
  }
}

// ---------- vehicles ----------
const wheel = () => once('wheel', (b) => { const n = 8, r = 0.36, w = 0.13; for (let k = 0; k < n; k++) { const a = k / n * 6.2832, c = (k + 1) / n * 6.2832, P = (q, x, R = r) => [x, Math.cos(q) * R, Math.sin(q) * R]; b.quad(P(a, w), P(c, w), P(c, -w), P(a, -w), DARK); for (const s of [-1, 1]) { const T = [[s * w, 0, 0], P(a, s * w), P(c, s * w)]; s < 0 ? b.tri(T[0], T[1], T[2], k % 2 ? STEEL : DARK) : b.tri(T[0], T[2], T[1], k % 2 ? STEEL : DARK); } } });
const carShape = (kind, n) => once(`${kind}${n}`, (b) => {
  const C = kind === 'jeep' ? rgb([0x6f7f45, 0xb58a4a, 0x7a86a0][n % 3]) : PAINTS[n % PAINTS.length], L = { r: Math.min(1, C.r * 1.15), g: Math.min(1, C.g * 1.15), b: Math.min(1, C.b * 1.15) };
  if (kind === 'car') { b.box(0, 0.56, 0, 0.86, 0.23, 2.05, C, L, 0.97); b.box(0, 0.36, 0, 0.88, 0.1, 2.12, DARK); b.box(0, 1.03, 0.22, 0.74, 0.27, 1.08, GLASS, C, 0.76); b.box(0, 1.315, 0.22, 0.57, 0.025, 0.83, L); b.box(0, 0.84, -1.35, 0.3, 0.03, 0.6, L); for (const s of [-1, 1]) { b.box(s * 0.58, 0.6, -2.02, 0.17, 0.08, 0.05, rgb(0xfff2c0)); b.box(s * 0.58, 0.62, 2.02, 0.17, 0.07, 0.04, RED); b.box(s * 0.92, 0.88, -0.75, 0.08, 0.06, 0.05, C); } b.box(0, 0.42, -2.1, 0.5, 0.07, 0.04, STEEL); b.box(0, 0.95, 1.92, 0.72, 0.025, 0.16, DARK); }
  else { b.box(0, 0.68, 0.1, 0.84, 0.2, 1.9, C, L); b.box(0, 0.94, -1.2, 0.74, 0.12, 0.66, C, L); b.box(0, 0.46, 0, 0.8, 0.08, 2.05, DARK); b.box(0, 1.27, -0.52, 0.7, 0.24, 0.03, GLASS, DARK); for (const [x, z] of [[-0.7, -0.5], [0.7, -0.5], [-0.7, 1.05], [0.7, 1.05]]) b.box(x, 1.32, z, 0.045, 0.42, 0.045, DARK); for (const z of [-0.5, 1.05]) b.box(0, 1.76, z, 0.74, 0.04, 0.05, DARK); for (const x of [-0.7, 0.7]) b.box(x, 1.76, 0.28, 0.045, 0.04, 0.8, DARK); b.box(-0.4, 1.0, 0.35, 0.22, 0.12, 0.22, WOOD); b.box(0.4, 1.0, 0.35, 0.22, 0.12, 0.22, WOOD); b.box(-0.4, 1.28, 0.55, 0.22, 0.24, 0.06, WOOD); b.box(0.4, 1.28, 0.55, 0.22, 0.24, 0.06, WOOD); b.post(0, 0.62, 0.62, 2.1, 0.01, 0.01, DARK); b.box(0, 0.95, 2.1, 0.33, 0.33, 0.1, DARK, DARK); for (const s of [-1, 1]) { b.box(s * 0.58, 0.86, -1.9, 0.12, 0.1, 0.04, rgb(0xfff2c0)); b.box(s * 0.72, 0.72, 2.02, 0.08, 0.08, 0.03, RED); } }
});
// Hull made of sections from bow (front) to stern
const hull = (b, S, col, deck, low) => { for (let i = 0; i < S.length - 1; i++) { const [z0, w0, t0, k0] = S[i], [z1, w1, t1, k1] = S[i + 1]; for (const s of [-1, 1]) { const A = [s * w0, t0, z0], B = [s * w1, t1, z1], c = [s * w1 * 0.72, k1, z1], D = [s * w0 * 0.72, k0, z0], mA = [s * w0 * 0.92, t0 * 0.35 + k0 * 0.65, z0], mB = [s * w1 * 0.92, t1 * 0.35 + k1 * 0.65, z1]; const q = (a, b2, c2, d, C) => (s < 0 ? b.quad(d, c2, b2, a, C) : b.quad(a, b2, c2, d, C)); q(B, A, mA, mB, col); q(mB, mA, D, c, low); } b.quad([-w0, t0, z0], [-w1, t1, z1], [w1, t1, z1], [w0, t0, z0], deck); } const [z, w, t, k] = S.at(-1); b.quad([-w, t, z], [-w * 0.72, k, z], [w * 0.72, k, z], [w, t, z], col); };
const boatShape = () => once('boat', (b) => { hull(b, [[-4.2, 0.05, 1.05, 0.5], [-3.2, 0.62, 0.95, 0.0], [-1.6, 1.08, 0.82, -0.3], [0.6, 1.2, 0.72, -0.38], [3.2, 1.12, 0.68, -0.32]], WHITE, WOOD, RED); b.box(0, 0.98, -0.75, 0.86, 0.2, 0.35, WHITE, DARK); b.box(0, 1.36, -0.72, 0.8, 0.2, 0.03, GLASS, GLINT); b.box(0, 0.92, 1.0, 0.75, 0.18, 0.26, RED); b.box(0, 1.2, 1.24, 0.75, 0.2, 0.06, RED); b.box(0, 0.86, 2.7, 0.4, 0.42, 0.34, DARK, STEEL); b.box(0, 0.35, 3.15, 0.12, 0.6, 0.14, DARK); });
const shipShape = () => once('ship', (b) => {
  const G = rgb(0x5d6a8c), L = rgb(0x8f9ab4), D = rgb(0xb07a4e); hull(b, [[-35, 0.2, 7.6, 1.5], [-30, 2.6, 6.6, -1.5], [-22, 5.2, 5.2, -2.5], [-10, 6, 4.6, -2.8], [16, 6, 4.6, -2.8], [33, 5.2, 4.6, -2]], G, D, rgb(0x9c3a35));
  b.box(0, 6.4, 13, 4.4, 1.8, 6.5, WHITE, L); b.box(0, 9.7, 12, 3.7, 1.5, 4.6, WHITE, L); b.box(0, 10.2, 7.35, 3.5, 0.55, 0.08, GLASS, GLINT); b.box(0, 12.2, 12.4, 2.8, 1.1, 3.2, WHITE, L); b.box(0, 12.5, 9.15, 2.6, 0.5, 0.06, GLASS, GLINT); b.box(0, 14.6, 16, 1.5, 2.3, 1.5, RED, DARK); b.box(0, 15.6, 16, 1.55, 0.5, 1.55, WHITE); b.post(0, 13.2, 20, 11, 0.16, 0.08, STEEL, 6); b.box(0, 17.6, 11, 1.9, 0.09, 0.09, STEEL);
  for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) b.box(s * 4.42, 6.7, 8.8 + i * 2.8, 0.04, 0.5, 0.6, GLASS); b.box(s * 4.9, 6.1, 14, 0.55, 0.45, 2.3, rgb(0xe2762c), WHITE); for (let z = -18; z < 32; z += 4) b.box(s * 5.75 * (z > 20 ? 0.93 : z < -12 ? 0.93 : 1), 5.1, z, 0.05, 0.5, 0.05, WHITE); b.box(s * 5.8, 5.6, 0, 0.04, 0.04, 14, WHITE); }
  for (const [x, z, c] of [[-2.4, -13, 0], [2.4, -13, 1], [-2.4, -6.5, 2], [2.4, -6.5, 5], [0, 25, 4]]) b.box(x, 5.85, z, 1.8, 1.25, 2.9, PAINTS[c], { r: PAINTS[c].r * 0.85, g: PAINTS[c].g * 0.85, b: PAINTS[c].b * 0.85 }); b.post(0, 4.6, 14, -1, 0.35, 0.22, YELLOW, 6); b.box(0, 13.4, -5.6, 0.2, 0.2, 5, YELLOW);
});
const miniShape = () => once('mini', (b) => {
  const Y = rgb(0xf0b23a), O = rgb(0xd8562c), S = (a) => (Math.sin(a) > 0.1 ? Y : Math.sin(a) > -0.4 ? rgb(0xd99a30) : O);
  b.loft([{ z: -3.1, y: 0.1, w: 0.36, h: 0.36 }, { z: -2.7, y: 0.1, w: 0.52, h: 0.52 }, { z: -1.2, y: 0.12, w: 0.58, h: 0.62 }, { z: 0.8, y: 0.15, w: 0.56, h: 0.6 }, { z: 2.6, y: 0.24, w: 0.28, h: 0.32 }, { z: 4.1, y: 0.32, w: 0.09, h: 0.14 }], 10, (a, i) => (i <= 0 ? O : S(a)));
  b.box(0, 0.78, -0.2, 0.46, 0.3, 0.85, GLASS, GLINT, 0.82); b.box(0, 1.16, -0.25, 5.4, 0.075, 0.68, Y, rgb(0xffcf5e)); for (const s of [-1, 1]) { b.box(s * 4.8, 1.17, -0.25, 0.62, 0.085, 0.7, O); b.box(s * 1.5, 0.5, -0.3, 0.05, 0.62, 0.07, STEEL); b.box(s * 1.05, 4.0 * 0 + 0.36, 3.75, 0.95, 0.045, 0.38, Y); b.box(s * 1.15, -0.8, 0.1, 0.045, 0.5, 0.05, STEEL); b.box(s * 1.15, -0.8, -1.2, 0.045, 0.5, 0.05, STEEL);
    b.loft([{ z: -3.0, y: -1.12, w: 0.05, h: 0.05 }, { z: -2.3, y: -1.3, w: 0.27, h: 0.24 }, { z: 0.6, y: -1.34, w: 0.3, h: 0.27 }, { z: 2.3, y: -1.22, w: 0.08, h: 0.12 }], 8, () => WHITE, s * 1.15); }
  b.plate([[0, 0.35, 3.1, 0.05], [0, 1.65, 3.8, 0.04], [0, 1.65, 4.35, 0.04], [0, 0.35, 4.3, 0.05]], [1, 0], O, O);
});

export class VehicleModel extends THREE.Group {
  constructor(v, shared) {
    super(); this.kind = v.kind; const m = (g, plain = true) => { const o = paintMesh(g, shared, plain); this.add(o); return o; };
    if (v.kind === 'car' || v.kind === 'jeep') { this.body = m(carShape(v.kind, v.paint || 0)); const r = v.kind === 'jeep' ? 1.18 : 1; this.wheels = [[-0.8, -1.32], [0.8, -1.32], [-0.8, 1.3], [0.8, 1.3]].map(([x, z]) => { const o = m(wheel()); o.position.set(x, 0.36 * r, z); o.scale.setScalar(r); return o; }); this.spin = 0; }
    else if (v.kind === 'boat') this.body = m(boatShape()); else if (v.kind === 'ship') this.body = m(shipShape());
    else { this.body = m(miniShape()); this.prop = m(once('prop', (b) => { for (const s of [-1, 1]) b.box(s * 0.62, 0, 0, 0.55, 0.09, 0.03, DARK, YELLOW); b.box(0, 0, -0.1, 0.13, 0.13, 0.16, RED); })); this.prop.position.set(0, 0.1, -3.22); this.disc = new THREE.Mesh(new THREE.CircleGeometry(1.2, 14), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: shared, vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: COMMON + 'varying vec2 vP; void main(){ float a=atan(vP.y,vP.x)+uTime*9.; if(bayer()>.10+.22*step(.55,fract(a*.955))) discard; gl_FragColor=vec4(.95,.92,.95,1.); }' })); this.disc.position.z = -3.26; this.disc.position.y = 0.1; this.add(this.disc); }
    this.traverse((o) => { o.frustumCulled = false; });
  }
  pose(v, dt) {
    if (this.wheels) { this.spin -= v.speed * dt / 0.38; this.wheels.forEach((w, i) => { w.rotation.set(0, i < 2 ? -v.steer * 0.45 : 0, 0); w.rotateX(this.spin); }); this.body.rotation.x = -(v.gas || 0) * 0.02 * Math.min(1, Math.abs(v.speed) / 4); this.body.rotation.z = (v.steer || 0) * 0.05 * Math.min(1, Math.abs(v.speed) / 15); }
    if (this.prop) { const f = v.flight, on = !f.dead && (!f.landed || f.throttle > 0.03 || f.speed > 2 || this.on); this.disc.visible = on; this.prop.visible = !on; if (!on) this.prop.rotation.z = 0.5; }
  }
}

// Soft dark patch that keeps things on the ground from looking like they float
export class Blob extends THREE.Mesh {
  constructor(shared) { super(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: shared, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'varying vec2 vP; void main(){ vP=position.xz*2.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: COMMON + 'varying vec2 vP; void main(){ float r=dot(vP,vP); if(r>1.||bayer()>.85-r*.55) discard; gl_FragColor=vec4(.13,.09,.24,1.); }' })); this.frustumCulled = false; }
}
export { DARK, GLASS, GLINT, WOOD, WHITE, STEEL, RED, YELLOW, PAINTS, shape };
