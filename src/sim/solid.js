// Things you can stand on or bump into: buildings, docks, bridges, ships, trees.
import { SIZE } from './grid.js';
import { gap } from './places.js';
const Q = 64, W = SIZE / Q, key = (i, j) => ((j % W + W) % W) * W + ((i % W + W) % W);

const wall = (x0, z0, x1, z1) => [(x0 + x1) / 2, (z0 + z1) / 2, Math.max(0.2, (x1 - x0) / 2), Math.max(0.2, (z1 - z0) / 2), -1, 9];
// Solid parts of each building, in its own space: x right, z back, then half sizes, bottom and top.
const SHAPES = {
  house: (t) => [[0, 0, t.w, t.d, -3, t.h + 0.5], [0, 0, t.w, t.d * 0.4, t.h, t.h + t.d * 0.55]], block: (t) => [[0, 0, t.w, t.d, -4, t.h], ...(t.pad ? [] : [[t.w - 2.1, t.d - 2.1, 1.6, 1.6, t.h, t.h + 2.6]])], tree: () => [[0, 0, 0.3, 0.3, -1, 3.2]], bench: () => [[0, 0, 0.9, 0.3, -1, 0.5]], stall: () => [[0, 0, 1.5, 1.0, -1, 1.0]], shop: (t) => [[0, 0, t.w, t.d, -3, t.h]], shed: (t) => [[0, 0, t.w, t.d, -3, t.h]], terminal: (t) => [[0, 0, t.w, t.d, -3, t.h]],
  hangar: (t) => [[-t.w, 0, 0.6, t.d, -3, t.h], [t.w, 0, 0.6, t.d, -3, t.h], [0, t.d, t.w, 0.6, -3, t.h], [0, 0, t.w, t.d, t.h - 0.6, t.h + 1.5]],
  tower: () => [[0, 0, 3, 3, -3, 21], [0, 0, 5.4, 5.4, 21, 26]], tank: () => [[0, 0, 5, 5, -3, 6.5]], pump: () => [[0, 0, 1, 0.6, -1, 1.9]], sock: () => [], lamp: () => [[0, 0, 0.2, 0.2, -1, 6]],
  quay: () => [[0, 0, 5, 80, -20, 0], [2.6, 58, 2.2, 5, -1, 4.2], [3.2, -20, 1.1, 1.1, -1, 9]],
  station: () => [[0, 7.5, 5.5, 3, -3, 4], [0, -2.5, 8, 4.5, 5, 5.7], [-3.4, -2.5, 0.5, 1.2, -1, 1.7], [3.4, -2.5, 0.5, 1.2, -1, 1.7], [-7, -2.5, 0.3, 0.3, -1, 5], [7, -2.5, 0.3, 0.3, -1, 5], [10.5, -7, 0.4, 0.4, -1, 9]],
  dock: (t) => [[0, -t.long / 2 + 3, 4, t.long / 2 + 3, -14, 0]], lighthouse: () => [[0, 0, 3, 3, -4, 22]],
  bunker: () => [[-3.6, 0, 1.4, 4, -3, 4.4], [3.6, 0, 1.4, 4, -3, 4.4], [0, 1.6, 2.4, 2.4, -3, 4.4]], silo: () => [[0, 0, 3.4, 3.4, -3, 1.1]], pad: () => [], raft: () => [[0, 0, 11, 11, -4, 1.4]], hut: () => [[0, 0, 5, 4, -3, 5]], dish: () => [[0, 0, 2.6, 2.6, -3, 12]],
  // The space centre: walk-in hall and control room, launch table with its tower
  hall: (t) => [[-t.w, 0, 0.8, t.d, -3, t.h], [t.w, 0, 0.8, t.d, -3, t.h], [0, t.d, t.w, 0.8, -3, t.h], [0, 0, t.w + 1, t.d + 1, t.h, t.h + 1.5], [11, -9, 1.8, 0.7, -1, 1.1], [-12, 6, 3.2, 6, -1, 4.6], [-3, 9, 3, 5, -1, 4.2], [6, 9, 2.6, 2.6, -1, 3.4], [14, 6, 2.2, 5, -1, 3.6]],
  mission: (t) => [[-t.w, 0, 0.4, t.d, -3, t.h], [t.w, 0, 0.4, t.d, -3, t.h], [0, t.d, t.w, 0.4, -3, t.h], [0, 0, t.w + 0.6, t.d + 0.6, t.h, t.h + 0.6], [0, -0.9, 5.2, 0.6, -1, 1.05], [0, 3.2, 8.4, 0.6, -1, 1.05]],
  launchpad: () => [[0, 0, 17, 17, -3, 0.5], [0, 0, 14.5, 14.5, -3, 1.0], [0, 0, 4.2, 4.2, 0.9, 5.2], [-10.5, 0, 3.1, 3.1, 0.9, 79], ...[[-24, -24], [24, -24], [24, 24], [-24, 24]].map(([x, z]) => [x, z, 0.5, 0.5, -1, 84])], landpad: () => [[0, 0, 28, 11, -3, 0.35], [0, 0, 20, 20, -3, 0.35], [0, 0, 11, 28, -3, 0.35]], ear: () => [[0, 0, 2.4, 2.4, -3, 7]], ball: () => [[0, 0, 5.4, 5.4, -3, 12.5]], watertower: () => [[0, 0, 2.2, 2.2, -3, 40]],
  // Rooms under a missile base: lift, assembly hall, launch room, and what stands in them
  rooms: () => [wall(-12.4, -8, -12, 12), wall(12, -8, 12.4, 12), wall(-12, 12, -2, 12.4), wall(2, 12, 12, 12.4), wall(-2.4, 12, -2, 17), wall(2, 12, 2.4, 17), wall(-2, 17, 2, 17.4), wall(-12, -8.5, -1.7, -8.1), wall(1.7, -8.5, 12, -8.1), wall(-9.4, -20, -9, -8.5), wall(9, -20, 9.4, -8.5), wall(-9, -20.4, 9, -20),
    [-4, 1.5, 1.2, 5.6, -1, 1.5], ...[8.6, 4.2, -0.2, -4.6].map((z) => [11.2, z, 0.8, 1.7, -1, 1.1]), [0, -17.4, 3.4, 0.7, -1, 1.1], [-7.6, -13.5, 0.8, 2.4, -1, 1.1], [7.6, -13.5, 0.8, 2.4, -1, 1.1]],
};

export class Solids {
  constructor(world) {
    this.world = world; this.boxes = new Map(); this.decks = new Map(); this.moving = [];
    const add = (map, x, z, reach, o) => { for (let j = Math.floor((z - reach) / Q); j <= Math.floor((z + reach) / Q); j++) for (let i = Math.floor((x - reach) / Q); i <= Math.floor((x + reach) / Q); i++) { const k = key(i, j); map.has(k) ? map.get(k).push(o) : map.set(k, [o]); } };
    for (const t of world.places.things) { const c = Math.cos(t.heading), s = Math.sin(t.heading);
      for (const [x, z, hx, hz, a, b] of SHAPES[t.type](t)) { const o = { x: t.x + x * c - z * s, z: t.z + x * s + z * c, c, s, hx, hz, y0: t.y + a, y1: t.y + b, type: t.type }; add(this.boxes, o.x, o.z, Math.hypot(hx, hz), o); } }
    for (const { pts, half } of world.places.roads) for (let i = 1; i < pts.length; i++) if (pts[i].bridge && pts[i - 1].bridge) { const a = pts[i - 1], b = pts[i]; add(this.decks, (a.x + b.x) / 2, (a.z + b.z) / 2, 16, { a, b, half: half + 0.8 }); }
  }
  #near(x, z) { return this.boxes.get(key(Math.floor(x / Q), Math.floor(z / Q))) || []; }

  // Below ground, inside the rooms of a missile base?
  cave(x, y, z) { for (const f of this.world.places.forts) if (y < f.y - 14 && Math.abs(gap(x - f.x)) < 30 && Math.abs(gap(z - f.z)) < 30) return f; return null; }

  // The highest thing under your feet. `step` is how high you can step up.
  floor(x, y, z, step = 0.7, wet = false, self = null) {
    const under = this.cave(x, y, z); let f = under ? under.floor : this.world.ground(x, z, wet);
    for (const d of this.decks.get(key(Math.floor(x / Q), Math.floor(z / Q))) || []) {
      const px = gap(x - d.a.x), pz = gap(z - d.a.z), dx = d.b.x - d.a.x, dz = d.b.z - d.a.z, L = dx * dx + dz * dz, t = (px * dx + pz * dz) / L; if (t < -0.12 || t > 1.12) continue;
      const k = Math.min(1, Math.max(0, t)); if (Math.hypot(px - dx * k, pz - dz * k) > d.half) continue; const top = d.a.y + (d.b.y - d.a.y) * k + 0.12; if (top <= y + Math.max(step, 1.6) && top > f) f = top;
    }
    const test = (b) => { if (b === self || b.y1 > y + step || b.y1 <= f) return; const px = gap(x - b.x), pz = gap(z - b.z); if (Math.abs(px * b.c + pz * b.s) < b.hx && Math.abs(-px * b.s + pz * b.c) < b.hz) f = b.y1; };
    for (const b of this.#near(x, z)) test(b); for (const b of this.moving) test(b);
    return f;
  }

  // Bridge railings: nudge you back before you drive over the edge.
  rail(p, inset) {
    let on = null, best = 1e9; for (const d of this.decks.get(key(Math.floor(p.x / Q), Math.floor(p.z / Q))) || []) { const px = gap(p.x - d.a.x), pz = gap(p.z - d.a.z), dx = d.b.x - d.a.x, dz = d.b.z - d.a.z, k = Math.min(1, Math.max(0, (px * dx + pz * dz) / (dx * dx + dz * dz))), ox = px - dx * k, oz = pz - dz * k, o = Math.hypot(ox, oz), top = d.a.y + (d.b.y - d.a.y) * k; if (Math.abs(p.y - top) < 1.6 && o < best) { best = o; on = { ox, oz, o, max: d.half - inset }; } }
    if (!on || on.o <= on.max || on.o > on.max + 3 || p.y < this.world.ground(p.x, p.z) + 1) return 0; const m = on.o - on.max; p.x -= on.ox / on.o * m; p.z -= on.oz / on.o * m; return m;
  }

  // Push a round body out of walls and tree trunks. Returns how hard it was pushed.
  push(p, radius, tall, step = 0.7, self = null, trees = true) {
    let hit = 0;
    const test = (b) => {
      if (b === self || p.y + step >= b.y1 || p.y + tall <= b.y0) return; const px = gap(p.x - b.x), pz = gap(p.z - b.z), u = px * b.c + pz * b.s, v = -px * b.s + pz * b.c;
      const cu = Math.min(b.hx, Math.max(-b.hx, u)), cv = Math.min(b.hz, Math.max(-b.hz, v)); let du = u - cu, dv = v - cv, d = Math.hypot(du, dv); if (d >= radius) return; let m = radius - d;
      if (d < 1e-6) { const a = b.hx - Math.abs(u), e = b.hz - Math.abs(v); if (a < e) { du = Math.sign(u) || 1; dv = 0; m = a + radius; } else { du = 0; dv = Math.sign(v) || 1; m = e + radius; } d = 1; }
      du = du / d * m; dv = dv / d * m; p.x += du * b.c - dv * b.s; p.z += du * b.s + dv * b.c; hit = Math.max(hit, m);
    };
    for (const b of this.#near(p.x, p.z)) test(b); for (const b of this.moving) test(b);
    if (trees && !this.cave(p.x, p.y, p.z)) this.world.trees(p.x, p.z, radius + 1.1, (tx, tz, r) => { const dx = p.x - tx, dz = p.z - tz, d = Math.hypot(dx, dz) || 1e-3, m = radius + r - d; if (m > 0 && p.y < this.world.ground(tx, tz) + 7) { p.x += dx / d * m; p.z += dz / d * m; hit = Math.max(hit, m); } });
    return hit;
  }
}
