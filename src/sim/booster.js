// The way home of the first stage: a real rigid body that moves and turns in three dimensions. Your own code runs
// 50 times a second in its flight computer and commands the big engines, the little engines, the fins and the legs.
// Axes at the landing pad: x east, y north, z up, turning with the Earth. Metres, seconds, kilograms, newtons.
import { MU, RE, SPIN, G0, air } from './orbit.js';
import { compile } from './code.js';
const { sqrt, sin, cos, atan2, acos, abs, min, max, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), DEG = 180 / PI, R = 1.85, AREA = PI * R * R;
export const DT = 0.02, FEET = { out: 7.6, down: 1.7, time: 2.5 }, STARTS = 4, LEAN_FORCES = [0.5, 1, 2, 3, 5], GASES = [100, 200, 300, 450, 600];
export const HOME_KIT = { legs: true, fins: true, gas: 450, rings: [{ h: 94, n: 4, k: 'lean', f: 3, a: 0 }, { h: 94, n: 4, k: 'spin', f: 1, a: 45 }] };
const pick = (v, L, d) => (L.includes(v) ? v : d), whole = (v, a, b, d) => (Number.isFinite(v) ? clamp(Math.round(v), a, b) : d);
// Whatever arrives becomes a kit that can exist, or null: this booster does not come back
export function tidyKit(k) { if (!k || typeof k !== 'object') return null; return { legs: k.legs !== false, fins: k.fins !== false, gas: pick(k.gas, GASES, 300), rings: (Array.isArray(k.rings) ? k.rings : HOME_KIT.rings).slice(0, 4).map((r) => ({ h: whole(r?.h, 2, 98, 94), n: pick(r?.n, [1, 2, 3, 4, 6, 8], 4), k: r?.k === 'spin' ? 'spin' : 'lean', f: pick(r?.f, LEAN_FORCES, 3), a: whole(r?.a, 0, 359, 0) })) }; }
const jetMass = (f) => 6 + 5 * f;
export function kitMass(k) { return k ? { legs: k.legs ? 1900 : 0, fins: k.fins ? 720 : 0, jets: k.rings.reduce((a, r) => a + r.n * jetMass(r.f), 0), tank: k.gas * 0.7, gas: k.gas, total: (k.legs ? 1900 : 0) + (k.fins ? 720 : 0) + k.rings.reduce((a, r) => a + r.n * jetMass(r.f), 0) + k.gas * 1.7 } : { total: 0 }; }
// Every little engine: where it sits (body axes, nose is z) and which way it pushes the booster
export function jetList(kit, L) { const J = []; kit.rings.forEach((r, ring) => { for (let i = 0; i < r.n; i++) { const a = (r.a / 360 + i / r.n) * 2 * PI, c = cos(a), s = sin(a), z = r.h / 100 * L, side = i % 2 ? -1 : 1; J.push(r.k === 'lean' ? { ring, a, z, p: [R * c, R * s, z], d: [-c, -s, 0], f: r.f * 1000, k: 'lean' } : { ring, a, z, p: [R * c, R * s, z], d: [-s * side, c * side, 0], f: r.f * 1000, k: 'spin' }); } }); return J; }
// How many big engines can burn together without pushing it over: they must sit evenly round the middle
export const sets = (n) => (n === 1 ? [1] : n === 2 ? [2] : n === 3 ? [3] : n === 4 ? [2, 4] : (n - 1) % 2 === 0 ? [1, 3, n] : [1, n]);

export const READS = ['time', 'height', 'climb', 'speed', 'east', 'north', 'speed_east', 'speed_north', 'lean', 'lean_east', 'lean_north', 'turn_east', 'turn_north', 'turn_spin', 'hit_east', 'hit_north', 'fuel', 'gas', 'mass', 'air', 'burning', 'push', 'engine_push', 'lean_power', 'side_east', 'side_north', 'face_east', 'face_north', 'swing_power', 'fin_power', 'fin_spin_power', 'jet_power', 'jet_spin_power', 'touching', 'legs_out', 'starts_left', 'jet_count', 'g', 'dt', 'pi'];
export const CALLS = { engines: [1, 1], throttle: [1, 1], swing: [2, 2], fins: [2, 3], jets: [2, 3], jet: [2, 2], jet_east: [1, 1], jet_north: [1, 1], jet_spin: [1, 1], legs: [0, 0], say: [1, 4], show: [2, 2] };
export const check = (code) => compile(code, { reads: READS, calls: CALLS });

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Wind for one flight: a steady part that grows with height, and gusts. Always the same for the same rocket.
export function windOf(seed, k = 1) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; const r = () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296); r(); const a = r() * 2 * PI, v = (1.5 + r() * 5) * k, p = [r() * 6, r() * 6, r() * 6, r() * 6]; return { a, v, at: (z, t, out) => { const up = z < 0 ? 0 : z < 12000 ? 0.7 + 0.3 * min(1, z / 60) + z / 3000 : z < 30000 ? 5 * (1 - (z - 12000) / 18000) : 0, s = v * up, g = v * 0.35 * min(1, up); out[0] = cos(a) * s + g * (sin(t * 0.7 + p[0]) + sin(t * 1.9 + p[1]) * 0.5); out[1] = sin(a) * s + g * (sin(t * 0.8 + p[2]) + sin(t * 1.6 + p[3]) * 0.5); return out; } }; }

// Drag of a body that falls engines first, or nose first, by speed over the speed of sound
const blunt = (M) => (M < 0.7 ? 0.95 : M < 1.2 ? 0.95 + (M - 0.7) * 0.9 : M < 5 ? 1.4 - (M - 1.2) * 0.04 : 1.25);

export class Booster {
  // o: { info: describe(design), code, start: { p, v, n, fuel, w }, lz: { e, n, h }, wind, broken: [jet numbers] }
  constructor(o) {
    const I = o.info, s = I.stages[0], kit = this.kit = I.d.back || HOME_KIT, K = kitMass(kit), up = I.stages[1]?.E.long || 0; this.o = o; this.E = s.E; this.n = s.n; this.L = s.long + 0.4 + up; this.sets = sets(s.n); this.lz = o.lz || { e: 0, n: 0, h: 0 };
    // ---- weights and where they sit: [kg, height, half length] ----
    this.tank = s.E.long; const kh = this.L; this.parts = [[s.E.mass * s.n, 1.1, 0.8], [350, 2.6, 0.3], [s.F.dry * s.fuel, this.tank + s.tank / 2, s.tank / 2]]; if (kit.legs) this.parts.push([K.legs, 2.2, 1.5]); if (kit.fins) this.parts.push([K.fins, kh - 1.3, 0.5]); this.parts.push([K.tank, kh - 2.4, 0.6]); this.jets = jetList(kit, this.L); for (const j of this.jets) this.parts.push([jetMass(j.f / 1000), j.z, 0.1]); this.dry = this.parts.reduce((a, q) => a + q[0], 0);
    this.fuel = o.start.fuel; this.gas = kit.gas; this.full = s.fuel; this.density = s.F.density; this.x = o.start.p.slice(); this.v = o.start.v.slice(); this.w = (o.start.w || [0, 0, 0]).slice(); this.t = 0; this.done = null; this.good = false; this.log = []; this.S = []; this.shows = new Map(); this.wind = o.wind || windOf('calm', 0); this.broken = new Set(o.broken || []);
    const z = o.start.n, h = abs(z[2]) > 0.999 ? [1, 0, 0] : (() => { const e = [1 - z[0] * z[0], -z[0] * z[1], -z[0] * z[2]], l = sqrt(dot(e, e)); return l > 0.05 ? e.map((q) => q / l) : [0, 1, 0]; })(), y0 = cross(z, h), l = sqrt(dot(y0, y0)), y = y0.map((q) => q / l), x = cross(y, z); this.B = [...x, ...y, ...z]; // body axes, one after the other
    // ---- what the flight computer has asked for, and what the parts really do ----
    this.want = { n: 0, th: 1, se: 0, sn: 0, fe: 0, fn: 0, fs: 0, legs: false }; this.lit = 0; this.th = 0; this.sw = [0, 0]; this.fin = [0, 0, 0]; this.leg = 0; this.starts = STARTS; this.jw = new Float64Array(this.jets.length); this.jp = new Float64Array(this.jets.length); this.ask = null; this.hit = [0, 0]; this.hitAt = -1; this.still = 0; this.peak = { q: 0, heat: 0, tilt: 0 }; this.used = { fuel: this.fuel, gas: this.gas }; this.touch = null; this.count = 0; this.lines = 0;
    this.#mass(); this.read = Object.fromEntries(READS.map((k) => [k, 0])); const c = compile(o.code, { reads: READS, calls: CALLS }); this.errors = c.errors; this.note('ON ITS OWN', 'drop'); if (c.errors.length) { this.note(`LINE ${c.errors[0].line}: ${c.errors[0].why}`, 'bad'); this.prog = null; } else { this.needsHit = c.used.has('hit_east') || c.used.has('hit_north'); this.prog = c.make({ read: this.read, call: this.#calls() }); this.#sense(); this.#fault(this.prog.start()); }
    this.#sample();
  }
  note(what, kind = 'info') { if (this.log.length < 90) this.log.push({ t: this.t, what, kind }); }
  #fault(e) { if (!e) return; const k = `${e.line}${e.why}`; if (!this.faults) this.faults = new Set(); if (this.faults.has(k) || this.faults.size > 8) return; this.faults.add(k); this.note(`LINE ${e.line}: ${e.why}`, 'bad'); }

  // ---------- weight, balance point, and how hard it is to turn ----------
  #mass() {
    const col = this.fuel / this.density / AREA; let m = this.dry + this.gas + this.fuel, c = this.gas * (this.L - 2.4) + this.fuel * (this.tank + col / 2); for (const q of this.parts) c += q[0] * q[1]; c /= m; let I = this.gas * (this.L - 2.4 - c) ** 2 + this.fuel * (col * col / 12 + (this.tank + col / 2 - c) ** 2 + R * R / 4), J = this.fuel * R * R * 0.12; // liquid hardly turns with the tank
    for (const [k, z, h] of this.parts) { I += k * ((z - c) ** 2 + h * h / 3 + R * R / 2); J += k * R * R; } if (this.leg > 0) J += this.kitLegs * 9 * this.leg; this.m = m; this.cm = c; this.I = I; this.J = J;
  }
  get kitLegs() { return this.kit.legs ? 1900 : 0; }

  // ---------- commands your code can give ----------
  #calls() {
    const W = this.want, num = (v, a, b) => (Number.isFinite(+v) ? clamp(+v, a, b) : 0), J = (i) => { const k = Math.trunc(i); if (!(k >= 0 && k < this.jets.length)) throw new Error('no such little engine'); return k; }, word = (v) => (Array.isArray(v) ? `[${v.map((q) => (typeof q === 'number' ? +q.toFixed(2) : '..')).join(', ')}]` : typeof v === 'number' ? String(+v.toFixed(abs(v) < 10 ? 2 : 0)) : String(v));
    return {
      engines: (n) => { n = num(n, 0, 9); const c = n <= 0 ? 0 : this.sets.filter((q) => q <= n).at(-1) || this.sets[0]; if (c && c !== n && this.saidSet !== n) { this.saidSet = n; this.note(`${n} ENGINES CANNOT BALANCE: USING ${c}`, 'bad'); } W.n = c; }, throttle: (p) => { W.th = num(p, 40, 100) / 100; }, swing: (e, n) => { W.se = num(e, -5, 5); W.sn = num(n, -5, 5); }, fins: (e, n, s = 0) => { W.fe = num(e, -20, 20); W.fn = num(n, -20, 20); W.fs = num(s, -20, 20); },
      jets: (e, n, s = 0) => { this.ask = [num(e, -60, 60), num(n, -60, 60), num(s, -90, 90)]; }, jet: (i, p) => { if (this.ask) { this.ask = null; this.jw.fill(0); } this.jw[J(i)] = num(p, 0, 1); }, jet_east: (i) => this.#jetTurn(J(i))[0], jet_north: (i) => this.#jetTurn(J(i))[1], jet_spin: (i) => this.#jetTurn(J(i))[2],
      legs: () => { if (!W.legs) { W.legs = true; this.note(this.kit.legs ? 'LEGS OUT' : 'THERE ARE NO LEGS', this.kit.legs ? 'info' : 'bad'); } }, say: (...a) => { if (this.lines++ < 40) this.note(a.map(word).join(' ').slice(0, 80), 'say'); }, show: (n, v) => { n = String(n).slice(0, 18); let L = this.shows.get(n); if (!L) { if (this.shows.size >= 4) return; this.shows.set(n, L = []); } if (this.count % 10 === 0) L.push([this.t, num(v, -1e9, 1e9)]); },
    };
  }

  // ---------- "nose towards east, nose towards north" for any attitude ----------
  // The lean is a little arrow on the map: which way the nose has tipped from straight up, and how many degrees.
  #frame() {
    const B = this.B, z = [B[6], B[7], B[8]], s = sqrt(z[0] * z[0] + z[1] * z[1]), th = atan2(s, z[2]), c = s > 1e-9 ? z[0] / s : 1, d = s > 1e-9 ? z[1] / s : 0, er = [z[2] * c, z[2] * d, -s], ep = [-d, c, 0]; this.F = { z, th, c, d, er, ep, de: [er[0] * c - ep[0] * d, er[1] * c - ep[1] * d, er[2] * c], dn: [er[0] * d + ep[0] * c, er[1] * d + ep[1] * c, er[2] * d] }; // de, dn: how the nose moves for "more east", "more north"
  }
  #jetTurn(i) { const j = this.jets[i], T = this.jt[i]; void j; return T; }
  // Turning power of every little engine now, in degrees per second, per second
  #jetTable() { const B = this.B, { z, de, dn } = this.F; this.jt = this.jets.map((j, i) => { if (this.broken.has(i)) return [0, 0, 0]; const t = [(j.p[1] * j.d[2] - (j.z - this.cm) * j.d[1]) * j.f, ((j.z - this.cm) * j.d[0]) * j.f, (j.p[0] * j.d[1] - j.p[1] * j.d[0]) * j.f], w = [0, 1, 2].map((k) => (B[k] * t[0] + B[3 + k] * t[1]) / this.I * DEG), dz = cross(w, z); return [dot(dz, de), dot(dz, dn), t[2] / this.J * DEG]; }); }
  // The little engines share a job: each may only push, none may push more than it can, and together they must give the
  // turn that was asked for with as little gas as possible. They pass the rest of the job round until everybody agrees.
  #share(a) {
    const T = this.jt, n = T.length, p = this.jw; if (abs(a[0]) + abs(a[1]) + abs(a[2]) * 0.5 < 0.02) { p.fill(0); return; } const r = a.slice(); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) r[k] -= T[i][k] * p[i];
    for (let it = 0; it < 14; it++) { let ch = 0; for (let i = 0; i < n; i++) { const t = T[i], q = t[0] * t[0] + t[1] * t[1] + t[2] * t[2]; if (q < 1e-9) { p[i] = 0; continue; } const w = clamp(p[i] + (t[0] * r[0] + t[1] * r[1] + t[2] * r[2] - 0.004 * q * p[i]) / (q * 1.004), 0, 1), d = w - p[i]; if (d) { p[i] = w; ch = max(ch, abs(d)); for (let k = 0; k < 3; k++) r[k] -= t[k] * d; } } if (ch < 0.004) break; } for (let i = 0; i < n; i++) if (p[i] < 0.02) p[i] = 0;
  }

  // ---------- measurements ----------
  #sense() {
    this.#frame(); this.#jetTable(); const q = this.read, F = this.F, x = this.x, v = this.v, w = this.w, B = this.B, foot = this.#foot(), pz = this.#p(x[2]), one = this.E.vac - (this.E.vac - this.E.sea) * pz; const dz = cross(w, F.z), sum = [0, 0]; for (const t of this.jt) { sum[0] += abs(t[0]) / 2; sum[1] += abs(t[2]) / 2; }
    q.time = this.t; q.height = foot; q.climb = v[2]; q.east = x[0]; q.north = x[1]; q.speed_east = v[0]; q.speed_north = v[1]; q.speed = sqrt(dot(v, v)); q.lean = F.th * DEG; q.lean_east = F.th * F.c * DEG; q.lean_north = F.th * F.d * DEG; q.turn_east = dot(dz, F.de) * DEG; q.turn_north = dot(dz, F.dn) * DEG; q.turn_spin = dot(w, F.z) * DEG; q.fuel = this.fuel; q.gas = this.gas; q.mass = this.m; q.air = this.q || 0; q.burning = this.th > 0 ? this.lit : 0; q.push = this.force || 0; q.engine_push = one;
    q.swing_power = this.th * this.lit * one * sin(1 / DEG) * this.cm / this.I * DEG; const flow = abs(this.axial || 0); q.fin_power = this.kit.fins ? 2 * flow * 1.6 * 2.2 / DEG * (this.L - 1.3 - this.cm) / this.I * DEG : 0; q.fin_spin_power = this.kit.fins ? 4 * flow * 1.6 * 2.2 / DEG * (R + 0.7) / this.J * DEG : 0; { const N = flow * (F.z[2] * v[2] < 0 ? 1.8 * AREA + (this.kit.fins ? 7 : 0) : 0) / this.m, d = min(v[2], -1); q.face_east = clamp(atan2(-v[0], -d) * DEG, -89, 89); q.face_north = clamp(atan2(-v[1], -d) * DEG, -89, 89); q.side_east = N * q.face_east / DEG; q.side_north = N * q.face_north / DEG; } q.lean_power = ((this.force || 0) + (this.dragUp || 0) - flow * (F.z[2] * v[2] < 0 ? 1.8 * AREA + (this.kit.fins ? 7 : 0) : 0)) / this.m / DEG; q.jet_power = this.gas > 0 ? sum[0] : 0; q.jet_spin_power = this.gas > 0 ? sum[1] : 0; q.touching = this.contact || false; q.legs_out = this.leg >= 1; q.starts_left = this.starts; q.jet_count = this.jets.length; q.g = 9.8; q.dt = DT; q.pi = PI;
    if (this.needsHit && foot > 1200 && this.t - this.hitAt > (this.th && foot > 30e3 ? 0 : this.th ? 0.1 : foot > 60e3 ? 1 : 0.5) - 1e-6) { this.hitAt = this.t; this.#guess(); } if (foot <= 1200) { const T = v[2] < -1 ? foot / -v[2] : 0; this.hit = [x[0] + v[0] * T, x[1] + v[1] * T]; } q.hit_east = this.hit[0]; q.hit_north = this.hit[1]; void B;
  }
  #p(z) { const h = z + this.lz.h; if (h > 60e3) return 0; if (this.pz === undefined || abs(h - this.pz) > 20) { this.pz = h; this.pv = air(h).p / 101325; } return this.pv; }
  // The computer's guess: fly ahead with the engines off, falling engines first, and see where that ends
  #guess() {
    let [x, y, z] = this.x, [a, b, c] = this.v; const k = AREA * 1.0 / this.m; for (let i = 0; i < 700 && z > 0; i++) { const h = z + this.lz.h; let dt = h > 75e3 ? 4 : h > 30e3 ? 1 : 0.5; const f = (x, y, z, a, b, c) => { const g = this.#gravity(x, y, z, a, b, c); if (z < 75e3) { const A = air(max(0, z + this.lz.h)), V = sqrt(a * a + b * b + c * c), d = 0.5 * A.rho * V * k * blunt(V / A.c); g[0] -= d * a; g[1] -= d * b; g[2] -= d * c; } return g; };
      const g1 = f(x, y, z, a, b, c), am = a + g1[0] * dt / 2, bm = b + g1[1] * dt / 2, cm = c + g1[2] * dt / 2, g2 = f(x + a * dt / 2, y + b * dt / 2, z + c * dt / 2, am, bm, cm); if (z + cm * dt < 0) { dt = z / max(1, -cm); x += am * dt; y += bm * dt; break; } x += am * dt; y += bm * dt; z += cm * dt; a += g2[0] * dt; b += g2[1] * dt; c += g2[2] * dt; } this.hit = [x, y];
  }
  // Gravity of the round Earth, and what the turning of the Earth does to things that move. Exact.
  #gravity(x, y, z, a, b, c) { const X = x + this.lz.e, Y = y + this.lz.n, Z = z + this.lz.h + RE, r = sqrt(X * X + Y * Y + Z * Z), k = -MU / (r * r * r), W = SPIN; return [k * X - 2 * W * c + W * W * X, k * Y, k * Z + 2 * W * a + W * W * Z]; }
  #foot() { // height of the lowest foot, as if the legs were out and level
    return this.x[2] - this.cm * this.B[8] - FEET.down * this.B[8]; }

  // ---------- one step of 0.02 seconds ----------
  #step() {
    const W = this.want, B = this.B, E = this.E; if (this.ask) this.#share(this.ask);
    // Parts are not instant: engines need a second to light, bells and fins turn slowly
    if (W.n !== this.aim) { if (W.n && !this.aim) { if (this.starts > 0 && this.fuel > 0) { this.starts--; this.note(`${W.n} ${W.n > 1 ? 'ENGINES' : 'ENGINE'} ON`, 'fire'); } else { if (this.aimed !== W.n) this.note(this.fuel > 0 ? 'NO STARTER FLUID LEFT: THE ENGINE STAYS OFF' : 'NO FUEL: THE ENGINE STAYS OFF', 'bad'); this.aimed = W.n; W.n = 0; } } else if (!W.n && this.aim) this.note('ENGINES OFF'); else if (W.n && this.aim) this.note(`NOW ${W.n} ${W.n > 1 ? 'ENGINES' : 'ENGINE'}`, 'fire'); this.aim = W.n; if (W.n) this.lit = W.n; }
    const goal = this.aim ? W.th : 0; this.th = goal > this.th ? min(goal, this.th + (this.th < 0.4 ? 0.9 : 0.7) * DT) : max(goal, this.th - (goal ? 0.7 : 3) * DT); if (this.fuel <= 0 && this.th) { this.th = 0; this.aim = 0; W.n = 0; this.note('OUT OF FUEL', 'bad'); } if (!this.th && !this.aim) this.lit = 0;
    this.sw[0] += clamp(W.se - this.sw[0], -20 * DT, 20 * DT); this.sw[1] += clamp(W.sn - this.sw[1], -20 * DT, 20 * DT); this.fin[0] += clamp(W.fe - this.fin[0], -40 * DT, 40 * DT); this.fin[1] += clamp(W.fn - this.fin[1], -40 * DT, 40 * DT); this.fin[2] += clamp(W.fs - this.fin[2], -40 * DT, 40 * DT); if (W.legs && this.kit.legs && this.leg < 1) this.leg = min(1, this.leg + DT / FEET.time);
    const { z, de, dn } = this.F, F = [0, 0, 0], T = [0, 0, 0], x = this.x, v = this.v, w = this.w, cm = this.cm, push = (f, arm, side) => { F[0] += f[0]; F[1] += f[1]; F[2] += f[2]; const p = side || [z[0] * arm, z[1] * arm, z[2] * arm], t = cross(p, f); T[0] += t[0]; T[1] += t[1]; T[2] += t[2]; };
    // Big engines: they push at the bottom, so swinging the push sideways turns the whole booster
    const one = E.vac - (E.vac - E.sea) * this.#p(x[2]); let thrust = this.th * this.lit * one; if (thrust > 0) { const e = -sin(this.sw[0] / DEG), n = -sin(this.sw[1] / DEG), k = sqrt(max(0, 1 - e * e - n * n)); push([0, 1, 2].map((i) => thrust * (z[i] * k + de[i] * e + dn[i] * n)), -cm); this.fuel = max(0, this.fuel - this.th * this.lit * E.vac / (E.isp * G0) * DT); } this.force = thrust;
    // Little engines: cold gas
    let gas = 0; for (let i = 0; i < this.jets.length; i++) { const j = this.jets[i], on = this.gas > 0 && !this.broken.has(i) ? this.jw[i] : 0; this.jp[i] += (on - this.jp[i]) * 0.4; const f = this.jp[i] * j.f; if (f < 1) { this.jp[i] = on ? this.jp[i] : 0; continue; } gas += f / (72 * G0) * DT; const d = [0, 1, 2].map((k) => (B[k] * j.d[0] + B[3 + k] * j.d[1]) * f), p = [0, 1, 2].map((k) => B[k] * j.p[0] + B[3 + k] * j.p[1] + z[k] * (j.z - cm)); push(d, 0, p); } if (gas) { this.gas -= gas; if (this.gas <= 0) { this.gas = 0; this.jp.fill(0); if (!this.dryGas) this.note('THE LITTLE ENGINES ARE OUT OF GAS', 'bad'); this.dryGas = true; } }
    // Air, in five slices along the body, each with its own wind and its own movement
    const h = x[2] + this.lz.h, A = h < 100e3 ? air(max(0, h)) : null; this.q = 0; this.axial = 0; this.dragUp = 0; if (A) {
      const U = this.wind.at(x[2], this.t, this._u ||= [0, 0]), u = [v[0] - U[0], v[1] - U[1], v[2]], V = sqrt(dot(u, u)), q = 0.5 * A.rho * V * V; this.q = q; if (V > 0.5) {
        const M = V / A.c, ax = dot(u, z), qa = 0.5 * A.rho * ax * ax, back = ax < 0; this.axial = qa; let D = (back ? blunt(M) : 0.75 + 0.35 * clamp(M - 0.8, 0, 0.6)) * AREA * qa * (back && thrust > 0 ? 0.35 : 1); // a burning engine pushes the air away in front of it
        this.dragUp = back ? D : 0; push(z.map((k) => -k * D * (back ? -1 : 1)), back ? -cm : this.L - cm); const n = 5, seg = this.L / n; for (let i = 0; i < n; i++) { const arm = (i + 0.5) * seg - cm, r = cross(w, [z[0] * arm, z[1] * arm, z[2] * arm]), s = [u[0] + r[0], u[1] + r[1], u[2] + r[2]], l = dot(s, z); s[0] -= l * z[0]; s[1] -= l * z[1]; s[2] -= l * z[2]; const c = sqrt(dot(s, s)); if (c > 0.01) { const k = -0.5 * A.rho * c * 1.1 * 2 * R * seg; push([s[0] * k, s[1] * k, s[2] * k], arm); } }
        const s = [u[0] - ax * z[0], u[1] - ax * z[1], u[2] - ax * z[2]]; { const k = -A.rho * abs(ax) * AREA * 0.9; push([s[0] * k, s[1] * k, s[2] * k], (back ? this.L * 0.12 : this.L * 0.9) - cm); } // the end that meets the air first is pushed aside
        if (this.kit.fins) { const arm = this.L - 1.3 - cm, r = cross(w, [z[0] * arm, z[1] * arm, z[2] * arm]), l = [0, 1, 2].map((k) => s[k] + r[k]), k1 = -2 * 0.5 * A.rho * abs(ax) * 1.6 * 2.2, k2 = 2 * qa * 1.6 * 2.2 / DEG; push([0, 1, 2].map((k) => l[k] * k1 + (de[k] * this.fin[0] + dn[k] * this.fin[1]) * k2), arm); push(z.map((k) => -Math.sign(ax) * k * 0.5 * qa * 1.6), arm); const ts = 4 * qa * 1.6 * 2.2 / DEG * (R + 0.7) * this.fin[2] - dot(w, z) * 4 * 0.5 * A.rho * abs(ax) * 1.6 * 2.2 * (R + 0.7) ** 2; for (let k = 0; k < 3; k++) T[k] += z[k] * ts; }
        const c = sqrt(dot(s, s)), side = 0.5 * A.rho * c * V, heat = 1.83e-4 * sqrt(A.rho / R) * V * V * V; if (q > this.peak.q) this.peak.q = q; if (heat > this.peak.heat) this.peak.heat = heat; if (heat > 9e4) return this.#end('BURNED UP: IT CAME INTO THE AIR TOO FAST'); if (side > 22e3) return this.#end('BROKE APART: IT FLEW SIDEWAYS THROUGH THICK AIR'); if (q > 130e3) return this.#end('CRUSHED BY THE AIR: TOO FAST TOO LOW');
      } }
    // The ground, only near the pad
    if (this.#foot() < 6 || this.contact) { if (this.#ground(F, T)) return; } else { const g = this.#gravity(x[0], x[1], x[2], v[0], v[1], v[2]); this.#move(F, T, g, DT); }
    this.t += DT; this.#mass(); if (this.done) return; if (this.t > 1000) return this.#end('STILL IN THE AIR AFTER 1,000 SECONDS');
  }
  #move(F, T, g, dt) {
    const { x, v, w, B, m, I, J } = this; for (let k = 0; k < 3; k++) { const a = F[k] / m + g[k]; x[k] += v[k] * dt + a * dt * dt / 2; v[k] += a * dt; }
    // turning: along the nose it is easy (J), across it is hard (I). What stays the same without a push is the
    // angular momentum H, not the turning speed, so H is what we keep.
    const H = [0, 0, 0], spin = () => { const z = dot(H, [B[6], B[7], B[8]]) * (1 / J - 1 / I); for (let k = 0; k < 3; k++) w[k] = H[k] / I + z * B[6 + k]; }; { const q = (J - I) * (w[0] * B[6] + w[1] * B[7] + w[2] * B[8]); for (let k = 0; k < 3; k++) H[k] = I * w[k] + q * B[6 + k] + T[k] * dt; } spin();
    const l = sqrt(dot(w, w)), a = l * dt; if (a > 1e-12) { const c = cos(a), q = sin(a) / l, r = (1 - c) / (l * l); for (let i = 0; i < 9; i += 3) { const b = [B[i], B[i + 1], B[i + 2]], e = cross(w, b), d = dot(w, b); for (let k = 0; k < 3; k++) B[i + k] = b[k] * c + e[k] * q + w[k] * d * r; } } spin(); if (this.count % 50 === 0) { const n = (i) => { const l = sqrt(B[i] ** 2 + B[i + 1] ** 2 + B[i + 2] ** 2); B[i] /= l; B[i + 1] /= l; B[i + 2] /= l; }; n(6); const d = B[0] * B[6] + B[1] * B[7] + B[2] * B[8]; for (let k = 0; k < 3; k++) B[k] -= d * B[6 + k]; n(0); const y = cross([B[6], B[7], B[8]], [B[0], B[1], B[2]]); B[3] = y[0]; B[4] = y[1]; B[5] = y[2]; }
  }
  // Feet, springs and friction. Four small steps, because the legs are stiff.
  #ground(F0, T0) {
    const legs = this.leg >= 1, n = 4, dt = DT / n; for (let s = 0; s < n; s++) {
      const { B, x, v, w, cm } = this, F = F0.slice(), T = T0.slice(), pts = legs ? [0, 1, 2, 3].map((i) => { const a = PI / 4 + i * PI / 2; return [FEET.out * cos(a), FEET.out * sin(a), -FEET.down - cm]; }) : [0, 1, 2, 3].map((i) => { const a = i * PI / 2; return [R * cos(a), R * sin(a), -cm]; }); let hit = false, away = sqrt(x[0] * x[0] + x[1] * x[1]);
      for (const p of pts) { const r = [0, 1, 2].map((k) => B[k] * p[0] + B[3 + k] * p[1] + B[6 + k] * p[2]), d = -(x[2] + r[2]); if (d <= 0) continue; const u = cross(w, r); u[0] += v[0]; u[1] += v[1]; u[2] += v[2]; const side = sqrt(u[0] * u[0] + u[1] * u[1]);
        if (!this.touch) { const down = -v[2], S = sqrt(v[0] * v[0] + v[1] * v[1]), th = this.F.th * DEG; this.touch = { t: this.t, down, side: S, away, lean: th, fuel: this.fuel, gas: this.gas, legs }; if (away > 200) return this.#end(`MISSED THE PAD BY ${away > 2000 ? `${(away / 1000).toFixed(1)} KM` : `${Math.round(away)} M`}`); if (!legs) return this.#end(down > 8 ? `CRASHED AT ${Math.round(down)} M/S` : 'IT SAT DOWN ON ITS ENGINES: THE LEGS WERE NOT OUT'); if (down > 7) return this.#end(`CRASHED AT ${Math.round(down)} M/S`); if (S > 5) return this.#end(`THE LEGS BROKE: SLIDING SIDEWAYS AT ${S.toFixed(1)} M/S`); this.note(`TOUCHDOWN AT ${down.toFixed(1)} M/S`, 'good'); }
        hit = true; const N = max(0, 1.2e6 * d - 2.2e5 * u[2]), f = min(0.6 * N, 9e4 * side), k = side > 1e-6 ? f / side : 0, P = [-u[0] * k, -u[1] * k, N], t = cross(r, P); for (let q = 0; q < 3; q++) { F[q] += P[q]; T[q] += t[q]; } }
      this.contact = hit; this.#move(F, T, this.#gravity(x[0], x[1], x[2], v[0], v[1], v[2]), dt);
    }
    const tip = acos(clamp(this.B[8], -1, 1)) * DEG; if (this.touch && tip > 50) { this.#end('IT FELL OVER'); return true; } if (this.x[2] < 1.5) { this.#end('CRASHED'); return true; }
    if (this.contact && !this.th && sqrt(dot(this.v, this.v)) < 0.06 && sqrt(dot(this.w, this.w)) < 0.004) { this.still += DT; if (this.still > 0.8) { const a = sqrt(this.x[0] ** 2 + this.x[1] ** 2); this.good = a < 26; this.#end(a < 26 ? `LANDED ${a.toFixed(1)} M FROM THE CENTRE` : `STANDING, BUT ${Math.round(a)} M FROM THE PAD'S CENTRE`, this.good ? 'good' : 'info'); return true; } } else this.still = 0; return false;
  }
  #end(why, kind = 'bad') { this.done = why; this.stood = kind !== 'bad'; this.th = 0; this.note(why, kind); this.#sample(); return true; }

  // ---------- running and reading ----------
  run(T) { while (!this.done && this.t < T - 1e-9) { this.count++; this.#sense(); if (this.prog) this.#fault(this.prog.tick()); this.#step(); if (!this.done && this.count % 2 === 0) this.#sample(); } return this; }
  #sample() { const j = []; for (let i = 0; i < this.jp.length; i++) j.push(this.jp[i]); this.S.push({ t: this.t, x: this.x.slice(), v: this.v.slice(), B: this.B.slice(), w: this.w.slice(), cm: this.cm, th: this.th, lit: this.lit, sw: this.sw.slice(), fin: this.fin.slice(), leg: this.leg, jets: j, fuel: this.fuel, gas: this.gas, q: this.q || 0, m: this.m, hit: this.hit.slice() }); }
  at(T) {
    if (T > this.t && !this.done) this.run(T); const S = this.S, l = S.length - 1; if (T >= S[l].t) return { ...S[l], over: this.done }; let i = clamp(Math.floor(T / (2 * DT)), 0, l - 1); while (i > 0 && S[i].t > T) i--; while (i < l - 1 && S[i + 1].t <= T) i++; const a = S[i], b = S[i + 1], u = clamp((T - a.t) / (b.t - a.t || 1), 0, 1), m = (p, q) => p.map((k, n) => k + (q[n] - k) * u); return { ...a, t: T, x: m(a.x, b.x), v: m(a.v, b.v), B: m(a.B, b.B), jets: m(a.jets, b.jets), sw: m(a.sw, b.sw), fin: m(a.fin, b.fin), leg: a.leg + (b.leg - a.leg) * u, th: a.th + (b.th - a.th) * u, cm: a.cm + (b.cm - a.cm) * u, over: null };
  }
}

// ---------- between the flight of the whole rocket and the landing pad ----------
// Position and speed round the Earth's middle (not turning) to the pad's own axes (turning with the Earth), and back
export function toPad(r, v, n, S, lz) { const a = SPIN * S, c = cos(a), s = sin(a), f = (q) => [q[0] * c + q[1] * s, -q[0] * s + q[1] * c, q[2]], w = [v[0] + SPIN * r[1], v[1] - SPIN * r[0], v[2]], R_ = f(r), V = f(w), N = f(n), e = (q) => [q[1], q[2], q[0]], p = e(R_); return { p: [p[0] - lz.e, p[1] - lz.n, p[2] - RE - lz.h], v: e(V), n: e(N) }; }
export function toSpace(x, v, S, lz) { const a = SPIN * S, c = cos(a), s = sin(a), P = [x[2] + RE + lz.h, x[0] + lz.e, x[1] + lz.n], V = [v[2], v[0], v[1]], b = (q) => [q[0] * c - q[1] * s, q[0] * s + q[1] * c, q[2]], r = b(P), u = b(V); return { r, v: [u[0] - SPIN * r[1], u[1] + SPIN * r[0], u[2]] }; }

// Practice: start the landing from an easy place, without a whole launch
export const DROPS = {
  low: { name: 'Drop from 3 km', p: [90, -60, 3000], v: [3, 2, -190], n: [0, 0, 1], fuel: 9000 },
high: { name: 'Drop from 36 km', p: [3200, -500, 36000], v: [-92, 14, -820], n: [0, 0, 1], fuel: 12000 },
};
export { HOME_KIT as KIT };
