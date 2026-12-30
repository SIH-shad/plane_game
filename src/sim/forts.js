// Underground missile bases and the things you can aim at. Written for fun and school maths:
// gravity is a round 10, there is no air drag, and the wind pushes evenly.
import { rng } from './noise.js';
import { SIZE } from './grid.js';
import { planTraffic, along, loopLength } from './traffic.js';

const gap = (d) => d - SIZE * Math.round(d / SIZE);
export const STEER = 75; // how hard a bomb can steer, in m/s
export const G = 10, DEPTH = 34, PARTS = ['ENGINE', 'FUEL TANK', 'GUIDANCE BOX', 'NOSE CONE'], REACH = { full: 45, some: 95 }, AIR = { full: 110, some: 180 }, BOMB = { full: 38, some: 75, air: { full: 30, some: 60 } }, HULL = { ship: 34, boat: 4, sub: 46 }, DIAL = { el: [15, 80], v: [60, 400] };
// Places inside a base, in metres: x to the right, z backwards
export const ROOM = { lift: [0, 14.8], racks: [8.6, 4.2, -0.2, -4.6].map((z) => [10.2, z]), cradle: [-4, 1.5], console: [0, -15.8], hallTop: 7, roomTop: 4.6 };
export const at = (f, x, z) => { const s = Math.sin(f.heading), c = Math.cos(f.heading); return { x: f.x + c * x - s * z, z: f.z + s * x + c * z }; };
export const inside = (f, px, pz) => { const dx = gap(px - f.x), dz = gap(pz - f.z), s = Math.sin(f.heading), c = Math.cos(f.heading); return { x: dx * c + dz * s, z: -dx * s + dz * c }; };
export const DOOR = [0, -5.6], SILO = [-15, -28], DISH = [18, -26]; // on the surface, same axes

export function planForts(world, { bases, towns, ports, near, around, H, route, lay, nodes, mix, smooth, names }) {
  const r = rng(world.seed * 101 + 3), forts = [], targets = [], h = world.h, dist = (o, x, z) => Math.hypot(gap(o.x - x), gap(o.z - z)), far = (L, x, z, d) => L.every((o) => dist(o, x, z) > d);
  for (let n = 0; n < 4; n++) {
    let best = -1e9, pick = null, way = null; const tried = [];
    for (let t = 0; t < 2200; t++) { const x = r() * SIZE, z = r() * SIZE, y = H(x, z), heading = r() * 6.2832; if (y < 24 || y > 175 || world.plant(x / SIZE, z / SIZE) < 0.12 || !far(forts, x, z, 4200) || !far(bases, x, z, 1700) || !far(towns, x, z, 900) || near[(Math.round(z / 16) & 1023) * 1024 + (Math.round(x / 16) & 1023)] < 160) continue; let s = 0; for (let a = 0; a < 10; a++) for (const d of [30, 60]) { const q = H(x + Math.sin(a * 0.628) * d, z + Math.cos(a * 0.628) * d); s -= Math.abs(q - y) + (q < 4 ? 30 : 0); } let hills = 0; for (let a = 0; a < 8; a++) hills += Math.min(120, Math.max(0, H(x + Math.sin(a * 0.785) * 620, z + Math.cos(a * 0.785) * 620) - y)); s += hills * 0.30 + Math.min(110, y) * 0.5; /* high up, with hills around */ if (s > best - 60) tried.push({ x, z, y, heading, s }); best = Math.max(best, s); }
    tried.sort((a, b) => b.s - a.s);
    for (const f of tried.slice(0, 6)) { const to = [...nodes].sort((a, b) => dist(a, f.x, f.z) - dist(b, f.x, f.z)).slice(0, 2); for (const o of to) { const e = at(f, 0, 44), q = route(o, e); if (q) { f.heading = f.heading; pick = f; way = [q, o.y]; break; } } if (pick) break; }
    if (!pick) pick = tried[0]; if (!pick) break;
    const f = pick; f.kind = 'fort'; f.r = 75; f.id = n; f.floor = f.y - DEPTH; forts.push(f);
    const flat = () => around(f.x, f.z, 130, (i, x, z) => { const d = Math.hypot(x - f.x, z - f.z); h[i] = mix(h[i], f.y, 1 - smooth(52, 120, d)); near[i] = Math.min(near[i], Math.max(0, d - 34)); });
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
  constructor(game) { const P = game.world.places; this.g = game; this.forts = P.forts.map((f) => ({ f, parts: 0, shots: [] })); this.targets = P.targets.map((t) => ({ ...t, alive: true, hp: 100, back: 0 })); this.flying = []; this.bombs = []; this.score = 0; this.bay = 0; this.drop = 0; this.t0 = Date.now(); this.spots = [];
    for (const r of planTraffic(game.world)) this.targets.push({ id: this.targets.length + 1, kind: r.kind, name: r.name, route: r, mover: true, air: r.kind !== 'ship', x: 0, y: 0, z: 0, heading: 0, lean: 0, speed: r.speed, alive: true, hp: 100, back: 0 }); this.#travel(true); }
  // The clock everyone shares. Alone, it stops when the game is paused.
  get ms() { return this.g.net ? this.g.net.wall() : this.t0 + (this.g.time || 0) * 1000; }
  #travel(all) { const t = this.ms / 1000; for (const m of this.targets) if (m.mover && (m.alive || all)) { m.s = m.route.phase + t * m.route.speed; along(m.route, m.s, m); m.y = m.route.y; } }

  // Everything on the move that a radar can see: drones, friends and enemy jets
  contacts() {
    const g = this.g, L = []; for (const t of this.targets) if (t.mover && t.alive) L.push({ key: `t${t.id}`, name: t.name, air: t.air, x: t.x, y: t.y, z: t.z, speed: t.speed, heading: t.heading, half: t.air ? 0 : 33, t });
    for (const p of g.pilots) if (p.bot && p.alive) { const f = p.flight; L.push({ key: `b${p.id}`, name: p.name, air: true, x: f.pos.x, y: f.pos.y, z: f.pos.z, speed: Math.hypot(f.vel.x, f.vel.z), heading: Math.atan2(f.vel.x, -f.vel.z), half: 0, bot: p }); }
    for (const o of g.others.values()) { const v = o.ride; if (!v || o.seat || !o.seen || !v.alive || v.spec.land || v.spec.sub) continue; const air = !!v.spec.plane, speed = Math.hypot(v.vel.x, v.vel.z); if (air ? v.flight.landed : speed < 1.5) continue; if (v.kind === 'bomber' && !(o.flags & 16384)) continue; // stealth: only visible with its doors open
      L.push({ key: `o${o.id}`, name: o.name, air, x: v.pos.x, y: v.pos.y, z: v.pos.z, speed, heading: speed > 1 ? Math.atan2(v.vel.x, -v.vel.z) : v.heading, half: HULL[v.kind] || 0, o, safe: this.g.harbour(v.pos, air) }); }
    for (const v of g.vehicles) if (v.spec.sub && v !== g.boat && v.alive && v.pos.y > -6 && !v.docked) L.push({ key: `v${v.id}`, name: v.name, air: false, x: v.pos.x, y: 0, z: v.pos.z, speed: Math.abs(v.u), heading: v.heading, half: HULL.sub, boat: v, safe: g.harbour(v.pos, false) }); // a submarine on radar: only when it is up
    return L;
  }
  // Seconds until something reaches a point on its way, and the nearest point of its way to (x, z)
  ahead(c, x, z) {
    if (c.t) { const r = c.t.route, T = loopLength(r); let best = null, bd = 1e9; for (let d = 0; d < T; d += Math.max(4, r.speed / 3)) { const p = along(r, c.t.s + d), q = Math.hypot(gap(p.x - x), gap(p.z - z)); if (q < bd) { bd = q; best = { x: p.x, z: p.z, d }; } } return { x: best.x, z: best.z, off: bd, s: (best.d / r.speed) }; }
    const S = Math.sin(c.heading), C = Math.cos(c.heading), dx = gap(x - c.x), dz = gap(z - c.z), d = Math.max(0, dx * S - dz * C), px = c.x + S * d, pz = c.z - C * d; return { x: px, z: pz, off: Math.hypot(gap(px - x), gap(pz - z)), s: d / Math.max(1, c.speed) };
  }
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
  launch(F, set, aim, track = null) { if (this.blocked(F)) return false; F.track = track; const w = wind(this.ms), m = { f: F.f.id, az: set.az, el: set.el, v: set.v, wx: w.x, wz: w.z }; F.aim = aim; if (this.g.net) this.g.net.say({ k: 'launch', ...m }); else { F.parts = 0; this.fire(m, true); } return true; }
  // Everyone's game flies the same missile from the same numbers.
  fire(m, mine, by = null) {
    const F = this.forts[m.f], f = F.f, q = at(f, ...SILO), b = this.g.body.pos, a = m.az * Math.PI / 180, e = m.el * Math.PI / 180, x = b.x + gap(q.x - b.x), z = b.z + gap(q.z - b.z);
    const shot = { F, m, mine, by, t: 0, from: { x, y: f.y + 2, z }, v: { x: Math.sin(a) * Math.cos(e) * m.v + m.wx, y: Math.sin(e) * m.v, z: -Math.cos(a) * Math.cos(e) * m.v + m.wz }, pos: { x, y: f.y + 2, z }, prev: { x, y: f.y + 2, z }, vel: { x: 0, y: 1, z: 0 }, aim: mine ? F.aim : null, track: mine ? F.track : null, near: 1e9, done: false }; this.flying.push(shot); this.g.events.push({ type: 'launch', shot, pos: this.g.body.pos.clone().set(x, f.y, z) }); return shot;
  }
  step(dt) {
    this.#travel(); this.#fall(dt); this.bay = Math.max(0, this.bay - dt); const see = this.flying.some((s) => s.mine) ? this.contacts() : null;
    for (let i = this.flying.length - 1; i >= 0; i--) { const s = this.flying[i], p = s.pos; s.prev = { ...p }; s.t += dt; const t = s.t; p.x = s.from.x + s.v.x * t; p.z = s.from.z + s.v.z * t; p.y = s.from.y + s.v.y * t - G / 2 * t * t; s.vel = { x: s.v.x, y: s.v.y - G * t, z: s.v.z };
      if (s.mine && t > 2) { let burst = false; for (const c of see) { if (!c.air) continue; const d = Math.hypot(gap(c.x - p.x), c.y - p.y, gap(c.z - p.z)), mark = c.key === s.track, was = (s.close ||= {})[c.key] ?? 1e9; s.close[c.key] = d; if (mark) s.near = Math.min(s.near, d); if (d > was && was < (mark ? AIR.some : AIR.full * 0.6)) burst = true; } // it goes off as it passes closest
        if (burst) { this.flying.splice(i, 1); this.#burst(s); continue; } }
      if (t > 1 && p.y <= this.g.world.surface(p.x, p.z)) { this.flying.splice(i, 1); this.#land(s); } }
    if (!this.g.net) for (const t of this.targets) if (!t.alive && this.g.time > t.back) { t.alive = true; t.hp = 100; }
  }
  // Goes off in the air beside something that flies
  #burst(s) { const p = { ...s.pos }, g = this.g; s.done = true; g.net?.say({ k: 'burst', x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1) }); const hit = this.blast(p, REACH, AIR); g.events.push({ type: 'impact', pos: g.body.pos.clone().set(p.x, p.y, p.z), high: true, shot: s }); this.#tell(s, hit); }
  // Another player's missile went off in the air
  burstOf(by, m) { const i = this.flying.findIndex((s) => s.by === by); if (i < 0) return; const s = this.flying[i], b = this.g.body.pos; this.flying.splice(i, 1); s.done = true; s.pos = { x: b.x + gap(m.x - b.x), y: m.y, z: b.z + gap(m.z - b.z) }; this.g.events.push({ type: 'impact', pos: b.clone().set(s.pos.x, s.pos.y, s.pos.z), high: true, shot: s }); }

  // One explosion of yours: damage everything near it. Parked things and people on foot are never hurt.
  blast(p, ground, air) {
    let hit = null; const mark = (name, dmg, kill) => { if (!hit || (kill && !hit.kill)) hit = { name, kill }; };
    for (const t of this.targets) { if (t.mover || !t.alive || p.y > t.y + 60) continue; const d = Math.hypot(gap(t.x - p.x), gap(t.z - p.z)); if (d >= ground.some) continue; const dmg = d < ground.full ? 100 : 50; mark(t.name, dmg, t.hp <= dmg); this.strike(t, dmg); }
    for (const c of this.contacts()) { let d; const dx = gap(p.x - c.x), dz = gap(p.z - c.z), R = c.air ? air : ground; if (c.air) d = Math.hypot(dx, p.y - c.y, dz); else { if (p.y > 45) continue; const S = Math.sin(c.heading), C = Math.cos(c.heading), a = dx * S - dz * C, b = dx * C + dz * S; d = Math.hypot(Math.max(0, Math.abs(a) - c.half), b); }
      if (d >= R.some || c.safe) continue; const dmg = d < R.full ? 100 : 50; if (c.t) { mark(c.name, dmg, c.t.hp <= dmg); this.strike(c.t, dmg); } else if (c.bot) { mark(c.name, dmg, c.bot.hp <= dmg); this.g.wound(c.bot, dmg, p); } else if (c.boat) { mark(c.name, dmg, c.boat.hp <= dmg * 0.6); if (this.g.net) this.g.net.say({ k: 'sub', id: c.boat.id, hit: dmg * 0.6 }); else c.boat.hurt(dmg * 0.6); } else { mark(c.name, dmg, (c.o.hp ?? 100) <= dmg); this.g.net.say({ k: 'blast', to: c.o.id, dmg }); } }
    return hit;
  }

  // ---------- bombs ----------
  // The spot or ship the pilot chose. Bombs steer towards it, but only if it is near enough.
  near(p, r) { let best = null; for (const t of this.targets) if (t.alive && !t.air) { const d = Math.hypot(gap(t.x - p.x), gap(t.z - p.z)); if (d < r) { r = d; best = { x: t.x, z: t.z, name: t.name, t }; } } for (const c of this.contacts()) if (c.o && !c.air) { const d = Math.hypot(gap(c.x - p.x), gap(c.z - p.z)); if (d < r) { r = d; best = { x: c.x, z: c.z, name: c.name, key: c.key }; } } return best; }
  // Keep a chosen ship in view as it sails. False once it is gone.
  keep(p) { if (p.t) { p.x = p.t.x; p.z = p.t.z; return p.t.alive; } if (p.key) { const c = this.contacts().find((q) => q.key === p.key); if (!c) return false; p.x = c.x; p.z = c.z; p.vx = Math.sin(c.heading) * c.speed; p.vz = -Math.cos(c.heading) * c.speed; } return true; }
  solve(f, p) {
    const x = f.pos.x, z = f.pos.z, y0 = f.pos.y - 2.4, vy = f.vel.y, y = p.t ? p.t.y : this.g.world.surface(p.x, p.z), D = vy * vy + 2 * G * (y0 - y), dx0 = gap(p.x - x), dz0 = gap(p.z - z), H = { x: Math.sin(f.heading), z: -Math.cos(f.heading) }, ahead = dx0 * H.x + dz0 * H.z, right = -dx0 * H.z + dz0 * H.x; if (D <= 0) return { ok: false, low: true, ahead, right, wait: 0 };
    const t = (vy + Math.sqrt(D)) / G, q = p.t?.mover ? along(p.t.route, p.t.s + p.t.speed * t) : { x: p.x + (p.vx || 0) * t, z: p.z + (p.vz || 0) * t }, vx = gap(q.x - x) / t, vz = gap(q.z - z) / t, ex = vx - f.vel.x, ez = vz - f.vel.z, off = Math.hypot(ex, ez), a = ex * H.x + ez * H.z, b = -ex * H.z + ez * H.x, sp = Math.max(30, Math.hypot(f.vel.x, f.vel.z)); return { ok: off < STEER, t, vx, vz, ahead, right, a, side: b, wait: Math.max(0, (a - Math.sqrt(Math.max(0, STEER * STEER - b * b))) * t / sp) };
  }
  release(f, side, to = null) { const q = f.pos.clone(), j = () => (Math.random() - 0.5) * 8 / Math.max(1, to?.t || 1), v = to ? { x: to.vx + j(), y: f.vel.y, z: to.vz + j() } : f.vel; q.y -= 2.4; q.x += Math.cos(f.heading) * side; q.z += Math.sin(f.heading) * side; this.bay = 8; this.bombs.push({ pos: q, vel: { x: v.x, y: v.y, z: v.z }, mine: true, t: 0 }); this.g.events.push({ type: 'bomb', pilot: this.g.player }); this.g.net?.say({ k: 'bomb', p: [q.x, q.y, q.z].map((n) => +n.toFixed(1)), v: [v.x, v.y, v.z].map((n) => +n.toFixed(2)) }); }
  bombOf(m, pilot) { const b = this.g.body.pos, [x, y, z] = m.p; this.bombs.push({ pos: b.clone().set(b.x + gap(x - b.x), y, b.z + gap(z - b.z)), vel: { x: m.v[0], y: m.v[1], z: m.v[2] }, mine: false, t: 0 }); this.g.events.push({ type: 'bomb', pilot }); }
  #fall(dt) { for (let i = this.bombs.length - 1; i >= 0; i--) { const b = this.bombs[i], p = b.pos; b.t += dt; p.x += b.vel.x * dt; p.z += b.vel.z * dt; p.y += b.vel.y * dt - G / 2 * dt * dt; b.vel.y -= G * dt; const g = this.g.world.surface(p.x, p.z); if (p.y > g) continue; p.y = g; this.bombs.splice(i, 1); this.g.events.push({ type: 'impact', pos: p.clone(), wet: this.g.world.height(p.x, p.z) < -0.4, bomb: true }); if (!b.mine) continue; const hit = this.blast(p, BOMB, BOMB.air); if (hit) this.g.events.push({ type: 'bombed', hit }); } }
  // Where a bomb dropped right now would land
  sight(f) { const w = this.g.world, x = f.pos.x, y = f.pos.y - 2.4, z = f.pos.z, v = f.vel; let t = 0, h = 0.25, X = x, Y = y, Z = z; for (let i = 0; i < 400; i++) { t += h; X = x + v.x * t; Z = z + v.z * t; Y = y + v.y * t - G / 2 * t * t; if (Y <= w.surface(X, Z)) { if (h < 0.004) break; t -= h; h /= 6; } } return { x: X, y: w.surface(X, Z), z: Z, t }; }

  #land(s) {
    const p = s.pos, g = this.g; p.y = g.world.surface(p.x, p.z); s.done = true; const at_ = g.body.pos.clone().set(p.x, p.y, p.z); g.events.push({ type: 'impact', pos: at_, wet: g.world.height(p.x, p.z) < -0.4, shot: s }); if (!s.mine) return;
    if (s.track) { const c = this.contacts().find((q) => q.key === s.track); if (c && !c.air) s.near = Math.hypot(gap(c.x - p.x), gap(c.z - p.z)); } this.#tell(s, this.blast(p, REACH, AIR));
  }
  #tell(s, hit) {
    const p = s.pos, g = this.g;
    // Tell the gunner how far off it was, so the next one can be better
    const r = { az: s.m.az, el: s.m.el, v: s.m.v, hit: hit?.name || null, half: !!hit && !hit.kill, near: s.near < 1e8 ? Math.round(s.near) : undefined, time: s.t, x: p.x, z: p.z }; if (s.aim) { const S = s.from, dx = gap(s.aim.x - S.x), dz = gap(s.aim.z - S.z), L = Math.hypot(dx, dz) || 1, ex = gap(p.x - s.aim.x), ez = gap(p.z - s.aim.z); r.far = Math.round((ex * dx + ez * dz) / L); r.right = Math.round((-ex * dz + ez * dx) / L); } s.F.shots.unshift(r); s.F.shots.length = Math.min(4, s.F.shots.length); s.result = r; g.events.push({ type: 'report', r });
  }
  strike(t, dmg) { if (!t.alive) return; if (this.g.net) { this.g.net.strike(t, dmg); return; } t.hp -= dmg; if (t.hp <= 0) { t.alive = false; t.hp = 0; t.back = this.g.time + 180; this.score++; this.g.events.push({ type: 'razed', t, by: this.g.player, pos: this.g.body.pos.clone().set(this.g.body.pos.x + gap(t.x - this.g.body.pos.x), t.y + 4, this.g.body.pos.z + gap(t.z - this.g.body.pos.z)) }); } }
  // News from the server
  told(t, m) { const was = t.alive; t.hp = m.hp; t.alive = m.alive; t.left = m.left; t.until = (this.g.net?.now() || 0) + (m.left || 0); if (was && !t.alive && m.by !== undefined) { const b = this.g.body.pos; this.g.events.push({ type: 'razed', t, by: m.by, pos: b.clone().set(b.x + gap(t.x - b.x), t.y + 4, b.z + gap(t.z - b.z)) }); } }
  hitBy(p) { for (const t of this.targets) { if (!t.alive || p.y > t.y + (t.kind === 'dish' ? 18 : t.kind === 'ship' ? 16 : 9)) continue; if (t.mover) { if (t.air) { if (Math.abs(t.y - p.y) < 8 && Math.abs(gap(t.x - p.x)) < 10 && Math.abs(gap(t.z - p.z)) < 10) return t; continue; } const dx = gap(p.x - t.x), dz = gap(p.z - t.z), S = Math.sin(t.heading), C = Math.cos(t.heading); if (Math.abs(dx * S - dz * C) < 34 && Math.abs(dx * C + dz * S) < 8) return t; continue; } const r = t.kind === 'raft' ? 13 : 8; if (Math.abs(gap(t.x - p.x)) < r && Math.abs(gap(t.z - p.z)) < r) return t; } return null; }
}
