// The submarine. Real forces on a real mass: Archimedes, Boyle's law, planes that lift like wings, drag that grows
// with the square of the speed, a hull that shrinks a little under pressure. Units are kilograms, metres, newtons.
// What is smaller than in real life, on purpose: the battery (about a sixth) and the time to fill things up.
import { Vector3, Quaternion } from 'three';
import { clamp, ease, wrapPi } from './noise.js';
import { HULL } from './boat.js';

export const G = 9.81, KNOT = 0.5144;
export const SPEC = {
  volume: 6030,        // m³ of sea the whole boat pushes away
  tank: 360,           // m³ in each of the two ballast tanks, front and back
  trim: 120,           // m³ in the trim tank
  top: 10.3,           // m/s, 20 knots
  drag: 6242,          // N per (m/s)²
  battery: 5.0e9,      // J
  diesel: 5.2e6,       // W from both diesels
  hotel: 1.2e5,        // W for lights, computers, cooking
  air: 16000,          // m³ of air, as much as it would be at the surface, squeezed into bottles
  test: 250, crush: 300, // metres of keel depth
  scope: 20,           // deepest keel depth at which periscope and snorkel reach the air
  tubes: 6, stock: 12,
};
const DRY = 1025 * (SPEC.volume - 2 * SPEC.tank - SPEC.trim / 2); // so that full tanks and a half full trim tank just float
export const TELEGRAPH = [[-0.5, 'BACK'], [0, 'STOP'], [0.25, 'SLOW'], [0.5, 'HALF'], [0.75, 'FULL'], [1, 'FLANK']];
export const TUBE = ['EMPTY', 'LOADING', 'LOADED', 'FLOODING', 'READY'], LOAD = [24, 9], WET = 4; // seconds for the crew, by hand, and to flood a tube
export const FISH = { speed: 25.7, run: 9000, turn: 0.14, arm: 220, see: 900, cone: 0.9, near: 13 }; // 50 knots

// Sea water gets a bit denser with depth, most of it in one step: the layer
export const LAYER = 75;
export const density = (d) => 1024.6 + 2.2 / (1 + Math.exp((LAYER - d) / 9)) + Math.max(0, d) * 0.0045;
export const pressure = (d) => 1 + Math.max(0, d) / 10; // in atmospheres: one more every ten metres
export const volumeAt = (d) => SPEC.volume * (1 - 8.3e-6 * Math.max(0, d));
// How much of a round hull is under water when its middle is `y` above the surface
export const under = (y, r = 5) => { if (y <= -r) return 1; if (y >= r) return 0; const a = Math.acos(clamp(y / r, -1, 1)); return (a - Math.sin(a) * Math.cos(a)) / Math.PI; };
const SLICE = [[-39, 0.15], [-20, 0.225], [0, 0.25], [20, 0.225], [39, 0.15]];

const fresh = () => ({
  dep: 8, head: null, rud: 0, spd: 0,          // orders: keel depth, course (null = rudder by hand), speed -0.5..1
  crew: true,                                   // the crew works planes, tanks and trim for you
  bow: 0, stern: 0,                             // planes by hand, -1..1
  vent: false, blow: false, emer: false,        // valves
  nf: SPEC.tank * 1.35, na: SPEC.tank * 1.35,   // air in the ballast tanks, in m³ at the surface
  wt: SPEC.trim / 2, tilt: 0,                   // tonnes in the trim tank, and how much of it is towards the bow (-1..1)
  pump: 0,                                      // trim pump by hand: 1 takes water in, -1 pushes it out
  bat: 1, air: SPEC.air, o2: 21, hp: 100, leak: 0,
  scope: 0, snort: 0, wantScope: false, wantSnort: false, diesel: true, red: false,
  tubes: Array.from({ length: SPEC.tubes }, (_, i) => ({ s: i < 4 ? 2 : 0, t: 0 })), stock: SPEC.stock, way: [], pinged: 0,
});
const _x = new Vector3(), _q = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

export class Sub {
  constructor(x, y, z, heading, name) {
    this.kind = 'sub'; this.name = name; this.spec = { label: 'SUBMARINE', sea: true, sub: true, top: SPEC.top, draft: 8.2, reach: 21, tank: 10800, fuel: 'boat', seats: [] };
    this.pos = new Vector3(x, y, z); this.prevPos = this.pos.clone(); this.quat = new Quaternion(); this.prevQuat = new Quaternion(); this.vel = new Vector3(); this.home = { x, y, z, heading }; this.paint = 0; this.time = 0;
    this.hull = [{ hx: 2.0, hz: 41 }, { hx: 1.25, hz: 5.4, back: 14 * -1, sail: true }].map((b) => ({ ...b, type: 'sub', x, z, c: 1, s: 0, y0: -99, y1: -98 })); this.reset();
  }
  reset() { const h = this.home; this.S = fresh(); this.S.head = wrapPi(h.heading); this.pos.set(h.x, h.y, h.z); this.heading = h.heading; this.pitch = 0; this.roll = 0; this.u = 0; this.w = 0; this.side = 0; this.q = 0; this.r = 0; this.speed = 0; this.vel.set(0, 0, 0); this.rudder = 0; this.db = 0; this.ds = 0; this.rpm = 0; this.steer = 0; this.gas = 0; this.fuel = 1; this.alive = true; this.idle = 0; this.bump = 0; this.aground = false; this.net = 0; this.log = []; this.#pose(); this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat); }
  get hp() { return this.S.hp; } set hp(v) { if (this.S) this.S.hp = v; }
  get keel() { return HULL.keel - this.pos.y; }              // depth of the lowest part, the way submarines count it
  get submerged() { return this.pos.y < -7; }
  get rise() { return this.vel.y; }
  // Nobody has to look after it: tied up, or resting on the surface
  get calm() { const S = this.S; return Math.abs(this.u) < 0.12 && Math.abs(this.vel.y) < 0.25 && !S.spd && S.dep < 9 && this.keel < 9.5 && !S.leak; }
  water(k) { const S = this.S, P = pressure(this.keel - 3); return SPEC.tank - Math.min(SPEC.tank, (k ? S.na : S.nf) / P); } // m³ of water in one ballast tank
  // All the weights and lifts, for the panels and the lessons
  forces() { const S = this.S, d = this.keel - 5, rho = density(d), wf = this.water(0), wa = this.water(1), mass = DRY + (wf + wa) * 1025 + S.wt * 1025 + S.leak * 1025; let sum = 0; for (const [z, k] of SLICE) sum += k * under(this.pos.y - z * Math.sin(this.pitch) - this.swell(z)); return { mass, weight: mass * G, lift: rho * volumeAt(d) * sum * G, rho, wf, wa, wet: sum, depth: d, atm: pressure(d) }; }
  swell(z) { const k = clamp(1 + (this.pos.y + 3) / 14, 0, 1); return k ? k * 0.34 * Math.sin(this.time * 0.85 + z * 0.07) : 0; }

  // ---------- orders, the same for you and for friends ----------
  order(o) {
    const S = this.S, n = (v, a, b) => clamp(Number.isFinite(+v) ? +v : 0, a, b); if (!o || !this.alive) return;
    switch (o.a) {
      case 'spd': S.spd = n(o.v, -0.5, 1); break;
      case 'dep': S.dep = n(o.v, 8, 320); if (S.crew) S.emer = false; break;
      case 'head': S.head = o.v === null ? null : wrapPi(n(o.v, -10, 10)); S.rud = 0; S.way = []; break;
      case 'rud': S.rud = n(o.v, -1, 1); S.head = null; S.way = []; break;
      case 'way': S.way = (Array.isArray(o.v) ? o.v : []).slice(0, 8).map((p) => [Math.round(n(p?.[0], -4e4, 4e4)), Math.round(n(p?.[1], -4e4, 4e4))]); break;
      case 'crew': S.crew = !!o.v; S.vent = S.blow = false; S.pump = 0; S.bow = S.stern = 0; break;
      case 'planes': S.bow = n(o.b, -1, 1); S.stern = n(o.s, -1, 1); break;
      case 'vent': S.vent = !!o.v; if (o.v) S.blow = S.emer = false; break;
      case 'blow': S.blow = !!o.v; if (o.v) S.vent = false; break;
      case 'emer': S.emer = !!o.v; if (o.v) { S.vent = false; S.dep = 8; this.say('EMERGENCY BLOW'); } break;
      case 'pump': S.pump = n(o.v, -1, 1); break;
      case 'tilt': S.tilt = n(o.v, -1, 1); break;
      case 'scope': S.wantScope = !!o.v; break; case 'snort': S.wantSnort = !!o.v; break; case 'diesel': S.diesel = !!o.v; break; case 'red': S.red = !!o.v; break;
      case 'load': { const t = S.tubes[o.i | 0]; if (t && !t.s && S.stock > 0) { S.stock--; t.s = 1; t.t = LOAD[o.hand ? 1 : 0]; } break; }
      case 'flood': { const t = S.tubes[o.i | 0]; if (t?.s === 2) { t.s = 3; t.t = WET; } break; }
      case 'fire': { const i = o.i | 0, t = S.tubes[i]; if (t?.s !== 4) break; t.s = 0; const side = i % 2 ? 1 : -1; this.shots ||= []; this.shots.push({ i, side, head: wrapPi(n(o.h, -10, 10)), dep: n(o.d, 2, 280), arm: n(o.arm, 150, 8000), key: String(o.key || '').slice(0, 12), by: o.by || 0 }); this.say(`TUBE ${i + 1} FIRED`); break; }
      case 'ping': S.pinged = (S.pinged + 1) % 1000; break;
    }
  }
  say(t) { this.log.push({ t: this.time, s: t }); if (this.log.length > 12) this.log.shift(); }
  hurt(n) { const S = this.S; if (!this.alive) return; S.hp = Math.max(0, S.hp - n); if (n > 4) this.bump = Math.min(1, n / 40); if (S.hp < 60) S.leak += n * 0.05; }
  // At the helm: keys change the orders
  helm(dt, inp) {
    const S = this.S; if (inp.x) { S.rud = clamp(inp.x, -1, 1); S.head = null; S.way = []; this.hand = true; } else if (this.hand) { this.hand = false; S.rud = 0; S.head = wrapPi(this.heading + this.r * 5); }
    const g = inp.y; this.lever = g ? (this.lever || 0) + dt : 0; if (g) { const was = S.spd; let v = S.spd + g * dt * 0.42; if (was * v < 0) v = 0; S.spd = clamp(v, -0.5, 1); if (this.zero && this.lever < 0.35) S.spd = 0; if (was && !S.spd) this.zero = true; } else { this.zero = false; if (Math.abs(S.spd) < 0.05) S.spd = 0; }
    const v = inp.lift || 0; this.keyed = v ? (this.keyed || 0) + dt : 0; if (v) { S.emer = false; const step = (4 + Math.min(16, this.keyed * 7)) * dt; S.dep = clamp(S.dep - v * step, 8, 300); if (v < 0 && S.dep < 14) S.dep = 14; if (v > 0 && S.dep < 13) S.dep = 8; }
  }

  step(dt, inp, solids, driven = true) {
    this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat); this.bump = Math.max(0, this.bump - dt * 1.2); this.time += dt; if (inp && driven) this.helm(dt, inp);
    this.#crew(dt, solids.world); this.#systems(dt); this.#move(dt, solids); this.#pose();
  }

  // The crew: keeps course and depth with planes, tanks and pumps, the way real ones do
  #crew(dt, world) {
    const S = this.S, u = this.u, V = Math.abs(u);
    if (S.way.length) { const [x, z] = S.way[0], dx = this.#gap(x - this.pos.x), dz = this.#gap(z - this.pos.z); if (Math.hypot(dx, dz) < 90) { S.way.shift(); if (!S.way.length) { S.head = this.heading; S.spd = Math.min(S.spd, 0); this.say('END OF THE ROUTE'); } } else S.head = Math.atan2(dx, -dz); }
    const want = S.head === null ? S.rud : clamp((wrapPi(S.head - this.heading) * 2.4 - this.r * 16) * (u < -0.2 ? -1 : 1), -1, 1); this.rudder += clamp(want - this.rudder, -dt * 0.45, dt * 0.45); this.steer = this.rudder; this.gas = S.spd;
    let b = S.bow, s = S.stern;
    if (S.crew && !S.emer) {
      // They watch the bottom ahead, start to climb early, and slow down when a slope is steeper than the boat can climb
      let room = 1e3, soft = 1e3, steep = false; const see = 40 + V * 26, sh = Math.sin(this.heading), ch = Math.cos(this.heading); for (const k of [-0.2, 0.25, 0.6, 1, 1.6, 2.4, 3.2]) { const d = see * k, h = -world.height(this.pos.x + sh * d, this.pos.z - ch * d); if (k <= 1) room = Math.min(room, h); soft = Math.min(soft, h + Math.max(0, d - 60) * 0.11); if (u > 0 && k > 0 && this.keel + 7 - h > Math.max(0, d - 45) * 0.16) steep = true; } this.steep = steep && this.keel > 11; const deepest = Math.max(12, Math.min(room, soft) - 10), was = this.shoal; this.shoal = S.dep > 9.5 && deepest < S.dep - 1; this.land = room < 19; if (this.shoal && !was && this.land) this.say('LAND AHEAD');
      const dep = S.dep < 9.5 ? S.dep : Math.min(S.dep, deepest), err = dep - this.keel, top = S.dep < 9.5, down = -this.vel.y; // positive: must go deeper
      if (!top) { S.blow = false; const f = this.water(0) + this.water(1); if (f < 2 * SPEC.tank - 0.5) { S.vent = true; } else { S.vent = false; S.nf = S.na = 0; } }
      else { S.vent = false; const low = S.nf < SPEC.tank * 1.3; S.blow = low && (this.keel < 45 || V < 2.2) && S.air > 0; if (this.keel < 9.2 && !low) S.blow = false; }
      const soon = err - down * 13, pitch = top ? (this.keel > 11 ? 0.19 : 0) : clamp(-soon * 0.016, -0.24, 0.22); // looks 13 seconds ahead, so it does not shoot past
      s = clamp((pitch - this.pitch) * 3.4 - this.q * 30, -1, 1); b = top ? (this.keel > 11 ? 1 : 0) : clamp(-err * 0.10 + down * 1.4, -1, 1); if (u < 0) { s = -s; b = -b; }
      if (!top && this.wet > 0.985) { // trim: at slow speed the pump alone holds the depth
        const slow = clamp(1.6 - V / 2.2, 0.12, 1), rise = clamp(-err * 0.05, -0.8, 0.8), light = this.net, goal = V > 3 ? 0 : clamp((rise - this.vel.y) * 80, -45, 45); // tonnes lighter than the water it pushes away
        S.wt = clamp(S.wt + clamp((light - goal) * 0.35, -2.4, 2.4) * dt * (0.4 + slow), 0, SPEC.trim); S.tilt += clamp(-this.pitch * 1.2 * slow - this.q * 30 - S.tilt, -dt * 0.12, dt * 0.12) * (V < 3 ? 1 : 0.2); }
    } else if (S.pump) S.wt = clamp(S.wt + S.pump * 1.2 * dt, 0, SPEC.trim);
    this.db += clamp(b - this.db, -dt * 0.8, dt * 0.8); this.ds += clamp(s - this.ds, -dt * 0.8, dt * 0.8);
  }
  #gap(d) { return d - 16384 * Math.round(d / 16384); }

  // Air, water, electricity, tubes
  #systems(dt) {
    const S = this.S, d = this.keel - 3, P = pressure(d), T = SPEC.tank;
    if (S.vent) for (const k of ['nf', 'na']) S[k] = Math.max(0, S[k] - P * T / 20 * dt); // vents open: air out at the top, water in at the bottom
    const rate = S.emer ? 230 : S.blow ? 60 : 0; if (rate) { const easy = this.keel < 13; for (const k of ['nf', 'na']) if (S[k] < T * 1.38 * Math.max(1, S.emer ? P : 1)) { const g = Math.min(rate * dt, easy ? 1e9 : S.air / 2); S[k] += g; if (!easy) S.air = Math.max(0, S.air - g); } /* near the surface a fan does it, without the bottles */ if (S.emer && this.keel < 9.5) S.emer = false; }
    for (const k of ['nf', 'na']) S[k] = Math.min(S[k], T * P * 1.02); // too much air bubbles out underneath
    if (S.leak > 0) S.leak = Math.max(0, S.leak + (S.hp < 60 ? (60 - S.hp) * 0.0016 * Math.sqrt(P) : -0.5) * dt - 0.35 * dt); // pumps against leaks
    // masts
    const reach = this.keel < SPEC.scope + 1; if (!reach) S.wantScope = S.wantSnort = false; S.scope = clamp(S.scope + (S.wantScope ? dt : -dt) * 0.35, 0, 1); S.snort = clamp(S.snort + (S.wantSnort ? dt : -dt) * 0.35, 0, 1);
    this.breathing = this.keel < 9.6 || (S.snort > 0.95 && this.keel < SPEC.scope); this.running = S.diesel && this.breathing && this.fuel > 0 && (S.bat < 0.995 || Math.abs(S.spd) > 0.05 || S.air < SPEC.air * 0.98);
    const drive = SPEC.drag * Math.abs(this.rpm) ** 3 / 0.8, use = drive + SPEC.hotel, make = this.running ? Math.min(SPEC.diesel, use + (S.bat < 1 ? 1e9 : 0)) : 0; this.use = use; this.make = make; S.bat = clamp(S.bat + (make - use) * dt / SPEC.battery, 0, 1); if (make) this.fuel = Math.max(0, this.fuel - make / SPEC.diesel * dt / this.spec.tank);
    if (this.running) S.air = Math.min(SPEC.air, S.air + 22 * dt); S.o2 = this.breathing ? S.o2 + (21 - S.o2) * dt / 25 : Math.max(12, S.o2 - 4 * dt / 5400); // ninety minutes from 21 to 17 per cent
    if (S.o2 < 16.5) this.hurtSlow = (this.hurtSlow || 0) + dt;
    for (const [i, t] of S.tubes.entries()) if (t.s === 1 || t.s === 3) { t.t -= dt; if (t.t <= 0) { t.t = 0; t.s++; this.say(t.s === 2 ? `TORPEDO IN TUBE ${i + 1}` : `TUBE ${i + 1} READY`); } }
    if (this.keel > SPEC.crush) { this.hurt((this.keel - SPEC.crush) * 0.25 * dt); this.creak = 1; } else this.creak = clamp((this.keel - SPEC.test) / (SPEC.crush - SPEC.test), 0, 1);
    const harbour = this.calm && Math.hypot(this.#gap(this.home.x - this.pos.x), this.#gap(this.home.z - this.pos.z)) < 160; this.docked = harbour; if (harbour) { S.hp = Math.min(100, S.hp + dt * 3); if (S.hp > 60) S.leak = Math.max(0, S.leak - dt); S.bat = Math.min(1, S.bat + dt / 90); S.air = Math.min(SPEC.air, S.air + 120 * dt); this.restock = (this.restock || 0) + dt; if (this.restock > 8 && S.stock < SPEC.stock) { this.restock = 0; S.stock++; } }
  }

  #move(dt, solids) {
    const S = this.S, w = solids.world, F = this.forces(), th = this.pitch, sn = Math.sin(th), cs = Math.cos(th), u = this.u, V = Math.abs(u); this.wet = F.wet; this.gross = F.weight; this.buoy = F.lift; this.net = (F.lift - F.weight) / G / 1000; // tonnes, up is positive
    const flat = S.bat <= 0 && !this.running, stop = S.crew && !S.spd && V > 0.12 ? clamp(-2.6 * u, -6, 6) : 0 /* to stop, the crew runs the propeller backwards */, careful = S.crew && (this.land || this.steep) && this.keel > 11 && S.spd > 0.18, slow = careful ? 0.18 : S.spd, brake = careful && u > 2.3 ? -Math.min(6, (u - 1.8) * 3) : 0, want = flat ? 0 : (stop || brake || slow * SPEC.top) * (S.bat < 0.05 && !this.running ? 0.4 : 1); this.rpm += clamp(want - this.rpm, -dt * 0.9, dt * 0.9);
    const n = this.rpm, D = SPEC.drag, wave = F.wet < 0.985 ? 1.15 + (V / 5.4) ** 4 : 1, thrust = D * Math.abs(n) * (3 * n - 2 * u), m = F.mass, up = F.lift - F.weight;
    const drag = D * u * V * wave * (1 + 330 * this.r * this.r) + this.S.scope * 260 * u * V;
    const q0 = 0.5 * F.rho * u * V, bow = q0 * 34 * this.db * 0.44, stern = -q0 * 62 * this.ds * 0.44, mw = 2 * m;
    this.u += ((thrust - drag + up * sn) / (m * 1.05) + this.w * this.q) * dt;
    this.w += ((up * cs - 0.5 * F.rho * 816 * this.w * Math.abs(this.w) - 1.77e5 * V * this.w - 3e5 * this.w * (F.wet < 0.985 ? 3 : 0.2) + bow + stern) / mw - 0.52 * u * this.q) * dt;
    // turning moments round the middle: planes, low weight, water in the tanks, and the shape of the waterline
    let tilt = 0; for (const [z, k] of SLICE) tilt -= k * under(this.pos.y - z * sn - this.swell(z)) * z;
    const M = bow * 30 - stern * 42 + tilt * F.rho * SPEC.volume * G - m * G * 0.30 * sn + ((F.wa - F.wf) * 27 - S.tilt * 11 * 36) * 1025 * G * cs - 1.33e8 * V * this.q - 1.2e10 * this.q * Math.abs(this.q) - 6e8 * this.q;
    this.q += M / 8e9 * dt; this.pitch = clamp(this.pitch + this.q * dt, -1.0, 1.0);
    // rudder
    const goal = 0.0085 * u * this.rudder * 0.61; this.r += (goal - this.r) * ease(0.05 + V / 26, dt); this.heading += this.r * dt; this.side += (-this.r * u * 1.4 - this.side) * ease(0.5, dt); this.roll += (this.r * u * (F.wet > 0.985 ? 0.26 : -0.1) - this.roll) * ease(0.8, dt);
    const sh = Math.sin(this.heading), ch = Math.cos(this.heading), v = this.vel; v.set(sh * cs * this.u - sh * sn * this.w + ch * this.side * 0.2, sn * this.u + cs * this.w, -ch * cs * this.u + ch * sn * this.w + sh * this.side * 0.2); this.pos.addScaledVector(v, dt);
    this.#touch(dt, solids, w, sh, ch);
    this.speed = this.u; if (this.pos.y > 1) { this.pos.y = 1; this.w = Math.min(0, this.w); }
  }

  // Sea bed, quays, ships
  #touch(dt, solids, w, sh, ch) {
    const p = this.pos, sn = Math.sin(this.pitch); let most = 0, turn = 0, hit = false;
    for (const [z, r] of [[-45, 2.4], [-30, 5], [-12, 5], [8, 5], [26, 4.4], [44, 1.6]]) {
      const x = p.x - sh * z, zz = p.z + ch * z, bottom = p.y - z * sn - r, g = w.height(x, zz); if (g <= bottom) continue; const deep = g - bottom; if (deep > most) most = deep; turn += deep * -z;
      const gx = w.height(x + 6, zz) - w.height(x - 6, zz), gz = w.height(x, zz + 6) - w.height(x, zz - 6), L = Math.hypot(gx, gz) || 1, steep = Math.min(1, L / 12); const k = Math.min(3, deep) * steep * dt * 2.4; p.x -= gx / L * k; p.z -= gz / L * k; hit = steep * Math.abs(this.u) > 2.2 || hit; }
    this.under = -w.height(p.x, p.z) - this.keel;
    if (most > 0) { const fall = -this.vel.y; if (!this.aground) { const bang = Math.max(0, fall - 0.9) * 14 + (hit ? Math.abs(this.u) * 2.4 : Math.max(0, Math.abs(this.u) - 3.5) * 1.6); if (bang > 1) this.hurt(bang); if (bang > 1) this.say(hit ? 'WE HIT THE SLOPE' : 'WE HIT THE BOTTOM'); } p.y += most * Math.min(1, dt * 14); if (this.w < 0) this.w *= Math.exp(-9 * dt); this.q += clamp(turn * 0.00006, -0.02, 0.02) * dt * 6; this.u *= Math.exp(-(hit ? 1.6 : 0.35) * dt); this.aground = true; this.left = 0; } else { this.left = (this.left || 0) + dt; if (this.left > 1.2) this.aground = false; }
    if (p.y > -13) { const all = solids.moving; solids.moving = all.filter((b) => !this.hull.includes(b)); for (const z of [-44, -26, -8, 10, 28, 42]) { _x.set(p.x - sh * z, p.y - 4, p.z + ch * z); const x = _x.x, zz = _x.z; if (solids.push(_x, 4.6, 8, 0.1, null, false) > 0) { p.x += _x.x - x; p.z += _x.z - zz; if (Math.abs(this.u) > 2.5) this.hurt(Math.abs(this.u) * 3 * dt); this.u *= Math.exp(-1.2 * dt); this.r += clamp((_x.x - x) * ch + (_x.z - zz) * sh, -1, 1) * -Math.sign(z) * 0.002; } } solids.moving = all; }
  }
  #pose() {
    this.quat.setFromAxisAngle(Y, -this.heading).multiply(_q.setFromAxisAngle(X, this.pitch)).multiply(_q.setFromAxisAngle(Z, -this.roll)); const s = Math.sin(this.heading), c = Math.cos(this.heading);
    for (const b of this.hull) { const k = b.back || 0; b.x = this.pos.x - s * k; b.z = this.pos.z + c * k; b.c = c; b.s = s; b.y0 = this.pos.y - 5 + (b.sail ? 8 : 0); b.y1 = this.pos.y + (b.sail ? HULL.sail.top : HULL.deck); }
  }
  // Driven on someone else's computer
  sync(dt) { const q = this.quat, fx = -2 * (q.x * q.z + q.w * q.y), fy = -2 * (q.y * q.z - q.w * q.x), fz = -(1 - 2 * (q.x * q.x + q.y * q.y)), was = this.heading; this.heading = Math.atan2(fx, -fz); this.pitch = Math.asin(clamp(fy, -1, 1)); if (dt) this.r = wrapPi(this.heading - was) / dt; this.u = this.speed = this.vel.x * Math.sin(this.heading) - this.vel.z * Math.cos(this.heading); this.rpm = this.S.spd * SPEC.top; this.time += dt; const F = this.forces(); this.net = (F.lift - F.weight) / G / 1000; this.wet = F.wet; this.breathing = this.keel < 9.6 || (this.S.snort > 0.95 && this.keel < SPEC.scope); this.running = this.S.diesel && this.breathing && (this.S.bat < 0.995 || Math.abs(this.S.spd) > 0.05); const h = this.heading; this.#pose(); this.heading = h; }

  // The whole state in a short list, for friends on board
  pack() { const S = this.S, r = (n, k = 3) => +n.toFixed(k); return { ...S, dep: r(S.dep, 1), head: S.head === null ? null : r(S.head), rud: r(S.rud, 2), spd: r(S.spd, 2), bow: r(S.bow, 2), stern: r(S.stern, 2), nf: r(S.nf, 1), na: r(S.na, 1), wt: r(S.wt, 2), tilt: r(S.tilt), bat: r(S.bat, 4), air: r(S.air, 0), o2: r(S.o2, 2), hp: r(S.hp, 1), leak: r(S.leak, 2), scope: r(S.scope, 2), snort: r(S.snort, 2), tubes: S.tubes.map((t) => [t.s, r(t.t, 1)]), log: this.log.slice(-4).map((l) => l.s), use: Math.round((this.use || 0) / 1e3), make: Math.round((this.make || 0) / 1e3) }; }
  unpack(o, mine) { if (!o || !Array.isArray(o.tubes)) return; const { tubes, log, use, make, ...rest } = o, b = fresh(); for (const k in b) if (k in rest && k !== 'tubes' && (typeof b[k] === typeof rest[k] || k === 'head')) b[k] = rest[k]; b.way = Array.isArray(b.way) ? b.way.filter((p) => Array.isArray(p) && p.length === 2) : []; b.tubes = b.tubes.map((_, i) => ({ s: tubes[i]?.[0] | 0, t: +tubes[i]?.[1] || 0 })); const last = this.log.at(-1)?.s; this.S = b; if (!mine) { this.use = (use || 0) * 1e3; this.make = (make || 0) * 1e3; this.running = !!make; if (log?.length && log.at(-1) !== last) this.log = log.map((s) => ({ t: this.time, s })); } }
}

// ---------- torpedoes ----------
export class Fish {
  constructor(o) { Object.assign(this, { t: 0, far: 0, mine: true, done: false, lock: null, pitch: 0 }, o); this.pos = new Vector3(o.x, o.y, o.z); this.prev = this.pos.clone(); this.v = 9; }
  // seen: things that could be hit { key, x, y, z, vx, vz, half, sub, hot }. Returns 'hit', 'land' or 'end' when it is over.
  step(dt, seen, world, gap) {
    this.prev.copy(this.pos); this.t += dt; this.v += (FISH.speed - this.v) * ease(0.6, dt); let goal = this.t < 1.6 ? this.heading : this.head, deep = this.dep; const p = this.pos;
    if (this.mine) {
      if (this.far > this.arm) { let best = null, bs = 1e9; for (const c of seen) { const dx = gap(c.x - p.x), dz = gap(c.z - p.z), d = Math.hypot(dx, dz); if (d > FISH.see * (c.hot ?? 1)) continue; const off = Math.abs(wrapPi(Math.atan2(dx, -dz) - this.heading)); if (off > FISH.cone && d > 60) continue; const s = d * (1 + off) * (c.key === this.lock ? 0.6 : 1); if (s < bs) { bs = s; best = c; } } this.lock = best?.key || null;
        if (best) { const dx = gap(best.x - p.x), dz = gap(best.z - p.z), T = Math.hypot(dx, dz) / this.v; goal = Math.atan2(dx + best.vx * T, -(dz + best.vz * T)); if (best.sub) deep = -best.y; } }
      for (const c of seen) { if (this.far < FISH.arm) break; const dx = gap(p.x - c.x), dz = gap(p.z - c.z), S = Math.sin(c.heading), C = Math.cos(c.heading), a = Math.max(0, Math.abs(dx * S - dz * C) - c.half), b = Math.max(0, Math.abs(dx * C + dz * S) - 3), h = c.sub ? p.y - c.y : 0; if (Math.hypot(a, b, h) < FISH.near) { this.hit = c; return 'hit'; } }
    }
    this.heading = wrapPi(this.heading + clamp(wrapPi(goal - this.heading), -FISH.turn * dt * (this.lock ? 2.2 : 1), FISH.turn * dt * (this.lock ? 2.2 : 1))); for (const k of [40, 90]) deep = Math.min(deep, Math.max(1.4, -world.height(p.x + Math.sin(this.heading) * k, p.z - Math.cos(this.heading) * k) - 2.5)); /* it feels the bottom and climbs over shoals */ const pitch = clamp((-deep - p.y) * 0.03, -0.35, 0.35); this.pitch += (pitch - this.pitch) * ease(1.5, dt);
    const s = this.v * dt; p.x += Math.sin(this.heading) * Math.cos(this.pitch) * s; p.z -= Math.cos(this.heading) * Math.cos(this.pitch) * s; p.y = Math.min(-0.6, p.y + Math.sin(this.pitch) * s); this.far += s;
    if (world.height(p.x, p.z) > p.y - 0.4) return 'land'; return this.far > FISH.run ? 'end' : null;
  }
}
// The course that makes torpedo and ship arrive at the same place: the sine rule in a triangle of speeds
export function lead(dx, dz, vx, vz, v = FISH.speed) { const a = vx * vx + vz * vz - v * v, b = 2 * (dx * vx + dz * vz), c = dx * dx + dz * dz, D = b * b - 4 * a * c; if (D < 0) return null; const t = [(-b - Math.sqrt(D)) / (2 * a), (-b + Math.sqrt(D)) / (2 * a)].filter((x) => x > 0).sort((x, y) => x - y)[0]; if (!t) return null; const x = dx + vx * t, z = dz + vz * t; return { t, head: Math.atan2(x, -z), dist: Math.hypot(x, z), x, z }; }
