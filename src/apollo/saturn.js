// The Saturn V of Apollo 11 (AS-506). Weights, fuel flow, thrust and times come from NASA's "Apollo by the Numbers" (SP-4029)
// and the Saturn V Flight Evaluation Report AS-506 (MPR-SAT-FE-69-9). Values marked ~ are my own estimates.
import { MU, RE, R_MOON, PAD, G0, SPIN, D, air, dot, len, cross, add, sub, mul, unit, clamp, place, free, where, height, wind, pull, stride, leap, orbit, moon, fixed } from './heavens.js';
import { Guide, forecast } from './guide.js';
import { trouble } from './trouble.js';
import { Dock, JET } from './dock.js';
import { SPSM, moonOrbit, REACH } from './lunar.js';
const LB = 0.45359237;
export const FT = 0.3048, NMI = 1852, LBF = 4.4482216;
// What stands on the pad, in kilograms, and where each thing sits (metres above the engines)
export const MASS = {
  s1: { dry: 287531 * LB, lox: 3305786 * LB, fuel: 1424889 * LB, other: 5442 * LB }, ring: 11477 * LB,
  s2: { dry: 79714 * LB, lox: 819050 * LB, fuel: 158116 * LB, other: 1260 * LB }, ring2: 8076 * LB,
  s3: { dry: 24852 * LB, lox: 192497 * LB, fuel: 43608 * LB, other: 1656 * LB }, iu: 4275 * LB, sla: 3951 * LB, lm: 33278 * LB, csm: 63507 * LB, les: 8910 * LB, cm: 12250 * LB,
};
export const ZED = { s1: [0, 42.1], ring: [42.1, 47.6], s2: [42.1, 66.9], s3: [66.9, 84.8], iu: [84.8, 85.7], sla: [85.7, 94.2], csm: [94.2, 101.9], cm: [98.6, 101.9], les: [101.9, 110.6] };
const TANK = { s1lox: [23.5, 41.5, 1], s1fuel: [7, 19, 1], s2lox: [47.5, 54, 1], s2fuel: [54, 65.5, 1], s3lox: [72.2, 75.8, 1], s3fuel: [75.2, 83.6, 1] };
export const AREA = Math.PI * 5.029 ** 2, WIDE = 10.058;                     // 33 feet across
export const F1 = { head: 0.0212, flow: 2602, vac: 7.821e6, exit: 10.43, tilt: 5.15 * D, mix: 2.312 };  // one engine: 6.72 meganewtons at sea level, with 35 seconds of fuel gone
export const J2E = { s2: [1028303, 247.8, 5.55], s2low: [768000, 183.2, 4.34], s3: [901223, 214.38, 4.932], s3b: [894364, 212.0, 4.929] };  // newtons, kilograms a second, oxygen to hydrogen
export const SPS = { th: 20500 * LBF, isp: 314 }, TOWER = { th: 155000 * LBF, burn: 3.2 };
// Air resistance forwards (~), Mach number and coefficient
const CD = [[0, 0.34], [0.5, 0.30], [0.8, 0.33], [0.95, 0.42], [1.1, 0.53], [1.35, 0.55], [1.7, 0.48], [2.2, 0.39], [3, 0.30], [4, 0.25], [5, 0.22], [7, 0.20], [30, 0.20]];
const table = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x < T[i][0]) { const [a, b] = T[i - 1], [c, d] = T[i]; return b + (d - b) * (x - a) / (c - a); } return T.at(-1)[1]; };
export const drag = (M) => table(CD, M);
// How far the first stage leans over, second by second, in degrees from straight up. Nobody steers by feel here: it is a fixed table, as in 1969.
export const LEAN = [[0, 0], [13.2, 0], [20, 1.5], [30, 10], [40, 14.4], [55, 21.2], [70, 28.1], [83, 36.3], [100, 49.7], [120, 59.2], [135, 63.8], [160, 69.2]];
export const AZIMUTH = 72.058, ROLL = 90;
export const PLAN = { ceco: 135.2, ceco2: 460.62, low: 498, ring: 192.3, tower: 197.9, alt: 191100, v: 7793.1, inc: 32.521 };
export const CONFIG = () => ({ start: 0, azimuth: AZIMUTH, fuel1: 1, f1: 1, j2: 1, cargo: 0, lean: 1, drag: 1, spin: 1, engines: 5, wind: 1, seed: 1, fail: null });

// Quaternions [w,x,y,z]: how the rocket is turned. Body axes: x to the nose, z to the heads of the crew, y to their left... y = z × x
const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
export const turnV = (q, v) => { const [w, x, y, z] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
export const conj = (q) => [q[0], -q[1], -q[2], -q[3]];
export function facing(nose, head) { const x = unit(nose), y = unit(cross(head, x)), z = cross(x, y), m = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], T = m[0] + m[4] + m[8]; let q; if (T > 0) { const s = Math.sqrt(T + 1) * 2; q = [s / 4, (m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s]; } else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [(m[7] - m[5]) / s, s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s]; } else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[2] - m[6]) / s, (m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s]; } else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4]; } return q; }

export class Flight {
  constructor(cfg = {}) {
    const C = this.cfg = { ...CONFIG(), ...cfg }, M = MASS; this.t0 = C.start; this.T = C.at ?? -20; // T: seconds since lift-off time
    this.m = { s1lox: M.s1.lox * C.fuel1, s1fuel: M.s1.fuel * C.fuel1, s2lox: M.s2.lox, s2fuel: M.s2.fuel, s3lox: M.s3.lox, s3fuel: M.s3.fuel, sps: 18410 };
    this.on = { s1: true, ring: true, s2: true, s3: true, sla: true, lm: true, les: true, csm: true }; this.f1 = [0, 0, 0, 0, 0]; this.j2 = [0, 0, 0, 0, 0]; this.j3 = 0; this.sps = 0; this.les = 0; this.stage = 1; this.phase = 'pad'; this.held = true; this.log = []; this.max = { q: 0, qT: 0, g: 0 }; this.loss = { grav: 0, drag: 0, steer: 0, dv: 0 }; this.out = new Set(); this.parts = []; this.manual = false; this.stick = [0, 0, 0]; this.burns = 0; this.hit = null; this.heat = 0; this.leg = null; this.push = [0, 0, 0]; this.dock = null; this.next = null; this.rcs = 0; this.quad = 1;
    const s = place(PAD.lat, PAD.lon, 45), g = place(PAD.lat, PAD.lon, 1045), n = unit(sub(g, s)); this.site = s; this.up0 = n; this.r = free(s, this.t); this.v = mul(wind(this.r), C.spin); this.frame(); this.q = facing(this.U, this.E); this.w = [0, 0, 0]; this.gee = 1; this.acc = [0, 0, 0]; this.props(); this.guide = new Guide(this);
  }
  get t() { return this.t0 + this.T; }
  // Directions at the pad at lift-off, fixed among the stars: up, north, east, and the way the rocket will fly
  frame() { const t = this.t0; this.U = free(this.up0, t); this.E = unit(cross([0, 0, 1], this.U)); this.N = cross(this.U, this.E); const a = this.cfg.azimuth * D; this.X = add(mul(this.N, Math.cos(a)), this.E, Math.sin(a)); this.Y = cross(this.U, this.X); /* to the left of the flight path */ }
  get mass() { return this.M; }
  // Weight, balance point and how hard it is to turn, from every part that is still on board
  props() {
    const o = this.on, m = this.m, M = MASS, L = []; const put = (k, z) => k > 0 && L.push([k, (z[0] + z[1]) / 2, z[1] - z[0]]), tank = (k, full) => { const [a, b] = TANK[k], h = (b - a) * Math.min(1, m[k] / full); m[k] > 0 && L.push([m[k], a + h / 2, h]); };
    if (o.s1) { put(M.s1.dry + M.s1.other, [0, 36]); tank('s1lox', M.s1.lox); tank('s1fuel', M.s1.fuel); } if (o.ring) put(M.ring, ZED.ring); if (o.s2) { put(M.s2.dry + M.s2.other, [46, 64]); put(M.ring2, [66.9, 72.7]); tank('s2lox', M.s2.lox); tank('s2fuel', M.s2.fuel); }
    if (o.s3) { put(M.s3.dry + M.s3.other, [71, 84]); put(M.iu, ZED.iu); tank('s3lox', M.s3.lox); tank('s3fuel', M.s3.fuel); } if (o.sla) put(M.sla, ZED.sla); if (o.lm) put(M.lm + this.cfg.cargo, this.leg === 'pair' ? [102.4, 108.9] : [87, 93]); if (o.csm) put(o.csm === 'cm' ? M.cm : M.csm - 18410 + m.sps, o.csm === 'cm' ? ZED.cm : ZED.csm); if (o.les) put(M.les, ZED.les);
    let W = 0, Z = 0; for (const [k, z] of L) { W += k; Z += k * z; } Z /= W || 1; let I = 0; for (const [k, z, h] of L) I += k * ((z - Z) ** 2 + h * h / 12 + 5); this.M = W; this.cg = Z; this.I = I; this.Ix = Math.max(8000, (o.s1 ? 12 : 9) * W * (o.s2 ? 1 : 0.55)); this.base = o.s1 ? 0 : o.s2 ? 44 : o.s3 ? 69 : o.csm === 'cm' ? 98.6 : 94.2; this.long = 110.6 - this.base;
  }
  note(s, k) { this.log.push({ T: this.T, s, k }); }
  // ---------- one small step ----------
  step(dt) {
    const T = this.T, on = this.on; if (this.phase === 'end') return; if (this.cfg.fail) trouble(this, dt); if (this.phase === 'end') return; if (this.capsule) this.fall(); this.guide.tick(dt); this.engines(dt); const R = len(this.r), h = height(this.r), nose = turnV(this.q, [1, 0, 0]);
    const A = h < 1e6 ? air(h) : { rho: 0, p: 0, c: 300 }, W = this.blow(h), va = sub(sub(this.v, wind(this.r)), W), V = len(va), qd = 0.5 * A.rho * V * V, b = turnV(conj(this.q), va), side = Math.hypot(b[1], b[2]), alpha = V > 1 ? Math.atan2(side, b[0]) : 0, mach = V / A.c; this.h = h; this.V = V; this.qd = qd; this.alpha = alpha; this.mach = mach; this.p = A.p;
    // thrust
    let th = 0, tb = 0, arm = this.base + 1; const F = [0, 0, 0]; if (this.stage === 1) for (let i = 0; i < 5; i++) { const f = this.f1[i] * (F1.vac * this.boost - A.p * F1.exit) * this.cfg.f1; if (f > 0) { th += f; if (i) tb += f; } } else if (this.stage === 2) { for (let i = 0; i < 5; i++) { const f = this.j2[i] * (this.low ? J2E.s2low : J2E.s2)[0] * this.cfg.j2; th += f; if (i) tb += f; } } else if (this.stage === 3) { th = tb = this.j3 * (this.burns > 1 ? J2E.s3b : J2E.s3)[0] * this.cfg.j2; } if (this.sps) { th = tb = this.stage === 5 ? SPSM.th * this.sps : SPS.th; arm = 95; } if (this.les) { th = TOWER.th; tb = 0; }
    this.th = th; this.steer(dt, tb, Math.max(2, this.cg - arm)); const [py, pz] = this.gimbal; F[0] = th * Math.cos(Math.hypot(py, pz)); F[1] = tb * Math.sin(py); F[2] = tb * Math.sin(pz); if (this.les) { F[0] = th * 0.97; } if (this.stage === 5 && (this.push[0] || this.push[1] || this.push[2])) { const p = this.push, k = this.quad; F[0] += p[0] * 4 * JET * (k ? 1 : 0.75); F[1] += p[1] * 2 * JET * (k ? 1 : 0.5); F[2] += p[2] * 2 * JET; this.rcs += (Math.abs(p[0]) * 4 + Math.abs(p[1]) * 2 + Math.abs(p[2]) * 2) * JET / (280 * G0) * dt; }
    // air: along the body, and sideways when it does not fly straight into the wind
    let D0 = 0; if (qd > 0.001) { if (this.capsule) { const cd = this.chute(dt, h, V, A); D0 = qd * cd; const u = mul(turnV(conj(this.q), va), -D0 / (V || 1)); F[0] += u[0]; F[1] += u[1]; F[2] += u[2]; } else { const S = on.s2 ? AREA : 34.2, cd = drag(mach) * this.cfg.drag * (on.s1 ? 1 : 1.2), n = S * qd * 4.6 * Math.sin(alpha) * Math.max(0.2, Math.cos(alpha)); D0 = qd * S * cd * Math.max(-1, Math.cos(alpha)) ; F[0] -= D0; if (side > 0.01) { F[1] -= n * b[1] / side; F[2] -= n * b[2] / side; const lever = this.base + this.long * 0.43 - this.cg, k = n * lever / side; this.air = [0, k * b[2], -k * b[1]]; } else this.air = [0, 0, 0]; } } else this.air = [0, 0, 0]; this.D = D0;
    const aB = mul(F, 1 / this.M), a = turnV(this.q, aB); this.g = len(aB) / G0; const g = pull(this.r, this.t);
    if (this.held) { this.r = free(this.site, this.t + dt); this.v = mul(wind(this.r), this.cfg.spin); this.gee = 1; if (th * 1 > this.M * 9.79 && T > 0.29 && !this.stuck) { this.held = false; this.v = mul(wind(this.r), this.cfg.spin); this.phase = 's1'; this.note('LIFT-OFF', 'lift'); } else if (T > 1.5 && this.phase === 'pad' && !this.over) { this.over = 'TOO HEAVY'; this.note('The push is less than the weight. Engines off', 'bad'); this.cut1 = true; this.phase = 'end'; } }
    else { if (this.dock) this.dock.step(dt, a); const acc = add(a, g); for (let i = 0; i < 3; i++) { this.r[i] += this.v[i] * dt + acc[i] * dt * dt / 2; this.v[i] += acc[i] * dt; } this.gee = this.g; const vi = len(this.v) || 1, up = mul(this.r, 1 / R); if (th > 0) { this.loss.dv += th / this.M * dt; this.loss.grav += Math.max(0, -dot(g, this.v) / vi) * dt; this.loss.drag += D0 / this.M * dt; this.loss.steer += th / this.M * (1 - dot(nose, this.v) / vi) * dt; } void up; }
    if (qd > this.max.q) { this.max.q = qd; this.max.qT = T; } if (this.g > this.max.g) this.max.g = this.g; if (((qd * alpha > 35000 * 0.23 && this.stage === 1) || (this.stage > 1 && qd > 6000 && this.T > 260)) && !this.capsule && !this.broke) { this.broke = true; this.note('The rocket broke up: too much air from the side', 'bad'); this.crash('BROKE UP'); }
    this.T += dt; if (this.stage === 5 && R > 3e8) { const m = moon(this.t); if (Math.hypot(this.r[0] - m[0], this.r[1] - m[1], this.r[2] - m[2]) < R_MOON + 500) this.crash('HIT THE MOON'); } if (!this.held && h < 44 && this.T > 3 && dot(this.v, this.r) < dot(wind(this.r), this.r) + 0 && !this.capsule) this.crash('HIT THE GROUND'); if (this.capsule && h < 2) this.splash(V);
  }
  crash(s) { if (this.phase === 'end') return; this.over = s; this.lost = true; this.phase = 'end'; this.note(s, 'bad'); }
  splash(V) { const w = where(this.r, this.t), dry = Math.abs(w.lat - PAD.lat) < 0.3 && (w.lon - PAD.lon) * 97700 < 850; this.phase = 'end'; this.sunk = V > 16; this.over = this.sunk ? 'HIT TOO HARD' : dry ? 'DOWN ON LAND' : 'SPLASHDOWN'; this.lost = this.sunk; this.note(`${this.over}: ${V.toFixed(1)} m/s`, this.sunk ? 'bad' : 'good'); }
  // Launch day wind: 3.3 m/s at the pad, 9.6 m/s at 11 km, from the west (~ in between)
  blow(h) { if (h > 60e3) return [0, 0, 0]; const s = this.cfg.wind * table([[0, 3.3], [2e3, 5], [8e3, 8], [11.4e3, 9.6], [16e3, 5], [25e3, 6], [60e3, 0]], h), t = this.t, E = unit(cross([0, 0, 1], this.r)); void t; return mul(E, s); }
  // ---------- engines and fuel ----------
  engines(dt) {
    const T = this.T, m = this.m, C = this.cfg; const near = (o, i, goal, rate) => { o[i] = goal > o[i] ? Math.min(goal, o[i] + rate * dt) : Math.max(goal, o[i] - 1.87 * dt); }; // the last push while an engine dies away: 239 thousand newton-seconds for a J-2
    this.boost = 1 + F1.head * clamp((this.g || 1.2) - 1.25, 0, 1.25); // fuel presses harder into the engines when the rocket is faster
    if (this.stage === 1 && this.on.s1) { const start = [-6.4 + 0, -6.1, -6.1, -5.8, -5.8]; let q = 0; for (let i = 0; i < 5; i++) { const run = T > start[i] + 2.1 && !this.cut1 && !(i === 0 && this.cutC) && !this.out.has(i) && i < C.engines && m.s1lox > 0 && m.s1fuel > 0; near(this.f1, i, run ? 1 : 0, 0.6); q += this.f1[i] * F1.flow * (C.f1 > 1 ? 1 : 1) * C.f1 * this.boost * dt; } const lox = q * F1.mix / (1 + F1.mix); m.s1lox = Math.max(0, m.s1lox - lox); m.s1fuel = Math.max(0, m.s1fuel - (q - lox)); this.used = q; }
    if (this.stage === 2) { let q = 0; const P = this.low ? J2E.s2low : J2E.s2; for (let i = 0; i < 5; i++) { const run = this.fire2 && !(i === 0 && this.cutC2) && !this.out.has(i + 10) && m.s2lox > 0 && m.s2fuel > 0; near(this.j2, i, run ? 1 : 0, 0.42); q += this.j2[i] * P[1] * C.j2 * dt; } const lox = q * P[2] / (1 + P[2]); m.s2lox = Math.max(0, m.s2lox - lox); m.s2fuel = Math.max(0, m.s2fuel - (q - lox)); }
    if (this.stage === 3) { const o = [this.j3], P = this.burns > 1 ? J2E.s3b : J2E.s3, run = this.fire3 && !this.out.has(20) && m.s3lox > 0 && m.s3fuel > 0; near(o, 0, run ? 1 : 0, 0.42); this.j3 = o[0]; const q = this.j3 * P[1] * C.j2 * dt, lox = q * P[2] / (1 + P[2]); m.s3lox = Math.max(0, m.s3lox - lox); m.s3fuel = Math.max(0, m.s3fuel - (q - lox)); }
    if (this.sps) { const P = this.stage === 5 ? SPSM : SPS; m.sps = Math.max(0, m.sps - this.sps * P.th / (P.isp * G0) * dt); if (!m.sps) this.sps = 0; } if (this.les) { this.les -= dt; if (this.les <= 0) this.les = 0; }
    if (this.used || this.stage > 1) this.props(); this.used = 0;
  }
  // ---------- turning ----------
  // The control law of 1969: tilt the engines by a0 times the error plus a1 times the turning speed
  steer(dt, tb, lever) {
    const q = this.q, w = this.w, W = this.wantW || [0, 0, 0], I = this.I; let e = [0, 0, 0]; if (this.want) { let d = qmul(conj(q), this.want); if (d[0] < 0) d = d.map((x) => -x); const s = Math.hypot(d[1], d[2], d[3]), a = s > 1e-9 ? 2 * Math.atan2(s, d[0]) / s : 2; e = [d[1] * a, d[2] * a, d[3] * a]; } this.err = e;
    const soft = this.capsule ? 1.2 : this.on.s1 ? 0.75 : this.stage === 2 ? 0.55 : 0.6, k0 = soft * soft, k1 = 1.5 * soft, lim = this.on.s1 ? 0.10 : this.capsule ? 0.6 : 0.06, ask = (i) => (this.want ? k0 * clamp(e[i], -lim, lim) : 0) + k1 * (W[i] - w[i]), A = this.air || [0, 0, 0]; let ty, tz;
    if (tb > 1000) { // the engines push at the tail, `lever` metres behind the balance point
      const L = this.on.s1 ? F1.tilt : 7 * D, g = this.gimbal || [0, 0], rate = 10 * D * dt, K = tb * lever, go = (now, to) => clamp(clamp(to, -L, L), now - rate, now + rate); this.a0 = k0 * I / K; this.a1 = k1 * I / K; this.gimbal = [go(g[0], -ask(2) * I / K), go(g[1], ask(1) * I / K)]; ty = K * Math.sin(this.gimbal[1]); tz = -K * Math.sin(this.gimbal[0]);
    } else { const k = this.on.s3 ? 0.004 : this.capsule ? 0.5 : this.stage === 5 ? (this.on.lm ? 0.006 : 0.018) : 0.03; this.gimbal = [0, 0]; ty = clamp(ask(1), -k, k) * I; tz = clamp(ask(2), -k, k) * I; }
    if (this.held) { this.w = [0, 0, 0]; const s = this.site; this.q = facing(unit(sub(free(place(PAD.lat, PAD.lon, 1045), this.t), free(s, this.t))), unit(cross([0, 0, 1], this.r))); return; }
    if (this.stage === 5 && this.leg !== 'free' && this.dock && ['soft', 'pull', 'hard'].includes(this.leg)) return; w[0] += clamp(ask(0), -0.05, 0.05) * dt; w[1] += (ty + A[1]) / I * dt; w[2] += (tz + A[2]) / I * dt;
    const a = Math.hypot(...w), s = a > 1e-12 ? Math.sin(a * dt / 2) / a : dt / 2; this.q = qmul(q, [Math.cos(a * dt / 2), w[0] * s, w[1] * s, w[2] * s]); const n = Math.hypot(...this.q); for (let i = 0; i < 4; i++) this.q[i] /= n;
  }
  // ---------- parts that leave ----------
  drop(k) { const part = { k, T: this.T, r: this.r.slice(), v: this.v.slice(), q: this.q.slice(), base: this.base }; this.parts.push(part); this.on[k] = false; this.props(); return part; }
  // Capsule falling: small chutes at 7.3 km, three big ones at 3.3 km
  chute(dt, h, V, A) { if (!this.drogue && h < 7300 && !this.on.les && (this.aborted !== 1 || this.T > this.abortT + 16) && dot(this.v, this.r) < dot(wind(this.r), this.r)) { this.drogue = 0.01; this.drogueT = this.T; this.note('Small parachutes open', 'good'); } if (this.drogue && !this.main && h < 3260 && this.T > this.drogueT + 12 && !this.noMain) { this.main = 0.01; this.note('Three big parachutes open', 'good'); } if (this.drogue) this.drogue = Math.min(1, this.drogue + dt / 3); if (this.main) this.main = Math.min(1, this.main + dt / 8); const base = 12.0 * (this.on.les ? 0.5 : 1.25); void V; void A; return base + (this.drogue && !this.main ? 24 * this.drogue : 0) + (this.main ? 1100 * this.main ** 2 : 0); }
  // ---------- getting away ----------
  // Which way out is there now? 1: the escape tower pulls the capsule off. 2: leave the rocket and fall into the sea. 4: reach orbit with Columbia's own engine.
  way() { if (this.capsule || !this.on.csm || ['coast', 'orbit', 'tli', 'end', 'sps'].includes(this.phase)) return 0; if (this.on.les) return 1; if (this.stage < 2) return 2; const g = this.guide.local(), s = { ...g.s, m: MASS.csm }; if (g.s.h < 5800) return 2; const L = this.guide.law || [0.3, 0, 0, 0]; for (const A of [L[0], 0.2, 0.5, 0.9]) { const e = forecast(s, [{ th: SPS.th, flow: SPS.th / SPS.isp / G0 }], [A, -A / 300, 0, 0], PLAN.v); if (e.ok && e.m > MASS.csm - 17500 && e.r > RE + 120e3) return 4; } return 2; }
  abort(why) {
    const w = this.way(); if (!w) return 0; const rest = { r: this.r.slice(), v: this.v.slice(), q: this.q.slice(), base: this.base, on: { ...this.on } }; this.parts.push({ k: 'stack', T: this.T, ...rest }); this.f1.fill(0); this.j2.fill(0); this.j3 = 0; this.fire2 = this.fire3 = false; this.lost_ = false; this.manual = false; this.note(why ? `ABORT: ${why}` : 'ABORT', 'bad'); this.held = false; this.aborted = w; this.abortT = this.T;
    Object.assign(this.on, { s1: false, ring: false, s2: false, s3: false, sla: false, lm: false }); this.stage = 4; if (w === 4) { this.phase = 'sps'; this.on.csm = true; this.sps = 1; this.guide.law = null; this.guide.hold = false; this.guide.next = 0; this.props(); this.note('Columbia flies to orbit with her own engine', 'fire'); return 4; }
    this.on.csm = 'cm'; this.capsule = true; this.phase = 'abort'; if (w === 1) { this.les = TOWER.burn; this.note('Escape tower fires', 'fire'); } this.want = null; this.air = null; this.props(); return w;
  }
  fall() { // the capsule on its own: tower away, then blunt side first
    const s = this.T - this.abortT; if (this.on.les && s > 14 && !this.les) { this.on.les = false; this.parts.push({ k: 'les', T: this.T, r: this.r.slice(), v: this.v.slice(), q: this.q.slice(), base: 101.9 }); this.props(); this.note('Escape tower thrown off', 'stage'); }
    const va = sub(this.v, wind(this.r)), up = unit(this.r), V = len(va); if (this.les) { this.want = null; this.wantW = [0, 0, 0]; if (s < 0.9 && this.h < 20e3) { const e = unit(cross([0, 0, 1], up)), b = turnV(conj(this.q), e); this.wantW = [0, -b[2] * 0.22, b[1] * 0.22]; } return; } const back = this.main ? up : this.on.les && s < 11 ? mul(va, 1 / (V || 1)) : V > 5 ? mul(va, -1 / V) : up, H = Math.abs(dot(back, this.E)) > 0.95 ? this.U : this.E; this.want = facing(back, sub(H, mul(back, dot(H, back)))); this.wantW = [0, 0, 0];
  }
  // Real time goes by in small steps; very small ones when the engine is about to be cut
  advance(sec) { const end = this.T + sec, g = this.guide; let n = 0; while (this.T < end - 1e-9 && this.phase !== 'end' && n++ < 20000) { const near = (this.phase === 'tli' && g.toGo < 8) || (this.phase === 'burn' && this.next && this.next.dv - this.next.got < 4) || (g.hold && this.stage >= 3 && this.phase !== 'orbit'); this.step(Math.min(end - this.T, near ? 0.004 : this.stage === 1 || this.capsule ? 0.02 : 0.04)); } }
  // ---------- jumping ahead while nothing burns ----------
  jump(dt) { const q = glide(this, dt); this.r = q.r; this.v = q.v; this.T += dt; this.h = height(this.r); this.g = this.gee = 0; this.qd = 0; this.th = 0; if (this.dock) { this.dock.d = add(this.dock.d, this.dock.v, dt); if (this.leg === 'pair' && len(this.dock.d) > 3e4) this.dock = null; } }
  // Columbia lets go of the rocket
  part() { if (this.leg !== 'ride') return; this.dock = new Dock(this); this.drop('petals'); Object.assign(this.on, { s3: false, sla: false, lm: false }); this.stage = 5; this.leg = 'free'; this.guide.att = 'hold'; this.hold = this.q.slice(); this.props(); const z = this.cg - this.dock.zed; this.dock.d = add(this.dock.d, turnV(this.q, [1, 0, 0]), -z); this.note('Columbia is free', 'stage'); }
  near() { const o = moonOrbit(this.r, this.v, this.t); return o.R < REACH ? o : null; }   // the orbit round the Moon, once it matters
  get burning() { return this.held ? this.T > -7 : (this.th > 1000 || this.capsule || this.h < 130e3 || this.guide.busy || this.phase === 'burn' || ['free', 'soft', 'pull'].includes(this.leg)); }
  over_() { const w = SPIN; return Math.hypot(this.v[0] + w * this.r[1], this.v[1] - w * this.r[0], this.v[2]); } // speed against the turning Earth
  tell() { const o = orbit(this.r, this.v), w = where(this.r, this.t), up = unit(this.r), V = len(this.v), vr = dot(this.v, up); return { ...o, ...w, V, vr, path: Math.asin(clamp(vr / V, -1, 1)) / D }; }
}
const glide = (f, dt) => { let { r, v } = f, t = f.t; const end = t + dt; while (t < end - 1e-6) { const h = Math.min(stride(r, t), end - t), q = leap(r, v, t, h); r = q.r; v = q.v; t += h; } return { r, v }; };
export { qmul, table };
