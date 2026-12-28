// A real rocket: parts, fuel, thrust, air, gravity and steering. The flight is worked out from the
// design, the program and the start time alone, so every player's computer gets the same answer.
import { MU, RE, G0, SPIN, air, orbit, coast, toTop, site, below, fixed, dot, len, cross, add, mul, unit } from './orbit.js';
import { parse } from './program.js';
import { tidyKit, kitMass } from './booster.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), PI = Math.PI;

// Thrust in newtons and exhaust figures (isp, seconds) at sea level and in space, mass in kg. Close to real engines.
export const ENGINES = {
  K: { name: 'KEROSENE', sea: 845e3, vac: 981e3, isp: 311, mass: 470, max: 9, fuel: 'K', long: 2.6, about: 'STRONG. WORKS FROM THE GROUND UP.' },
  V: { name: 'KEROSENE, SPACE', sea: 250e3, vac: 981e3, isp: 348, mass: 550, max: 1, fuel: 'K', long: 3.6, about: 'BIG BELL FOR EMPTY SPACE. WEAK AT SEA LEVEL.' },
  H: { name: 'HYDROGEN, SPACE', sea: 40e3, vac: 110e3, isp: 451, mass: 300, max: 2, fuel: 'H', long: 2.6, about: 'SMALL PUSH, BUT GETS THE MOST FROM ITS FUEL.' },
};
export const FUELS = { K: { name: 'KEROSENE + OXYGEN', density: 1030, dry: 0.06, sizes: [25, 50, 100, 150, 200, 300] }, H: { name: 'HYDROGEN + OXYGEN', density: 360, dry: 0.115, sizes: [10, 20, 30, 40] } };
export const BOOSTER = { name: 'SOLID BOOSTER', fuel: 44e3, dry: 5e3, vac: 1280e3, sea: 1140e3, isp: 279, area: 2.0, long: 20 };
export const SATS = {
  NAV: { name: 'GPS SATELLITE', dry: 1100, fuel: 700, about: 'TELLS EVERYONE WHERE THEY ARE' },
  COM: { name: 'RADIO SATELLITE', dry: 1300, fuel: 900, about: 'CARRIES CALLS AND RADAR PICTURES' },
  CAM: { name: 'CAMERA SATELLITE', dry: 900, fuel: 400, about: 'LOOKS DOWN AT THE ISLANDS' },
};
export const THRUSTER = { vac: 1960, isp: 320 }, NOSE = 1100, BRAIN = 250, WIDE = 3.7, AREA = PI * WIDE * WIDE / 4;
export const EXAMPLE = { back: null, boosters: 0, stages: [{ e: 'K', n: 5, fuel: 200 }, { e: 'H', n: 1, fuel: 20 }], sat: 'CAM' };

// Whatever arrives over the network becomes a rocket that can exist
export function tidy(d) {
  const S = (Array.isArray(d?.stages) ? d.stages : EXAMPLE.stages).slice(0, 3).map((s) => { const e = ENGINES[s?.e] ? s.e : 'K', F = FUELS[ENGINES[e].fuel].sizes; return { e, n: clamp(Math.round(s?.n) || 1, 1, ENGINES[e].max), fuel: F.reduce((a, b) => (Math.abs(b - s?.fuel) < Math.abs(a - s?.fuel) ? b : a), F[0]) }; });
  return { boosters: [0, 2, 4].includes(d?.boosters) ? d.boosters : 0, stages: S.length ? S : structuredClone(EXAMPLE.stages), sat: SATS[d?.sat] ? d.sat : 'CAM', back: S.length > 1 || !S.length ? tidyKit(d?.back) : null }; // back: what the first stage carries to come home
}
const flow = (T, isp) => T / (G0 * isp);
// Masses and what each stage can do: the rocket equation, stage by stage
export function describe(design) {
  const d = tidy(design), sat = SATS[d.sat], st = d.stages.map((s, i) => { const E = ENGINES[s.e], F = FUELS[E.fuel], fuel = s.fuel * 1000; const kit = i ? 0 : kitMass(d.back).total; return { ...s, E, F, fuel, kit, dry: fuel * F.dry + E.mass * s.n + 350 + kit, vac: E.vac * s.n, sea: E.sea * s.n, ve: E.isp * G0, tank: fuel / F.density / AREA, long: fuel / F.density / AREA + E.long }; });
  let above = sat.dry + sat.fuel + BRAIN + NOSE; for (let i = st.length - 1; i >= 0; i--) { const s = st[i]; s.above = above; s.full = above + s.dry + s.fuel; s.empty = above + s.dry; above = s.full; }
  const B = d.boosters, b = { n: B, dry: BOOSTER.dry * B, fuel: BOOSTER.fuel * B, vac: BOOSTER.vac * B, sea: BOOSTER.sea * B }, total = above + b.dry + b.fuel, s0 = st[0]; let dv = 0;
  st.forEach((s, i) => { if (i || !B) s.dv = s.ve * Math.log(s.full / s.empty); else { const tb = b.fuel / flow(b.vac, BOOSTER.isp), used = Math.min(s.fuel, tb * flow(s.vac, s.E.isp)), ve = (b.vac + s.vac) / (flow(b.vac, BOOSTER.isp) + flow(s.vac, s.E.isp)); s.dv = ve * Math.log(total / (total - b.fuel - used)) + s.ve * Math.log((s.full - used) / s.empty); } s.twr = (i ? s.vac : s.sea + b.sea) / ((i ? s.full : total) * G0); s.time = s.fuel / flow(s.vac, s.E.isp); dv += s.dv; });
  return { d, stages: st, boost: b, sat, total, dv, satDv: THRUSTER.isp * G0 * Math.log((sat.dry + sat.fuel) / sat.dry), twr: s0.twr, tall: st.reduce((a, s) => a + s.long, 0) + 9 };
}

const drag = (M) => (M < 0.6 ? 0.30 : M < 1.05 ? 0.30 + (M - 0.6) * 0.62 : M < 1.4 ? 0.58 - (M - 1.05) * 0.10 : M < 5 ? 0.545 - (M - 1.4) * 0.085 : 0.24);
// Guidance for a burn that must end round: how much of the push goes upward, so that height R becomes `goal`
// and the climb becomes zero at the very moment the speed is right. Worked out again at every step.
function lift(R, vr, vt, F, ve, goal) { const dv = Math.max(0, Math.sqrt(MU / goal) - vt), T = Math.max(5, ve / F * (1 - Math.exp(-dv / ve))), up = 6 * (goal - R) / (T * T) - 4 * vr / T + MU / (R * R) - vt * vt / R; return clamp(up / F, -0.7, 0.9); }
// Can the rocket really get there? Fly it in the head first, and pick the lowest round orbit that works.
function reachable(R, vr, vt, thrust, m0, ve, want) {
  for (let goal = want; goal < want + 2000e3; goal += 20e3) { let r = R, a = vr, b = vt, m = m0; const dt = 2; for (let i = 0; i < 2500; i++) { const F = thrust / m, s = lift(r, a, b, F, ve, goal); if (b >= Math.sqrt(MU / r)) break; if (r < RE + 95e3 && a < 0) { a = -1e9; break; } const da = F * s - MU / (r * r) + b * b / r, db = F * Math.sqrt(1 - s * s) - a * b / r; r += a * dt + da * dt * dt / 2; a += da * dt; b += db * dt; m = Math.max(m0 * 0.12, m - thrust / ve * dt); } if (Math.abs(a) < 25 && Math.abs(r - goal) < 15e3) return goal; } return want;
}
const EDGE = 140e3, TURN = 3 * PI / 180; // above EDGE only gravity counts; the rocket turns 3 degrees a second

export class Flight {
  // jobs: [{ at, code }]. The first is the launch program, later ones are orders sent to the satellite.
  constructor({ design, jobs }) {
    this.design = tidy(design); this.jobs = jobs.map((j) => ({ at: j.at, code: j.code, steps: parse(j.code).steps })).sort((a, b) => a.at - b.at); this.info = describe(this.design); const I = this.info, p = site(this.jobs[0].at);
    this.t0 = this.t = this.jobs[0].at; this.r = p.r; this.v = p.v; this.up = unit(p.r); this.nose = this.up.slice(); this.segs = []; this.log = []; this.state = 'pad'; this.job = 0; this.pc = 0; this.mark = this.t; this.stage = 0; this.fuel = I.stages.map((s) => s.fuel); this.boost = I.boost.fuel; this.boosters = I.boost.n; this.cone = true; this.sat = null; this.satFuel = I.sat.fuel; this.throttle = 0; this.mode = { k: 'turn', v: 0 }; this.head = 90; this.burn = null; this.lost = { gravity: 0, air: 0, steer: 0, used: 0 }; this.done = null; this.maxq = 0; this.lead = 0;
  }
  get mass() { const I = this.info, s = I.sat.dry + this.satFuel; if (this.sat) return s; let m = s + BRAIN + (this.cone ? NOSE : 0) + this.boost + this.boosters * BOOSTER.dry; for (let i = this.stage; i < I.stages.length; i++) m += I.stages[i].dry + this.fuel[i]; return m; }
  get motor() { if (this.sat) return { vac: THRUSTER.vac, sea: THRUSTER.vac, isp: THRUSTER.isp }; const s = this.info.stages[this.stage]; return s ? { vac: s.vac, sea: s.sea, isp: s.E.isp } : null; }
  get left() { return this.sat ? this.satFuel : this.fuel[this.stage] || 0; }
  #use(m) { if (this.sat) this.satFuel = Math.max(0, this.satFuel - m); else this.fuel[this.stage] = Math.max(0, this.fuel[this.stage] - m); }
  note(what, kind = 'info') { this.log.push({ t: this.t, what, kind }); }

  // ---------- forces ----------
  #accel(r, v, m, n, T, Tb, out) {
    const R = len(r), h = R - RE, A = h < EDGE * 1.6 ? air(h) : null, M = this.motor, w = [v[0] + SPIN * r[1], v[1] - SPIN * r[0], v[2]]; let F = T ? T * (M.vac - (M.vac - M.sea) * (A ? A.p / 101325 : 0)) : 0; if (Tb) F += this.boosters * (BOOSTER.vac - (BOOSTER.vac - BOOSTER.sea) * (A ? A.p / 101325 : 0));
    let a = add(mul(r, -MU / (R * R * R)), n, F / m), D = 0, q = 0; if (A && A.rho > 0) { const W = len(w), S = this.sat ? 9 : AREA + this.boosters * BOOSTER.area; q = 0.5 * A.rho * W * W; D = q * S * (this.sat || h > 100e3 ? 2.2 : drag(W / A.c)); if (W > 1e-6) a = add(a, w, -D / m / W); }
    if (out) { out.q = q; out.D = D; out.F = F; out.w = w; out.rho = A?.rho || 0; } return a;
  }
  // Which way the nose should point now
  #aim() {
    const up = unit(this.r), M = this.mode, h = len(this.r) - RE; if (M.k === 'turn') { const north = unit(add([0, 0, 1], up, -up[2])), east = cross(north, up), a = M.v * PI / 180, H = this.head * PI / 180; return add(mul(up, Math.cos(a)), add(mul(north, Math.cos(H)), east, Math.sin(H)), Math.sin(a)); }
    const w = h < 70e3 ? [this.v[0] + SPIN * this.r[1], this.v[1] - SPIN * this.r[0], this.v[2]] : this.v; if (M.k === 'follow') return len(w) > 20 ? unit(w) : this.nose;
    if (M.k === 'point') { const f = unit(this.v); if (M.v === 'FORWARD') return f; if (M.v === 'BACK') return mul(f, -1); const side = unit(cross(f, up)), o = cross(side, f); return M.v === 'UP' ? o : mul(o, -1); }
    // Guided burn: arrive at height M.h with no climb left, just as the speed becomes right for a round orbit
    const R = len(this.r), vr = dot(this.v, up), fl = add(this.v, up, -vr), f = unit(fl), q = lift(R, vr, len(fl), this.throttle * this.motor.vac / this.mass, this.motor.isp * G0, RE + M.h); return add(mul(f, Math.sqrt(1 - q * q)), up, q);
  }
  #steer(dt) { if (len(this.r) - RE < 90 && this.state !== 'space') return; const g = this.#aim(), c = clamp(dot(g, this.nose), -1, 1), a = Math.acos(c), m = (this.state === 'space' && !this.throttle ? 1e9 : TURN) * dt; if (a <= m) { this.nose = g; return; } const o = unit(add(g, this.nose, -c)); this.nose = add(mul(this.nose, Math.cos(m)), o, Math.sin(m)); }

  // One step of the numbers (Runge-Kutta, fourth order). Pure: gives back the new position, speed and fuel.
  #try(dt) {
    const M = this.motor, md = this.throttle && M ? this.throttle * flow(M.vac, M.isp) : 0, mb = this.boost > 0 && this.lit ? flow(BOOSTER.vac * this.boosters, BOOSTER.isp) : 0, m0 = this.mass, n = this.nose, f = (r, v, t) => this.#accel(r, v, m0 - (md + mb) * t, n, this.throttle, mb > 0);
    const { r, v } = this, k1 = f(r, v, 0), v2 = add(v, k1, dt / 2), k2 = f(add(r, v, dt / 2), v2, dt / 2), v3 = add(v, k2, dt / 2), k3 = f(add(r, v2, dt / 2), v3, dt / 2), v4 = add(v, k3, dt), k4 = f(add(r, v3, dt), v4, dt);
    return { r: add(r, add(add(add(v, v2, 2), v3, 2), v4), dt / 6), v: add(v, add(add(add(k1, k2, 2), k3, 2), k4), dt / 6), md: md * dt, mb: mb * dt };
  }
  #sample() { const s = this.segs.at(-1), e = this.info.stages.length; s.S.push({ t: this.t, r: this.r.slice(), v: this.v.slice(), n: this.nose.slice(), m: this.mass, th: this.throttle, stage: this.stage, boosters: this.boosters, lit: this.lit && this.boost > 0, cone: this.cone, sat: !!this.sat, fuel: this.left / (this.sat ? this.info.sat.fuel : this.info.stages[Math.min(this.stage, e - 1)].fuel), dv: this.#dvLeft(), pc: this.pc, job: this.job, pad: this.state === 'pad' }); }
  #dvLeft() { const I = this.info, sat = I.sat.dry + this.satFuel, own = THRUSTER.isp * G0 * Math.log(sat / I.sat.dry); if (this.sat) return own; let m = sat + BRAIN + (this.cone ? NOSE : 0), dv = own; for (let i = I.stages.length - 1; i >= this.stage; i--) { const s = I.stages[i], e = m + s.dry; dv += s.ve * Math.log((e + this.fuel[i]) / e); m = e + this.fuel[i]; } return dv; }
  #seg(kind, extra) { const l = this.segs.at(-1); if (l) l.t1 = this.t; this.segs.push({ kind, t0: this.t, t1: Infinity, ...extra }); }
  #end(why, kind = 'bad') { this.done = why; this.throttle = 0; if (this.segs.at(-1)?.S) this.#sample(); this.note(why, kind); if (this.segs.length) this.segs.at(-1).t1 = this.t; }

  // ---------- the program ----------
  get step() { return this.jobs[this.job]?.steps[this.pc]; }
  // How far a condition is from being true: zero or more means it happened
  #test(w, s = this) {
    switch (w.k) {
      case 'time': return s.t - this.jobs[this.job].at - w.v; case 'wait': return s.t - this.mark - w.v; case 'height': return len(s.r) - RE - w.v; case 'speed': return len(s.v) - w.v; case 'top': { const o = orbit(s.r, s.v); return (o.e >= 1 ? 1e12 : o.top) - w.v; } case 'bottom': return orbit(s.r, s.v).bottom - w.v;
      case 'attop': return -dot(s.r, s.v); case 'atbottom': return dot(s.r, s.v); case 'stage': return this.left > 1e-6 ? -1 : 1; case 'fuel': return w.v - (this.left - (s.md || 0)) / (this.sat ? this.info.sat.fuel : this.info.stages[this.stage]?.fuel || 1); case 'boosters': return this.boosters && this.boost <= 1e-6 ? 1 : this.boosters ? -1 : 1;
      case 'home': { const h = site(s.t).r, n = orbit(s.r, s.v).h, a = Math.atan2(dot(cross(s.r, h), unit(n)), dot(s.r, h)) * 180 / PI; let d = (a - w.v) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return Math.abs(d) > 90 ? -1 : -d; } // counts down to the angle
    }
    return 1;
  }
  #next() { this.pc++; this.mark = this.t; this.lead = 0; this.armed = null; }
  #do(o) {
    const a = o.act, M = this.motor;
    switch (a.k) {
      case 'nothing': break;
      case 'engine': if (a.v && !M) { this.note(`LINE ${o.line}: NO ENGINE LEFT`, 'bad'); break; } if (a.v && this.left <= 0) { this.note(`LINE ${o.line}: THIS STAGE HAS NO FUEL`, 'bad'); break; } if (a.v && !this.throttle) this.note(this.state === 'pad' ? 'IGNITION' : 'ENGINE ON', 'fire'); if (!a.v && this.throttle) this.note('ENGINE OFF'); this.throttle = this.sat ? (a.v ? 1 : 0) : a.v; if (this.state === 'pad' && a.v) this.lit = true; break;
      case 'turn': this.mode = { k: 'turn', v: a.v }; this.note(`TURN ${a.v} DEGREES`); break; case 'heading': this.head = a.v; break; case 'follow': this.mode = { k: 'follow' }; this.note('FOLLOW THE PATH'); break; case 'point': this.mode = { k: 'point', v: a.v }; break;
      case 'drop': this.#drop(a.v, o); break;
      case 'release': if (this.sat) break; if (this.cone) { this.note(`LINE ${o.line}: DROP THE NOSE FIRST`, 'bad'); break; } this.sat = true; this.throttle = 0; this.mode = { k: 'point', v: 'FORWARD' }; this.stage = this.info.stages.length; this.note(`${this.info.sat.name} RELEASED`, 'good'); break;
      case 'burn': case 'shape': case 'round': if (!M || this.left <= 0) { this.note(`LINE ${o.line}: NO FUEL TO BURN`, 'bad'); break; } this.#startBurn(a); return; // stays on this line until the burn is over
    }
    this.#next();
  }
  #drop(what, o) {
    if (what === 'BOOSTERS') { if (!this.boosters) return; this.boosters = 0; this.boost = 0; this.note('BOOSTERS DROPPED', 'drop'); }
    else if (what === 'NOSE') { if (!this.cone) return; this.cone = false; this.note('NOSE DROPPED', 'drop'); }
    else if (this.sat || this.stage >= this.info.stages.length) this.note(`LINE ${o.line}: NO STAGE LEFT TO DROP`, 'bad');
    else { if (!this.stage && this.design.back) this.back = { t: this.t, r: this.r.slice(), v: this.v.slice(), n: this.nose.slice(), fuel: this.fuel[0] }; this.stage++; this.boosters = 0; this.boost = 0; this.throttle = 0; this.note(`STAGE ${this.stage} DROPPED`, 'drop'); }
  }
  #startBurn(a) {
    const o = orbit(this.r, this.v); this.burn = { ...a, used: 0, from: this.t }; if (a.k === 'burn') this.mode = { k: 'point', v: a.way }; else if (a.k === 'shape') { const now = a.which === 'TOP' ? (o.e >= 1 ? 1e12 : o.top) : o.bottom; this.burn.up = a.v > now; this.mode = { k: 'point', v: this.burn.up ? 'FORWARD' : 'BACK' }; } else if (this.state === 'space' && o.e < 1 && this.#fast(this) > 1) { this.burn.slow = true; this.mode = { k: 'point', v: 'BACK' }; /* too fast for a round orbit here: brake */ } else { this.burn.h = a.h ?? o.top; const M = this.motor, vr = dot(this.r, this.v) / len(this.r), th = this.sat ? 1 : this.throttle || 1, want = this.burn.h; this.burn.h = reachable(len(this.r), vr, Math.sqrt(dot(this.v, this.v) - vr * vr), th * M.vac, this.mass, M.isp * G0, RE + want) - RE; if (this.burn.h > want + 1) this.note(`CLIMBING TOO STEEPLY FOR ${Math.round(want / 1000)} KM: AIMING FOR ${Math.round(this.burn.h / 1000)} KM`, 'bad'); this.mode = { k: 'round', h: this.burn.h }; }
    if (this.state === 'space') this.nose = this.#aimWith(1); if (!this.throttle) this.note('ENGINE ON', 'fire'); this.throttle = this.sat ? 1 : this.throttle || 1;
  }
  #aimWith(t) { const was = this.throttle; this.throttle = t; const n = this.#aim(); this.throttle = was; return n; }
  // Zero or more: the burn has done its job
  #burnt(s) { const b = this.burn; if (b.k === 'burn') return b.used + (s.used || 0) - b.dv; const o = orbit(s.r, s.v); if (b.k === 'shape') { const now = b.which === 'TOP' ? (o.e >= 1 ? 1e12 : o.top) : o.bottom; return b.up ? now - b.v : b.v - now; } return b.slow ? -this.#fast(s) : this.#fast(s); }
  // Sideways speed above (or below) what a round orbit at this height needs
  #fast(s) { const R = len(s.r), vr = dot(s.r, s.v) / R; return Math.sqrt(Math.max(0, dot(s.v, s.v) - vr * vr)) - Math.sqrt(MU / R); }
  // Speed change a planned burn needs, to start it half a burn early
  #planned(a) { const o = orbit(this.r, this.v); if (a.k === 'burn') return a.dv; const R = RE + (this.step.when.k === 'attop' ? o.top : o.bottom), at = Math.sqrt(MU * (2 / R - 1 / o.a)); if (a.k === 'round') return Math.abs(Math.sqrt(MU / R) - at); const other = RE + a.v; return Math.abs(Math.sqrt(MU * (2 / R - 2 / (R + other))) - at); }

  // Do every line whose moment has come
  #program() {
    for (let guard = 0; guard < 80 && !this.done && !this.burn; guard++) { const nj = this.jobs[this.job + 1]; if (nj && this.t >= nj.at - 1e-6) { this.job++; this.pc = 0; this.mark = this.t; this.lead = 0; this.armed = null; this.throttle = 0; continue; }
      const o = this.step; if (!o) { if (this.jobs[this.job].steps.length === this.pc && !this.said) { this.said = true; if (this.state === 'space' || this.sat) this.note('PROGRAM FINISHED'); } return; } this.said = false;
      if (o.when) { if (this.armed !== o) { this.armed = o; this.was = this.#test(o.when); if ((o.when.k === 'attop' || o.when.k === 'atbottom')) { if (['burn', 'round', 'shape'].includes(o.act.k) && this.motor && orbit(this.r, this.v).e < 1) { const M = this.motor, dv = this.#planned(o.act), m = this.mass; this.lead = m * (1 - Math.exp(-dv / (M.isp * G0))) / flow(M.vac, M.isp) / 2; } if (this.lead === 0 && Math.abs(this.was) < 1) this.was = -1; } }
        if (o.when.k === 'attop' || o.when.k === 'atbottom') { const T = toTop(this.r, this.v, o.when.k === 'atbottom'), P = orbit(this.r, this.v).period; if (!(T <= this.lead + 0.01 || (this.fired === undefined && P - T < 0.02))) return; } else if (this.#test(o.when) < -1e-7) return; }
      this.#do(o); }
  }

  // ---------- time goes on ----------
  // Work the flight out until time S. Quick: coasting costs nothing, burning about a thousandth of real time.
  run(S) { let guard = 0; while (!this.done && this.t < S && guard++ < 4e5) { this.#program(); if (this.done) break; const h = len(this.r) - RE; if (this.state !== 'pad' && !this.throttle && h > EDGE && !(this.lit && this.boost > 0)) this.#coasting(); else this.#powered(); } return this; }

  #powered() {
    if (this.segs.at(-1)?.kind !== 'power') { this.#seg('power', { S: [] }); this.#sample(); } const seg = this.segs.at(-1), M = this.motor, h = len(this.r) - RE; let dt = h < 120e3 ? 0.1 : 0.25; const nj = this.jobs[this.job + 1]; if (nj) dt = Math.min(dt, Math.max(1e-6, nj.at - this.t));
    const md = this.throttle && M ? this.throttle * flow(M.vac, M.isp) : 0, mb = this.lit && this.boost > 0 ? flow(BOOSTER.vac * this.boosters, BOOSTER.isp) : 0; if (md) dt = Math.min(dt, Math.max(1e-6, this.left / md)); if (mb) dt = Math.min(dt, Math.max(1e-6, this.boost / mb));
    if (this.state === 'pad') { // held down until the engines can lift it
      const f = {}, up = unit(this.r); this.#accel(this.r, this.v, this.mass, this.nose, this.throttle, mb > 0, f); if (f.F > this.mass * (MU / (RE * RE) - SPIN * SPIN * RE)) { this.state = 'air'; this.lift = this.t; this.note('LIFTOFF', 'fire'); }
      else { this.t += dt; this.#use(md * dt); this.boost = Math.max(0, this.boost - mb * dt); const p = site(this.t); this.r = p.r; this.v = p.v; this.up = up; this.nose = unit(p.r); if (this.t - this.t0 > 12) this.#end(this.throttle ? 'TOO HEAVY: THE ENGINES CANNOT LIFT IT' : 'THE PROGRAM NEVER STARTED THE ENGINES'); if (this.t - seg.S.at(-1).t >= 1) this.#sample(); return; }
    }
    this.#steer(dt); const F = {}, m = this.mass; this.#accel(this.r, this.v, m, this.nose, this.throttle, mb > 0, F); let s = this.#try(dt);
    // Stop exactly when the condition comes true, not a step later
    const o = this.step, watch = this.burn ? (q) => this.#burnt(q) : o?.when && !['stage', 'boosters', 'attop', 'atbottom'].includes(o.when.k) ? (q) => this.#test(o.when, q) : null, state = (q, d) => ({ r: q.r, v: q.v, t: this.t + d, md: q.md, used: M ? M.isp * G0 * Math.log(m / (m - q.md)) : 0 });
    if (watch && watch(state(s, dt)) >= 0 && dt > 1e-5) { let a = 0, b = dt; for (let i = 0; i < 30; i++) { const c = (a + b) / 2; if (watch(state(this.#try(c), c)) >= 0) b = c; else a = c; } dt = Math.max(1e-7, b); s = this.#try(dt); }
    const up = unit(this.r), vi = len(this.v); this.lost.used += F.F / m * dt; if (vi > 1) { this.lost.gravity += MU / dot(this.r, this.r) * dot(up, this.v) / vi * dt; this.lost.air += F.D / m * dt; this.lost.steer += F.F / m * (1 - clamp(dot(this.nose, this.v) / vi, -1, 1)) * dt; }
    if (this.burn) this.burn.used += M ? M.isp * G0 * Math.log(m / (m - s.md)) : 0; this.r = s.r; this.v = s.v; this.t += dt; this.#use(s.md); this.boost = Math.max(0, this.boost - s.mb); if (this.boost < 1e-3) this.boost = 0; if (this.left < 1e-3) this.#use(1);
    // What can go wrong
    const h2 = len(this.r) - RE, W = len(F.w), tilt = W > 30 ? Math.acos(clamp(Math.abs(dot(this.nose, F.w)) / W, 0, 1)) : 0; if (F.q > this.maxq) { this.maxq = F.q; this.maxqAt = { t: this.t, h: h2 }; }
    if (!this.sat && F.q * tilt > 7000 && h2 < 90e3) return this.#end('BROKE APART: IT TURNED SIDEWAYS TOO FAST IN THICK AIR'); const heat = 0.5 * F.rho * W ** 3; if (!this.cone && heat > 12e3 && h2 < EDGE && this.state === 'air') return this.#end('THE SATELLITE BURNED: THE NOSE CAME OFF TOO LOW'); if (1.83e-4 * Math.sqrt(F.rho) * W ** 3 > (this.sat ? 1.2e5 : 6e5)) return this.#end('BURNED UP IN THE AIR');
    if (h2 <= 0) return this.#end(W > 12 ? `CRASHED ${Math.round(this.#downrange())} KM AWAY` : 'FELL BACK ON THE PAD'); if (h2 > EDGE && this.state === 'air') this.state = 'space'; if (this.throttle && this.left <= 0) { this.throttle = 0; this.note(this.sat ? 'THE SATELLITE IS OUT OF FUEL' : `STAGE ${this.stage + 1} EMPTY`); if (this.burn) { const b = this.burn; this.burn = null; this.note(b.k === 'burn' ? `STOPPED EARLY: ${Math.round(b.dv - b.used)} M/S MISSING` : 'STOPPED EARLY: OUT OF FUEL', 'bad'); this.#next(); } }
    if (this.burn && this.#burnt({ r: this.r, v: this.v, used: 0 }) >= -1e-9) { const b = this.burn; this.burn = null; this.throttle = 0; this.note(`ENGINE OFF: ${Math.round(b.used).toLocaleString('en')} M/S IN ${Math.round(this.t - b.from)} S`); this.mode = { k: 'point', v: 'FORWARD' }; this.paid ||= { ...this.lost, speed: len(this.v), h: len(this.r) - RE, t: this.t - this.t0 }; this.#next(); }
    if (this.t - seg.S.at(-1).t >= (h < 120e3 ? 0.5 : 1) || this.log.at(-1)?.t === this.t) this.#sample();
  }
  #downrange() { const s = site(this.t).r; return Math.acos(clamp(dot(unit(s), unit(this.r)), -1, 1)) * RE / 1000; }

  // Engine off, above the air: gravity alone, solved exactly. Low orbits also lose a little height to thin air each round.
  #coasting() {
    if (this.state === 'air') this.state = 'space'; const o = orbit(this.r, this.v), st = this.step; this.nose = this.mode.k === 'turn' ? this.nose : this.#aimWith(1); this.#seg('coast', { r: this.r, v: this.v, S: null, info: null }); const seg = this.segs.at(-1), I = this.info; seg.S = [{ t: this.t, r: this.r, v: this.v, n: this.nose, m: this.mass, th: 0, stage: this.stage, boosters: this.boosters, lit: false, cone: this.cone, sat: !!this.sat, fuel: this.left / (this.sat ? I.sat.fuel : I.stages[Math.min(this.stage, I.stages.length - 1)].fuel), dv: this.#dvLeft(), pc: this.pc, job: this.job, mode: this.mode }];
    let end = Infinity; if (o.bottom < EDGE && o.e < 1) end = this.#cross(o, (r) => EDGE - (len(r) - RE), true); if (o.e >= 1 && o.vr < 0 && o.bottom < EDGE) end = this.#cross(o, (r) => EDGE - (len(r) - RE), true, 20 * 86400);
    const rub = o.e < 1 && o.bottom >= EDGE && o.bottom < 700e3 ? this.#rub(o) : 0; let spin = Infinity; if (rub > 0) { const n = Math.max(1, Math.min(4000, Math.floor(Math.min(400, (o.bottom - 100e3) * 0.01) / rub))); spin = n * o.period; }
    let hit = Infinity; if (st?.when) { const w = st.when; if (w.k === 'attop' || w.k === 'atbottom') { let T = toTop(this.r, this.v, w.k === 'atbottom'); if (T < this.lead) T += o.period; hit = Math.max(1e-3, T - this.lead); } else if (w.k === 'time') hit = Math.max(1e-3, this.jobs[this.job].at + w.v - this.t); else if (w.k === 'wait') hit = Math.max(1e-3, this.mark + w.v - this.t); else if (['height', 'speed', 'home'].includes(w.k)) hit = this.#cross(o, (r, v, t) => this.#test(w, { r, v, t: this.t + t }), false, w.k === 'home' ? 4 * o.period : undefined); if (hit === Infinity && end === Infinity && spin === Infinity) this.#never(st); else if (hit === Infinity && !['attop', 'atbottom'].includes(w.k) && end === Infinity) this.#never(st); }
    const nj = this.jobs[this.job + 1], order = nj ? Math.max(1e-6, nj.at - this.t) : Infinity, dt = Math.min(end, spin, hit, order); if (dt === Infinity) { this.t = Infinity; return; }
    const q = coast(this.r, this.v, dt); this.t += dt; this.r = q.r; this.v = q.v; this.nose = this.mode.k === 'turn' ? this.nose : this.#aimWith(1);
    if (dt === spin && spin < Math.min(end, hit, order)) { const k = 1 - this.#kick * Math.round(spin / o.period); this.v = mul(this.v, k); }
    if (dt === end) this.t += 1e-6;
  }
  #never(st) { if (this.nag !== st) { this.nag = st; this.note(`LINE ${st.line} NEVER HAPPENS IN THIS ORBIT`, 'bad'); this.pc = this.jobs[this.job].steps.length; } }
  // First time a condition becomes true on this orbit
  #cross(o, f, falling, span) { const P = span || (o.e < 1 ? o.period * 1.01 : 20 * 86400), n = span ? 2400 : 720; let a = 0, fa = f(this.r, this.v, 0); if (fa >= 0 && !falling) return 1e-3; for (let i = 1; i <= n; i++) { const b = P * i / n, q = coast(this.r, this.v, b), fb = f(q.r, q.v, b); if (fa < 0 && fb >= 0) { let lo = a, hi = b; for (let k = 0; k < 40; k++) { const c = (lo + hi) / 2, s = coast(this.r, this.v, c); if (f(s.r, s.v, c) >= 0) hi = c; else lo = c; } return hi; } a = b; fa = fb; } return Infinity; }
  // Height lost each time round because of the thin air up there
  #kick = 0;
  #rub(o) { const n = 48, A = this.sat ? 9 : AREA; let W = 0; for (let i = 0; i < n; i++) { const q = coast(this.r, this.v, o.period * i / n), w = [q.v[0] + SPIN * q.r[1], q.v[1] - SPIN * q.r[0], q.v[2]], V = len(w); W += 0.5 * air(len(q.r) - RE).rho * V * V * A * 2.2 / this.mass * len(q.v) * o.period / n; } const da = 2 * o.a * o.a / MU * W; this.#kick = W / dot(this.v, this.v); return da; }

  // ---------- reading the answer ----------
  at(S) {
    if (S > this.t && !this.done) this.run(S); const G = this.segs; if (!G.length) return null; let i = G.length - 1; while (i > 0 && G[i].t0 > S) i--; const g = G[i], end = this.done && S >= this.t;
    if (g.kind === 'coast') { const b = g.S[0], T = Math.min(S, g.t1), q = coast(g.r, g.v, Math.max(0, T - g.t0)); return { ...b, t: S, r: q.r, v: q.v, n: b.mode.k === 'turn' ? b.n : unit(b.mode.v === 'BACK' ? mul(q.v, -1) : q.v), over: end ? this.done : null }; }
    const L = g.S; let a = 0, b = L.length - 1; if (S >= L[b].t || end) return { ...L[b], over: end ? this.done : null }; while (b - a > 1) { const c = (a + b) >> 1; if (L[c].t <= S) a = c; else b = c; } const p = L[a], q = L[b], d = q.t - p.t || 1, u = clamp((S - p.t) / d, 0, 1), u2 = u * u, u3 = u2 * u; // smooth curve through both points and speeds
    const mix = (k) => (2 * u3 - 3 * u2 + 1) * p.r[k] + (u3 - 2 * u2 + u) * d * p.v[k] + (3 * u2 - 2 * u3) * q.r[k] + (u3 - u2) * d * q.v[k]; return { ...p, t: S, r: [mix(0), mix(1), mix(2)], v: add(p.v, add(q.v, p.v, -1), u), n: unit(add(p.n, add(q.n, p.n, -1), u)), m: p.m + (q.m - p.m) * u, fuel: p.sat === q.sat && p.stage === q.stage ? p.fuel + (q.fuel - p.fuel) * u : p.fuel, dv: p.dv, over: null };
  }
  // When does an engine start next? The space clock slows down for it.
  nextFire(S, look = 40 * 86400) { this.run(Math.min(S + look, 1e15)); for (const g of this.segs) if (g.kind === 'power' && g.t1 > S) return Math.max(S, g.t0); return Infinity; }
  burning(S) { for (const g of this.segs) if (g.kind === 'power' && g.t0 <= S && g.t1 > S) return true; return false; }
}
// A short report for the test flight
export function report(design, code, S, hours = 48) {
  const f = new Flight({ design, jobs: [{ at: S, code }] }); f.run(S + hours * 3600); const t = Math.min(S + hours * 3600, f.done ? f.t : 1e18), s = f.at(t), o = s && !f.done ? orbit(s.r, s.v) : null; const path = []; for (const g of f.segs) if (g.kind === 'power') for (const p of g.S) path.push([p.t - S, len(p.r) - RE, len(p.v)]);
  return { flight: f, ok: !!(o && o.bottom > EDGE && s.sat), orbit: o, end: f.done, log: f.log.map((l) => ({ ...l, t: l.t - S })), path, state: s };
}
export { below, fixed };
