// The jet, built from code: no model files to download.
import * as THREE from 'three';
import { COMMON, VERT } from './glsl.js';

export const PAINT = {
  you:   { top: 0xd3cedb, side: 0xa8a2bd, belly: 0x77708f, dark: 0x3b3554, accent: 0xd8323a, mark: 0x2f9e6b, glass: 0x2b3f6e, metal: 0x5a5170 },
  enemy: { top: 0x5c5672, side: 0x474160, belly: 0x322c49, dark: 0x1f1a30, accent: 0xf2b632, mark: 0xf2b632, glass: 0xb5532e, metal: 0x3d3650 },
};

export const rgb = (h, k = 1, m = 0) => ({ r: (h >> 16) / 255 * k, g: ((h >> 8) & 255) / 255 * k, b: (h & 255) / 255 * k, m });
// What a surface is made of. Decides how it shines and which fine pattern it gets.
export const MAT = { matte: 0, glass: 1, lamp: 2, metal: 3, paint: 4, tiles: 5, brick: 6, concrete: 7, wood: 8, cloth: 9, rubber: 10, facade: 11, leaf: 12 };
export const as = (c, m, k = 1) => ({ r: c.r * k, g: c.g * k, b: c.b * k, m: typeof m === 'string' ? MAT[m] : m });
export class Builder {
  constructor() { this.p = []; this.c = []; this.m = []; this.at = null; this.crease = 0.6; this.f = null; }
  // Everything after this is placed at x, y, z and turned to a heading.
  move(x, y, z, heading = 0) { this.at = { x, y, z, c: Math.cos(heading), s: Math.sin(heading) }; return this; }
  tri(a, b, c, col) { const m = this.at; for (const v of [a, b, c]) { m ? this.p.push(m.x + v[0] * m.c - v[2] * m.s, m.y + v[1], m.z + v[0] * m.s + v[2] * m.c) : this.p.push(...v); this.c.push(col.r, col.g, col.b); this.m.push(col.m || 0); } }
  // A box from its centre and half sizes. `cap` is the colour of the top.
  box(x, y, z, w, h, d, col, cap = col, taper = 1) {
    const B = [[-w, -d], [w, -d], [w, d], [-w, d]], lo = B.map(([i, j]) => [x + i, y - h, z + j]), hi = B.map(([i, j]) => [x + i * taper, y + h, z + j * taper]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(lo[j], lo[i], hi[i], hi[j], col); } this.quad(hi[3], hi[2], hi[1], hi[0], cap); this.quad(lo[0], lo[1], lo[2], lo[3], col);
  }
  // Upright cylinder or cone
  post(x, y0, y1, z, r0, r1, col, sides = 8, cap = col) {
    if (sides >= 6 && sides < 20) sides *= 2;     const P = (k, r, y) => { const a = k / sides * Math.PI * 2; return [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; };
    for (let k = 0; k < sides; k++) { this.quad(P(k, r0, y0), P(k + 1, r0, y0), P(k + 1, r1, y1), P(k, r1, y1), col); if (r1 > 0.02) this.tri([x, y1, z], P(k, r1, y1), P(k + 1, r1, y1), cap); }
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  // A flat wall from a to b (left to right, seen from outside) with a grid of windows painted and carved by the shader.
  // style 0 windows, 1 long glass bands, 2 tall windows with shutters, 3 shop front, 4 big hall windows
  wall(a, b, y0, y1, col, bays, floors, style = 0, seed = 0) {
    const f = this.f ||= [], n = this.p.length / 3; while (f.length < n * 4) f.push(0); const U = style * 64, S = (Math.floor(seed * 997) % 60) * 64, L = Math.hypot(b[0] - a[0], b[1] - a[1]) / bays, H = (y1 - y0) / floors, e = 1e-3;
    this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], as(col, 'facade')); for (const [u, v] of [[e, e], [bays - e, e], [bays - e, floors - e], [e, e], [bays - e, floors - e], [e, floors - e]]) f.push(U + u, S + v, L, H);
  }
  // Skin stretched over a row of rounded cross-sections, nose to tail.
  loft(rings, N, colour, cx = 0) {
    const f = N >= 6 ? 2 : 1, sides = N * f, was = colour; colour = (a, i, k) => was(i < 0 ? 0 : (Math.floor(k / f) + 1) / N * Math.PI * 2, i, Math.floor(k / f)); // twice as round as asked
    const pt = (r, k) => {
      const a = (k + 0.5 * f) / sides * Math.PI * 2, n = 2 / (r.n || 2), co = Math.cos(a), si = Math.sin(a);
      return [cx + (r.x || 0) + Math.sign(co) * Math.abs(co) ** n * r.w, r.y + Math.sign(si) * Math.abs(si) ** n * r.h, r.z];
    };
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
      const a = pt(rings[i], k), b = pt(rings[i], k + 1), c = pt(rings[i + 1], k + 1), d = pt(rings[i + 1], k);
      this.quad(a, b, c, d, colour((k + 1) / sides * Math.PI * 2, i, k));
    }
    for (const [r, flip] of [[rings[0], 1], [rings.at(-1), 0]]) for (let k = 0; k < sides; k++) {
      const m = [cx + (r.x || 0), r.y, r.z], a = pt(r, k), b = pt(r, k + 1);
      flip ? this.tri(m, b, a, colour(0, -1, k)) : this.tri(m, a, b, colour(0, -2, k));
    }
  }
  // A round tube through rings. Each ring: c centre, u and v the two half axes. `foil` flattens the back edge, like a wing.
  tube(R, sides, col, foil = false) {
    const D = (r) => [r.u[1] * r.v[2] - r.u[2] * r.v[1], r.u[2] * r.v[0] - r.u[0] * r.v[2], r.u[0] * r.v[1] - r.u[1] * r.v[0]], m = R.length >> 1, w = D(R[m]), a = R[0].c, z = R.at(-1).c, flip = w[0] * (z[0] - a[0]) + w[1] * (z[1] - a[1]) + w[2] * (z[2] - a[2]) < 0, pick = typeof col === 'function' ? col : () => col;
    const P = (r, k) => { const q = k / sides * Math.PI * 2, c = Math.cos(q); let s = Math.sin(q); if (foil) s *= 0.12 + 0.88 * Math.sqrt((1 + c) / 2) * (1.25 - 0.25 * c); return [0, 1, 2].map((i) => r.c[i] + r.u[i] * c + r.v[i] * s); }, put = (p, q, r, t, k) => (flip ? this.quad(t, r, q, p, k) : this.quad(p, q, r, t, k));
    for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < sides; k++) put(P(R[i], k), P(R[i], k + 1), P(R[i + 1], k + 1), P(R[i + 1], k), pick(i, k));
    for (const [r, end] of [[R[0], false], [R.at(-1), true]]) for (let k = 0; k < sides; k++) end !== flip ? this.tri(r.c, P(r, k), P(r, k + 1), pick(end ? R.length - 2 : 0, k)) : this.tri(r.c, P(r, k + 1), P(r, k), pick(end ? R.length - 2 : 0, k));
  }
  // Rounded rod from a to b
  pill(a, b, ra, rb, col, sides = 10) {
    const d = b.map((v, i) => v - a[i]), L = Math.hypot(...d) || 1, w = d.map((v) => v / L), x = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [w[2], 0, -w[0]], l = Math.hypot(...x), u = x.map((v) => v / l), v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], ring = (t, r) => ({ c: a.map((q, i) => q + w[i] * t), u: u.map((q) => q * r), v: v.map((q) => q * r) });
    this.tube([ring(-ra * 0.95, ra * 0.3), ring(-ra * 0.6, ra * 0.78), ring(0, ra), ring(L, rb), ring(L + rb * 0.6, rb * 0.78), ring(L + rb * 0.95, rb * 0.3)], sides, col);
  }
  wheel(x, y, z, r, w, tyre, hub) { const R = (o, q) => ({ c: [x + o, y, z], u: [0, q, 0], v: [0, 0, q] }); this.tube([R(-w, r * 0.72), R(-w * 0.8, r * 0.95), R(0, r), R(w * 0.8, r * 0.95), R(w, r * 0.72)], 20, tyre); for (const s of [-1, 1]) this.tube([R(s * w * 0.8, r * 0.62), R(s * w * 1.08, r * 0.55), R(s * w * 1.1, r * 0.2)], 14, hub); }
  // Upright shape from oval slices: [y, half width, half depth, z shift]
  stack(R, col, sides = 14, x = 0, z = 0) { this.tube(R.map(([y, w, d, o = 0, q = 0]) => ({ c: [x + q, y, z + o], u: [0, 0, d], v: [w, 0, 0] })), sides, col); }
  // Box with rounded edges
  rbox(x, y, z, w, h, d, col, r = 0.06, n = 7) { const k = Math.min(r, w * 0.6, h * 0.6, d * 0.6), R = (q, o) => ({ z: z + q, y, w: w - o, h: h - o, n }); this.loft([R(-d, k), R(-d + k * 0.35, k * 0.35), R(-d + k, 0), R(d - k, 0), R(d - k * 0.35, k * 0.35), R(d, k)], 12, typeof col === 'function' ? col : () => col, x); }
  // A wing: from x0 to x1, with z of the middle, half chord, height and half thickness at both ends
  wing(A, B, col, tip = col) { const R = ([x, y, z, c, t]) => ({ c: [x, y, z], u: [0, 0, -c], v: [0, t, 0] }), s = Math.sign(B[0] - A[0]), E = [B[0] + s * B[4] * 1.4, B[1], B[2], B[3] * 0.8, B[4] * 0.3], M = A.map((v, i) => v + (B[i] - v) * 0.8); this.tube([R(A), R(M), R(B), R(E)], 16, (i) => (i ? tip : col), true); }
  // Car-like body: slices from front to back, each a list of [x, y] from the middle of the floor, round the side, to the middle of the roof
  skin(S, col) { for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < S[i].p.length - 1; j++) for (const s of [-1, 1]) { const q = (a, b) => { const e = S[a]; return [s * e.p[b][0], e.p[b][1], e.z]; }, c = col(i, j), A = q(i, j), B = q(i, j + 1), D = q(i + 1, j + 1), E = q(i + 1, j); s > 0 ? this.quad(A, B, D, E, c) : this.quad(E, D, B, A, c); }
    for (const [e, back] of [[S[0], 0], [S.at(-1), 1]]) for (let j = 0; j < e.p.length - 1; j++) { const [x0, y0] = e.p[j], [x1, y1] = e.p[j + 1], c = col(back ? S.length - 1 : -1, j); back ? this.quad([-x0, y0, e.z], [x0, y0, e.z], [x1, y1, e.z], [-x1, y1, e.z], c) : this.quad([x0, y0, e.z], [-x0, y0, e.z], [-x1, y1, e.z], [x1, y1, e.z], c); } }
  // A thin plate, such as a wing. pts go around the edge, each [x, y, z, half thickness].
  plate(pts, up, topCol, botCol) {
    const T = pts.map((p) => [p[0] + up[0] * p[3], p[1] + up[1] * p[3], p[2]]);
    const B = pts.map((p) => [p[0] - up[0] * p[3], p[1] - up[1] * p[3], p[2]]);
    const area = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      return (u[1] * v[2] - u[2] * v[1]) * up[0] + (u[2] * v[0] - u[0] * v[2]) * up[1]; };
    const ccw = area(T[0], T[1], T[2]) > 0, n = pts.length;
    for (let i = 1; i < n - 1; i++) {
      ccw ? this.tri(T[0], T[i], T[i + 1], topCol) : this.tri(T[0], T[i + 1], T[i], topCol);
      ccw ? this.tri(B[0], B[i + 1], B[i], botCol) : this.tri(B[0], B[i], B[i + 1], botCol);
    }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n;
      ccw ? this.quad(T[i], B[i], B[j], T[j], topCol) : this.quad(T[j], B[j], B[i], T[i], topCol); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('mat', new THREE.Float32BufferAttribute(this.m, 1));
    // Soft normals: neighbouring faces blend where the bend is gentle and stay sharp at real edges.
    const P = this.p, n = P.length / 9, F = new Float32Array(n * 3), at = new Map(), out = new Float32Array(P.length); for (let i = 0; i < n; i++) { const k = i * 9, ax = P[k + 3] - P[k], ay = P[k + 4] - P[k + 1], az = P[k + 5] - P[k + 2], bx = P[k + 6] - P[k], by = P[k + 7] - P[k + 1], bz = P[k + 8] - P[k + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; F.set([x, y, z], i * 3); }
    const V = n * 3, bits = Math.max(8, Math.ceil(Math.log2(V + 1))), head = new Int32Array(1 << bits).fill(-1), next = new Int32Array(V), K = new Int32Array(V * 3), H = new Int32Array(V); for (let i = 0; i < V; i++) { const x = K[i * 3] = Math.round(P[i * 3] * 200), y = K[i * 3 + 1] = Math.round(P[i * 3 + 1] * 200), z = K[i * 3 + 2] = Math.round(P[i * 3 + 2] * 200), h = H[i] = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> (32 - bits); next[i] = head[h]; head[h] = i; }
    const len = new Float32Array(n); for (let i = 0; i < n; i++) len[i] = Math.hypot(F[i * 3], F[i * 3 + 1], F[i * 3 + 2]) || 1;
    for (let i = 0; i < V; i++) { const f = i / 3 | 0, fx = F[f * 3], fy = F[f * 3 + 1], fz = F[f * 3 + 2], a = K[i * 3], b = K[i * 3 + 1], c = K[i * 3 + 2]; let x = 0, y = 0, z = 0; for (let o = head[H[i]]; o >= 0; o = next[o]) { if (K[o * 3] !== a || K[o * 3 + 1] !== b || K[o * 3 + 2] !== c) continue; const q = o / 3 | 0, qx = F[q * 3], qy = F[q * 3 + 1], qz = F[q * 3 + 2]; if ((fx * qx + fy * qy + fz * qz) / len[f] / len[q] > this.crease) { x += qx; y += qy; z += qz; } } const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l; }
    if (this.f) { while (this.f.length < V * 4) this.f.push(0); g.setAttribute('fac', new THREE.Float32BufferAttribute(this.f, 4)); }
    g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
    return g;
  }
}

function parts(paint) {
  const C = {}; for (const k in paint) { C[k] = { r: (paint[k] >> 16) / 255, g: ((paint[k] >> 8) & 255) / 255, b: (paint[k] & 255) / 255, m: k === 'glass' ? 1 : k === 'metal' ? 3 : k === 'dark' ? 10 : 0 }; }
  const shade = (a) => { const s = Math.sin(a - 0.2); return s > 0.45 ? C.top : s > -0.45 ? C.side : C.belly; };
  const b = new Builder();
  // body
  b.loft([
    { z: -10.4, y: -0.12, w: 0.04, h: 0.04 }, { z: -9.4, y: -0.08, w: 0.36, h: 0.32 }, { z: -8.0, y: 0, w: 0.62, h: 0.56 },
    { z: -6.2, y: 0.1, w: 0.80, h: 0.80 }, { z: -3.6, y: 0.18, w: 0.95, h: 0.92 }, { z: 0, y: 0.15, w: 1.3, h: 0.78, n: 2.6 },
    { z: 4, y: 0.08, w: 1.3, h: 0.6, n: 2.6 }, { z: 6.6, y: 0.05, w: 0.7, h: 0.35 }, { z: 8.0, y: 0.05, w: 0.2, h: 0.15 },
  ], 12, (a, i) => (i <= 0 ? C.dark : shade(a)));
  // glass canopy
  b.loft([{ z: -7.0, y: 0.55, w: 0.1, h: 0.05 }, { z: -6.1, y: 0.78, w: 0.45, h: 0.45 }, { z: -4.9, y: 0.92, w: 0.55, h: 0.62 }, { z: -3.4, y: 0.95, w: 0.5, h: 0.5 }, { z: -1.6, y: 0.9, w: 0.15, h: 0.1 }], 8,
    (a, i) => (i === 1 ? { r: C.glass.r + 0.15, g: C.glass.g + 0.16, b: C.glass.b + 0.15, m: 1 } : i === 3 ? C.side : C.glass));
  // engines
  for (const s of [-1, 1]) {
    b.loft([
      { z: -3.4, y: -0.30, w: 0.62, h: 0.66, n: 5 }, { z: -2.0, y: -0.30, w: 0.76, h: 0.74, n: 4 }, { z: 1.5, y: -0.25, w: 0.86, h: 0.78, n: 3 },
      { z: 5.4, y: -0.15, w: 0.84, h: 0.78 }, { z: 6.9, y: -0.12, w: 0.80, h: 0.76 }, { z: 8.3, y: -0.12, w: 0.60, h: 0.58 },
    ], 10, (a, i) => (i === -1 ? C.dark : i === -2 ? C.dark : i === 4 ? C.metal : i === 3 ? C.side : shade(a)), s * 1.32);
    // wing root, wing, coloured tip
    b.plate([[s * 0.9, 0.12, -5.0, 0.05], [s * 1.9, 0.06, -2.0, 0.1], [s * 2.0, 0.05, 3.4, 0.1], [s * 0.9, 0.12, 3.4, 0.1]], [0, 1], C.side, C.belly);
    b.plate([[s * 1.9, 0.05, -2.1, 0.17], [s * 5.9, 0, 2.1, 0.07], [s * 5.9, 0, 3.7, 0.05], [s * 1.9, 0.05, 4.3, 0.13]], [0, 1], C.top, C.belly);
    b.plate([[s * 5.9, 0, 2.1, 0.08], [s * 6.9, -0.02, 3.2, 0.05], [s * 6.9, -0.02, 4.0, 0.05], [s * 5.9, 0, 3.7, 0.06]], [0, 1], C.accent, C.accent);
    b.plate([[s * 3.1, 0.19, -0.2, 0.02], [s * 3.9, 0.17, 0.6, 0.02], [s * 3.9, 0.17, 3.2, 0.02], [s * 3.1, 0.19, 3.2, 0.02]], [0, 1], s < 0 ? C.mark : C.side, C.side);
    // tail fins lean outward
    const lean = (h) => s * (2.05 + h * 0.2), up = [s * 0.98, -0.2];
    b.plate([[lean(0), 0.3, 3.9, 0.1], [lean(2.3), 2.6, 6.0, 0.07], [lean(2.3), 2.6, 7.7, 0.05], [lean(0), 0.3, 7.9, 0.09]], up, C.top, C.side);
    b.plate([[lean(2.3), 2.6, 6.0, 0.09], [lean(3.5), 3.8, 7.1, 0.06], [lean(3.5), 3.8, 8.3, 0.05], [lean(2.3), 2.6, 7.7, 0.07]], up, C.accent, C.accent);
    // missiles under the wings
    for (const x of [3.4, 4.7]) b.loft([{ z: -1.6 + x * 0.5, y: -0.55, w: 0.02, h: 0.02 }, { z: -1.1 + x * 0.5, y: -0.55, w: 0.14, h: 0.14 }, { z: 1.7 + x * 0.5, y: -0.55, w: 0.14, h: 0.14 }], 6, (a, i) => (i === 0 ? C.accent : C.top), s * x);
  }
  const body = b.geometry();
  const fin = (s) => { const t = new Builder(); t.plate([[0, 0, -1.3, 0.09], [s * 2.9, 0, 1.0, 0.05], [s * 2.9, 0, 2.1, 0.04], [0, 0, 1.6, 0.08]], [0, 1], C.top, C.belly); return t.geometry(); };
  const flap = (s) => { const t = new Builder(); t.plate([[0, 0, 0, 0.09], [s * 2.2, 0, -0.33, 0.06], [s * 2.2, 0, 0.45, 0.03], [0, 0, 0.75, 0.03]], [0, 1], C.side, C.belly); return t.geometry(); };
  return { body, fins: [fin(-1), fin(1)], flaps: [flap(-1), flap(1)] };
}

// A mesh with the game's light on it. It also casts a shadow.
export function paintMesh(geo, shared, plain = true) { const m = materials(shared), o = new THREE.Mesh(geo, plain ? m.plain : m.skin); o.layers.enable(1); o.edge = new THREE.Object3D(); return o; }

export const spaceLight = { uSunD: { value: new THREE.Vector3(0, 1, 0) }, uDay: { value: 1 }, uEarthGlow: { value: 1 } };
const cache = new Map();
let mats;
export function materials(shared) {
  if (mats) return mats;
  const vary = 'varying vec3 vN,vC,vV,vO,vL; varying float vM; varying vec4 vF;', vert = VERT + vary + /* glsl */`
      attribute vec3 color; attribute float mat; attribute vec4 fac;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vN=mat3(modelMatrix)*normal; vL=normal; vC=color; vM=mat; vF=fac; vO=position; vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`;
  // Patterns are drawn in the object's own space, so they never slide.
  const surface = /* glsl */`
      float rough,f0,sunk; vec3 emis; vec3 surface(inout vec3 n, float px){ sunk=1.; emis=vec3(0.);
        vec3 a=vC, ln=normalize(vL), t=abs(ln.y)>.93?vec3(1.,0.,0.):normalize(vec3(ln.z,0.,-ln.x)), b=cross(ln,t); vec2 uv=vec2(dot(vO,t),dot(vO,b)); int m=int(vM+.5); float big=tn(uv*.045).r, mid=tn(uv*.31).g, fine=tn(uv*1.7).a; rough=.9; f0=.03;
        if(m==0){ a*=.84+.20*big+.14*mid; a*=.96+.08*fine; }
        else if(m==1){ a*=.55; rough=.04; f0=.30; }
        else if(m==3){ a*=.80+.30*mid; rough=.34; f0=.42; }
        else if(m==4){ a*=.94+.10*big; rough=.20; f0=.07; }
        else if(m==5){ float row=uv.y*3.1, c=fract(row), s=smoothstep(.0,.16,c)*(1.-.35*smoothstep(.75,1.,c)); float col=uv.x*3.6+step(1.,mod(row,2.))*.5; float g=smoothstep(.0,.10,abs(fract(col)-.5)); float k=1.-smoothstep(.05,.22,px); a*=.80+.30*mix(.5,hash(ivec2(floor(vec2(col+.5,row)))),k)+.12*big; a*=mix(.90,.62+.42*s*(.75+.25*g),k); rough=.75; }
        else if(m==6){ float row=uv.y*4.6, col=uv.x*2.1+step(1.,mod(row,2.))*.5; vec2 q=abs(fract(vec2(col,row))-.5); float k=1.-smoothstep(.03,.12,px); float mortar=max(smoothstep(.45,.49,q.x),smoothstep(.40,.47,q.y)); a*=.84+.24*mix(.5,hash(ivec2(floor(vec2(col,row)))),k)+.12*big; a=mix(a,vec3(.62,.55,.52),mortar*k*.7); }
        else if(m==7){ a*=.80+.24*big+.14*mid; a*=.95+.10*fine; a*=1.-.16*smoothstep(.55,.9,tn(vec2(uv.x*.5,uv.y*.03)).g); rough=.82; }
        else if(m==8){ float p=uv.x*4.2, k=1.-smoothstep(.04,.16,px); a*=.80+.26*mix(.5,hash(ivec2(int(floor(p)),7)),k)+.20*(tn(vec2(uv.x*.9,uv.y*.09)).g-.5); a*=1.-.35*k*smoothstep(.44,.5,abs(fract(p)-.5)); rough=.6; f0=.04; }
        else if(m==9){ a*=.90+.12*mid+.08*fine; rough=1.; f0=.02; }
        else if(m==10){ a*=.8+.3*mid; rough=.65; }
        else if(m==11){
          float st=floor(vF.x/64.), sd=floor(vF.y/64.); vec2 q=vec2(vF.x-st*64.,vF.y-sd*64.), id=floor(q), sz=vF.zw, p=fract(q)*sz; float cx=sz.x*.5, aa=px*.8+.004, hr=hash(ivec2(id)+ivec2(int(sd)*13,int(sd)*7));
          float hw=st<.5?min(sz.x*.30,.80):st<1.5?sz.x*.5-.09:st<2.5?min(sz.x*.22,.58):sz.x*.5-.15; float lo=st<.5?.95:st<1.5?.85:st<2.5?.40:st<3.5?.38:1.0, hi=min(sz.y-(st>2.5&&st<3.5?.62:.42),st<.5?2.45:st<1.5?2.65:st<2.5?2.70:9.); vec3 wallc=a; float near=1.-smoothstep(.06,.4,px);
          a*=.86+.16*big+.10*mid; a*=.96+.08*fine; a*=1.-.14*smoothstep(.5,.85,tn(vec2(uv.x*.42,uv.y*.035)).g);  // rain streaks
          float ax=abs(p.x-cx), d=min(hw-ax,min(p.y-lo,hi-p.y)), win=smoothstep(-aa,aa,d);
          if(st<.5||(st>1.5&&st<2.5)){ float in_=1.-smoothstep(hw+.12-aa,hw+.12+aa,ax); a=mix(a,wallc*1.16,in_*smoothstep(lo-.13-aa,lo-.13+aa,p.y)*step(p.y,lo)); a*=1.-.30*near*in_*smoothstep(lo-.42,lo-.14,p.y)*step(p.y,lo-.13); a=mix(a,wallc*1.12,(1.-smoothstep(.15-aa,.15+aa,p.y))*.8); a*=1.-.35*near*(1.-smoothstep(.0,.14,abs(p.y-sz.y))); }
          if(st>1.5&&st<2.5){ float sx=ax-hw-.05, w=hw*.92, sh=smoothstep(-aa,aa,min(sx,w-sx))*smoothstep(-aa,aa,min(p.y-lo,hi-p.y)); vec3 sc=mod(sd,3.)<.5?vec3(.20,.36,.34):mod(sd,3.)<1.5?vec3(.24,.30,.44):vec3(.42,.20,.16); sc*=.80+.32*mix(.5,smoothstep(.1,.6,fract(p.y*13.)),near); a=mix(a,sc,sh); }
          if(win>0.){ vec3 V=normalize(vV); vec3 T=vec3(dot(V,t),dot(V,b),min(dot(V,ln),-.06)); float D=(st>2.5?.16:.26)*(1.-smoothstep(.10,.6,px)); vec2 g=p+T.xy/-T.z*D; float gd=min(hw-abs(g.x-cx),min(g.y-lo,hi-g.y));
            if(gd<0.&&D>.01){ a=mix(a,wallc*.86,win); n=hw-abs(g.x-cx)<min(g.y-lo,hi-g.y)?-t*sign(g.x-cx):(g.y>hi?-b:b); }
            else { float bw=st<.5?.055:.045; float fr=1.-smoothstep(bw-aa,bw+aa,gd); float mx=st>2.5||st>.5&&st<1.5?abs(fract((p.x-cx+T.x/-T.z*D)/(hw*2.)*2.+.5)-.5)*hw:abs(g.x-cx); fr=max(fr,(1.-smoothstep(.028-aa,.028+aa,mx))*min(1.,.05/aa)); if(st<.5||st>3.5) fr=max(fr,(1.-smoothstep(.026-aa,.026+aa,abs(g.y-mix(lo,hi,.70))))*min(1.,.05/aa));
              vec3 Lt=vec3(dot(LIGHT,t),dot(LIGHT,b),dot(LIGHT,ln)); if(Lt.z>.02&&D>.01){ vec2 c=g+Lt.xy/Lt.z*D; sunk=smoothstep(-.03,.03,min(hw-abs(c.x-cx),min(c.y-lo,hi-c.y))); }
              float lit=step(hr,st>2.5?.85:.24), cur=smoothstep(.30,.42,abs(g.x-cx)/hw+.10*sin(g.x*38.)+(hr-.5)*.7); vec3 room=mix(vec3(.05,.055,.075),vec3(.34,.30,.29),cur*.55*step(.45,fract(hr*7.3))); vec3 frame=mod(sd,2.)<.5?vec3(.80,.77,.74):vec3(.17,.15,.17);
              vec3 warm=mix(vec3(1.05,.66,.28),vec3(1.05,.82,.52),fract(hr*13.))*(.52+.55*smoothstep(lo,hi,g.y))*(.80+.35*tn(g*.21+hr*5.).b); if(st>2.5) warm*=.8+.5*step(.5,fract(g.x*1.7+hr*3.))*step(g.y,lo+1.1);
              a=mix(a,mix(room,frame,fr),win); emis=warm*lit*(1.-fr)*(1.-cur*.45)*win*1.15; f0=mix(f0,.24*(1.-fr)+.03,win); rough=mix(rough,.05+.4*fr,win); n=normalize(n+(t*(hr-.5)+b*(fract(hr*5.)-.5))*.035*win*(1.-fr)); } }
        }
        else if(m==12){ a*=.62+.75*tn(uv*.62).g; a*=.75+.5*tn(uv*2.3).a; n=normalize(n+(vec3(tn(uv*.9).g,tn(uv*.9+.3).g,tn(uv*.9+.6).g)-.5)*1.5); rough=1.; f0=.02; }
        return a; }`;
  const skin = (plain) => new THREE.ShaderMaterial({ uniforms: shared, defines: plain ? { PLAIN: 1 } : {}, vertexShader: vert, fragmentShader: COMMON + vary + surface + /* glsl */`
      void main(){ vec3 n=normalize(vN),V=normalize(vV); float d=length(vV), px=d*uPx; vec3 w=vV+cameraPosition;
        if(vM>1.5&&vM<2.5){ gl_FragColor=vec4(fog(vC*1.9,V,d),1.); return; }
        vec3 a=surface(n,px);
        #ifndef PLAIN
        if(vM<.5){ rough=.30; f0=.14; float k=1.-smoothstep(.02,.10,px); a*=1.-.20*k*smoothstep(.96,.985,fract(vO.z*.42+.1)); a*=1.-.14*k*smoothstep(.97,.99,fract(vO.x*.7+.3)); a*=.93+.10*tn(vO.xz*.5).g; }
        #endif
        float s=dot(n,LIGHT)>-.1?shadowAt(w,n):1.; s*=sunk; vec3 c=a*lightOn(n,s)+shine(n,V,rough,f0,s)+emis;
        c+=a*vec3(.95,.50,.24)*pow(1.-max(dot(n,-V),0.),5.)*max(dot(V,SUN),0.)*.4;   // the low sun shines round the edges
        if(uDeep>.5) c+=a*vec3(1.,.95,.7)*ripple(w.xz)*max(n.y,0.)*exp(w.y*.045)*.9;
        gl_FragColor=vec4(fog(c,V,d),1.); }` });
  mats = {
    skin: skin(false), plain: skin(true),
    // Lamp light for rooms underground: no sun, no haze
    room: new THREE.ShaderMaterial({ uniforms: shared, vertexShader: vert, fragmentShader: COMMON + vary + surface + /* glsl */`
      void main(){ vec3 n=normalize(vN),V=normalize(vV); float d=length(vV); if(vM>1.5&&vM<2.5){ gl_FragColor=vec4(vC*1.8,1.); return; } vec3 a=surface(n,d*uPx); vec3 l=vec3(.42,.40,.44)+vec3(.72,.64,.52)*(n.y*.42+.58); l*=.80+.30*smoothstep(0.,3.,vO.y); { vec2 g=abs(fract((vV+cameraPosition).xz/vec2(7.,6.))-.5); l*=.90+.22*smoothstep(.5,.1,length(g)); } l+=vec3(.10,.07,.04)*n.x; vec3 R=reflect(V,n); float sp=pow(max(R.y,0.),mix(60.,6.,rough)); vec3 c=a*l+emis+vec3(1.,.9,.7)*sp*(f0*.9+.05)*(1.-rough*.6); gl_FragColor=vec4(c*exp(-d*.012),1.); }` }),
    // Inside the submarine: a row of lamps along the ceiling, red ones when it is time to be careful
    cabin: new THREE.ShaderMaterial({ uniforms: shared, vertexShader: vert, fragmentShader: COMMON + vary + surface + /* glsl */`
      uniform float uRed; void main(){ vec3 n=normalize(vN),V=normalize(vV); float d=length(vV); vec3 lampc=mix(vec3(1.,.93,.80),vec3(1.,.13,.07),uRed); if(vM>1.5&&vM<2.5){ gl_FragColor=vec4(mix(vC*1.7,vC.r*vec3(1.6,.30,.18),uRed*step(.95,vC.r)*step(.5,vC.g)),1.); return; } vec3 a=surface(n,d*uPx); if(vM>2.5&&vM<3.5) a=vC*(.93+.10*tn(vec2(dot(vO,vec3(.03,1.9,.03)),dot(vO,vec3(.05,.02,.05)))).a); /* brushed, clean steel */ vec3 ln=normalize(vL);
        float top=vO.y>-.02?2.75:-.1; float z=mod(vO.z,2.6)-1.3; vec3 to=vec3(-vO.x,top-vO.y,-z); float dl=length(to); to/=dl; float near=max(dot(ln,to),0.)/(1.+dl*dl*.30); vec3 l=vec3(.40,.41,.43)*(ln.y*.22+.86)*mix(1.,.35,uRed)+lampc*(near*2.1+.52*(ln.y*.35+.65)); l*=mix(1.,.62,uRed); l*=mix(1.06,.80,smoothstep(.0,.9,abs(vO.x)/4.4-.25)); float ft=vO.y>-.02?vO.y-.2:vO.y+2.7; l*=.62+.38*smoothstep(0.,.5,ft);
        vec3 R=reflect(V,n); float sp=pow(max(R.y,0.),mix(50.,5.,rough)); vec3 c=a*l+lampc*sp*(f0*.75+.03)*(1.-rough*.6); gl_FragColor=vec4(c*exp(-d*.010),1.); }` }),
    // Sunlight without air: hard and white on one side, blue light from the Earth below on the other
    space: new THREE.ShaderMaterial({ uniforms: { ...shared, ...spaceLight }, vertexShader: vert, fragmentShader: COMMON + vary + surface + /* glsl */`
      uniform vec3 uSunD; uniform float uDay,uEarthGlow; void main(){ vec3 n=normalize(vN),V=normalize(vV); float d=length(vV); if(vM>1.5&&vM<2.5){ gl_FragColor=vec4(vC*1.9,1.); return; } vec3 a=surface(n,d*uPx); float s=max(dot(n,uSunD),0.)*uDay; vec3 l=vec3(.075,.085,.12)*(1.6-.9*uDay)+vec3(.16,.17,.21)*(1.-uDay)*max(dot(n,-V),0.)+vec3(1.72,1.62,1.46)*s+vec3(.20,.34,.55)*uEarthGlow*pow(max(-n.y*.5+.5,0.),1.4); vec3 R=reflect(V,n); float sp=pow(max(dot(R,uSunD),0.),mix(300.,8.,sqrt(rough)))*mix(3.,.15,sqrt(rough))*uDay; float fr=f0+(max(1.-rough,f0)-f0)*pow(1.-max(dot(n,-V),0.),5.); vec3 E=mix(vec3(.01,.012,.02),vec3(.25,.42,.68)*uEarthGlow,smoothstep(.05,-.25,R.y)); gl_FragColor=vec4(a*l+E*fr*(1.-rough*.6)+vec3(1.2,1.1,1.)*sp*(.3+f0*2.),1.); }` }),
    glow: new THREE.ShaderMaterial({ uniforms: shared, vertexShader: 'attribute vec3 color; varying vec3 vC; void main(){ vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor=vec4(vC*1.7,1.); }' }),
    flame: new THREE.ShaderMaterial({ uniforms: { uTime: shared.uTime, uPx: shared.uPx, uBurn: { value: 0 }, uSeed: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: /* glsl */`
      varying float vL; varying vec3 vN,vV; uniform float uBurn,uSeed,uTime;
      void main(){ vL=position.z; float len=mix(1.3,6.4,uBurn)*(1.+.07*sin(uTime*71.+uSeed)+.05*sin(uTime*113.)); float w=mix(.72,1.02,uBurn); vec4 p=modelMatrix*vec4(position.xy*w,position.z*len,1.); vN=mat3(modelMatrix)*vec3(position.xy,.0001); vV=p.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*p; }`,
      fragmentShader: /* glsl */`
      varying float vL; varying vec3 vN,vV; uniform float uBurn,uTime;
      void main(){ float e=abs(dot(normalize(vN),normalize(vV))), f=pow(1.-vL,1.6)*(.25+.75*e); float dia=.72+.28*sin(vL*34.-uTime*3.); vec3 c=mix(vec3(1.,.34,.10),vec3(1.,.86,.62),f)*(1.+uBurn*1.3); c=mix(c,vec3(.55,.62,1.3),smoothstep(.25,0.,vL)*.5); gl_FragColor=vec4(c*f*mix(1.,dia,uBurn),1.); }` }),
  };
  return mats;
}

const flameShape = (() => {
  const g = new THREE.LatheGeometry([[0.5, 0], [0.56, 0.12], [0.46, 0.4], [0.24, 0.75], [0.0, 1]].map((v) => new THREE.Vector2(...v)), 18);
  g.rotateX(Math.PI / 2); return g;
})();

export class JetModel extends THREE.Group {
  constructor(kind, shared) {
    super();
    if (!cache.has(kind)) cache.set(kind, parts(PAINT[kind]));
    const g = cache.get(kind), m = materials(shared);
    const add = (geo, parent) => { const o = new THREE.Mesh(geo, m.skin); o.layers.enable(1); parent.add(o); return o; };
    add(g.body, this);
    this.fins = g.fins.map((geo, i) => { const o = add(geo, this); o.position.set(i ? 2.1 : -2.1, -0.1, 6.9); return o; });
    this.flaps = g.flaps.map((geo, i) => { const o = add(geo, this); o.position.set(i ? 2.7 : -2.7, 0.04, 4.2); return o; });
    const w = new Builder(), tyre = rgb(0x232126, 1, 10), leg = rgb(0xb9b6bc, 1, 3);
    for (const [x, z] of [[0, -5.4], [-1.9, 1.6], [1.9, 1.6]]) { w.pill([x, -0.6, z + 0.1], [x, -1.42, z], 0.075, 0.06, leg, 8); w.pill([x, -0.7, z + 0.6], [x, -1.2, z], 0.035, 0.035, leg, 6); w.wheel(x, -1.44, z, 0.33, 0.11, tyre, leg); }
    this.gear = add(w.geometry(), this); this.gear.visible = false;
    this.flames = [-1, 1].map((s) => {
      const mat = m.flame.clone(); mat.uniforms.uTime = shared.uTime; mat.uniforms.uPx = shared.uPx; mat.uniforms.uSeed.value = s * 2;
      const o = new THREE.Mesh(flameShape, mat); o.position.set(s * 1.32, -0.12, 8.2); o.frustumCulled = false; this.add(o); return o;
    });
  }
  dropShadow() {} // the shadow map does this now
  pose(flight) {
    const { x, y } = flight.stick;
    this.fins[0].rotation.x = y * 0.4 + x * 0.22; this.fins[1].rotation.x = y * 0.4 - x * 0.22;
    this.flaps[0].rotation.x = x * 0.45 + flight.brake * 0.6; this.flaps[1].rotation.x = -x * 0.45 + flight.brake * 0.6;
    this.gear.visible = flight.gear > 0.05; this.gear.position.y = (1 - flight.gear) * 1.3;
    const lit = !flight.dead && !(flight.landed && flight.throttle < 0.05 && flight.boost < 0.05);
    for (const f of this.flames) { f.material.uniforms.uBurn.value = Math.min(1, flight.throttle * 0.42 + flight.boost); f.visible = lit && flight.brake < 0.7; }
  }
}
