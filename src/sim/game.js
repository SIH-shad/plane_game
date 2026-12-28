// Rules of the game: who is flying, bullets, missiles, damage, score, enemy pilots.
// Still no graphics. It reports what happened through `events`, and the renderer
// and the sound code react to those.
import { Vector3, Quaternion } from 'three';
import { Flight, JET, MINI, BOMBER, emptyInput } from './flight.js';
import { Person } from './person.js';
import { Craft, KINDS } from './drive.js';
import { Solids } from './solid.js';
import { gap, spot, local } from './places.js';
import { SIZE } from './grid.js';
import { Heli, HELI } from './heli.js';
import { War, at as fortSpot } from './forts.js';
import { Centre, LAYOUT } from './centre.js';
import { Space } from './space.js';

export const RULES = {
  gunRate: 18, bulletSpeed: 950, bulletLife: 1.5, bulletDamage: 8, bulletRadius: 9,
  missileMax: 4, missileReload: 7, missileSpeed: 560, missileTurn: 1.7, missileLife: 9,
  lockRange: 3200, lockCone: 0.30, lockTime: 1.1,
  enemies: 3, respawn: 3.2,
  bombs: 16, bombRate: 4, bombReload: 6,
  rockets: 14, rocketRate: 4, rocketSpeed: 230, rocketLife: 5, rocketReload: 2.5, rocketHurt: 45,
};
const STEP = 1 / 120, STILL = { x: 0, y: 0, yaw: 0, throttle: 0, run: false, jump: false, brake: false, boost: false, lift: 0, aim: 0 }, PARK = { ...STILL, brake: true };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _f = new Vector3();
const _q = new Quaternion(), _m = new Quaternion();
let nextId = 1;
const gapTo = (w, p) => w.roadGap(p.x, p.z);

export class Pilot {
  constructor(name, team, flight, bot) {
    this.id = nextId++; this.name = name; this.team = team; this.flight = flight;
    this.bot = bot; this.input = emptyInput();
    this.hp = 100; this.alive = true; this.deadFor = 0; this.sinceHit = 99; this.shield = bot ? 0 : 4; // seconds you cannot be hurt after take-off
    this.gunHeat = 0; this.gunSide = 1; this.missiles = RULES.missileMax; this.reload = 0;
    this.target = null; this.lock = 0; this.kills = 0; this.deaths = 0; this.missileHeld = false;
    this.mind = { t: 0, mode: 'patrol', heading: Math.random() * 6.28, alt: 320, skill: 0.5 + Math.random() * 0.5, jink: 0 };
  }
}

// A plane you can walk up to. The flying itself is in flight.js.
export const HITTABLE = new Set(['jet', 'heli', 'bomber']), FIGHTERS = new Set(['jet', 'heli']); // only these can shoot and be shot
const PLANES = { bomber: { label: 'BOMBER', spec: BOMBER, reach: 17, tank: BOMBER.tank, fuel: 'air', plane: true }, heli: { label: 'HELICOPTER', spec: HELI, reach: 7.5, tank: HELI.tank, fuel: 'air', plane: true }, jet: { label: 'JET', spec: JET, reach: 8, tank: JET.tank, fuel: 'air', plane: true }, mini: { label: 'MINI PLANE', spec: MINI, reach: 7, tank: MINI.tank, fuel: 'air', plane: true } };
export class Plane {
  constructor(kind, x, y, z, heading, flying = false) { this.kind = kind; this.spec = PLANES[kind]; this.home = { x, y, z, heading }; this.temp = flying; this.reset(flying); }
  reset(flying = false) { const h = this.home, s = this.spec.spec; this.flight = new (s.heli ? Heli : Flight)(h.x, h.y + (flying ? 0 : s.wheels), h.z, h.heading, s, !flying); this.fuel = 1; this.hp = 100; this.alive = true; this.idle = 0; this.bump = 0; }
  get pos() { return this.flight.pos; } get prevPos() { return this.flight.prevPos; } get quat() { return this.flight.quat; } get prevQuat() { return this.flight.prevQuat; }
  get vel() { return this.flight.vel; } get speed() { return this.flight.speed; } get heading() { return this.flight.heading; }
}

const NAMES = ['VIPER', 'RAVEN', 'COBRA', 'GHOST', 'TALON', 'EMBER', 'ONYX', 'HAVOC', 'MIRAGE', 'JACKAL'];

export class Game {
  constructor(world) {
    this.world = world; this.solids = new Solids(world);
    this.pilots = []; this.bullets = []; this.missiles = []; this.rockets = []; this.events = []; 
    this.time = 0; this.left = 0; this.mode = 'title'; this.hunted = false; this.fighting = false;
    this.input = { x: 0, y: 0, run: false, jump: false, brake: false, boost: false, yaw: 0 }; // hands and feet; planes use player.input
    this.net = null; this.others = new Map(); this.war = new War(this); this.centre = new Centre(this); this.space = new Space(() => (this.net ? this.net.wall() : Date.now())); this.space.lz = this.centre.lz; this.#park();
    const s = world.spawn, jet = this.#air(s.x, 130, s.z, s.heading);
    this.player = new Pilot('YOU', 0, jet.flight, false); this.pilots.push(this.player);
    // Online: `net` talks to the server, `others` are your friends, `seat` is 0 at the wheel.
    this.seat = 0; this.deck = null;
    this.person = new Person(s.x, 0, s.z, s.heading); this.ride = null; this.enter(jet);
  }

  // Everything you can ride, parked where you would expect it.
  #park() {
    const P = this.world.places, V = this.vehicles = [], g = (p) => this.world.ground(p.x, p.z);
    for (const b of P.bases) {
      for (const u of [-60, -20, 20]) { const p = spot(b, u, 38); V.push(new Plane('jet', p.x, b.y, p.z, b.heading - Math.PI / 2)); }
      for (const u of [70, 92]) { const p = spot(b, u, 38); V.push(new Plane('mini', p.x, b.y, p.z, b.heading - Math.PI / 2)); }
      ['jeep', 'car'].forEach((k, i) => { const p = spot(b, 52 + i * 5, 84); V.push(new Craft(k, p.x, b.y, p.z, b.heading + Math.PI / 2)); });
    }
    for (const [n, t] of P.towns.entries()) for (const [k, u0, v] of [['car', -50, 7.6], ['jeep', 62, -7.6], ['car', 100, 91.6]]) { let u = u0; for (let i = 0; i < 14 && gapTo(this.world, spot(t, u, v)) < 6.8; i++) u += 6; const p = spot(t, u, v), c = new Craft(k, p.x, g(p), p.z, t.heading + (v < 0 ? Math.PI : 0)); c.paint = n + (v > 9 ? 3 : 0); V.push(c); }
    for (const p of P.ports) { for (const [k, u, v, a] of [['boat', 48, 9, 0], ['boat', 66, -9, 0], ['ship', p.long + 40, 0, 0]]) { const q = spot(p, u, v); V.push(new Craft(k, q.x, 0, q.z, p.heading + a)); } const q = spot(p, 32, 12); V.push(new Plane('mini', q.x, 0, q.z, p.heading + 0.6)); }
    // Newer vehicles go at the end, so the older ones keep their numbers
    for (const b of P.bases) { const p = spot(b, -94, 38); V.push(new Plane('heli', p.x, b.y, p.z, b.heading - Math.PI / 2)); }
    for (const f of P.forts) { for (const x of [-16, 16]) { const p = fortSpot(f, x, 14); V.push(new Plane('heli', p.x, f.y, p.z, f.heading)); } const p = fortSpot(f, 24, 0); V.push(new Craft('jeep', p.x, f.y, p.z, f.heading + Math.PI)); }
    for (const b of P.bases) { const p = spot(b, -142, 34); V.push(new Plane('bomber', p.x, b.y, p.z, b.heading - Math.PI / 2)); }
    { const c = P.centre, on = (k, u, v, a) => { const p = spot(c, u, v); V.push(k === 'heli' ? new Plane(k, p.x, c.y, p.z, c.heading + a) : new Craft(k, p.x, c.y, p.z, c.heading + a)); }; on('heli', ...LAYOUT.heli, 0); on('jeep', -70, 36, 0); on('car', -98, 36, 0); on('jeep', 20, 40, Math.PI); }
    V.forEach((v, i) => { v.id = i + 1; }); this.solids.moving = V.flatMap((v) => v.hull || []); for (const t of this.war.targets) if (t.kind === 'ship') { t.hull = { x: 0, z: 0, c: 1, s: 0, hx: 6.4, hz: 33, y0: -4, y1: 5 }; this.solids.moving.push(t.hull); }
  }
  #air(x, y, z, heading) { const j = new Plane('jet', x, y, z, heading, true); j.id = 1000 + nextId++; this.vehicles.push(j); return j; }

  get flying() { return !!this.ride?.spec.plane; }
  get armed() { return FIGHTERS.has(this.ride?.kind) && !this.seat; }
  // Close to an airport or a port nobody gets hurt by missiles and bombs, so everyone can set off in peace
  harbour(p, air) { const P = this.world.places; return [...P.bases, ...P.ports].some((b) => Math.hypot(gap(b.x - p.x), gap(b.z - p.z)) < (air ? 700 : 450)); }
  get airborne() { return this.flying && !this.ride.flight.landed; }
  get body() { return this.ride || this.person; } // whatever the camera follows

  // ---------- ways to start ----------
  dogfight() { this.mode = 'dogfight'; this.hunted = true; this.player.shield = 6; this.startFight(); }
  explore() { this.mode = 'explore'; this.hunted = false; this.#toBase(this.world.places.bases[0]); }
  // Join friends. Everyone wakes up at the first airport, a few steps apart.
  online(net, slot) { this.net = net; this.explore(); const p = this.person, h = p.heading, k = (slot % 5) - 2, r = Math.floor(slot / 5); p.place(p.pos.x + Math.cos(h) * k * 1.7 - Math.sin(h) * r * 1.8, p.pos.y, p.pos.z + Math.sin(h) * k * 1.7 + Math.cos(h) * r * 1.8, h); }
  // Appear beside a friend, or at the airport nearest to them if they are flying or at sea
  visit(o) {
    const at = o.at; this.rescue(this.#closest(at)); if (o.ride?.spec.plane || (this.world.height(at.x, at.z) < -0.6 && !o.on)) return false; const s = Math.sin(o.heading || 0), c = Math.cos(o.heading || 0); let x = at.x - s * 2.6, z = at.z + c * 2.6; if (o.on || o.ride?.kind === 'ship') { x = at.x; z = at.z; }
    this.person.place(x, this.solids.floor(x, at.y + 1.5, z, 1.5), z, o.heading || 0); this.input.yaw = this.person.heading; this.#keepNear(true); this.events.push({ type: 'respawn', pilot: this.player }); return true;
  }
  nearestBase() { return this.#closest(this.body.pos); }
  #closest(p) { return [...this.world.places.bases].sort((a, b) => Math.hypot(gap(a.x - p.x), gap(a.z - p.z)) - Math.hypot(gap(b.x - p.x), gap(b.z - p.z)))[0]; }
  rescue(b = this.nearestBase()) { if (this.net && this.ride) { if (!this.seat && this.airborne) this.ride.flight.dead = true; this.net.stand(this.ride, this.seat); } this.#toBase(b); }
  #toBase(b) {
    const old = this.ride; this.ride = null; this.seat = 0; this.deck = null; if (old) { if (old.temp) this.vehicles.splice(this.vehicles.indexOf(old), 1); else if (!this.net) old.idle = 1e3; }
    const me = this.player, p = spot(b, 45, 58), at = this.body.pos; me.alive = true; me.hp = 100; me.deadFor = 0; me.shield = 4; me.lock = 0; me.target = null; this.stopFight();
    this.person.place(at.x + gap(p.x - at.x), b.y, at.z + gap(p.z - at.z), b.heading - Math.PI / 2); this.input.yaw = this.person.heading; this.#keepNear(true);
    if (!this.net) for (const v of this.vehicles) if (!v.temp && (!v.alive || (v.idle > 60 && Math.hypot(gap(v.home.x - p.x), gap(v.home.z - p.z)) < 900))) { v.reset(); }
    this.#keepNear(true); this.events.push({ type: 'respawn', pilot: me });
  }

  dropped(v) { const p = v.pos, c = Math.cos(v.heading), s = Math.sin(v.heading); this.ride = null; this.seat = 0; this.person.place(p.x - c * 2.4, p.y + 0.5, p.z - s * 2.4, v.heading); this.events.push({ type: 'leave', ride: v }); }
  // The thing you were a passenger in is gone
  lostRide(at) { const me = this.player; if (!me.alive) return; me.alive = false; me.deadFor = 0; me.hp = 0; this.ride = null; this.seat = 0; this.person.place(at.x, Math.max(0, at.y), at.z); this.events.push({ type: 'kill', pilot: me, by: null, how: 'wreck', pos: at.clone(), vel: null }); }

  startFight() { if (this.fighting || this.net) return; this.fighting = true; for (let i = 0; i < RULES.enemies; i++) this.#spawnEnemy(2200 + i * 900); }
  stopFight() { this.fighting = false; this.pilots = this.pilots.filter((p) => !p.bot); this.missiles.length = 0; this.player.target = null; this.player.lock = 0; }

  // ---------- getting in and out ----------
  nearRide() {
    if (this.ride || !this.player.alive) return null; const p = this.person.pos; let best = null, bd = 1e9;
    for (const v of this.vehicles) { if (!v.alive) continue; const dx = p.x - v.pos.x, dz = p.z - v.pos.z; if (Math.abs(dx) > 60 || Math.abs(dz) > 60 || Math.abs(p.y - v.pos.y) > 7) continue;
      let d = Math.hypot(dx, dz); if (v.hull) { const h = v.hull[0], a = Math.abs(dx * h.c + dz * h.s) - h.hx, b = Math.abs(-dx * h.s + dz * h.c) - h.hz; d = Math.hypot(Math.max(0, a), Math.max(0, b)) * 2 + 3; }
      if (d < v.spec.reach && d < bd) { bd = d; best = v; } }
    return best;
  }
  enter(v, seat = 0) {
    this.ride = v; this.seat = seat; this.deck = null; v.idle = 0; const me = this.player; if (seat && v.spec.plane) { const easy = me.flight.easy; me.flight = v.flight; me.flight.easy = easy; }
    if (v.spec.plane && !seat) { v.flight.dead = v.fuel <= 0; const easy = me.flight.easy; me.flight = v.flight; me.flight.easy = easy; me.hp = v.hp; me.missiles = v.kind === 'jet' ? RULES.missileMax : v.kind === 'heli' ? RULES.rockets : v.kind === 'bomber' ? RULES.bombs : 0; this.person.carry = 0; me.lock = 0; me.input = { ...emptyInput(), throttle: 0 }; }
    this.events.push({ type: 'enter', ride: v, seat });
  }
  leave() {
    const v = this.ride, w = this.world; if (!v) return false; const p = v.pos, s = Math.sin(v.heading), c = Math.cos(v.heading);
    if (v.spec.plane && !v.flight.landed) { // jump out, the parachute opens by itself
      this.ride = null; this.person.place(p.x, p.y + 3, p.z, v.heading); this.person.vel.copy(v.vel).multiplyScalar(0.35); this.person.vel.y = 7; this.person.air = 0.2; this.person.state = 'chute'; if (!this.seat) v.flight.dead = true; this.#afterLeave(v, 'bail'); return true; }
    if (Math.abs(v.speed) > (v.kind === 'ship' ? 20 : 9)) return false;
    let at = null;
    if (v.kind === 'ship') at = [p.x + s * 9, 4.6, p.z - c * 9];
    else if (v.kind === 'boat' || (v.kind === 'mini' && w.height(p.x, p.z) < -0.4)) { for (let r = 2.5; r < 9 && !at; r += 1) for (let a = 0; a < 16 && !at; a++) { const x = p.x + Math.sin(a / 2.546) * r, z = p.z - Math.cos(a / 2.546) * r, f = this.solids.floor(x, 3.2, z, 0.2, true); if (f > 0.1) at = [x, f, z]; } at ||= [p.x - c * 3, -0.6, p.z - s * 3]; }
    else { const o = v.spec.plane ? (v.kind === 'mini' ? 2.6 : v.kind === 'bomber' ? 6 : 3.6) : 2.1, x = p.x - c * o, z = p.z - s * o; at = [x, this.solids.floor(x, p.y + 1, z, 1.2), z]; }
    this.ride = null; this.person.place(...at, v.heading); this.#afterLeave(v, 'leave'); return true;
  }
  #afterLeave(v, type) { const seat = this.seat; this.seat = 0; this.net?.stand(v, seat); if (v.spec.plane && !seat) { v.hp = this.player.hp; v.flight.stick.x = v.flight.stick.y = 0; if (v.kind === 'heli') v.flight.throttle = v.flight.boost = 0; if (this.mode === 'explore' || type === 'bail') this.stopFight(); } this.player.hp = 100; this.player.lock = 0; this.player.target = null; this.events.push({ type, ride: v }); }

  // ---------- fuel ----------
  // Who can fill up here? Airports serve planes and cars, stations serve cars, ports serve boats and float planes.
  fuelHere(v) {
    if (!v || Math.abs(v.speed) > 5) return null; const P = this.world.places, p = v.pos;
    if (v.spec.plane && !v.flight.landed) return null;
    if (v.spec.fuel === 'air' || v.spec.fuel === 'car') for (const b of P.bases) { const { u, v: q } = local(b, p.x, p.z); if (Math.abs(u) < 235 && q > -45 && q < 98) return b; }
    if (v.kind === 'heli' || v.spec.fuel === 'car') for (const f of P.forts) if (Math.hypot(gap(f.x - p.x), gap(f.z - p.z)) < 46) return f;
    if ((v.kind === 'heli' || v.spec.fuel === 'car') && Math.hypot(gap(P.centre.x - p.x), gap(P.centre.z - p.z)) < 190) return P.centre;
    if (v.spec.fuel === 'car') for (const s of P.stations) if (Math.hypot(gap(s.x - p.x), gap(s.z - p.z)) < 17) return s;
    if (v.spec.fuel === 'boat' || v.kind === 'mini') for (const s of P.ports) { const q = local(s, p.x, p.z); if (q.u > -20 && q.u < 175 && Math.abs(q.v) < 55) return s; }
    return null;
  }
  nearestFuel(v = this.ride) {
    const P = this.world.places, p = v.pos, L = v.spec.fuel === 'air' ? (v.kind === 'mini' ? [...P.bases, ...P.ports] : v.kind === 'heli' ? [...P.bases, ...P.forts] : P.bases) : v.spec.fuel === 'car' ? [...P.stations, ...P.bases] : P.ports; let best = null, d = 1e9;
    for (const o of L) { const q = Math.hypot(gap(o.x - p.x), gap(o.z - p.z)); if (q < d) { d = q; best = o; } } return { at: best, d };
  }
  placeAt(p) { const P = this.world.places; for (const L of [[P.centre], P.forts, P.ports, P.towns, P.bases]) for (const o of L) if (Math.hypot(gap(o.x - p.x), gap(o.z - p.z)) < o.r) return o; return null; }

  #burn(v, dt) {
    let use; if (v.spec.plane) { const f = v.flight, i = this.player.input; use = f.landed ? 0.06 + f.throttle * 0.6 + f.boost : 0.35 + i.throttle + f.boost * (v.kind === 'heli' ? 0.8 : 2.6); } else use = Math.abs(v.gas) * (this.input.boost ? 1.8 : 1) + 0.04;
    const st = this.fuelHere(v), had = v.fuel; if (!st) v.fuel = Math.max(0, v.fuel - use * dt / v.spec.tank); if (had > 0 && !v.fuel) this.events.push({ type: 'dry', ride: v }); if (had > 0.2 && v.fuel <= 0.2) this.events.push({ type: 'lowfuel', ride: v });
    this.filling = st && (v.fuel < 1 || (v.spec.plane && this.player.hp < 99)) ? st : null;
    if (st) { v.fuel = Math.min(1, v.fuel + dt / 8); if (v.fuel === 1 && had < 1) this.events.push({ type: 'full', ride: v }); if (v.spec.plane) { this.player.hp = Math.min(100, this.player.hp + 12 * dt); if (v.kind === 'jet') this.player.missiles = RULES.missileMax; else if (v.kind === 'heli') this.player.missiles = RULES.rockets; else if (v.kind === 'bomber') this.player.missiles = RULES.bombs; } else v.hp = Math.min(100, v.hp + 12 * dt); }
    if (v.spec.plane) v.flight.dead = v.fuel <= 0;
  }

  #spawnEnemy(dist) {
    const p = this.player.flight;
    const a = p.heading + (Math.random() - 0.5) * 2.2;
    const x = p.pos.x + Math.sin(a) * dist, z = p.pos.z - Math.cos(a) * dist;
    const y = Math.max(260, this.world.surface(x, z) + 200) + Math.random() * 180;
    const used = this.pilots.map((o) => o.name);
    const free = NAMES.filter((n) => !used.includes(n));
    const e = new Pilot(free[Math.floor(Math.random() * free.length)] || 'BANDIT', 1, new Flight(x, y, z, a + Math.PI + (Math.random() - 0.5)), true);
    this.pilots.push(e);
  }

  // Call once per drawn frame. Everything advances in equal small steps, which
  // keeps the controls identical on a 60 Hz laptop and a 144 Hz monitor.
  update(dt) {
    this.left = Math.min(this.left + dt, 0.1); this.#carry();
    while (this.left >= STEP) { this.#tick(STEP); this.left -= STEP; }
    this.blend = this.left / STEP;
  }

  // Standing on a ship: it takes you along, even when a friend is steering it.
  #carry() {
    const d = this.deck, p = this.person; if (!d || this.ride) return; const v = d.v; if (!v.alive) { this.deck = null; return; } const s = Math.sin(v.heading), c = Math.cos(v.heading), x = v.pos.x + c * d.x - s * d.z, z = v.pos.z + s * d.x + c * d.z, dx = x - p.pos.x, dz = z - p.pos.z, turn = wrapPi(v.heading - d.heading);
    p.pos.x = x; p.pos.z = z; p.prevPos.x += dx; p.prevPos.z += dz; p.heading += turn; this.turned = (this.turned || 0) + turn; d.heading = v.heading;
  }
  #board() {
    const p = this.person.pos; this.deck = null; if (this.ride || p.y < 4) return;
    for (const v of this.vehicles) { if (!v.hull || !v.alive) continue; const h = v.hull[0], dx = p.x - v.pos.x, dz = p.z - v.pos.z, x = dx * h.c + dz * h.s, z = -dx * h.s + dz * h.c; if (Math.abs(x) < h.hx + 0.3 && Math.abs(z) < h.hz + 0.5 && p.y < 16) { this.deck = { v, x, z, heading: v.heading }; return; } }
  }

  // The world repeats, so parked things jump to whichever copy of the world you are in.
  #keepNear(all) {
    const p = this.body.pos; for (const v of this.vehicles) { if (v === this.ride) continue; const dx = Math.round((p.x - v.pos.x) / SIZE) * SIZE, dz = Math.round((p.z - v.pos.z) / SIZE) * SIZE; if (dx || dz) { v.pos.x += dx; v.pos.z += dz; v.prevPos.x += dx; v.prevPos.z += dz; if (v.hull && all) v.step(0, STILL, this.solids); } }
  }
  #shove(p, r, self) { let hit = 0; for (const v of this.vehicles) { if (v === self || v.hull || !v.alive) continue; const dx = p.x - v.pos.x, dz = p.z - v.pos.z; if (Math.abs(dx) > 6 || Math.abs(dz) > 6 || Math.abs(p.y - v.pos.y) > 2.2) continue; const m = r + (v.spec.plane ? 1.7 : 1.35) - Math.hypot(dx, dz); if (m > 0) { const d = Math.hypot(dx, dz) || 1; p.x += dx / d * m; p.z += dz / d * m; hit = m; } } return hit; }

  #tick(dt) {
    this.time += dt; const me = this.player, ride = this.ride;
    if ((this.ticks = (this.ticks || 0) + 1) % 60 === 0) this.#keepNear();
    // ---- you: on foot or at the wheel ----
    if (me.alive && !ride) { this.#carry(); this.person.step(dt, this.input, this.solids); this.#shove(this.person.pos, 0.4, null); this.#board(); } else if (ride && this.seat) this.person.pos.copy(ride.pos);
    if (me.alive && ride && !this.seat && !ride.spec.plane) {
      ride.step(dt, this.input, this.solids); this.#burn(ride, dt); if (ride.spec.land) { const h = this.#shove(ride.pos, 1.4, ride); if (h > 0) ride.speed *= 0.93; }
      if (ride.bump > 0.35 && !ride.bumped) { ride.bumped = true; this.events.push({ type: 'bump', ride, pos: ride.pos.clone(), hard: ride.bump }); if (ride.spec.land) ride.hp -= ride.bump * 30; } else if (ride.bump < 0.1) ride.bumped = false;
      if (ride.hp <= 0) this.#kill(me, null, 'wreck');
    }
    // ---- things nobody is driving ----
    const at = this.body.pos;
    for (let i = this.vehicles.length - 1; i >= 0; i--) { const v = this.vehicles[i]; if (v === ride || v.by) continue; v.idle += dt;
      if (!v.alive && this.net) continue;
      if (!v.alive) { if (v.temp) this.vehicles.splice(i, 1); else if (v.idle > 25) { v.reset(); this.#keepNear(true); } continue; }
      const d = Math.abs(v.pos.x - at.x) + Math.abs(v.pos.z - at.z);
      if (v.spec.plane) { const f = v.flight; if (!f.landed) { f.step(dt, STILL, this.world, this.solids); if (f.crash) { v.alive = false; v.idle = 0; this.events.push({ type: 'boom', pos: f.pos.clone(), size: 1.6 }); this.net?.lost(v); } } else if (f.speed > 0.05 || f.touch) f.step(dt, STILL, this.world, this.solids); else { f.prevPos.copy(f.pos); f.prevQuat.copy(f.quat); } }
      else if (v.spec.sea ? d < 900 : Math.abs(v.speed) > 0.05 || v.air || v.idle < 1) v.step(dt, v.spec.land ? PARK : STILL, this.solids); else { v.prevPos.copy(v.pos); v.prevQuat.copy(v.quat); }
      if (!this.net && !v.temp && v.idle > 150 && d > 700 && Math.hypot(gap(v.pos.x - v.home.x), gap(v.pos.z - v.home.z)) > 25) { v.reset(); this.#keepNear(true); }
    }
    // Enemy jets only come for you when you are up in a jet and looking for a fight.
    if (this.mode !== 'title') { this.up = this.armed && this.airborne ? (this.up || 0) + dt : 0; if (this.hunted && this.up > 6 && !this.fighting) this.startFight(); if (this.fighting && this.mode === 'explore' && (!this.hunted || !this.flying || ride.flight.landed)) this.stopFight(); }

    // ---- pilots ----
    for (const p of this.pilots) {
      if (p.remote) continue; if (!p.alive) { p.deadFor += dt; continue; }
      if (p.remote || (p === me && (!this.flying || this.seat))) continue;
      if (p.bot) this.#think(p, dt);
      const f = p.flight, was = f.landed; f.step(dt, p.input, this.world, p.bot ? null : this.solids);
      p.sinceHit += dt; p.shield = Math.max(0, p.shield - dt);
      if (p.sinceHit > 6 && p.hp < 100) p.hp = Math.min(100, p.hp + 9 * dt);
      if (p === me) { this.#burn(ride, dt); if (f.landed && !was) this.events.push({ type: 'touchdown', pilot: p, pos: f.pos.clone(), wet: this.world.height(f.pos.x, f.pos.z) < -0.4 }); if (!f.landed && was) this.events.push({ type: 'takeoff', pilot: p });
        if (!f.landed && f.speed > 30) { _a.copy(f.pos); if (this.solids.push(_a, 1.5, 1, 0, null, false) > 0) f.crash = 'crash'; } }
      if (f.crash) { this.#kill(p, null, f.crash); continue; }
      if (f.pos.y > 3000) f.pos.y = 3000;
      if (p.bot || this.armed) this.#weapons(p, dt); else if (ride.kind === 'bomber') this.#drop(p, dt);
    }
    this.#flyBullets(dt);
    this.#flyMissiles(dt); this.#flyRockets(dt); this.war.step(dt); for (const t of this.war.targets) if (t.hull) { const h = t.hull; h.x = t.x; h.z = t.z; h.c = Math.cos(t.heading); h.s = Math.sin(t.heading); h.y1 = t.alive ? 5 : -9; }

    if (!me.alive && me.deadFor > RULES.respawn) { if (this.mode === 'dogfight' && !this.net) this.#respawn(me); else this.rescue(); }
    if (!me.alive && !this.pilots.includes(me)) me.deadFor += dt;
    for (let i = this.pilots.length - 1; i > 0; i--) if (!this.pilots[i].remote && !this.pilots[i].alive && this.pilots[i].deadFor > 2) {
      this.pilots.splice(i, 1);
      if (this.fighting) this.#spawnEnemy(2600 + Math.random() * 1200);
    }
  }

  #respawn(p) {
    const at = this.body.pos, y = this.world.surface(at.x, at.z) + 380, j = this.#air(at.x, y, at.z, p.flight.heading);
    this.ride = null; p.alive = true; p.deadFor = 0; p.sinceHit = 99; this.enter(j); p.hp = 100; p.shield = 4; p.input.throttle = 0.6; this.startFight();
    this.events.push({ type: 'respawn', pilot: p });
  }

  #drop(p, dt) {
    p.pod = (p.pod || 0) - dt; if (p.missiles < RULES.bombs) { p.reload += dt; if (p.reload > RULES.bombReload) { p.reload = 0; p.missiles++; } }
    const W = this.war, to = W.pick && !p.flight.landed ? W.solve(p.flight, W.pick) : null; if (to && !to.ok) return; // hold the button and they go as soon as your spot is in reach
    if ((p.input.missile || p.input.gun) && p.pod <= 0 && p.missiles > 0 && !p.flight.landed) { p.pod = 1 / RULES.bombRate; p.missiles--; this.war.release(p.flight, to ? 0 : (p.podSide = -(p.podSide || 1)) * 1.6, to); }
  }

  #weapons(p, dt) {
    p.gunHeat -= dt;
    const f = p.flight, heli = !!f.spec.heli; f.forward(_f);
    if (p.input.gun && p.gunHeat <= 0 && !f.landed) {
      p.gunHeat = (p.bot ? 2 : heli ? 1.5 : 1) / RULES.gunRate; p.gunSide *= -1;
      const from = (heli ? new Vector3(0, -1.2, -5.4) : new Vector3(p.gunSide * 1.7, 0.1, -5)).applyQuaternion(f.quat).add(f.pos);
      const dir = _f.clone();
      // A little help: shots bend toward a target you are nearly on.
      const t = p.target;
      if (t && t.alive) {
        this.aimPoint(p, t, _a); _a.sub(from).normalize();
        if (!p.bot && Math.acos(clamp(_a.dot(_f), -1, 1)) < 0.055) dir.lerp(_a, 0.8).normalize();
      }
      const spread = p.bot ? 0.03 * (1.4 - p.mind.skill) : 0.0022;
      dir.x += (Math.random() - 0.5) * spread; dir.y += (Math.random() - 0.5) * spread; dir.z += (Math.random() - 0.5) * spread;
      this.bullets.push({ pos: from, prev: from.clone(), vel: dir.multiplyScalar(RULES.bulletSpeed).add(f.vel), life: RULES.bulletLife, by: p });
      this.events.push({ type: 'gun', pilot: p });
    }

    // Pick whoever is closest to the middle of your view, then build up a missile lock.
    let best = null, bestScore = 1e9;
    for (const o of this.pilots) {
      if (o.team === p.team || !o.alive || (o === this.player && !this.airborne)) continue;
      _a.copy(o.flight.pos).sub(f.pos); const d = _a.length(); if (d > 6000) continue;
      const off = Math.acos(clamp(_a.dot(_f) / d, -1, 1));
      const score = off + d / 9000 - (o === p.target ? 0.12 : 0);
      if (off < 1.1 && score < bestScore) { bestScore = score; best = o; }
    }
    if (best !== p.target) { p.target = best; p.lock = 0; }
    if (heli) { // unguided rockets, as fast as you hold the button
      p.lock = 0; p.pod = (p.pod || 0) - dt; if (p.missiles < RULES.rockets) { p.reload += dt; if (p.reload > RULES.rocketReload) { p.reload = 0; p.missiles++; } }
      if (p.input.missile && p.pod <= 0 && p.missiles > 0 && !f.landed) { p.pod = 1 / RULES.rocketRate; p.missiles--; this.#rocket(p, false); this.net?.say({ k: 'rocket' }); }
    } else if (!p.bot) {
      let ok = false;
      if (best) {
        _a.copy(best.flight.pos).sub(f.pos); const d = _a.length();
        ok = d < RULES.lockRange && Math.acos(clamp(_a.dot(_f) / d, -1, 1)) < RULES.lockCone;
      }
      const was = p.lock;
      p.lock = clamp(p.lock + (ok ? dt / RULES.lockTime : -dt * 2), 0, 1);
      if (was < 1 && p.lock === 1) this.events.push({ type: 'locked', pilot: p });
      if (p.missiles < RULES.missileMax) { p.reload += dt; if (p.reload > RULES.missileReload) { p.reload = 0; p.missiles++; } }
      if (p.input.missile && !p.missileHeld && p.missiles > 0 && !f.landed) {
        p.missiles--; const side = p.missiles % 2 ? 1 : -1;
        this.missiles.push({
          pos: new Vector3(side * 4, -1.2, 0).applyQuaternion(f.quat).add(f.pos), quat: f.quat.clone(),
          speed: f.speed + 60, target: p.lock === 1 ? best : null, life: RULES.missileLife, by: p, age: 0,
        }); this.net?.missile(p.lock === 1 ? best : null);
        this.events.push({ type: 'missile', pilot: p });
      }
      p.missileHeld = p.input.missile;
    }
  }

  #rocket(p, ghost) { const f = p.flight, d = f.forward(new Vector3()), side = (p.podSide = -(p.podSide || 1)); this.rockets.push({ pos: new Vector3(side * 2.3, -0.4, -1.5).applyQuaternion(f.quat).add(f.pos), vel: d.multiplyScalar(RULES.rocketSpeed).add(f.vel), life: RULES.rocketLife, by: p, ghost }); this.events.push({ type: 'rocket', pilot: p }); }
  ghostRocket(p) { this.#rocket(p, true); }
  #flyRockets(dt) {
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i], p = r.pos; r.vel.y -= 5 * dt; p.addScaledVector(r.vel, dt); r.life -= dt; const g = this.world.surface(p.x, p.z); let t = null, end = r.life <= 0 || p.y < g; if (p.y < g) p.y = g;
      if (!end) { t = this.war.hitBy(p); if (t) end = true; else if (!r.ghost) for (const o of this.pilots) if (o.alive && o.team !== r.by.team && o.flight.pos.distanceToSquared(p) < 90) { this.#hurt(o, RULES.rocketHurt, r.by, p); end = true; break; } }
      if (!end) continue; this.rockets.splice(i, 1); this.events.push({ type: 'boom', pos: p.clone(), size: 0.55 }); if (!r.ghost && t && r.by === this.player) this.war.strike(t, t.mover ? 26 : 13);
    }
  }

  // Where to shoot so the bullet and the target arrive together.
  aimPoint(p, t, out) {
    const d = out.copy(t.flight.pos).distanceTo(p.flight.pos);
    const time = d / RULES.bulletSpeed;
    _c.copy(t.flight.vel).sub(p.flight.vel);
    return out.addScaledVector(_c, time);
  }

  #flyBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.prev.copy(b.pos); b.pos.addScaledVector(b.vel, dt); b.life -= dt;
      let gone = b.life <= 0;
      if (!gone && b.pos.y < 320) {
        const g = this.world.surface(b.pos.x, b.pos.z);
        if (b.pos.y < g) { gone = true; this.events.push({ type: g < 0.5 ? 'plop' : 'dust', pos: b.pos.clone().setY(g + 1) }); }
      }
      if (!gone && !b.ghost) for (const p of this.pilots) {
        if (!p.alive || p.team === b.by.team || (p === this.player && !this.flying)) continue;
        if (b.pos.distanceToSquared(p.flight.pos) < RULES.bulletRadius ** 2) {
          gone = true; this.#hurt(p, RULES.bulletDamage * (b.by.bot ? 0.7 : 1), b.by, b.pos); break;
        }
      }
      if (!gone && !b.ghost && b.by === this.player && b.pos.y < 700) { const t = this.war.hitBy(b.pos); if (t) { gone = true; this.war.strike(t, t.mover ? 4 : 1.6); this.events.push({ type: 'dust', pos: b.pos.clone() }); } }
      if (gone) this.bullets.splice(i, 1);
    }
  }

  #flyMissiles(dt) {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.age += dt; m.life -= dt; m.speed += (RULES.missileSpeed - m.speed) * (1 - Math.exp(-1.6 * dt));
      if (m.target?.alive && m.age > 0.25) {
        _a.copy(m.target.flight.pos); const d = _a.distanceTo(m.pos);
        _a.addScaledVector(m.target.flight.vel, Math.min(1.5, d / m.speed)).sub(m.pos).normalize();
        _b.set(0, 0, -1).applyQuaternion(m.quat);
        const off = Math.acos(clamp(_a.dot(_b), -1, 1));
        if (off > 1.5) m.target = null; // out-turned: the missile gives up
        else if (off > 1e-4) { _q.setFromUnitVectors(_b, _a); m.quat.premultiply(_m.identity().slerp(_q, Math.min(1, RULES.missileTurn * dt / off))); }
        if (d < 14) { if (m.ghost) this.events.push({ type: 'boom', pos: m.pos.clone(), size: 0.6 }); else this.#hurt(m.target, 100, m.by, m.pos); this.missiles.splice(i, 1); continue; }
      }
      m.pos.addScaledVector(_b.set(0, 0, -1).applyQuaternion(m.quat), m.speed * dt);
      const g = this.world.surface(m.pos.x, m.pos.z);
      if (m.life <= 0 || m.pos.y < g) { this.events.push({ type: 'boom', pos: m.pos.clone(), size: 0.6 }); this.missiles.splice(i, 1); }
    }
  }

  // A friend fires: draw it here. Their own computer decides whether it hits.
  ghostShot(p) { const f = p.flight; p.gunSide *= -1; const from = (f.spec.heli ? new Vector3(0, -1.2, -5.4) : new Vector3(p.gunSide * 1.7, 0.1, -5)).applyQuaternion(f.quat).add(f.pos); this.bullets.push({ pos: from, prev: from.clone(), vel: f.forward(new Vector3()).multiplyScalar(RULES.bulletSpeed).add(f.vel), life: RULES.bulletLife, by: p, ghost: true }); this.events.push({ type: 'gun', pilot: p }); }
  ghostMissile(p, target) { const f = p.flight; this.missiles.push({ pos: new Vector3(4, -1.2, 0).applyQuaternion(f.quat).add(f.pos), quat: f.quat.clone(), speed: f.speed + 60, target, life: RULES.missileLife, by: p, age: 0, ghost: true }); this.events.push({ type: 'missile', pilot: p }); }
  // The server says a friend hit you
  struck(by, amount) { if (HITTABLE.has(this.ride?.kind) && !this.seat && this.airborne && this.player.alive) this.#hurt(this.player, amount, by, this.player.flight.pos); }

  wound(p, amount, at) { this.#hurt(p, amount, this.player, _a.set(at.x, at.y, at.z)); }
  // A missile or bomb from a friend went off beside you
  blasted(by, amount) {
    const v = this.ride, me = this.player; if (!v || this.seat || !me.alive || v.spec.land || this.harbour(v.pos, !!v.spec.plane)) return; if (v.spec.plane) { if (!v.flight.landed) this.#hurt(me, amount, by, v.pos); return; }
    v.hp -= amount; this.events.push({ type: 'hit', pilot: me, by, pos: v.pos.clone() }); if (v.hp <= 0) this.#kill(me, by, 'sunk');
  }

  #hurt(p, amount, by, at) {
    if (p.remote) { this.events.push({ type: 'hit', pilot: p, by, pos: at.clone() }); this.net?.hit(p, amount); return; }
    if (p.shield > 0) return;
    p.hp -= amount; p.sinceHit = 0;
    this.events.push({ type: 'hit', pilot: p, by, pos: at.clone() });
    if (p.bot && p.mind.mode !== 'evade' && Math.random() < 0.35) { p.mind.mode = 'evade'; p.mind.t = 2.5 + Math.random() * 2; }
    if (p.hp <= 0) this.#kill(p, by, 'shot');
  }

  #kill(p, by, how) {
    if (!p.alive) return;
    p.alive = false; p.deadFor = 0; p.hp = 0; p.deaths++;
    if (by && !this.net) by.kills++;
    const v = p === this.player ? this.ride : null, at = v ? v.pos : p.flight.pos;
    if (v) { v.alive = false; v.idle = 0; this.ride = null; this.seat = 0; this.net?.lost(v, by, how); this.person.place(at.x, Math.max(at.y, 0), at.z, v.heading); }
    this.events.push({ type: 'kill', pilot: p, by, how, pos: at.clone(), vel: v ? v.vel : p.flight.vel });
  }

  // Enemy pilots fly with the same stick you have. They only choose where to point it.
  #think(p, dt) {
    const m = p.mind, f = p.flight, inp = p.input, me = this.player, w = this.world;
    m.t -= dt;
    _a.copy(me.flight.pos).sub(f.pos); const d = _a.length();
    const bearing = Math.atan2(_a.x, -_a.z), front = Math.abs(wrapPi(bearing - f.heading));
    if (m.t <= 0) {
      m.t = 2 + Math.random() * 3; m.jink = Math.random() * 2 - 1;
      if (me.alive && d < 5200 && Math.random() < 0.35 + m.skill * 0.45) m.mode = 'chase';
      else { m.mode = 'patrol'; m.heading = d > 4500 ? bearing : f.heading + (Math.random() - 0.5) * 1.8; m.alt = 220 + Math.random() * 420; }
    }
    if (m.mode === 'chase' && d < 260 && front > 1) { m.mode = 'evade'; m.t = 2.5; }
    let wantH = m.heading, wantP = 0;
    inp.boost = false; inp.brake = false; inp.gun = false; inp.throttle = 0.55;
    if (m.mode === 'chase' && me.alive) {
      this.aimPoint(p, me, _b).sub(f.pos);
      // Human-like wobble: the worse the pilot, the wider they swing around you.
      const miss = d * 0.032 * (1.35 - m.skill);
      _b.x += Math.sin(this.time * 0.9 + p.id * 3) * miss; _b.y += Math.sin(this.time * 1.3 + p.id) * miss * 0.6;
      wantH = Math.atan2(_b.x, -_b.z); wantP = Math.atan2(_b.y, Math.hypot(_b.x, _b.z));
      inp.throttle = d > 900 ? 0.95 : 0.6; inp.boost = d > 2600; inp.brake = d < 320 && front < 0.6;
      const off = Math.acos(clamp(_b.normalize().dot(f.forward(_f)), -1, 1));
      // Only one enemy attacks at a time; the others position themselves.
      if (!this.attacker?.alive || this.attacker.mind.mode !== 'chase' || this.time > this.attackEnds) {
        if (d < 1200 && front < 0.5 && p !== this.attacker) { this.attacker = p; this.attackEnds = this.time + 5; }
      }
      inp.gun = this.attacker === p && d < 800 && off < 0.09 && Math.sin(this.time * 2.4 + p.id) > 0;
      if (f.pos.y > 1300) wantP = Math.min(wantP, 0);
    } else if (m.mode === 'evade') {
      wantH = f.heading + (m.jink > 0 ? 1.6 : -1.6); wantP = m.jink * 0.5; inp.boost = true;
    } else {
      wantP = clamp((m.alt + w.surface(f.pos.x, f.pos.z) - f.pos.y) / 500, -0.35, 0.35);
    }
    // Stay out of the hills.
    let need = -1;
    for (const t of [1, 2, 3.2]) {
      const g = w.surface(f.pos.x + f.vel.x * t, f.pos.z + f.vel.z * t) + 55;
      need = Math.max(need, Math.atan2(g - f.pos.y, f.speed * t));
    }
    wantP = Math.max(wantP, need);
    const lag = 1.6 + m.skill;
    inp.x = clamp(wrapPi(wantH - f.heading) * lag, -1, 1);
    inp.y = clamp((wantP - f.pitch) * 2.6, -1, 1);
  }
}
