// Buildings, bridges, docks and airport things. Each place is one mesh, so hundreds of
// houses cost almost nothing to draw.
import * as THREE from 'three';
import { Builder, rgb, paintMesh, materials } from './jet.js';
import { DARK, GLASS, GLINT, WOOD, WHITE, STEEL, RED, YELLOW } from './models.js';
import { SIZE } from '../sim/grid.js';
import { gap } from '../sim/places.js';
import { FORT } from './war.js';

const WALLS = [0xe8d3b0, 0xd9a878, 0xc7cbd8, 0xe3bfae, 0xb9c4a2, 0xd8c79a].map((c) => rgb(c)), ROOFS = [0xa8402f, 0x7a3550, 0x4f5f86, 0xc0672e, 0x5d4a72].map((c) => rgb(c)), LIT = rgb(0xffd88a), CONC = rgb(0xb9b2c2), CONC2 = rgb(0x8d86a0), SHOPS = [0xd8562c, 0x2f8f9e, 0xf2b632, 0x5b8a4a, 0x7a5aa8].map((c) => rgb(c));
const pick = (L, s) => L[Math.floor(s * 997) % L.length];

// Four walls with windows cut in as coloured panes (no flicker, they are part of the wall)
function walls(b, w, d, y0, y1, col, floors, door, seed, cx = 0, cz = 0) {
  const side = (L, fn, n, doorAt) => { const step = 2 * L / n; for (let i = 0; i < n; i++) { const a = -L + i * step, c = a + step, m0 = a + step * 0.28, m1 = c - step * 0.28; fn(a, m0, y0 - 3, y1, col); fn(m1, c, y0 - 3, y1, col); let y = y0 - 3; const H = (y1 - y0) / floors;
    for (let f = 0; f < floors; f++) { const isDoor = f === 0 && i === doorAt, s = y0 + f * H + (isDoor ? 0 : H * 0.34), t = y0 + f * H + H * (isDoor ? 0.72 : 0.76); fn(m0, m1, y, s, col); fn(m0, m1, s, t, isDoor ? WOOD : (seed * 77 + i * 13 + f * 7) % 1 > 0.62 ? LIT : GLASS); y = t; } fn(m0, m1, y, y1, col); } };
  const nx = Math.max(2, Math.round(w / 1.7)), nz = Math.max(2, Math.round(d / 1.7));
  side(w, (a, c, p, q, k) => b.quad([cx + c, p, cz - d], [cx + a, p, cz - d], [cx + a, q, cz - d], [cx + c, q, cz - d], k), nx, door ? Math.floor(nx / 2) : -1); side(w, (a, c, p, q, k) => b.quad([cx + a, p, cz + d], [cx + c, p, cz + d], [cx + c, q, cz + d], [cx + a, q, cz + d], k), nx, -1);
  side(d, (a, c, p, q, k) => b.quad([cx - w, p, cz + a], [cx - w, p, cz + c], [cx - w, q, cz + c], [cx - w, q, cz + a], k), nz, -1); side(d, (a, c, p, q, k) => b.quad([cx + w, p, cz + c], [cx + w, p, cz + a], [cx + w, q, cz + a], [cx + w, q, cz + c], k), nz, -1);
}
const gable = (b, w, d, y, up, col, wall) => { const o = 0.5, L = { r: col.r * 1.18, g: col.g * 1.18, b: col.b * 1.18 }; b.quad([-w - o, y - 0.2, -d - o], [-w - o, y + up, 0], [w + o, y + up, 0], [w + o, y - 0.2, -d - o], L); b.quad([w + o, y - 0.2, d + o], [w + o, y + up, 0], [-w - o, y + up, 0], [-w - o, y - 0.2, d + o], col); b.quad([-w - o, y - 0.2, -d - o], [w + o, y - 0.2, -d - o], [w + o, y - 0.2, d + o], [-w - o, y - 0.2, d + o], DARK); b.tri([-w, y - 0.1, -d], [-w, y - 0.1, d], [-w, y + up - 0.1, 0], wall); b.tri([w, y - 0.1, d], [w, y - 0.1, -d], [w, y + up - 0.1, 0], wall); };

const BUILD = { ...FORT,
  house(b, t) { const c = pick(WALLS, t.seed), r = pick(ROOFS, t.seed * 1.7 + 0.1); walls(b, t.w, t.d, 0, t.h, c, t.h > 4 ? 2 : 1, true, t.seed); gable(b, t.w, t.d, t.h, t.d * 0.62, r, c); b.box(t.w * 0.5, t.h + t.d * 0.5, t.d * 0.3, 0.35, 0.9, 0.35, rgb(0x8a4a45)); },
  shop(b, t) { const c = pick(WALLS, t.seed), s = pick(SHOPS, t.seed * 2.3), n = Math.round((t.h - 0.1) / 3.2); walls(b, t.w, t.d, 0, t.h, c, n, true, t.seed); b.box(0, t.h + 0.35, 0, t.w + 0.2, 0.35, t.d + 0.2, s, CONC2); b.box(0, 3.0, -t.d - 0.7, t.w * 0.92, 0.1, 0.75, s, { r: s.r * 1.15, g: s.g * 1.15, b: s.b * 1.15 }); b.box(t.w * 0.4, t.h + 1.4, 1, 0.9, 0.9, 0.9, STEEL, CONC); },
  shed(b, t) { walls(b, t.w, t.d, 0, t.h, rgb(0xb0583c), 1, true, t.seed); gable(b, t.w, t.d, t.h, 2.6, rgb(0x5d6a8c), rgb(0xb0583c)); },
  terminal(b, t) { walls(b, t.w, t.d, 0, t.h, WHITE, 2, true, t.seed); b.box(0, t.h + 0.4, 0, t.w + 1, 0.4, t.d + 1.4, rgb(0x2f8f9e), CONC); b.box(0, t.h + 1.6, -t.d - 0.8, 7, 0.8, 0.2, RED); },
  hangar(b, t) { const G = rgb(0x6f8a94), n = 8; for (const s of [-1, 1]) b.box(s * t.w, 3.2, 0, 0.5, 3.4, t.d, G); for (let i = 0; i < n; i++) { const P = (k, z, o = 0) => { const a = Math.PI * k / n; return [-Math.cos(a) * (t.w + 0.5 - o), 6.4 + Math.sin(a) * (4.4 - o), z]; }; const c = i % 2 ? rgb(0x8fa9b0) : rgb(0x7d97a0); b.quad(P(i, -t.d - 0.6), P(i, t.d), P(i + 1, t.d), P(i + 1, -t.d - 0.6), c); b.quad(P(i + 1, -t.d - 0.6, 0.5), P(i + 1, t.d, 0.5), P(i, t.d, 0.5), P(i, -t.d - 0.6, 0.5), rgb(0x4a4766)); b.tri(P(i, t.d), [0, 6.4, t.d], P(i + 1, t.d), G); b.tri(P(i + 1, t.d - 0.2, 0.5), [0, 6.4, t.d - 0.2], P(i, t.d - 0.2, 0.5), rgb(0x4a4766)); b.quad(P(i, -t.d - 0.6), P(i + 1, -t.d - 0.6), P(i + 1, -t.d - 0.6, 0.5), P(i, -t.d - 0.6, 0.5), YELLOW); } b.box(0, 3.1, t.d, t.w, 3.4, 0.2, rgb(0x57546f), G); },
  tower(b) { b.box(0, 9, 0, 3, 12, 3, WHITE, CONC); for (let y = 2; y < 19; y += 4.2) b.box(0, y, -3.02, 0.7, 0.9, 0.05, GLASS); b.box(0, 14, 0, 3.05, 0.6, 3.05, RED); b.box(0, 21.6, 0, 5, 0.6, 5, CONC2, CONC); b.box(0, 23.7, 0, 4.4, 1.5, 4.4, GLASS, GLASS, 1.12); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.box(x * 4.7, 23.7, z * 4.7, 0.18, 1.5, 0.18, WHITE); b.box(0, 25.6, 0, 5.4, 0.4, 5.4, RED, rgb(0xb02a34)); b.post(0, 26, 31, 0, 0.12, 0.05, STEEL, 5); },
  tank(b) { b.post(0, -3, 6, 0, 5, 5, WHITE, 14, CONC); b.post(0, 6, 7, 0, 5, 0.5, CONC, 14); b.post(0, 3.2, 4.4, 0, 5.06, 5.06, RED, 14); }, pump(b) { b.box(0, 0.8, 0, 1, 1, 0.55, RED, WHITE); b.box(0, 1.1, -0.57, 0.6, 0.35, 0.03, GLINT); },
  sock(b) { b.post(0, 0, 6, 0, 0.12, 0.08, WHITE, 6); b.box(0.9, 5.7, 0, 0.5, 0.35, 0.35, RED); b.box(1.8, 5.65, 0, 0.42, 0.28, 0.28, WHITE); b.box(2.6, 5.6, 0, 0.4, 0.2, 0.2, RED); }, lamp(b) { b.post(0, 0, 5.6, 0, 0.1, 0.07, DARK, 6); b.box(0, 5.6, 0.7, 0.07, 0.06, 0.8, DARK); b.box(0, 5.45, 1.4, 0.2, 0.1, 0.35, LIT, DARK); },
  station(b) { b.box(0, 0.0, -2, 11.5, 0.07, 8, CONC2, rgb(0xa39cb2)); for (const s of [-1, 1]) b.box(s * 7, 2.5, -2.5, 0.25, 2.6, 0.25, WHITE); b.box(0, 5.35, -2.5, 8.2, 0.4, 4.7, RED, WHITE); b.box(0, 5.35, -2.5, 8.25, 0.13, 4.75, WHITE); for (const s of [-3.4, 3.4]) { b.box(s, 0.1, -2.5, 0.8, 0.14, 1.9, CONC); b.box(s, 1.0, -2.5, 0.42, 0.85, 0.7, RED, WHITE); b.box(s, 1.35, -2.5, 0.45, 0.25, 0.45, GLINT); } walls(b, 5.5, 3, 0, 3.7, WHITE, 1, true, 0.3, 0, 7.5); b.box(0, 3.95, 7.5, 5.8, 0.28, 3.3, RED, CONC); b.box(10.5, 4, -7, 0.18, 4.2, 0.18, WHITE); b.box(10.5, 7.6, -7, 1.5, 1.3, 0.2, RED); b.box(10.5, 7.9, -7, 1.0, 0.5, 0.23, WHITE); },
  dock(b, t) { for (let u = -6; u < t.long; u += 1.5) b.box(0, -0.12, -u - 0.75, 4, 0.12, 0.72, WOOD, (u / 1.5) % 2 ? rgb(0xc08850) : rgb(0xb07a48)); for (let u = 2; u < t.long; u += 11) for (const s of [-1, 1]) b.post(s * 4.1, -14, 1.0, -u, 0.28, 0.28, rgb(0x7a4a34), 7); b.box(-3.2, 0.9, -40, 0.45, 0.9, 0.35, RED, WHITE); },
  lighthouse(b) { for (let i = 0; i < 6; i++) b.post(0, i * 3.4 - 1, i * 3.4 + 2.4, 0, 3 - i * 0.24, 2.76 - i * 0.24, i % 2 ? RED : WHITE, 12); b.post(0, 19.4, 19.9, 0, 2.6, 2.6, DARK, 12); b.post(0, 19.9, 22, 0, 1.2, 1.2, LIT, 8); b.post(0, 22, 24, 0, 1.7, 0.05, RED, 10); },
};

export class Town {
  constructor(scene, world, shared) {
    this.sites = []; this.shared = shared; const P = world.places;
    // Group things by the place they belong to
    const by = new Map(); for (const t of P.things) by.has(t.site) ? by.get(t.site).push(t) : by.set(t.site, [t]);
    const add = (x, z, fn, r) => { const b = new Builder(); fn(b); if (!b.p.length) return; const o = paintMesh(b.geometry(), shared); scene.add(o); this.sites.push({ o, x, z, r }); };
    for (const [s, L] of by) add(s.x, s.z, (b) => { for (const t of L) { b.move(gap(t.x - s.x), t.y, gap(t.z - s.z), t.heading); BUILD[t.type](b, t); } }, 500);
    // Bridges
    for (const { pts, half } of P.roads) for (let i = 0; i < pts.length;) { if (!pts[i].bridge) { i++; continue; } let j = i; while (j < pts.length && pts[j].bridge) j++; const S = pts.slice(i, j); i = j; if (S.length < 2) continue; const m = S[S.length >> 1], w = half + 0.8;
      add(m.x, m.z, (b) => { const E = S.map((p, k) => { const a = S[Math.max(0, k - 1)], c = S[Math.min(S.length - 1, k + 1)], L = Math.hypot(c.x - a.x, c.z - a.z); return { x: p.x - m.x, z: p.z - m.z, y: p.y + 0.12, nx: -(c.z - a.z) / L, nz: (c.x - a.x) / L }; }), Q = (e, s, dy) => [e.x + e.nx * s, e.y + dy, e.z + e.nz * s], ROADC = rgb(0x6a6480), RAIL = rgb(0xd8562c);
        for (let k = 0; k < E.length - 1; k++) { const A = E[k], B = E[k + 1]; const strip = (s0, s1, dy, c) => b.quad(Q(A, s0, dy), Q(A, s1, dy), Q(B, s1, dy), Q(B, s0, dy), c); strip(-w, -w + 0.7, 0, CONC); strip(-w + 0.7, -0.16, 0, ROADC); strip(-0.16, 0.16, 0, YELLOW); strip(0.16, w - 0.7, 0, ROADC); strip(w - 0.7, w, 0, CONC);
          b.quad(Q(B, -w, -1.1), Q(B, w, -1.1), Q(A, w, -1.1), Q(A, -w, -1.1), CONC2); b.quad(Q(A, w, 0), Q(A, w, -1.1), Q(B, w, -1.1), Q(B, w, 0), CONC); b.quad(Q(B, -w, 0), Q(B, -w, -1.1), Q(A, -w, -1.1), Q(A, -w, 0), CONC);
          for (const s of [-1, 1]) { const g = (o, y0, y1, flip) => (flip ? b.quad(Q(A, s * o, y0), Q(B, s * o, y0), Q(B, s * o, y1), Q(A, s * o, y1), RAIL) : b.quad(Q(B, s * o, y0), Q(A, s * o, y0), Q(A, s * o, y1), Q(B, s * o, y1), RAIL)); g(w - 0.05, 0.7, 1.0, s > 0); g(w - 0.12, 0.7, 1.0, s < 0); b.box(A.x + A.nx * s * (w - 0.1), A.y + 0.5, A.z + A.nz * s * (w - 0.1), 0.09, 0.5, 0.09, RAIL); if (k % 3 === 1) b.box(A.x + A.nx * s * w * 0.62, A.y - 9, A.z + A.nz * s * w * 0.62, 0.75, 8, 0.75, CONC2); } } }, 400); }
  }
  update(camera) {
    const c = camera.position; for (const s of this.sites) { const dx = gap(s.x - c.x), dz = gap(s.z - c.z), d = Math.hypot(dx, dz); s.o.visible = d < 5600; s.o.edge.visible = d < 1500; s.o.position.set(c.x + dx, 0, c.z + dz); }
  }
}
