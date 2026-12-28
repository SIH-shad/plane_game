// The space centre: where it stands, what is on it, and where you can use the rocket computer.
import { rng, clamp } from './noise.js';
import { SIZE } from './grid.js';
import { gap, spot, local } from './places.js';

// Everything in the centre's own axes: u along its heading, v to its right. The pad is in front of the hall.
export const LAYOUT = { pad: [0, -78], hall: [0, 78], room: [-84, 66], heli: [-120, -34], land: [128, -92], deck: 5.2, slab: 0.35 }; // deck: height of the launch table above the ground
const DESKS = [{ at: 'room', u: 0, v: -2.4 }, { at: 'hall', u: 11, v: -9 }];

export function planCentre(world, { bases, towns, ports, forts, targets, stations, near, around, H, route, lay, nodes, mix, smooth }) {
  const r = rng(world.seed * 907 + 11), dist = (o, x, z) => Math.hypot(gap(o.x - x), gap(o.z - z)), far = (L, x, z, d) => L.every((o) => dist(o, x, z) > d), h = world.h, tried = [];
  for (let t = 0; t < 9000; t++) {
    const x = r() * SIZE, z = r() * SIZE, y = H(x, z); if (y < 6 || y > 70 || !far(bases, x, z, 1500) || !far(towns, x, z, 800) || !far(forts, x, z, 1500) || !far(ports, x, z, 420) || !far(targets, x, z, 500) || !far(stations, x, z, 330)) continue;
    let s = 0; for (let a = 0; a < 16; a++) for (const d of [70, 140, 200]) { const q = H(x + Math.sin(a * 0.3927) * d, z + Math.cos(a * 0.3927) * d); s -= Math.min(60, Math.abs(q - y)) + (q < 3 ? 24 : 0); }
    if (near[(Math.round(z / 16) & 1023) * 1024 + (Math.round(x / 16) & 1023)] < 230) s -= 700; let sea = 0; for (let d = 400; d < 2400; d += 200) sea += H(x + d, z) < 0 ? 1 : 0; tried.push({ x, z, y, s: s + sea * 45 }); // real rockets leave eastward over the sea
  }
  tried.sort((a, b) => b.s - a.s); let c = null, way = null;
  for (const f of tried.slice(0, 14)) { for (const o of [...nodes].sort((a, b) => dist(a, f.x, f.z) - dist(b, f.x, f.z)).slice(0, 2)) { f.heading = Math.atan2(gap(o.x - f.x), -gap(o.z - f.z)) + Math.PI; const q = route(o, spot(f, -178, 0)); if (q) { c = f; way = [q, o.y]; break; } } if (c) break; }
  if (!c) { c = tried[0]; c.heading = 0; } c.kind = 'centre'; c.name = 'DHRUBA SPACE CENTRE'; c.r = 230;
  const flat = () => around(c.x, c.z, 380, (i, x, z) => { const { u, v } = local(c, x, z), out = Math.hypot(Math.max(0, Math.abs(u) - 172), Math.max(0, Math.abs(v) - 128)); h[i] = mix(h[i], c.y, 1 - smooth(0, 150, out)); near[i] = Math.min(near[i], out + 8); });
  flat(); if (way) lay(way[0], 5.2, way[1], c.y); flat();
  const line = (L) => { const a = []; for (let i = 1; i < L.length; i++) { const [u0, v0] = L[i - 1], [u1, v1] = L[i], n = Math.max(3, Math.round(Math.hypot(u1 - u0, v1 - v0) / 12)); for (let k = i > 1 ? 1 : 0; k <= n; k++) a.push(spot(c, mix(u0, u1, k / n), mix(v0, v1, k / n))); } lay(a, 5.2, c.y, c.y); };
  line([[-178, 0], [110, 0]]); line([[0, 52], [0, -44]]); line([[-84, 0], [-84, 46]]); flat();
  const things = [], put = (type, u, v, turn = 0, o = {}) => { const p = spot(c, u, v); things.push({ type, x: p.x, z: p.z, y: c.y, heading: c.heading + turn, seed: r(), site: c, ...o }); }, Q = Math.PI / 2;
  put('launchpad', ...LAYOUT.pad, -Q); put('hall', ...LAYOUT.hall, -Q, { w: 20, d: 17, h: 46 }); put('mission', ...LAYOUT.room, -Q, { w: 13, d: 8, h: 7 }); put('pad', ...LAYOUT.heli); put('ear', 74, 74, -Q - 0.5); put('ear', 112, 52, -Q + 0.4); put('ear', 112, 96, -Q);
  put('ball', 58, -92); put('ball', 78, -92); put('ball', 58, -112, 0, { cold: true }); put('watertower', -48, -104); put('landpad', ...LAYOUT.land, -Q); for (const [u, v, a] of [[-150, 9, 0], [-110, 9, 0], [-60, 9, 0], [50, 9, 0], [90, 9, 0], [-9, 30, Q], [-9, -30, Q], [-93, 26, Q]]) put('lamp', u, v, a);
  return { centre: c, things };
}

export class Centre {
  constructor(game) { this.g = game; this.c = game.world.places.centre; this.pad = { ...spot(this.c, ...LAYOUT.pad), y: this.c.y + LAYOUT.deck }; this.land = { ...spot(this.c, ...LAYOUT.land), y: this.c.y + LAYOUT.slab }; this.lz = { e: gap(this.land.x - this.pad.x), n: -gap(this.land.z - this.pad.z), h: this.land.y - this.pad.y }; }
  // Standing at one of the rocket computers?
  action() {
    const g = this.g, p = g.person; if (g.ride || !g.player.alive || p.state === 'swim' || p.state === 'chute' || Math.abs(gap(p.pos.x - this.c.x)) > 260 || Math.abs(gap(p.pos.z - this.c.z)) > 260 || Math.abs(p.pos.y - this.c.y) > 3) return null; const { u, v } = local(this.c, p.pos.x, p.pos.z);
    for (const d of DESKS) { const [a, b] = LAYOUT[d.at]; if (Math.hypot(u - a - d.u, v - b - d.v) < 3.4) return { say: 'USE THE ROCKET COMPUTER', go: () => 'rocket' }; } return null;
  }
  far(p) { return Math.hypot(gap(p.x - this.pad.x), gap(p.z - this.pad.z)); }
}
export { clamp };
