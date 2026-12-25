// The helicopter, the missile, the rooms underground and the things you can aim at.
import * as THREE from 'three';
import { Builder, rgb, paintMesh, materials } from './jet.js';
import { COMMON } from './glsl.js';
import { ROOM, SILO, at } from '../sim/forts.js';
import { gap } from '../sim/places.js';

const DARK = rgb(0x2a2438), STEEL = rgb(0x8d88a4), PALE = rgb(0xc9c4d6), WHITE = rgb(0xe9e3ec), RED = rgb(0xd8323a), YELLOW = rgb(0xf2b632), GLASS = rgb(0x4a6f9e), GLINT = rgb(0x9cc6e0), TEAL = rgb(0x3d6f78), TEAL2 = rgb(0x2f5560), TEAL3 = rgb(0x5a939a), CONC = rgb(0xb9b2c2), CONC2 = rgb(0x8d86a0), ORANGE = rgb(0xe2762c), WALL = rgb(0x54607e), WALL2 = rgb(0x434c68), FLOOR = rgb(0x5d5a72), FLOOR2 = rgb(0x6b6882);
const shape = (fn) => { const b = new Builder(); fn(b); return b.geometry(); }, cache = {}, once = (k, fn) => (cache[k] ||= shape(fn));

// ---------- helicopter ----------
const hull = () => once('heli', (b) => {
  const skin = (a) => { const s = Math.sin(a); return s > 0.5 ? TEAL3 : s > -0.35 ? TEAL : TEAL2; };
  b.loft([{ z: -5.9, y: -0.35, w: 0.18, h: 0.2 }, { z: -5.3, y: -0.32, w: 0.55, h: 0.5 }, { z: -4.0, y: -0.2, w: 0.72, h: 0.72 }, { z: -2.0, y: 0, w: 0.84, h: 0.95, n: 2.6 }, { z: 0.6, y: 0.1, w: 0.9, h: 1.0, n: 2.6 }, { z: 2.4, y: 0.25, w: 0.6, h: 0.72 }, { z: 3.6, y: 0.42, w: 0.32, h: 0.38 }], 12, (a, i) => (i <= 0 ? DARK : skin(a)));
  b.loft([{ z: 3.2, y: 0.45, w: 0.33, h: 0.38 }, { z: 8.2, y: 0.75, w: 0.16, h: 0.2 }], 8, skin);
  // two canopies, one behind the other
  b.loft([{ z: -4.9, y: 0.15, w: 0.12, h: 0.1 }, { z: -4.3, y: 0.42, w: 0.45, h: 0.42 }, { z: -3.3, y: 0.55, w: 0.52, h: 0.5 }, { z: -2.9, y: 0.6, w: 0.5, h: 0.42 }], 8, (a, i) => (i === 1 ? GLINT : GLASS));
  b.loft([{ z: -2.9, y: 0.72, w: 0.2, h: 0.2 }, { z: -2.4, y: 0.95, w: 0.5, h: 0.5 }, { z: -1.4, y: 1.02, w: 0.54, h: 0.52 }, { z: -0.7, y: 1.0, w: 0.4, h: 0.3 }], 8, (a, i) => (i === 1 ? GLINT : GLASS));
  for (const s of [-1, 1]) { b.loft([{ z: -0.9, y: 0.95, w: 0.3, h: 0.3 }, { z: -0.4, y: 0.95, w: 0.42, h: 0.42 }, { z: 1.8, y: 0.95, w: 0.4, h: 0.4 }, { z: 2.5, y: 0.98, w: 0.26, h: 0.26 }], 8, (a, i) => (i === -1 || i === -2 ? DARK : skin(a)), s * 0.72);
    b.box(s * 1.75, -0.12, -0.5, 1.0, 0.08, 0.5, TEAL, TEAL3); b.loft([{ z: -1.9, y: -0.42, w: 0.26, h: 0.26 }, { z: 0.8, y: -0.42, w: 0.26, h: 0.26 }], 8, (a, i) => (i === -1 ? DARK : a > 3.2 ? STEEL : PALE), s * 2.3); b.box(s * 2.3, -0.42, -1.93, 0.17, 0.17, 0.02, RED); b.box(s * 1.55, -0.38, -0.4, 0.08, 0.2, 0.1, DARK);
    b.box(s * 1.15, -1.47, -0.8, 0.07, 0.07, 2.1, DARK); for (const z of [-1.9, 0.5]) b.box(s * 0.95, -1.05, z, 0.06, 0.42, 0.07, DARK); b.box(s * 0.85, 0.05, 1.3, 0.05, 0.18, 0.7, YELLOW); }
  b.box(0, 1.35, -0.1, 0.34, 0.3, 0.7, TEAL2, TEAL); b.post(0, 1.5, 2.0, 0, 0.12, 0.1, DARK, 6); b.plate([[0, 0.55, 7.0, 0.06], [0, 2.4, 8.3, 0.04], [0, 2.4, 9.0, 0.04], [0, 0.6, 8.6, 0.05]], [1, 0], RED, RED); b.box(0, 0.72, 7.2, 1.0, 0.05, 0.3, TEAL);
  b.box(0, -0.95, -5.0, 0.2, 0.18, 0.3, DARK);
});
export class HeliModel extends THREE.Group {
  constructor(shared) {
    super(); const m = (g) => { const o = paintMesh(g, shared); this.add(o); return o; }; m(hull()); this.gun = m(once('heligun', (b) => { b.box(0, -0.05, -0.8, 0.06, 0.06, 0.8, STEEL); b.box(0, 0, 0, 0.14, 0.14, 0.25, DARK); })); this.gun.position.set(0, -1.12, -5.0);
    this.rotor = m(once('rotor', (b) => { for (let i = 0; i < 4; i++) { b.move(0, 0, 0, i * Math.PI / 2); b.box(0, 0, -3.3, 0.17, 0.035, 2.9, DARK, STEEL); b.box(0, 0.01, -5.9, 0.17, 0.04, 0.25, YELLOW); } b.move(0, 0, 0); b.box(0, 0, 0, 0.3, 0.1, 0.3, STEEL); })); this.rotor.position.y = 2.02;
    this.tail = m(once('tailrotor', (b) => { b.box(0, 0.5, 0, 0.03, 0.5, 0.09, DARK, YELLOW); b.box(0, -0.5, 0, 0.03, 0.5, 0.09, DARK, YELLOW); })); this.tail.position.set(0.32, 1.6, 8.4);
    const blur = (r, w) => new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: shared, vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: COMMON + `varying vec2 vP; void main(){ float a=atan(vP.y,vP.x)+uTime*7.; float k=step(.72,fract(a*${(w / 6.28319).toFixed(4)})); if(bayer()>.13+.30*k) discard; gl_FragColor=vec4(mix(vec3(.80,.77,.86),vec3(.25,.2,.32),k),1.); }` }));
    this.disc = blur(6.15, 4); this.disc.rotation.x = -Math.PI / 2; this.disc.position.y = 2.06; this.disc2 = blur(1.0, 2); this.disc2.rotation.y = Math.PI / 2; this.disc2.position.set(0.34, 1.6, 8.4); this.add(this.disc, this.disc2); this.turn = 0; this.rate = 0; this.traverse((o) => { o.frustumCulled = false; });
  }
  pose(v, dt) { const f = v.flight, want = f.dead ? (f.landed ? 0 : 0.35) : f.landed ? (f.throttle > 0.05 ? 0.3 + f.throttle : 0) : 1; this.rate += (want - this.rate) * (1 - Math.exp(-1.3 * dt)); this.turn += this.rate * dt * 26; this.rotor.rotation.y = this.turn; this.tail.rotation.x = this.turn * 2.3; const fast = this.rate > 0.62; this.disc.visible = this.disc2.visible = fast; this.rotor.visible = this.tail.visible = !fast; this.gun.rotation.x = f.aim - (f.pitch || 0); }
}

// ---------- the bomber: a flying wing of our own ----------
const PLUM = rgb(0x4b4462), PLUM2 = rgb(0x3a3450), PLUM3 = rgb(0x665d82), GOLD = rgb(0xf2b632);
const RIBS = [[0, -9.4, 5.6, 1.25], [2.6, -7.0, 4.3, 1.15], [5.4, -4.2, 3.0, 0.75], [10.5, 0.9, 5.2, 0.4], [15.6, 6.0, 8.0, 0.1]]; // out along the wing: how far, front edge, back edge, thickness
const wing = () => once('bomber', (b) => {
  for (const s of [-1, 1]) for (let i = 0; i < RIBS.length - 1; i++) { const A = RIBS[i], B = RIBS[i + 1], P = (R, k, up) => { const z = R[1] + (R[2] - R[1]) * k, y = [0, 1, 0.55, 0][[0, 0.34, 0.72, 1].indexOf(k)] * R[3] * (up ? 1 : -0.55); return [s * R[0], y, z]; }, K = [0, 0.34, 0.72, 1];
    for (let j = 0; j < 3; j++) for (const up of [1, 0]) { const q = [P(A, K[j], up), P(B, K[j], up), P(B, K[j + 1], up), P(A, K[j + 1], up)], c = up ? (i === 3 ? RED : j === 0 ? PLUM3 : (i + j) % 2 ? PLUM : PLUM2) : PLUM2; (s > 0) === !!up ? b.quad(q[3], q[2], q[1], q[0], c) : b.quad(...q, c); } }
  b.loft([{ z: -9.2, y: 0.1, w: 0.3, h: 0.2 }, { z: -7.4, y: 0.55, w: 1.1, h: 0.75 }, { z: -4.6, y: 0.8, w: 1.5, h: 1.05 }, { z: -0.5, y: 0.75, w: 1.5, h: 0.9 }, { z: 4.6, y: 0.3, w: 0.7, h: 0.3 }], 12, (a, i) => (Math.sin(a) > 0.4 ? PLUM3 : PLUM));
  b.loft([{ z: -7.9, y: 0.75, w: 0.5, h: 0.3 }, { z: -7.0, y: 1.05, w: 0.85, h: 0.5 }, { z: -5.9, y: 1.35, w: 0.75, h: 0.55 }, { z: -5.2, y: 1.45, w: 0.5, h: 0.4 }], 10, (a, i) => (i === 1 ? GLINT : GLASS));
  for (const s of [-1, 1]) { b.loft([{ z: -4.6, y: 0.75, w: 0.7, h: 0.35 }, { z: -3.6, y: 0.9, w: 0.95, h: 0.6 }, { z: 0.6, y: 0.8, w: 0.95, h: 0.55 }, { z: 2.9, y: 0.45, w: 0.75, h: 0.28 }], 10, (a, i) => (i === -1 ? DARK : i === -2 ? ORANGE : Math.sin(a) > 0.4 ? PLUM3 : PLUM), s * 3.2);
    b.plate([[s * 5.6, 0.2, 1.4, 0.08], [s * 6.5, 1.7, 3.6, 0.05], [s * 6.5, 1.7, 4.6, 0.05], [s * 5.6, 0.2, 3.7, 0.08]], [1, 0], RED, RED); b.box(s * 1.0, 0.98, 1.6, 0.05, 0.05, 1.8, GOLD); }
});
export class BomberModel extends THREE.Group {
  constructor(shared) {
    super(); const m = (g) => { const o = paintMesh(g, shared); this.add(o); return o; }; m(wing()); this.doors = [-1, 1].map((s) => { const o = m(once('baydoor', (b) => b.box(0, -0.55, 0, 0.05, 0.55, 2.4, PLUM3, GOLD))); o.position.set(s * 1.35, -0.6, -0.6); return o; });
    this.gear = m(once('bombergear', (b) => { for (const [x, z] of [[0, -6.4], [-3.2, 1.2], [3.2, 1.2]]) { b.box(x, -1.2, z, 0.1, 0.75, 0.1, STEEL); b.box(x, -2.1, z, 0.28, 0.4, 0.5, DARK); } })); this.open = 0; this.traverse((o) => { o.frustumCulled = false; });
  }
  pose(v, dt, open) { this.gear.visible = v.flight.gear > 0.3; this.open += ((open ? 1 : 0) - this.open) * (1 - Math.exp(-6 * dt)); this.doors.forEach((d, i) => { d.visible = this.open > 0.05; d.scale.y = this.open; d.rotation.z = (i ? 1 : -1) * 0.25 * this.open; }); }
}
const BOMB = () => once('bomb', (b) => { b.loft([{ z: -1.3, y: 0, w: 0.06, h: 0.06 }, { z: -0.9, y: 0, w: 0.3, h: 0.3 }, { z: 0.4, y: 0, w: 0.32, h: 0.32 }, { z: 1.2, y: 0, w: 0.12, h: 0.12 }], 8, (a, i) => (i <= 0 ? RED : DARK)); b.box(0, 0, 1.15, 0.42, 0.03, 0.25, GOLD); b.box(0, 0, 1.15, 0.03, 0.42, 0.25, GOLD); });

// ---------- drones ----------
const DRONE = {
  plane: () => once('droneplane', (b) => { b.loft([{ z: -5.6, y: 0, w: 0.25, h: 0.25 }, { z: -4.6, y: 0.05, w: 0.75, h: 0.8 }, { z: 1.8, y: 0.1, w: 0.85, h: 0.95 }, { z: 6.2, y: 0.6, w: 0.22, h: 0.28 }], 10, (a, i) => (i <= 0 ? ORANGE : Math.sin(a) > 0.2 ? WHITE : CONC2)); b.box(0, 0.95, -1.2, 8.6, 0.13, 1.05, ORANGE, WHITE); for (const s of [-1, 1]) { b.box(s * 8.1, 0.96, -1.2, 0.55, 0.15, 1.08, RED); b.loft([{ z: -3.3, y: 0.7, w: 0.2, h: 0.2 }, { z: -2.6, y: 0.7, w: 0.42, h: 0.42 }, { z: 0.2, y: 0.75, w: 0.3, h: 0.3 }], 8, () => CONC2, s * 3.1); } b.box(0, 0.75, 5.6, 2.7, 0.09, 0.6, ORANGE, WHITE); b.box(0, 1.75, 5.8, 0.09, 1.2, 0.65, ORANGE); b.box(0, 0.35, -4.95, 0.28, 0.16, 0.1, YELLOW); }),
  ship: () => once('droneship', (b) => { const R = [[-34, 0.3], [-28, 4.2], [-20, 6.2], [28, 6.4], [33, 5.2]], HULLC = rgb(0xa8433a), LOW = rgb(0x5c2c3c);
    for (let i = 0; i < R.length - 1; i++) { const [z0, w0] = R[i], [z1, w1] = R[i + 1]; for (const s of [-1, 1]) for (const [y0, y1, k0, k1, c] of [[-2, 1, 0.78, 0.9, LOW], [1, 5, 0.9, 1, HULLC]]) { const q = [[s * w0 * k0, y0, z0], [s * w1 * k0, y0, z1], [s * w1 * k1, y1, z1], [s * w0 * k1, y1, z0]]; s < 0 ? b.quad(q[0], q[1], q[2], q[3], c) : b.quad(q[3], q[2], q[1], q[0], c); } b.quad([-w1, 5, z1], [w1, 5, z1], [w0, 5, z0], [-w0, 5, z0], CONC2); }
    const e = 5.2; b.quad([-e * 0.8, -2, 33], [e * 0.8, -2, 33], [e, 5, 33], [-e, 5, 33], HULLC); const C = [ORANGE, TEAL3, YELLOW, WHITE, RED, STEEL, TEAL]; for (let i = 0; i < 6; i++) for (let x = -1; x <= 1; x++) { const n = 1 + (i * 5 + x * 3 + 7) % 3; for (let y = 0; y < n; y++) b.box(x * 3.9, 6.4 + y * 2.7, -17.5 + i * 6.7, 1.8, 1.3, 3.1, C[(i * 3 + x + y * 2 + 9) % 7]); }
    b.box(0, 9.5, 27, 4.6, 4.5, 2.6, WHITE, CONC); b.box(0, 12.4, 24.3, 4.4, 0.8, 0.1, GLASS); b.box(0, 14.4, 27, 5.8, 0.3, 2.2, RED); b.post(0, 14.6, 19, 27, 0.16, 0.1, STEEL, 6); b.box(0, 18.4, 27, 1.6, 0.14, 0.14, ORANGE); }),
};

// ---------- scorch marks where something landed ----------
export class Scars {
  constructor(scene, shared, world) { this.scene = scene; this.world = world; this.L = []; this.mat = new THREE.ShaderMaterial({ uniforms: shared, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, vertexShader: 'attribute float r; varying float vR; varying vec2 vP; void main(){ vR=r; vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: COMMON + 'varying float vR; varying vec2 vP; void main(){ float k=vR+(vnoise(vP*.55)-.5)*.5; if(k>.75+.35*bayer()) discard; gl_FragColor=vec4(k<.35?vec3(.13,.09,.15):vec3(.24,.17,.20),1.); }' }); }
  add(p, R) { const w = this.world, pos = [], r = [], ix = [], n = 18, rings = 4; for (let j = 0; j <= rings; j++) for (let i = 0; i < n; i++) { const a = i / n * 6.2832, q = R * j / rings, x = p.x + Math.sin(a) * q, z = p.z + Math.cos(a) * q; pos.push(x - p.x, Math.max(0.05, w.ground(x, z)) + 0.12 - p.y, z - p.z); r.push(j / rings); if (j < rings) { const k = j * n + i, m = j * n + (i + 1) % n; ix.push(k, k + n, m, m, k + n, m + n); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('r', new THREE.Float32BufferAttribute(r, 1)); g.setIndex(ix); const o = new THREE.Mesh(g, this.mat); o.material.side = THREE.DoubleSide; o.frustumCulled = false; o.position.copy(p); this.scene.add(o); this.L.push({ o, t: 0 }); if (this.L.length > 48) this.#drop(0); }
  #drop(i) { const s = this.L[i]; this.scene.remove(s.o); s.o.geometry.dispose(); this.L.splice(i, 1); }
  update(dt) { for (let i = this.L.length - 1; i >= 0; i--) { this.L[i].t += dt; if (this.L[i].t > 240) this.#drop(i); } }
}

// ---------- missile, in four parts lying along z, nose to the front ----------
const parts = [
  (b) => { b.loft([{ z: 2.6, y: 0, w: 0.52, h: 0.52 }, { z: 4.6, y: 0, w: 0.52, h: 0.52 }, { z: 5.0, y: 0, w: 0.34, h: 0.34 }, { z: 5.4, y: 0, w: 0.44, h: 0.44 }], 12, (a, i) => (i === 2 || i === -2 ? DARK : i === 1 ? STEEL : ORANGE)); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a), P = (r, z, t) => [c * r, s * r, z, t]; b.plate([P(0.5, 3.4, 0.03), P(1.25, 4.5, 0.02), P(1.25, 5.1, 0.02), P(0.5, 4.8, 0.03)], [-s, c], RED, RED); } },
  (b) => { b.loft([{ z: -0.8, y: 0, w: 0.52, h: 0.52 }, { z: 2.6, y: 0, w: 0.52, h: 0.52 }], 12, () => WHITE); b.loft([{ z: 0.6, y: 0, w: 0.535, h: 0.535 }, { z: 0.9, y: 0, w: 0.535, h: 0.535 }], 12, () => RED); },
  (b) => { b.loft([{ z: -2.4, y: 0, w: 0.52, h: 0.52 }, { z: -0.8, y: 0, w: 0.52, h: 0.52 }], 12, (a, i, k) => (k % 3 ? TEAL3 : TEAL)); b.box(0, 0.5, -1.6, 0.18, 0.1, 0.45, YELLOW); },
  (b) => { b.loft([{ z: -4.9, y: 0, w: 0.03, h: 0.03 }, { z: -4.2, y: 0, w: 0.22, h: 0.22 }, { z: -3.2, y: 0, w: 0.44, h: 0.44 }, { z: -2.4, y: 0, w: 0.52, h: 0.52 }], 12, (a, i) => (i <= 0 ? DARK : RED)); },
];
const part = (i) => once(`part${i}`, parts[i]), MID = [4, 0.9, -1.6, -3.5];
export class Load extends THREE.Group { constructor(shared) { super(); this.m = parts.map((_, i) => { const o = paintMesh(part(i), shared); o.position.z = -MID[i] * 0.42; o.scale.setScalar(0.42); o.visible = false; this.add(o); return o; }); this.traverse((o) => { o.frustumCulled = false; }); } show(n) { this.visible = n > 0; this.m.forEach((o, i) => { o.visible = i === n - 1; }); } }

// ---------- the rooms ----------
function rooms(b) {
  const H = ROOM.hallTop, h = ROOM.roomTop, panel = (x0, z0, x1, z1, top, col = WALL) => { // a wall seen from its left side, with ribs and a stripe
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2)), P = (t, y) => [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t]; for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n, m = a + (c - a) * 0.06; for (const [y0, y1, k] of [[0, 0.35, DARK], [0.35, 1.1, WALL2], [1.1, 1.25, YELLOW], [1.25, top, col]]) { b.quad(P(m, y0), P(c, y0), P(c, y1), P(m, y1), k); b.quad(P(a, y0), P(m, y0), P(m, y1), P(a, y1), DARK); } } };
  const slab = (x0, z0, x1, z1, y, up, A, B) => { for (let x = x0; x < x1 - 0.01; x += 2) for (let z = z0; z < z1 - 0.01; z += 2) { const X = Math.min(x1, x + 2), Z = Math.min(z1, z + 2), k = (Math.round(x / 2) + Math.round(z / 2)) & 1 ? A : B; up ? b.quad([x, y, Z], [X, y, Z], [X, y, z], [x, y, z], k) : b.quad([x, y, z], [X, y, z], [X, y, Z], [x, y, Z], k); } };
  slab(-12, -8.3, 12, 12, 0, true, FLOOR, FLOOR2); slab(-12, -8.3, 12, 12, H, false, WALL2, WALL2); slab(-9, -20, 9, -8.3, 0, true, FLOOR2, rgb(0x504d68)); slab(-9, -20, 9, -8.3, h, false, WALL2, DARK); slab(-2, 12, 2, 17, 0.02, true, STEEL, CONC2); slab(-2, 12, 2, 17, 3.4, false, DARK, DARK);
  panel(-12, 12, -12, -8.1, H); panel(12, -8.1, 12, 12, H); panel(-2, 12, -12, 12, H); panel(12, 12, 2, 12, H); panel(-12, -8.1, -1.7, -8.1, H); panel(1.7, -8.1, 12, -8.1, H); panel(-9, -8.5, -9, -20, h, WALL); panel(9, -20, 9, -8.5, h, WALL); panel(-9, -20, 9, -20, h, WALL2); panel(-1.7, -8.5, -9, -8.5, h); panel(9, -8.5, 1.7, -8.5, h); panel(-2, 17, -2, 12, 3.4); panel(2, 12, 2, 17, 3.4); panel(2, 17, -2, 17, 3.4);
  b.box(0, H / 2 + 1.7, -8.3, 1.75, H / 2 - 1.7, 0.2, WALL2); b.box(0, H / 2 + 1.7, 12.2, 2.05, H / 2 - 1.7, 0.2, WALL2); for (const s of [-1, 1]) { b.box(s * 1.8, 1.7, -8.3, 0.12, 1.7, 0.3, YELLOW); b.box(s * 2.08, 1.7, 12.1, 0.12, 1.7, 0.3, YELLOW); }
  // cradle, crane and shelves
  for (const z of [-3, 0, 3, 6]) { b.box(-4, 0.5, z, 0.9, 0.5, 0.18, YELLOW); b.box(-4.72, 1.1, z, 0.12, 0.35, 0.18, DARK); b.box(-3.28, 1.1, z, 0.12, 0.35, 0.18, DARK); } b.box(-4, 0.12, 1.5, 1.2, 0.12, 5.6, STEEL, CONC2); for (const z of [-5, 8]) { b.box(-7.4, H / 2, z, 0.22, H / 2, 0.22, YELLOW); b.box(-0.6, H - 0.6, z, 0.0, 0.0, 0.0, YELLOW); } b.box(-4, H - 0.55, 1.5, 0.3, 0.25, 7, YELLOW, ORANGE); b.box(-4, H - 1.3, 1.5, 0.5, 0.35, 0.6, DARK, STEEL); b.box(-4, H - 2.4, 1.5, 0.04, 0.9, 0.04, DARK);
  for (const z of [8.6, 4.2, -0.2, -4.6]) { b.box(11.2, 0.5, z, 0.75, 0.08, 1.7, STEEL, PALE); for (const q of [-1.6, 1.6]) { b.box(10.6, 0.5, z + q, 0.07, 0.5, 0.07, DARK); b.box(11.8, 1.4, z + q, 0.07, 1.4, 0.07, DARK); } b.box(11.75, 2.5, z, 0.12, 0.28, 1.5, DARK); }
  // crates, pipes
  for (const [x, z, s] of [[-10.6, -6.2, 0.8], [-10.8, -4.3, 0.6], [-10.7, 10.4, 0.9], [9.8, 10.9, 0.5], [-8.9, 10.8, 0.6]]) { b.box(x, s, z, s, s, s, rgb(0x8a6a45), rgb(0xa8825a)); b.box(x, s, z, s * 1.02, 0.08, s * 1.02, DARK); } for (const y of [5.4, 5.9, 6.3]) b.box(-11.7, y, 2, 0.14, 0.14, 9.8, y > 6 ? RED : y > 5.6 ? STEEL : TEAL3);
  // launch desk and side desks
  b.box(0, 0.5, -17.4, 3.4, 0.5, 0.7, WALL2, DARK); b.box(0, 1.06, -17.35, 3.3, 0.07, 0.6, STEEL, rgb(0x353050)); for (let i = 0; i < 9; i++) b.box(-2.8 + i * 0.7, 1.16, -17.1, 0.1, 0.05, 0.1, [RED, YELLOW, TEAL3][i % 3]); b.box(2.6, 1.25, -17.5, 0.22, 0.14, 0.22, YELLOW, DARK); b.post(2.6, 1.38, 1.5, -17.5, 0.13, 0.13, RED, 8);
  for (const s of [-1, 1]) { b.box(s * 7.6, 0.5, -13.5, 0.8, 0.5, 2.4, WALL2, DARK); for (const z of [-14.6, -12.4]) b.box(s * 8.1, 1.55, z, 0.1, 0.5, 0.8, DARK); b.box(s * 5.9, 0.5, -13.5, 0.3, 0.07, 0.3, DARK); b.post(s * 5.9, 0, 0.45, -13.5, 0.06, 0.06, STEEL, 6); }
  b.box(0, 2.85, -19.9, 5.7, 1.65, 0.08, DARK);
}
function lights(b) { const L = rgb(0xfff0cf), H = ROOM.hallTop - 0.05, h = ROOM.roomTop - 0.05, S = rgb(0x8df0a4), A = rgb(0xffcb52); for (const x of [-8, 0, 8]) for (const z of [-4, 3, 9]) b.box(x, H, z, 0.3, 0.05, 1.6, L); for (const x of [-5, 5]) for (const z of [-17, -12]) b.box(x, h, z, 1.4, 0.05, 0.25, L); b.box(0, 3.35, 14.5, 0.8, 0.05, 0.8, L); for (const s of [-1, 1]) for (const [z, c] of [[-14.6, S], [-12.4, A]]) b.box(s * 7.98, 1.55, z, 0.03, 0.4, 0.68, c); for (const [i, z] of [8.6, 4.2, -0.2, -4.6].entries()) for (let k = 0; k <= i; k++) b.box(11.62, 2.5, z - 0.6 + k * 0.4, 0.02, 0.14, 0.12, A); }

export class Bunker {
  constructor(scene, shared, chart) {
    this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g); const room = new THREE.Mesh(shape(rooms), materials(shared).room); this.g.add(room, new THREE.Mesh(shape(lights), materials(shared).glow));
    this.missile = parts.map((_, i) => { const o = new THREE.Mesh(part(i), materials(shared).room); o.position.set(ROOM.cradle[0], 1.62, ROOM.cradle[1]); this.g.add(o); return o; }); this.stock = parts.map((_, i) => { const o = new THREE.Mesh(part(i), materials(shared).room); o.scale.setScalar(0.55); o.position.set(11.15, 0.9, ROOM.racks[i][1] - MID[i] * 0.55); this.g.add(o); return o; });
    // The wall map is a real map, painted once per visit
    this.cv = document.createElement('canvas'); this.cv.width = 384; this.cv.height = 111; this.tex = new THREE.CanvasTexture(this.cv); this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; const s = new THREE.Mesh(new THREE.PlaneGeometry(11, 3.18), new THREE.ShaderMaterial({ uniforms: { t: { value: this.tex } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 u; void main(){ gl_FragColor=texture2D(t,u); }' })); s.position.set(0, 2.85, -19.78); this.g.add(s); this.chart = chart;
    this.g.traverse((o) => { o.frustumCulled = false; });
  }
  update(war, f, cam) {
    this.g.visible = !!f; if (!f) { this.now = null; return; } const F = war.forts[f.id]; this.g.position.set(cam.x + gap(f.x - cam.x), f.floor, cam.z + gap(f.z - cam.z)); this.g.rotation.y = -f.heading; this.missile.forEach((o, i) => { o.visible = i < F.parts; }); const p = war.g.person.carry; this.stock.forEach((o, i) => { o.visible = p !== i + 1; });
    const k = Math.floor(performance.now() / 250); if (k !== this.now) { this.now = k; this.chart.wall(this.cv, f, war); this.tex.needsUpdate = true; }
  }
}

// ---------- targets, and missiles in the air ----------
const SET = {
  raft: (b, ok) => { if (!ok) { b.box(-3, -0.4, 2, 6, 0.6, 4, DARK); b.box(5, -0.2, -5, 3, 0.7, 4, rgb(0x5a3a35)); return; } b.box(0, 0.4, 0, 11, 0.9, 11, CONC2, WHITE); for (const [r, c, y] of [[9, RED, 1.36], [6.4, WHITE, 1.42], [3.8, RED, 1.48], [1.4, YELLOW, 1.54]]) b.post(0, 1.2, y, 0, r, r, c, 18); for (const [x, z] of [[-10, -10], [10, -10], [10, 10], [-10, 10]]) { b.post(x, 1.2, 6, z, 0.18, 0.12, STEEL, 6); b.box(x, 6.2, z, 0.5, 0.35, 0.5, ORANGE); } },
  hut: (b, ok) => { if (!ok) { b.box(-3, 0.6, 1, 2, 0.9, 3, DARK); b.box(3, 0.3, -2, 2.2, 0.6, 1.6, rgb(0x5a3a35)); return; } b.box(0, 2, 0, 5, 2.4, 4, CONC2, CONC); b.box(0, 4.6, 0, 5.5, 0.3, 4.5, DARK, RED); b.box(0, 1.2, -4.05, 0.9, 1.4, 0.08, DARK); for (const [r, c] of [[2.2, RED], [1.5, WHITE], [0.7, RED]]) b.post(0, 4.8, 5.1 + (2.3 - r) * 0.05, 0, r, r, c, 14); },
  dish: (b, ok) => { b.box(0, 1, 0, 2.4, 2, 2.4, CONC2, CONC); if (!ok) { b.box(0.8, 3.6, 0.3, 0.4, 1.2, 0.4, DARK); b.box(-2.8, 0.7, 2.4, 1.8, 0.3, 1.4, DARK); return; } b.post(0, 3, 9.6, 0, 0.7, 0.45, WHITE, 8); b.box(0, 6, 0, 0.75, 0.25, 0.75, RED); },
};
export class Front {
  constructor(scene, shared) { this.scene = scene; this.shared = shared; this.t = new Map(); this.air = new Map();
    this.dishes = new Map(); }
  #mesh(kind, ok) { const o = paintMesh(once(`${kind}${ok}`, (b) => SET[kind](b, ok)), this.shared); o.frustumCulled = false; o.edge.frustumCulled = false; return o; }
  update(war, cam, dt, puffs, ribbons, time) {
    for (const t of war.targets) { if (t.mover) { this.#drone(t, cam, dt, puffs, time); continue; }
      const dx = gap(t.x - cam.x), dz = gap(t.z - cam.z), near = Math.hypot(dx, dz) < 5200; let e = this.t.get(t.id); if (!near) { if (e) { e.a.visible = e.b.visible = false; if (e.d) e.d.visible = false; } continue; }
      if (!e) { e = { a: this.#mesh(t.kind, true), b: this.#mesh(t.kind, false), smoke: 0 }; this.scene.add(e.a, e.b); if (t.kind === 'dish') { e.d = paintMesh(once('dishtop', (b) => { b.loft([{ z: -0.7, y: 0, w: 3.4, h: 3.4 }, { z: 0.4, y: 0, w: 2.2, h: 2.2 }, { z: 0.9, y: 0, w: 0.4, h: 0.4 }], 14, (a, i) => (i === -1 ? WHITE : CONC2)); b.loft([{ z: -0.76, y: 0, w: 2.3, h: 2.3 }, { z: -0.7, y: 0, w: 2.3, h: 2.3 }], 14, () => CONC); b.loft([{ z: -0.82, y: 0, w: 1.1, h: 1.1 }, { z: -0.76, y: 0, w: 1.1, h: 1.1 }], 14, () => STEEL); b.box(0, 0, -1.1, 0.09, 0.09, 1.3, DARK); b.box(0, 0, -2.4, 0.3, 0.3, 0.2, RED); }), this.shared); e.d.frustumCulled = e.d.edge.frustumCulled = false; this.scene.add(e.d); } this.t.set(t.id, e); }
      const x = cam.x + dx, z = cam.z + dz, y = t.kind === 'raft' ? Math.sin(time * 0.8 + t.id) * 0.18 : t.y; for (const o of [e.a, e.b]) { o.position.set(x, y, z); o.rotation.y = -t.heading; } e.a.visible = t.alive; e.b.visible = !t.alive; if (e.d) { e.d.visible = t.alive; e.d.position.set(x, t.y + 10.6, z); e.d.rotation.set(0, time * 0.7 + t.id, 0); }
      if (!t.alive || t.hp < 50) { e.smoke += dt; if (e.smoke > 0.16) { e.smoke = 0; puffs.add(0, { x: x + Math.random() * 4 - 2, y: y + 2, z: z + Math.random() * 4 - 2 }, { x: 2, y: 9, z: 1 }, 2, 3.2, 3.6, 0.85); if (!t.alive && Math.random() < 0.5) puffs.add(1, { x: x + Math.random() * 6 - 3, y: y + 1, z: z + Math.random() * 6 - 3 }, { x: 0, y: 4, z: 0 }, 1.4, 1, 0.5); } }
    }
    this.fall ||= new Map(); for (const b of war.bombs) { let o = this.fall.get(b); if (!o) { o = paintMesh(BOMB(), this.shared); o.frustumCulled = o.edge.frustumCulled = false; this.scene.add(o); this.fall.set(b, o); } const v = b.vel; o.position.copy(b.pos); A.set(b.pos.x + v.x, b.pos.y + v.y, b.pos.z + v.z); o.up.set(0, 1, 0); o.lookAt(A); o.rotateY(Math.PI); const far = o.position.distanceTo(cam); o.visible = far > 25; o.scale.setScalar(Math.max(1.3, Math.min(5, far / 160))); } for (const [b, o] of this.fall) if (!war.bombs.includes(b)) { this.scene.remove(o); this.fall.delete(b); }
    for (const [s, o] of this.air) if (s.done) { this.scene.remove(o); this.air.delete(s); }
    for (const s of war.flying) { let o = this.air.get(s); if (!o) { o = new THREE.Group(); parts.forEach((_, i) => { const m = paintMesh(part(i), this.shared); m.frustumCulled = m.edge.frustumCulled = false; o.add(m); }); this.scene.add(o); this.air.set(s, o); }
      const p = s.pos, v = s.vel, L = Math.hypot(v.x, v.y, v.z) || 1; o.position.set(p.x, p.y, p.z); A.set(p.x + v.x / L, p.y + v.y / L, p.z + v.z / L); o.up.set(0, Math.abs(v.y / L) > 0.98 ? 0 : 1, Math.abs(v.y / L) > 0.98 ? 1 : 0); o.lookAt(A); o.rotateY(Math.PI); const d = Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z); o.scale.setScalar(Math.max(1, Math.min(4, d / 700)));
      s.smoke = (s.smoke || 0) + dt * L; let n = 0; const burn = s.t < 5; while (s.smoke > 9 && n++ < 7) { s.smoke -= 9; const k = (5 + s.smoke) / L; puffs.add(0, { x: p.x - v.x * k, y: p.y - v.y * k, z: p.z - v.z * k }, null, 0.8 + Math.random() * 0.5, burn ? 2.2 : 1.1, burn ? 4 : 2.4, 0); } if (burn) puffs.add(1, { x: p.x - v.x / L * 6, y: p.y - v.y / L * 6, z: p.z - v.z / L * 6 }, { x: v.x, y: v.y, z: v.z }, 1.7, 0, 0.07); }
  }
  // A drone on its rounds, or going down
  #drone(t, cam, dt, puffs, time) {
    const dx = gap(t.x - cam.x), dz = gap(t.z - cam.z), d = Math.hypot(dx, dz); let e = this.t.get(t.id); if (d > 7000) { if (e) e.o.visible = false; return; }
    if (!e) { const o = t.kind === 'copter' ? new HeliModel(this.shared) : paintMesh(DRONE[t.kind](), this.shared); o.traverse((q) => { q.frustumCulled = false; }); e = { o, gone: t.alive ? 0 : 99, smoke: 0, drop: 0, vy: 0, wake: 0 }; this.scene.add(o); this.t.set(t.id, e); }
    const o = e.o, S = Math.sin(t.heading), C = Math.cos(t.heading); let x = cam.x + dx, y = t.y, z = cam.z + dz, pitch = 0, roll = t.air ? -t.lean * 0.45 : 0; if (t.alive) { e.gone = e.drop = e.vy = 0; if (!t.air) { y = Math.sin(time * 0.6 + t.id) * 0.25; roll = Math.sin(time * 0.5 + t.id) * 0.012; } o.visible = true; }
    else { e.gone += dt; if (t.air) { e.vy += 11 * dt; e.drop += e.vy * dt; x += S * t.speed * 0.8 * e.gone; z -= C * t.speed * 0.8 * e.gone; y -= e.drop; pitch = -Math.min(1, e.gone * 0.4); roll += e.gone * 1.4; const g = war_ground(x, z); o.visible = e.gone < 40 && y > g; if (!o.visible && !e.down && e.gone < 40) { e.down = true; puffs.explode({ x, y: g + 2, z }, 1.6); } } else { y = -Math.min(24, e.gone * 1.1); pitch = Math.min(0.4, e.gone * 0.03); roll = Math.min(0.5, e.gone * 0.04); o.visible = e.gone < 24; } }
    if (t.alive) e.down = false; o.position.set(x, y, z); o.quaternion.setFromAxisAngle(UP, -t.heading).multiply(Q.setFromAxisAngle(RIGHT, pitch)).multiply(Q.setFromAxisAngle(BACK, roll)); if (t.air && t.alive) o.scale.setScalar(Math.max(1, Math.min(2.6, d / 900))); else o.scale.setScalar(1);
    if (t.kind === 'copter') o.pose({ flight: { landed: false, dead: !t.alive, throttle: 1, aim: 0, pitch: 0 } }, dt); if (o.edge) o.edge.visible = d < 2600;
    if (o.visible && (!t.alive || t.hp < 60)) { e.smoke += dt; if (e.smoke > 0.07) { e.smoke = 0; puffs.add(0, { x: x + Math.random() * 3 - 1.5, y: y + (t.air ? 0 : 9), z: z + Math.random() * 3 - 1.5 }, { x: 0, y: 5, z: 0 }, 1.8, 3.6, 2.6, 0.85); if (!t.alive) puffs.add(1, { x, y: y + (t.air ? 0 : 7), z }, null, 1.8, 1, 0.4); } }
    if (t.kind === 'ship' && t.alive && d < 900) { e.wake += dt; if (e.wake > 0.09) { e.wake = 0; for (const s of [-1, 1]) puffs.add(3, { x: x + S * 30 + C * s * 3, y: 0.4, z: z - C * 30 + S * s * 3 }, { x: C * s * 5, y: 4, z: S * s * 5 }, 0.7, 1.8, 0.6); puffs.add(3, { x: x - S * 35 + (Math.random() - 0.5) * 7, y: 0.1, z: z + C * 35 + (Math.random() - 0.5) * 7 }, { x: 0, y: 1, z: 0 }, 0.8, 1.4, 1.6); } }
  }
}
const A = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0), BACK = new THREE.Vector3(0, 0, 1); let war_ground = () => 0;
export const setGround = (fn) => { war_ground = fn; };
// Surface buildings of a missile base, drawn together with the towns
export const FORT = {
  bunker(b) { for (const s of [-1, 1]) b.box(s * 3.6, 0.7, 0, 1.4, 3.7, 4, CONC2, CONC); b.box(0, 0.7, 1.6, 2.3, 3.7, 2.4, CONC2, CONC); b.box(0, 4.6, 0, 5.4, 0.35, 4.4, DARK, CONC); b.box(0, 3.6, -3.6, 2.3, 0.7, 0.4, YELLOW, DARK); b.box(0, 1.45, -0.86, 2.1, 1.45, 0.08, STEEL); b.box(0, 1.45, -0.95, 0.06, 1.45, 0.04, DARK); b.box(1.9, 1.5, -0.98, 0.16, 0.22, 0.05, RED); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.box(s * (5.2 + i * 0.9), 0.9 - i * 0.35, 0, 0.5, 1.2, 4, rgb(0x7f8050), rgb(0x9a9a5c)); },
  silo(b) { b.post(0, -2, 0.9, 0, 3.6, 3.3, CONC2, 12, CONC); b.post(0, 0.9, 1.0, 0, 2.5, 2.5, DARK, 12); for (const s of [-1, 1]) b.box(s * 1.15, 1.08, 0, 1.05, 0.08, 1.9, STEEL, rgb(0xa39cb2)); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; b.box(Math.sin(a) * 3, 1.0, Math.cos(a) * 3, 0.3, 0.06, 0.3, YELLOW); } },
  pad(b) { b.post(0, -2, 0.08, 0, 8.4, 8.4, YELLOW, 24); b.post(0, 0, 0.11, 0, 7.9, 7.9, CONC2, 24, rgb(0x6a6480)); for (const s of [-1, 1]) b.box(s * 2, 0.12, 0, 0.45, 0.03, 3.2, WHITE); b.box(0, 0.12, 0, 1.7, 0.03, 0.45, WHITE); },
  rooms() {}, raft() {}, hut() {}, dish() {},
};
