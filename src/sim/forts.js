// Underground missile bases and the things you can aim at. Written for fun and school maths:
// gravity is a round 10, there is no air drag, and the wind pushes evenly.
import { rng } from './noise.js';
import { SIZE } from './grid.js';

const gap = (d) => d - SIZE * Math.round(d / SIZE);
export const G = 10, DEPTH = 34, PARTS = ['ENGINE', 'FUEL TANK', 'GUIDANCE BOX', 'NOSE CONE'], REACH = { full: 45, some: 95 }, DIAL = { el: [15, 80], v: [60, 400] };
// Places inside a base, in metres: x to the right, z backwards
export const ROOM = { lift: [0, 14.8], racks: [8.6, 4.2, -0.2, -4.6].map((z) => [10.2, z]), cradle: [-4, 1.5], console: [0, -15.8], hallTop: 7, roomTop: 4.6 };
export const at = (f, x, z) => { const s = Math.sin(f.heading), c = Math.cos(f.heading); return { x: f.x + c * x - s * z, z: f.z + s * x + c * z }; };
export const inside = (f, px, pz) => { const dx = gap(px - f.x), dz = gap(pz - f.z), s = Math.sin(f.heading), c = Math.cos(f.heading); return { x: dx * c + dz * s, z: -dx * s + dz * c }; };
export const DOOR = [0, -5.6], SILO = [-15, -28], DISH = [18, -26]; // on the surface, same axes

export function planForts(world, { bases, towns, ports, near, around, H, route, lay, nodes, mix, smooth, names }) {
  const r = rng(world.seed * 101 + 3), forts = [], targets = [], h = world.h, dist = (o, x, z) => Math.hypot(gap(o.x - x), gap(o.z - z)), far = (L, x, z, d) => L.every((o) => dist(o, x, z) > d);
  for (let n = 0; n < 4; n++) {
    let best = -1e9, pick = null, way = null; const tried = [];
    for (let t = 0; t < 2200; t++) { const x = r() * SIZE, z = r() * SIZE, y = H(x, z), heading = r() * 6.2832; if (y < 14 || y > 120 || !far(forts, x, z, 4200) || !far(bases, x, z, 1700) || !far(towns, x, z, 900) || near[(Math.round(z / 16) & 1023) * 1024 + (Math.round(x / 16) & 1023)] < 160) continue; let s = 0; for (let a = 0; a < 10; a++) for (const d of [30, 60]) { const q = H(x + Math.sin(a * 0.628) * d, z + Math.cos(a * 0.628) * d); s -= Math.abs(q - y) + (q < 4 ? 30 : 0); } if (s > best - 60) tried.push({ x, z, y, heading, s }); best = Math.max(best, s); }
    tried.sort((a, b) => b.s - a.s);
    for (const f of tried.slice(0, 6)) { const to = [...nodes].sort((a, b) => dist(a, f.x, f.z) - dist(b, f.x, f.z)).slice(0, 2); for (const o of to) { const e = at(f, 0, 44), q = route(o, e); if (q) { f.heading = f.heading; pick = f; way = [q, o.y]; break; } } if (pick) break; }
    if (!pick) pick = tried[0]; if (!pick) break;
    const f = pick; f.kind = 'fort'; f.r = 75; f.id = n; f.floor = f.y - DEPTH; forts.push(f);
    const flat = () => around(f.x, f.z, 130, (i, x, z) => { const d = Math.hypot(x - f.x, z - f.z); h[i] = mix(h[i], f.y, 1 - smooth(52, 120, d)); near[i] = Math.min(near[i], Math.max(0, d - 44)); });
    flat(); if (way) { lay(way[0], 4, way[1], f.y); } flat(); f.name = `${['SHAPLA', 'DOYEL', 'BAGH', 'ILISH'][n]} MISSILE BASE`;
  }
  // Practice targets: rafts at sea and huts on lonely hills
  const add = (kind, x, z, y, name) => targets.push({ id: targets.length + 1, kind, x, z, y, name, heading: r() * 6.28 });
  for (let t = 0; t < 6000 && targets.length < 6; t++) { const x = r() * SIZE, z = r() * SIZE; let ok = far(ports, x, z, 900) && far(targets, x, z, 2600); for (let a = 0; ok && a < 8; a++) if (H(x + Math.sin(a) * 90, z + Math.cos(a) * 90) > -7) ok = false; if (ok) add('raft', x, z, 0, `RAFT ${'ABCDEF'[targets.length]}`); }
  for (let t = 0, n = 0; t < 6000 && n < 2; t++) { const x = r() * SIZE, z = r() * SIZE, y = H(x, z); if (y < 20 || y > 130 || world.steep(x, z) > 0.2 || !far(towns, x, z, 1100) || !far(bases, x, z, 1500) || !far([...forts, ...targets], x, z, 2000) || near[(Math.round(z / 16) & 1023) * 1024 + (Math.round(x / 16) & 1023)] < 200) continue; add('hut', x, z, y, `OLD HUT ${++n}`); around(x, z, 60, (i, X, Z) => { const d = Math.hypot(X - x, Z - z); h[i] = mix(h[i], y, 1 - smooth(20, 58, d)); near[i] = Math.min(near[i], Math.max(0, d - 12)); }); }
  for (const f of forts) { const p = at(f, ...DISH); add('dish', p.x, p.z, f.y, f.name.replace('MISSILE BASE', 'RADAR')); targets.at(-1).fort = f.id; targets.at(-1).heading = f.heading; }
  const things = []; const put = (f, type, x, z, y = f.y, turn = 0) => { const p = at(f, x, z); things.push({ type, x: p.x, z: p.z, y, heading: f.heading + turn, seed: 0.5, site: f }); };
  for (const f of forts) { put(f, 'bunker', 0, -10, f.y, Math.PI); put(f, 'silo', ...SILO); put(f, 'pad', -16, 14); put(f, 'pad', 16, 14); put(f, 'rooms', 0, 0, f.floor); }
  for (const t of targets) things.push({ type: t.kind, x: t.x, z: t.z, y: t.y, heading: t.heading, seed: 0.5, site: t });
  return { forts, targets, things };
}

// The wind is the same for everyone and changes every ten minutes.
export const COMPASS = ['NORTH', 'NORTH-EAST', 'EAST', 'SOUTH-EAST', 'SOUTH', 'SOUTH-WEST', 'WEST', 'NORTH-WEST'];
export function wind(ms = Date.now()) { const r = rng(Math.floor(ms / 600e3)), speed = 1 + Math.floor(r() * 7), way = Math.floor(r() * 8), a = way * Math.PI / 4; return { speed, way: COMPASS[way], x: Math.sin(a) * speed, z: -Math.cos(a) * speed }; }

// Distance and direction on the map, the way a ruler and a compass would give them
export function measure(f, x, z) { const s = at(f, ...SILO), east = gap(x - s.x), north = -gap(z - s.z), a = Math.atan2(east, north) * 180 / Math.PI; return { east, north, dist: Math.hypot(east, north), dir: (a + 360) % 360 }; }

export class War {
  constructor(game) { const P = game.world.places; this.g = game; this.forts = P.forts.map((f) => ({ f, parts: 0, shots: [] })); this.targets = P.targets.map((t) => ({ ...t, alive: true, hp: 100, back: 0 })); this.flying = []; this.score = 0; }
  // The base whose rooms this point is in, if any
  cave(p) { for (const { f } of this.forts) if (p.y < f.y - 14 && Math.hypot(gap(p.x - f.x), gap(p.z - f.z)) < 40) return f; return null; }
  // What to do next in the hall
  hint(f) { const n = this.forts[f.id].parts, c = this.g.person.carry; return c ? 'TAKE IT TO THE YELLOW STAND' : n < 4 ? `${n} OF 4 FITTED. NEXT: ${PARTS[n]}, SHELF ${n + 1}` : 'MISSILE READY. LAUNCH DESK IS UNDER THE BIG MAP'; }
  radar(f) { return this.targets.find((t) => t.fort === f.id); }

  // What can you do right here? { say, go }
  action() {
    const g = this.g, p = g.person; if (g.ride || !g.player.alive || p.state === 'swim' || p.state === 'chute') return null;
    for (const F of this.forts) { const f = F.f; if (Math.abs(gap(p.pos.x - f.x)) > 60 || Math.abs(gap(p.pos.z - f.z)) > 60) continue; const q = inside(f, p.pos.x, p.pos.z), near = (s, r) => Math.hypot(q.x - s[0], q.z - s[1]) < r;
      if (p.pos.y > f.y - 5) { if (near(DOOR, 3)) return { say: 'GO UNDERGROUND', go: () => this.lift(f, true) }; continue; }
      if (p.pos.y > f.y - 14) continue; if (near(ROOM.lift, 2.3)) return { say: 'GO UP', go: () => this.lift(f, false) }; if (near(ROOM.console, 2.4)) return { say: 'USE THE LAUNCH DESK', go: () => 'console' };
      if (p.carry && near(ROOM.cradle, 5.4)) { const want = F.parts; return p.carry - 1 === want ? { say: `FIT THE ${PARTS[want]}`, go: () => this.fit(F) } : { say: want < 4 ? `THE ${PARTS[want]} COMES FIRST` : 'THE MISSILE IS COMPLETE', go: () => null, no: true }; }
      for (const [i, r] of ROOM.racks.entries()) if (near(r, 2.6)) { if (p.carry === i + 1) return { say: `PUT THE ${PARTS[i]} BACK`, go: () => { p.carry = 0; } }; if (!p.carry) return { say: `PICK UP THE ${PARTS[i]}`, go: () => { p.carry = i + 1; g.events.push({ type: 'pick' }); } }; }
      if (near(ROOM.cradle, 5.4)) return { say: F.parts < 4 ? `BRING THE ${PARTS[F.parts]} FROM THE SHELVES` : 'MISSILE READY. GO TO THE LAUNCH DESK', go: () => null, no: true }; }
    return null;
  }
  lift(f, down) { const p = this.g.person, q = down ? at(f, ...ROOM.lift) : at(f, DOOR[0], DOOR[1] + 1.5), px = p.pos.x, pz = p.pos.z; p.carry = 0; p.place(px + gap(q.x - px), down ? f.floor : f.y, pz + gap(q.z - pz), down ? f.heading : f.heading + Math.PI); this.g.input.yaw = p.heading; this.g.events.push({ type: 'lift', down }); return 'lift'; }
  fit(F) { const p = this.g.person, n = p.carry - 1; p.carry = 0; if (this.g.net) this.g.net.say({ k: 'part', f: F.f.id, n }); else { F.parts++; } this.g.events.push({ type: 'fit', done: n === 3 }); }

  // Why you cannot launch right now, or '' if you can
  blocked(F) { const t = this.radar(F.f); return !t.alive ? 'Radar destroyed, repairing' : F.parts < 4 ? `Fit ${4 - F.parts} more ${F.parts === 3 ? 'part' : 'parts'} first.` : ''; }
  launch(F, set, aim) { if (this.blocked(F)) return false; const w = wind(), m = { f: F.f.id, az: set.az, el: set.el, v: set.v, wx: w.x, wz: w.z }; F.aim = aim; if (this.g.net) this.g.net.say({ k: 'launch', ...m }); else { F.parts = 0; this.fire(m, true); } return true; }
  // Everyone's game flies the same missile from the same numbers.
  fire(m, mine, by = null) {
    const F = this.forts[m.f], f = F.f, q = at(f, ...SILO), b = this.g.body.pos, a = m.az * Math.PI / 180, e = m.el * Math.PI / 180, x = b.x + gap(q.x - b.x), z = b.z + gap(q.z - b.z);
    const shot = { F, m, mine, by, t: 0, from: { x, y: f.y + 2, z }, v: { x: Math.sin(a) * Math.cos(e) * m.v + m.wx, y: Math.sin(e) * m.v, z: -Math.cos(a) * Math.cos(e) * m.v + m.wz }, pos: { x, y: f.y + 2, z }, prev: { x, y: f.y + 2, z }, vel: { x: 0, y: 1, z: 0 }, aim: mine ? F.aim : null, done: false }; this.flying.push(shot); this.g.events.push({ type: 'launch', shot, pos: this.g.body.pos.clone().set(x, f.y, z) }); return shot;
  }
  step(dt) {
    for (let i = this.flying.length - 1; i >= 0; i--) { const s = this.flying[i], p = s.pos; s.prev = { ...p }; s.t += dt; const t = s.t; p.x = s.from.x + s.v.x * t; p.z = s.from.z + s.v.z * t; p.y = s.from.y + s.v.y * t - G / 2 * t * t; s.vel = { x: s.v.x, y: s.v.y - G * t, z: s.v.z };
      if (t > 1 && p.y <= this.g.world.surface(p.x, p.z)) { this.flying.splice(i, 1); this.#land(s); } }
    if (!this.g.net) for (const t of this.targets) if (!t.alive && this.g.time > t.back) { t.alive = true; t.hp = 100; }
  }
  #land(s) {
    const p = s.pos, g = this.g; p.y = g.world.surface(p.x, p.z); s.done = true; const at_ = g.body.pos.clone().set(p.x, p.y, p.z); g.events.push({ type: 'impact', pos: at_, wet: g.world.height(p.x, p.z) < -0.4, shot: s }); if (!s.mine) return;
    let hit = null, half = false; for (const t of this.targets) { if (!t.alive) continue; const d = Math.hypot(gap(t.x - p.x), gap(t.z - p.z)); if (d < REACH.some) { const dmg = d < REACH.full ? 100 : 50, kill = t.hp <= dmg; if (!hit || (half && kill)) { hit = t; half = !kill; } this.strike(t, d < REACH.full ? 100 : 50); } }
    // Tell the gunner how far off it was, so the next one can be better
    const r = { az: s.m.az, el: s.m.el, v: s.m.v, hit: hit?.name || null, half, time: s.t, x: p.x, z: p.z }; if (s.aim) { const S = s.from, dx = gap(s.aim.x - S.x), dz = gap(s.aim.z - S.z), L = Math.hypot(dx, dz) || 1, ex = gap(p.x - s.aim.x), ez = gap(p.z - s.aim.z); r.far = Math.round((ex * dx + ez * dz) / L); r.right = Math.round((-ex * dz + ez * dx) / L); } s.F.shots.unshift(r); s.F.shots.length = Math.min(4, s.F.shots.length); s.result = r; g.events.push({ type: 'report', r });
  }
  strike(t, dmg) { if (!t.alive) return; if (this.g.net) { this.g.net.strike(t, dmg); return; } t.hp -= dmg; if (t.hp <= 0) { t.alive = false; t.hp = 0; t.back = this.g.time + 180; this.score++; this.g.events.push({ type: 'razed', t, by: this.g.player, pos: this.g.body.pos.clone().set(this.g.body.pos.x + gap(t.x - this.g.body.pos.x), t.y + 4, this.g.body.pos.z + gap(t.z - this.g.body.pos.z)) }); } }
  // News from the server
  told(t, m) { const was = t.alive; t.hp = m.hp; t.alive = m.alive; t.left = m.left; t.until = (this.g.net?.now() || 0) + (m.left || 0); if (was && !t.alive && m.by !== undefined) { const b = this.g.body.pos; this.g.events.push({ type: 'razed', t, by: m.by, pos: b.clone().set(b.x + gap(t.x - b.x), t.y + 4, b.z + gap(t.z - b.z)) }); } }
  hitBy(p) { for (const t of this.targets) { if (!t.alive || p.y > t.y + (t.kind === 'dish' ? 18 : 9)) continue; const r = t.kind === 'raft' ? 13 : 8; if (Math.abs(gap(t.x - p.x)) < r && Math.abs(gap(t.z - p.z)) < r) return t; } return null; }
}
