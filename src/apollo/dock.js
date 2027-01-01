// Turning round, flying up to Eagle, and two ships becoming one. Everything is measured against the third stage.
import { D, MU, dot, len, cross, add, sub, mul, unit, clamp } from './heavens.js';
import { MASS, qmul, turnV, conj, facing } from './saturn.js';
export const JET = 445, PROBE = 0.92, TIP = 102.05, PORT = 91.72;    // one thruster: 100 pounds of push. metres along the model
// What the probe could take (NASA report on the Apollo docking system): speed 0.03 to 0.30 m/s, 0.3 m to the side, 0.15 m/s sideways, 10 degrees
export const LIMIT = { slow: 0.03, fast: 0.30, off: 0.30, slip: 0.15, angle: 10, roll: 10, turn: 1.0 };
const REST = { s3: 11272 + 751 + 2100, iu: 1939, sla: 720 };             // the empty stage, the computer ring, and the lower part of the adapter
const slerp = (a, b, k) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1, q = a.map((x, i) => x + (b[i] * s - x) * k), n = Math.hypot(...q); return q.map((x) => x / n); };
const angles = (q) => { const g = q[0] < 0 ? q.map((x) => -x) : q, s = Math.hypot(g[1], g[2], g[3]), a = s > 1e-9 ? 2 * Math.atan2(s, g[0]) / s : 2; return [g[1] * a, g[2] * a, g[3] * a]; };
export class Dock {
  constructor(f) { // the moment Columbia lets go of the Saturn
    this.f = f; this.q = f.q.slice(); this.lm = true; this.m = REST.s3 + REST.iu + REST.sla + MASS.lm; this.cg = this.#cg(); const n = turnV(this.q, [1, 0, 0]); this.zed = f.cg; this.d = mul(n, this.cg - f.cg); this.v = mul(n, -0.12); // from Columbia's middle to the middle of the stage
    // how Columbia must point to fit: nose against nose, rolled by 60 degrees so that Eagle's target stands in your window
    const x = mul(n, -1), z = turnV(this.q, [0, 0, 1]), y = turnV(this.q, [0, 1, 0]), h = add(mul(z, Math.cos(60 * D)), y, Math.sin(60 * D)); this.fit = facing(x, h); this.hold = f.q.slice(); this.tries = 0; this.probe = 0; this.used = 0; this.T0 = f.T; this.t = 0;
  }
  #cg() { const L = [[REST.s3, 77], [REST.iu, 85.2], [REST.sla, 86.8]]; if (this.lm) L.push([MASS.lm, 88.9]); return L.reduce((a, [m, z]) => a + m * z, 0) / this.m; }
  // Where the tip of the probe is, seen from Eagle's docking hole: x away from Eagle, y and z to the side
  look() {
    const f = this.f, n = turnV(f.q, [1, 0, 0]), arm = mul(n, TIP + PROBE * this.probe - f.cg), X = turnV(this.q, [1, 0, 0]), port = add(this.d, X, PORT - this.cg), r = sub(arm, port), wv = turnV(f.q, f.w), vt = sub(cross(wv, arm), this.v), F = [X, turnV(this.fit, [0, 1, 0]), turnV(this.fit, [0, 0, 1])], e = angles(qmul(conj(f.q), this.fit)); // turning still needed: roll, pitch, yaw
    const x = dot(r, F[0]), y = dot(r, F[1]), z = dot(r, F[2]); return { x, y, z, side: Math.hypot(y, z), close: -dot(vt, F[0]), vy: dot(vt, F[1]), vz: dot(vt, F[2]), slip: Math.hypot(dot(vt, F[1]), dot(vt, F[2])), roll: e[0] / D, tilt: Math.hypot(e[1], e[2]) / D, pitch: e[1] / D, yaw: e[2] / D, w: len(f.w) / D, far: len(sub(mul(n, 0), port)) };
  }
  step(dt, acc) {
    const f = this.f; this.t += dt; if (f.leg === 'pair') { this.v = add(this.v, acc, -dt); this.d = add(this.d, this.v, dt); return; }
    // both fall round the Earth; the one that is lower falls a little faster
    const R = len(f.r), u = mul(f.r, 1 / R), g = mul(add(this.d, u, -3 * dot(this.d, u)), -MU / R ** 3); this.v = add(add(this.v, g, dt), acc, -dt); this.d = add(this.d, this.v, dt); if (f.leg === 'free') this.#touch(this.look()); else this.#join(dt);
  }
  #touch(s) {
    const f = this.f, L = LIMIT; if (s.x > 0 || s.close <= 0 || s.x < -9 || s.side > 3.2) return; const near = this.last && f.T - this.last < 1.5;
    const why = this.probe < 0.99 ? 'The probe is not out' : s.side > 0.42 ? 'You hit Eagle beside the hole' : s.x < -0.3 ? 'You hit Eagle' : s.close > L.fast ? `Too fast: ${s.close.toFixed(2)} m/s` : s.close < L.slow ? 'Too slow: the latches need a small bump' : s.side > L.off ? 'Too far to the side' : s.slip > L.slip ? 'Sliding sideways' : s.tilt > L.angle ? `Not straight: ${s.tilt.toFixed(0)} degrees` : Math.abs(s.roll) > L.roll ? `Rolled by ${Math.abs(s.roll).toFixed(0)} degrees` : s.w > L.turn ? 'Turning too fast' : f.broken ? 'The probe is bent' : f.badProbe && (f.push[0] <= 0 || !this.tries) ? 'The latches did not catch' : null; if (!near) this.tries++;
    if (why) return this.#bounce(why, s.close > 1, near);
    // caught: from now on both have the same speed. The heavy one changes less
    const a = f.M, b = this.m; f.v = add(f.v, this.v, b / (a + b)); this.v = [0, 0, 0]; this.hit = s; f.leg = 'soft'; this.soft = f.T; f.note(`Caught! ${s.close.toFixed(2)} m/s, ${(s.side * 100).toFixed(0)} cm off the middle`, 'good');
  }
  #bounce(why, hard, quiet) { const f = this.f, X = turnV(this.q, [1, 0, 0]), c = dot(this.v, X), a = f.M, b = this.m, J = 1.35 * c * a * b / (a + b); if (c > 0) { this.v = add(this.v, X, -J / a - J / b); f.v = add(f.v, X, J / a); } if (quiet) return; this.last = f.T; this.why = why; f.note(`${why}. You drift back`, 'bad'); if (hard && !f.broken) { f.broken = true; f.note('The probe is bent. No docking any more', 'bad'); } }
  #join(dt) { // soft, then pulled together by the probe
    const f = this.f, k = 1 - Math.exp(-dt * 1.1); f.q = slerp(f.q, this.fit, k); f.w = [0, 0, 0]; const s = this.look(), F = [turnV(this.q, [1, 0, 0]), turnV(this.fit, [0, 1, 0]), turnV(this.fit, [0, 0, 1])]; this.d = add(add(this.d, F[1], s.y * k), F[2], s.z * k); this.d = add(this.d, F[0], s.x * Math.min(1, dt * 3)); this.v = [0, 0, 0];
    if (f.leg === 'pull') { this.probe = Math.max(0, this.probe - dt / 7); if (this.probe <= 0) { f.leg = 'hard'; f.docked = f.T; f.note('Twelve latches closed. Two ships are one', 'good'); } }
  }
  retract() { const f = this.f; if (f.leg === 'soft') { f.leg = 'pull'; f.note('The probe pulls Eagle in', 'stage'); } }
  // Eagle comes out of the stage: springs push the two apart
  free() { const f = this.f; if (f.leg !== 'hard') return; const M = f.M + MASS.lm, m = this.m - MASS.lm, X = turnV(this.q, [1, 0, 0]), v = 0.26; this.lm = false; const was = this.cg; this.m = m; this.cg = this.#cg(); f.on.lm = true; f.leg = 'pair'; const cg = f.cg; f.props(); this.d = add(add(this.d, X, this.cg - was), turnV(f.q, [1, 0, 0]), -(f.cg - cg)); this.v = mul(X, -v); f.v = add(f.v, X, v * m / (M + m)); f.note('Eagle is free', 'good'); f.hold = f.q.slice(); }
  // Mike's hands: he does it as the real one did
  auto(f, dt) {
    const s = this.look(), P = [0, 0, 0]; this.hold = this.fit.slice(); if (Math.abs(s.roll) > 4 || s.tilt > 4) { if (s.far > 14 && s.far < 40 && s.close < -0.05 && s.tilt > 150) f.push = [-1, 0, 0]; else if (s.far < 14 && s.close > -0.25) { f.push = [turnV(conj(f.q), turnV(this.q, [1, 0, 0]))[0] > 0 ? 1 : -1, 0, 0]; } else f.push = P; return; }
    const want = s.side > 0.16 && s.x < 3 ? -0.08 : s.side > 0.5 && s.x < 9 ? 0 : clamp(0.055 * s.x + 0.06, 0.14, 0.42), side = (o) => clamp(-o * 0.10, -0.22, 0.22), db = 0.012; const ex = want - s.close, ey = side(s.y) - s.vy, ez = side(s.z) - s.vz; void dt; f.push = [Math.abs(ex) > db * 1.6 ? Math.sign(ex) : 0, Math.abs(ey) > db ? Math.sign(ey) : 0, Math.abs(ez) > db ? Math.sign(ez) : 0]; if (f.badProbe && this.tries && s.x < 0.4 && s.x > -0.3 && s.side < 0.25) f.push = [s.close < 0.24 ? 1 : 0.01, 0, 0]; if (this.probe < 0.5) f.push = P;
  }
}
