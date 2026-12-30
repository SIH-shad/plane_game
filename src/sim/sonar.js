// Listening under water, with the sonar equation in decibels:
// what you hear = source level - loss on the way - noise around you + how well your ears point.
import { wrapPi, clamp } from './noise.js';
import { LAYER } from './sub.js';
import { gap } from './places.js';
const log = Math.log10, D = 180 / Math.PI;
export const loss = (r, cross) => 20 * log(Math.max(1, r)) + r * 0.002 + (cross ? 13 : 0); // spreading, soaking up, and the layer bending sound away
export const ownNoise = (u) => 10 * log(10 ** 6.2 + 10 ** ((54 + 3.9 * Math.abs(u)) / 10));    // the quiet sea, plus water rushing past your own ears
export const EARS = 14, NEED = 0;
export const subNoise = (u, d) => 108 + 2.0 * Math.abs(u) + (Math.abs(u) > 5 + d * 0.035 ? 14 : 0); // a fast propeller near the surface makes bubbles that hiss
export const KIND = { ship: 'CARGO SHIP', boat: 'SPEEDBOAT', sub: 'SUBMARINE', raft: 'RAFT', whale: 'WHALE', fish: 'TORPEDO', own: 'SHIP' };

// Two families of whales swim round the world, the same for everyone
export const whales = (ms) => [0, 1].map((i) => { const t = ms / 1000 * 0.0016 + i * 2.4, R = 2300 + i * 900, x = 4100 + i * 7600, z = 9800 - i * 5200; return { key: `w${i}`, x: x + Math.cos(t) * R, z: z + Math.sin(t * 1.0) * R, y: -34 - 12 * Math.sin(ms / 23000 + i), heading: Math.atan2(-Math.sin(t), -Math.cos(t)), speed: R * 0.0016 }; });

export class Sonar {
  constructor() { this.t = new Map(); this.fall = []; this.next = 0; this.turned = 0; this.head = null; this.echo = 0; this.pick = null; this.seen = 0; }
  // Everything in the sea that makes a sound
  sources(g, sub) {
    const L = []; for (const c of g.war.contacts()) { if (c.air) continue; const boat = c.o?.ride?.kind === 'boat'; if (c.boat) continue; L.push({ key: c.key, kind: boat ? 'boat' : 'ship', name: c.name, x: c.x, y: -3, z: c.z, speed: c.speed, heading: c.heading, half: c.half, sl: (boat ? 128 : 140) + 20 * log(Math.max(1, c.speed)), c }); }
    for (const v of g.vehicles) if (v.kind === 'sub' && v !== sub && v.alive) L.push({ key: `v${v.id}`, kind: 'sub', name: v.name, x: v.pos.x, y: v.pos.y, z: v.pos.z, speed: Math.abs(v.u), heading: v.heading, half: 44, sl: v.running ? 140 : subNoise(v.u, v.keel), v });
    for (const t of g.war.targets) if (t.kind === 'raft' && t.alive) L.push({ key: `t${t.id}`, kind: 'raft', name: t.name, x: t.x, y: -1, z: t.z, speed: 0, heading: t.heading, half: 9, sl: 0, raft: t });
    for (const w of whales(g.war.ms)) L.push({ ...w, kind: 'whale', name: 'WHALE', half: 8, sl: 136 + 10 * Math.max(0, Math.sin(g.war.ms / 2600 + w.x)) });
    for (const f of g.fish || []) if (!f.mine) L.push({ key: `f${f.id}`, kind: 'fish', name: 'TORPEDO', x: f.pos.x, y: f.pos.y, z: f.pos.z, speed: f.v, heading: f.heading, half: 3, sl: 160 });
    return L;
  }
  // How loud something is for you, in decibels above what you need
  hear(sub, s) { const dx = gap(s.x - sub.pos.x), dz = gap(s.z - sub.pos.z), r = Math.hypot(dx, dz), d = sub.keel, cross = (d > LAYER) !== (-s.y > LAYER), b = wrapPi(Math.atan2(dx, -dz) - sub.heading), deaf = Math.abs(b) > 2.62; return { r, dx, dz, rel: b, bearing: Math.atan2(dx, -dz), cross, deaf, tl: loss(r, cross), nl: ownNoise(sub.u) + (sub.running ? 12 : 0), se: s.sl - loss(r, cross) - ownNoise(sub.u) - (sub.running ? 12 : 0) + EARS - NEED - (deaf ? 40 : 0) }; }

  update(dt, g, sub) {
    const now = this.time = (this.time || 0) + dt; if (this.head !== null) this.turned = this.turned * Math.exp(-dt / 70) + Math.abs(wrapPi(sub.heading - this.head)); this.head = sub.heading; this.echo = Math.max(0, this.echo - dt); if ((this.wait = (this.wait || 0) - dt) > 0) return; const step = 0.25 - this.wait; this.wait = 0.25;
    const row = new Uint8Array(180), base = clamp((ownNoise(sub.u) + (sub.running ? 12 : 0) - 62) * 2.4, 0, 90); for (let i = 0; i < 180; i++) row[i] = 14 + base * (0.6 + Math.random() * 0.7) + Math.random() * 26; const can = sub.keel > 7.5;
    for (const s of can ? this.sources(g, sub) : []) { const h = this.hear(sub, s); let c = this.t.get(s.key); const ping = this.echo > 0 && h.r < 5200 && this.echo < 3 - h.r / 2200, heard = h.se > 0 && s.sl > 0;
      if (heard) { const b = Math.round(((h.bearing * D + 360) % 360) / 2), wide = 1 + Math.min(4, 600 / h.r), top = Math.min(230, 60 + h.se * 5); for (let k = -6; k <= 6; k++) row[(b + k + 180) % 180] = Math.max(row[(b + k + 180) % 180], top * Math.exp(-k * k / wide / wide) * (0.75 + Math.random() * 0.25)); }
      if (!heard && !ping && !(c?.scope > now)) { if (c && now - c.at > 45) { this.t.delete(s.key); if (this.pick === s.key) this.pick = null; } else if (c) { c.lost = true; c.x += c.vx * step; c.z += c.vz * step; } continue; }
      if (!c) { this.t.set(s.key, c = { key: s.key, n: ++this.seen, q: 0, err: (this.#noise(this.seen) - 0.5) * 1.1, side: this.#noise(this.seen + 9) - 0.5, from: now }); }
      // Direction only at first. Listening longer, and above all turning, tells how far away it is.
      c.q = clamp(c.q + step * (0.003 + clamp(h.se, 0, 30) * 0.00008 + Math.min(1.2, this.turned) * 0.012), 0, 0.97); if (ping || (s.kind === 'sub' && h.r < 60)) c.q = 1; if (c.scope > now) c.q = Math.max(c.q, 0.985); const bad = 1 - c.q;
      Object.assign(c, { kind: now - c.from > 7 || c.q > 0.5 ? s.kind : 'own?', name: c.q > 0.45 || c.scope > now ? s.name : null, lost: false, at: now, se: h.se, bearing: h.bearing + (this.#noise(c.n + Math.floor(now * 2)) - 0.5) * 0.03 * bad, range: h.r * (1 + c.err * bad), bad, sub: s.kind === 'sub', half: s.half, real: s });
      c.x = sub.pos.x + Math.sin(c.bearing) * c.range; c.z = sub.pos.z - Math.cos(c.bearing) * c.range; const sp = s.speed * (1 + c.side * bad), hd = s.heading + c.side * bad * 2.4; c.speed = sp; c.heading = hd; c.vx = Math.sin(hd) * sp; c.vz = -Math.cos(hd) * sp; c.y = c.q > 0.6 ? s.y : -5; }
    this.fall.push(row); if (this.fall.length > 240) this.fall.shift(); this.rows = (this.rows || 0) + 1;
  }
  #noise(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }
  list() { return [...this.t.values()].sort((a, b) => a.range - b.range); }
  get target() { return this.t.get(this.pick) || null; }
  ping() { this.echo = 3; }
  // Looking at it through the periscope: name, course and distance at once
  mark(key) { let c = this.t.get(key); if (!c) this.t.set(key, c = { key, n: ++this.seen, q: 1, err: 0, side: 0, from: 0, bad: 0, kind: 'ship', x: 0, z: 0, vx: 0, vz: 0, range: 1, bearing: 0, heading: 0, speed: 0 }); if (c) { c.scope = this.time + 25; c.q = Math.max(c.q, 0.985); this.pick = key; } return c; }
}
