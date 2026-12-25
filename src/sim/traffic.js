// Drones that travel the world on fixed loops: ships, planes and helicopters.
// Where they are depends only on the clock, so everyone sees them in the same place.
import { rng } from './noise.js';
import { SIZE } from './grid.js';
const gap = (d) => d - SIZE * Math.round(d / SIZE);

export const DRONES = {
  ship: { name: 'DRONE SHIP', n: 4, speed: 9, L: [420, 1300], R: 150 },
  plane: { name: 'DRONE PLANE', n: 5, speed: 46, L: [1500, 2800], R: 420 },
  copter: { name: 'DRONE COPTER', n: 3, speed: 27, L: [600, 1300], R: 140 },
};
// A loop is two straights joined by two half circles. `s` is how far along it something is, in metres.
export const loopLength = (r) => 4 * r.L + 2 * Math.PI * r.R;
export function along(r, s, out = {}) {
  const T = loopLength(r), H = Math.PI * r.R; s = ((s % T) + T) % T; let a, b, h = 0, lean = 0;
  if (s < 2 * r.L) { a = -r.L + s; b = -r.R; } else if ((s -= 2 * r.L) < H) { const q = s / r.R; a = r.L + r.R * Math.sin(q); b = -r.R * Math.cos(q); h = q; lean = Math.sin(q); }
  else if ((s -= H) < 2 * r.L) { a = r.L - s; b = r.R; h = Math.PI; } else { const q = (s - 2 * r.L) / r.R; a = -r.L - r.R * Math.sin(q); b = r.R * Math.cos(q); h = Math.PI + q; lean = Math.sin(q); }
  const S = Math.sin(r.turn), C = Math.cos(r.turn); out.x = r.x + S * a + C * b; out.z = r.z - C * a + S * b; out.heading = r.turn + h; out.lean = lean; return out;
}
const legs = (r, step, fn) => { for (let s = 0, T = loopLength(r); s < T; s += step) if (!fn(along(r, s))) return false; return true; };

export function planTraffic(world) {
  if (world.routes) return world.routes; const r = rng(world.seed * 577 + 9), P = world.places, out = [], far = (o, x, z) => Math.hypot(gap(o.x - x), gap(o.z - z));
  for (const kind of ['ship', 'plane', 'copter']) for (let n = 0, D = DRONES[kind]; n < D.n; n++) { let best = null;
    for (let t = 0; t < 9000; t++) {
      // Stay within reach of a missile base, each one in turn
      const f = P.forts[(n + (kind === 'copter' ? 2 : 0)) % P.forts.length], a = r() * 6.2832, d = 900 + r() * (kind === 'ship' ? 5200 : 3200), c = { kind, x: f.x + Math.sin(a) * d, z: f.z - Math.cos(a) * d, turn: r() * 6.2832, L: D.L[0] + r() * (D.L[1] - D.L[0]) * (kind === 'ship' ? 1 - t / 9000 : 1), R: D.R, speed: D.speed };
      if (kind === 'ship') { if (world.height(c.x, c.z) > -6 || P.ports.some((p) => far(p, c.x, c.z) < 500 + c.L) || P.targets.some((p) => far(p, c.x, c.z) < 260 && p.kind === 'raft') || out.some((o) => o.kind === kind && far(o, c.x, c.z) < o.L + c.L + 700)) continue;
        if (legs(c, 45, (p) => { const S = Math.sin(p.heading) * 34, C = Math.cos(p.heading) * 34; return world.height(p.x, p.z) < -5 && world.height(p.x + S, p.z - C) < -4 && world.height(p.x + C * 0.6, p.z + S * 0.6) < -4 && world.height(p.x - C * 0.6, p.z - S * 0.6) < -4; })) { best = c; c.y = 0; break; } continue; }
      if (t > 260 && best) break; if (out.some((o) => o.kind === kind && far(o, c.x, c.z) < 1300)) continue; let top = 0; legs(c, 90, (p) => { top = Math.max(top, world.surface(p.x, p.z)); return true; }); c.y = Math.round(top + (kind === 'plane' ? 110 : 75)); if (!best || c.y < best.y) best = c;
    }
    if (best) { best.phase = r() * loopLength(best); best.name = `${D.name} ${n + 1}`; out.push(best); } }
  return (world.routes = out);
}
