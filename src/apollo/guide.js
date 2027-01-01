// The guidance: what the computer in the ring above the third stage did in 1969.
// Stage one follows a fixed table. From stage two on it works out, again and again, how to reach the right height and speed.
import { MU, RE, R_MOON, MU_MOON, D, G0, dot, len, cross, add, sub, mul, unit, clamp, stride, leap, moon, orbit, pull, height, wind, fixed, free } from './heavens.js';
import { LEAN, PLAN, J2E, SPS, facing, turnV, conj, table, qmul, MASS } from './saturn.js';

// Flies the rest of the way to orbit in a hurry, on paper. law: [A, B, C, Dd]: tan(pitch) = A + B t, sin(yaw) = C + Dd t
export function forecast(s, burns, law, vT) {
  let { r, u, h, y, w, m } = s, t = 0; const [A, B, C, E] = law; for (const b of burns) { const f = b.th, q = b.flow, end = b.time ?? 900, n = Math.max(1, Math.ceil(Math.min(end, 900) / 5)); let dt = b.time ? b.time / n : 5, left = end; while (left > 1e-6) {
    dt = Math.min(dt, left); const acc = (r, u, h, y, w, m, t) => { const a = f / m, p = Math.atan(A + B * t), cy = clamp(C + E * t, -0.7, 0.7), sp = Math.sin(p), cp = Math.cos(p); return [a * sp - MU / (r * r) + h * h / r, a * cp * Math.sqrt(1 - cy * cy) - u * h / r, a * cp * cy - MU / (r * r * r) * y]; };
    const a1 = acc(r, u, h, y, w, m, t), d = dt / 2, a2 = acc(r + u * d, u + a1[0] * d, h + a1[1] * d, y + w * d, w + a1[2] * d, m - q * d, t + d); const h2 = h + a2[1] * dt; let k = 1; if (!b.time && Math.hypot(h2, u, w) >= vT) k = clamp((vT - Math.hypot(h, u, w)) / (Math.hypot(h2, u, w) - Math.hypot(h, u, w) || 1), 0, 1);
    r += (u + a1[0] * d) * dt * k; y += (w + a1[2] * d) * dt * k; u += a2[0] * dt * k; w += a2[2] * dt * k; h += a2[1] * dt * k; m -= q * dt * k; t += dt * k; left -= dt; if (k < 1 || m < 9000 || r < RE - 5e4) return { r, u, h, y, w, m, t, ok: k < 1 };
  } } return { r, u, h, y, w, m, t, ok: false };
}
export const S1LOW = [22000, 9000]; // fuel that stays in the pipes and tanks
const solve3 = (M, b) => { const A = M.map((r, i) => [...r, b[i]]), n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; [A[i], A[p]] = [A[p], A[i]]; if (Math.abs(A[i][i]) < 1e-14) return null; for (let j = 0; j < n; j++) if (j !== i) { const k = A[j][i] / A[i][i]; for (let c = i; c <= n; c++) A[j][c] -= k * A[i][c]; } } return A.map((r, i) => r[n] / r[i]); };

export class Guide {
  constructor(f) {
    this.f = f; this.law = null; this.did = new Set(); this.next = 0; this.tilt = 0; this.busy = false; this.tli = null;
    const i = PLAN.inc * D, u = unit(free(f.site, f.t0)), lat = Math.asin(u[2]), az = Math.asin(clamp(Math.cos(i) / Math.cos(lat), -1, 1)) + (f.cfg.azimuth - 72.058) * D, E = unit(cross([0, 0, 1], u)), N = cross(u, E), d = add(mul(N, Math.cos(az)), E, Math.sin(az)); this.n = unit(cross(u, d)); // the plane of the orbit, through the pad
  }
  once(k, fn) { if (!this.did.has(k)) { this.did.add(k); fn(); } }
  tick(dt) {
    const f = this.f, T = f.T; if (f.capsule || f.phase === 'end') return; if (f.stage === 5) return this.columbia(dt); this.events(T); if (f.held) { f.want = f.q; f.wantW = [0, 0, 0]; this.aim = null; return; }
    if (f.stage === 1 || (f.stage === 2 && T < (this.start2 ?? 204))) this.lean(T); else if (f.phase === 's2' || f.phase === 's3' || f.phase === 'sps') this.climb(dt); else if (f.phase === 'tli') this.burn(); else if (f.phase !== 'end') this.cruise();
    if (f.lost_ && !f.manual) { this.drift = (this.drift || 0) + dt * 0.9 * D; f.want = qmul(f.want, [Math.cos(this.drift / 2), 0, Math.sin(this.drift / 2) * 0.6, Math.sin(this.drift / 2) * 0.8]); } else this.aim = f.want; // the platform in the ring has gone mad
    if (f.manual) { const k = (f.stage === 1 ? 1.5 : 2.2) * D; f.want = null; f.wantW = [f.stick[0] * k * 2.5, f.stick[1] * k, f.stick[2] * k]; }
  }
  // The order of events, by the clock
  events(T) {
    const f = this.f, P = PLAN, at = (k, t, fn) => { if (T >= t) this.once(k, fn); };
    if (f.stage === 1) {
      at('ign', -6.4, () => f.note('IGNITION', 'fire')); if (!f.held) at('ceco', P.ceco, () => { f.cutC = true; f.note('Centre engine off', 'cut'); });
      if (!f.held && T > 20) { const low = f.m.s1lox < S1LOW[0] || f.m.s1fuel < S1LOW[1]; if (low && !f.cut1) { f.cut1 = true; this.cutT = T; f.note('First stage empty', 'cut'); } if (f.cut1 && T > this.cutT + 0.67) { f.drop('s1'); f.f1.fill(0); f.stage = 2; f.phase = 's2'; this.sep = T; this.start2 = T + 41.7; f.note('First stage gone', 'stage'); } }
    } else if (f.stage === 2) {
      const s = T - this.sep; if (s > 1.7) this.once('ign2', () => { f.fire2 = true; f.note('Second stage: five engines', 'fire'); }); if (s > 30 && !f.stuckRing) this.once('ring', () => { f.drop('ring'); f.note('Ring gone', 'stage'); }); if (s > 35.6 && f.on.les && !f.stuckTower && !f.holdTower) this.once('tower', () => { f.drop('les'); f.note('Escape tower gone', 'stage'); });
      const kg = f.m.s2lox / J2E.s2[2]; void kg; if (s > P.ceco2 - 162.3) this.once('ceco2', () => { f.cutC2 = true; f.note('Centre engine off', 'cut'); }); if (s > P.low - 162.3) this.once('low', () => { f.low = true; f.note('Leaner mixture', 'cut'); });
      if (s > 60 && (f.m.s2lox < 900 || f.m.s2fuel < 1300)) this.once('oeco2', () => { f.fire2 = false; this.cut2 = T; f.note('Second stage empty', 'cut'); }); if (this.cut2 && T > this.cut2 + 0.8) { f.drop('s2'); f.j2.fill(0); this.toThird(); }
    } else if (f.stage === 3 && f.phase === 's3') { if (T > this.sep2 + 3.2) this.once('ign3', () => { if (f.deadJ2 === 1) { f.note('Third stage does not start', 'bad'); return; } f.fire3 = true; f.burns = 1; f.note('Third stage: one engine', 'fire'); }); }
  }
  toThird() { const f = this.f; f.fire2 = false; f.stage === 2 && f.on.s2 && f.drop('s2'); if (f.on.ring) f.on.ring = false; f.j2.fill(0); f.stage = 3; f.phase = 's3'; this.sep2 = f.T; this.hold = false; f.props(); f.note('Second stage gone', 'stage'); }
  lean(T) { const f = this.f, C = f.cfg, x = clamp(this.freeze ?? T, 0, 160), a = table(LEAN, x) * C.lean * D + (T > 1.7 && T < 10 ? 0 : 0), yaw = T > 1.7 && T < 9.7 ? -1.25 * D * Math.min(1, (T - 1.7), (9.7 - T)) : 0, k = clamp((T - 13.2) / 18, 0, 1), az = (90 + (C.azimuth - 90) * k) * D, H = add(mul(f.N, Math.cos(az)), f.E, Math.sin(az)); let n = add(mul(f.U, Math.cos(a)), f.X, Math.sin(a)); if (yaw) n = unit(add(n, f.Y, Math.tan(-yaw) * -1)); this.tilt = a; f.want = facing(n, sub(H, mul(n, dot(H, n)))); f.wantW = [0, 0, 0]; }
  local() { const f = this.f, up = unit(f.r), y = dot(f.r, this.n), pl = unit(sub(f.r, mul(this.n, y))), go = cross(this.n, pl); return { up, go, s: { r: len(f.r), u: dot(f.v, pl), h: dot(f.v, go), y, w: dot(f.v, this.n), m: f.M } }; }
  burnsLeft() {
    const f = this.f, T = f.T, L = [], C = f.cfg.j2; if (f.phase === 'sps') return [{ th: SPS.th, flow: SPS.th / SPS.isp / G0 }];
    if (f.stage === 2) { const alive = [0, 1, 2, 3, 4].filter((i) => !f.out.has(i + 10)), P = J2E.s2, Q = J2E.s2low; let lox = f.m.s2lox - 900, t = T; const tc = this.sep + PLAN.ceco2 - 162.3, tl = this.sep + PLAN.low - 162.3, seg = (n, p, end) => { if (n < 1 || lox <= 0) return; const q = p[1] * n * C, ox = q * p[2] / (1 + p[2]), d = Math.min(lox / ox, end - t); if (d <= 0.01) return; L.push({ th: p[0] * n * C, flow: q, time: d }); lox -= ox * d; t += d; }; const n4 = alive.filter((i) => i).length; seg(alive.length, P, tc); seg(n4, P, tl); seg(n4, Q, 1e9); if (f.on.les) void 0; L.push({ th: 0.001, flow: 2 * MASS.s2.dry / 100, time: 1 }); const lost = MASS.s2.dry + MASS.ring2 + MASS.s2.other + 1300; L[L.length - 1] = { th: 1, flow: lost / 5.5, time: 5.5 }; }
    if (f.stage === 3 && !f.fire3) L.push({ th: 1, flow: 0, time: 3 }); const p = J2E.s3; L.push({ th: p[0] * C, flow: p[1] * C }); return L;
  }
  climb() {
    const f = this.f, T = f.T, G = this.local(), vT = PLAN.v, rT = RE + 185000; if (T >= this.next && !this.hold) {
      this.next = T + 1; let L = this.law ? this.law.slice() : [0.45, -0.0011, 0, 0]; if (this.law) { L[0] += L[1]; L[2] += L[3]; } const B = this.burnsLeft(), miss = (l) => { const e = forecast(G.s, B, l, vT); return [(e.r - rT) / 1000, e.u / 10, e.y / 1000, e.w / 10, e]; }; let e = miss(L); const N = this.law ? 1 : 14;
      for (let k = 0; k < N; k++) { const d = [0.004, 1e-5, 0.004, 1e-5], J = [0, 1].map(() => []), K = [0, 1].map(() => []); for (const i of [0, 1]) { const l = L.slice(); l[i] += d[i]; const q = miss(l); for (const j of [0, 1]) J[j][i] = (q[j] - e[j]) / d[i]; } for (const i of [2, 3]) { const l = L.slice(); l[i] += d[i]; const q = miss(l); for (const j of [0, 1]) K[j][i - 2] = (q[j + 2] - e[j + 2]) / d[i]; } const a = solve3(J, [-e[0], -e[1]]), b = solve3(K, [-e[2], -e[3]]); if (a) { const s = Math.min(1, 0.25 / Math.abs(a[0]), 0.0012 / Math.abs(a[1])); L[0] += a[0] * s; L[1] += a[1] * s; } if (b) { const s = Math.min(1, 0.2 / Math.abs(b[0]), 0.001 / Math.abs(b[1])); L[2] += b[0] * s; L[3] += b[1] * s; } L[0] = clamp(L[0], -1.5, 3); L[2] = clamp(L[2], -0.5, 0.5); e = miss(L); }
      this.law = L; this.lawT = T; this.goal = e[4]; this.tgo = e[4].t; if (this.tgo < 9) this.hold = true;
    }
    if (this.hold) this.tgo = Math.max(0, this.tgo - 0); const t = T - this.lawT, L = this.law, p = Math.atan(L[0] + L[1] * t), sy = clamp(L[2] + L[3] * t, -0.7, 0.7), cp = Math.cos(p); this.point(add(add(mul(G.up, Math.sin(p)), G.go, cp * Math.sqrt(1 - sy * sy)), this.n, cp * sy), G.up);
    if ((f.stage === 3 && f.j3 > 0.5) || f.phase === 'sps') { const V = len(f.v), a = f.th / f.M; if (V + a * 0.29 >= vT) { f.fire3 = false; f.sps = 0; f.phase = 'orbit'; this.cut3 = T; this.inT = T + 10; f.note('Engine off. You are in orbit', 'good'); } else if (f.phase === 's3' && (f.m.s3lox <= 0 || f.m.s3fuel <= 0)) { f.phase = 'orbit'; f.note('Out of fuel', 'bad'); } }
  }
  point(n, up, W) { const f = this.f; n = unit(n); f.want = facing(n, mul(sub(up, mul(n, dot(up, n))), -1)); f.wantW = W || [0, 0, 0]; } // heads towards the Earth
  cruise() { const f = this.f, up = unit(f.r), h = cross(f.r, f.v), go = unit(cross(h, up)), rate = len(h) / dot(f.r, f.r); this.point(go, up, turnV(conj(f.q), mul(unit(h), rate))); if (f.phase === 'orbit' && this.tli && f.T >= this.tli.T - 8) { f.note('Get ready: burn for the Moon', 'fire'); f.phase = 'tli'; this.busy = true; } }
  // ---------- Columbia on her own ----------
  columbia(dt) {
    const f = this.f, N = f.next; if (f.leg === 'free') { const K = f.dock; if (f.auto) K.auto(f, dt); const s = f.stick, k = 1.6 * D; if (!f.auto && (s[0] || s[1] || s[2])) { const w = [s[0] * k, s[1] * k, s[2] * k], a = Math.hypot(...w), q = Math.sin(a * dt / 2) / a; K.hold = qmul(K.hold, [Math.cos(a * dt / 2), w[0] * q, w[1] * q, w[2] * q]); f.wantW = w; } else f.wantW = [0, 0, 0]; f.want = K.hold; this.aim = K.fit; return; }
    if (f.leg !== 'pair') { f.want = null; f.wantW = [0, 0, 0]; this.aim = f.q; f.push = [0, 0, 0]; return; } f.push = [0, 0, 0]; f.wantW = [0, 0, 0];
    if (N && (f.phase === 'burn' || N.point)) { const h = N.head || mul(unit(f.r), -1); f.want = facing(N.dir, sub(h, mul(N.dir, dot(h, N.dir)))); }
    else if (this.att === 'ptc') { const n = unit(cross(moon(f.t), moon(f.t, true).v)), a = 0.3 * D * f.t, x = unit(cross(n, [1, 0, 0])), y = cross(n, x); f.want = facing(n, add(mul(x, Math.cos(a)), y, Math.sin(a))); f.wantW = [0.3 * D, 0, 0]; } // three turns an hour, so that the Sun warms every side
    else if (this.att === 'orb') { const m = moon(f.t, true), r = sub(f.r, m.p), v = sub(f.v, m.v), h = cross(r, v); this.point(cross(unit(h), unit(r)), unit(r), null); f.wantW = turnV(conj(f.q), mul(h, 1 / dot(r, r))); }
    else f.want = f.hold; this.aim = f.want; if (!N) return;
    if (f.phase === 'coast' && N.go && f.T >= N.T) { f.phase = 'burn'; f.sps = 1; N.got = 0; N.on = f.T; N.r0 = f.r; f.note('Engine on', 'fire'); return; }
    if (f.phase === 'burn') { const a = f.th / f.M; N.got += a * dt; this.toGo = N.dv - N.got; if (f.runSps && N.got > N.dv && !N.ran) { N.ran = true; f.note('The engine does not stop!', 'bad'); } if ((N.got + a * dt / 2 >= N.dv && !f.runSps) || f.m.sps <= 0) this.stopSps(); }
  }
  stopSps(hand) { const f = this.f, N = f.next; f.sps = 0; if (f.phase !== 'burn') return; f.phase = 'coast'; f.hold = f.q.slice(); N.off = f.T; f.last = N; f.next = null; f.note(hand ? 'Engine off by hand' : f.m.sps <= 0 ? 'Out of fuel' : 'Engine off, on time', hand ? 'cut' : 'good'); }
  // ---------- the burn for the Moon ----------
  burn() {
    const f = this.f, P = this.tli, up = unit(f.r); if (f.T >= P.T) this.once('ign4', () => { if (f.deadJ2) { f.note('Third stage does not start again', 'bad'); f.phase = 'orbit'; this.tli = null; this.busy = false; return; } f.burns = 2; f.fire3 = true; f.note('Engine on: to the Moon', 'fire'); }); if (f.phase !== 'tli') return; const v = unit(f.v), side = unit(cross(f.r, f.v)); this.point(add(mul(v, Math.cos(P.yaw)), side, Math.sin(P.yaw)), up); const E = dot(f.v, f.v) / 2 - MU / len(f.r), a = f.th / f.M, V = len(f.v); this.toGo = Math.sqrt(2 * (P.E + MU / len(f.r))) - V; if (f.j3 > 0.5 && E + V * a * 0.28 >= P.E && !f.runaway) this.done(); else if (this.did.has('ign4') && (f.m.s3lox <= 0 || f.m.s3fuel <= 0)) this.done('Out of fuel');
  }
  done(why) { const f = this.f; if (f.phase !== 'tli') return; f.fire3 = false; f.phase = 'coast'; this.busy = false; this.tliT = f.T; f.leg = 'ride'; f.note(why || 'Engine off. You are on the way to the Moon', why ? 'bad' : 'good'); }
}

// ---------- where will it take me? ----------
// Follows the path until it has passed the Moon (or for `days`). Gives the closest point to the Moon and what comes after.
export function follow(r, v, t, days = 4.6, keep) {
  let q = { r, v }, end = t + days * 86400, near = 1e12, best = null, lastR = 0, back = null; const path = keep ? [[t, r]] : null; while (t < end) { const h = Math.min(stride(q.r, t), end - t); q = leap(q.r, q.v, t, h); t += h; const M = moon(t, true), dr = sub(q.r, M.p), dv = sub(q.v, M.v), d = len(dr), R = len(q.r); if (keep) path.push([t, q.r]); if (d < near) { near = d; best = { t, r: dr, v: dv, R: q.r, V: q.v }; } if (!best || (d > near * 1.5 && near < 1e8 && !keep)) break; if (keep && best && t > best.t + 3600 && R > lastR && R < 3e8 && lastR && back) break; if (R < lastR && t > (best?.t || 0) + 7200) { back = Math.min(back ?? 1e12, R); } if (R < RE + 5e4) { back = R; break; } if (d < R_MOON) { best = { ...best, hit: true }; break; } lastR = R; }
  if (best) { const vr = dot(best.r, best.v), k = clamp(-vr / dot(best.v, best.v), -1800, 1800); if (Math.abs(k) < 1800) { const mu = MU_MOON, V2 = dot(best.v, best.v), R = len(best.r), H = len(cross(best.r, best.v)), E = V2 / 2 - mu / R, e = Math.sqrt(1 + 2 * E * H * H / mu / mu); best.low = H * H / mu / (1 + e) - R_MOON; best.t += k; } else best.low = near - R_MOON; } return { best, path, back, end: { ...q, t } };
}
follow.moon = moon;
// Where the path crosses the plane through the Moon that faces the arriving ship (the B-plane), as if the Moon did not pull it in
function aim(b) { const r = b.r, v = b.v, mu = MU_MOON, V2 = dot(v, v), R = len(r), E = V2 / 2 - mu / R; if (E <= 0) return null; const h = cross(r, v), H = len(h), ev = sub(mul(cross(v, h), 1 / mu), mul(r, 1 / R)), e = len(ev), eh = unit(ev), qh = unit(cross(h, eh)), S = unit(add(mul(eh, 1 / e), qh, Math.sqrt(1 - 1 / e / e))), B = mul(unit(cross(S, h)), H / Math.sqrt(2 * E)), M = moon(b.t, true), n = unit(cross(M.p, M.v)), T = unit(cross(S, n)), Rr = cross(S, T); return { bt: dot(B, T), br: dot(B, Rr), inf: Math.sqrt(2 * E) }; }

// Plans the burn for the Moon from the parking orbit: when to light the engine and how far to turn sideways.
// f: a flight in orbit. low: how close to pass, in metres above the Moon. Aims to pass in front of the Moon, so that you swing back to Earth if nothing more is done.
export function plan(f, { low = 111e3, E = -1391642 / 2, from = null, days = 4.6 } = {}) {
  const st = { r: f.r.slice(), v: f.v.slice(), t: f.t }, C = f.cfg, th = J2E.s3b[0] * C.j2, flow = J2E.s3b[1] * C.j2, m0 = f.M; from ??= f.T + 4500;
  const coast = (dt) => { let { r, v, t } = st; const end = t + dt; while (t < end - 1e-6) { const h = Math.min(stride(r, t), end - t), q = leap(r, v, t, h); r = q.r; v = q.v; t += h; } return { r, v, t }; }, burn = (T, yaw) => { let { r, v, t } = coast(T - f.T), m = m0, n = 0; t += 1.2; r = add(r, v, 1.2); const cap = f.m.s3lox + f.m.s3fuel; let used = 0; while (n++ < 400) { const go = (r, v, m) => { const u = unit(v), s = unit(cross(r, v)); return add(add(mul(u, Math.cos(yaw) * th / m), s, Math.sin(yaw) * th / m), pull(r, t)); }, h = 4, a1 = go(r, v, m), r2 = add(r, v, h / 2), v2 = add(v, a1, h / 2), a2 = go(r2, v2, m - flow * h / 2), e0 = dot(v, v) / 2 - MU / len(r); const v3 = add(v, a2, h), r3 = add(r, v2, h), e1 = dot(v3, v3) / 2 - MU / len(r3); if (e1 >= E) { const k = (E - e0) / (e1 - e0); return { r: add(r, v2, h * k), v: add(v, a2, h * k), t: t + h * k, m: m - flow * h * k, time: n * h - h + h * k }; } r = r3; v = v3; m -= flow * h; used += flow * h; t += h; if (used > cap) return { r, v, t, m, time: n * h, dry: true }; } return { r, v, t, m, time: 1600, dry: true }; };
  const shot = (T, yaw) => { const b = burn(T, yaw), p = follow(b.r, b.v, b.t, days); return { b, p }; }; const o = orbit(st.r, st.v); let best = null; for (let i = 0; i < 30; i++) { const T = from + o.period * i / 30, s = shot(T, 0), d = s.p.best ? len(s.p.best.r) : 1e12; if (!best || d < best.d) best = { d, T }; } for (let w = o.period / 45; w > 6; w /= 2) for (const T of [best.T - w, best.T + w]) { const s = shot(T, 0), d = len(s.p.best.r); if (d < best.d) best = { d, T }; }
  let T = best.T, yaw = 0, res = null; const want = (inf) => -Math.sqrt((R_MOON + low) ** 2 + 2 * MU_MOON * (R_MOON + low) / (inf * inf)); const err = (T, y) => { const s = shot(T, y), a = s.p.best && aim(s.p.best); return a ? [(a.bt - want(a.inf)) / 1e6, a.br / 1e6, s] : null; }; let e = err(T, yaw); if (!e) return { T, yaw, E, miss: best.d, ok: false, ...shot(T, yaw) }; const G = 1;
  for (let k = 0; k < 25; k++) { if (Math.hypot(e[0], e[1]) < 0.002) break; const a = err(T + 1, yaw), b = err(T, yaw + 0.002); if (!a || !b) break; const J = [[a[0] - e[0], (b[0] - e[0]) / 0.002], [a[1] - e[1], (b[1] - e[1]) / 0.002]], x = solve3(J, [-e[0], -e[1]]); if (!x) break; let s = Math.min(1, 90 / Math.abs(x[0]), 0.12 / Math.abs(x[1])) * G, n = null; for (let q = 0; q < 6; q++) { n = err(T + x[0] * s, yaw + x[1] * s); if (n && Math.hypot(n[0], n[1]) < Math.hypot(e[0], e[1])) break; s /= 2; n = null; } if (!n) break; T += x[0] * s; yaw += x[1] * s; e = n; }
  res = e[2]; return { T, yaw, E, ok: Math.hypot(e[0], e[1]) < 0.05 && !res.b.dry, time: res.b.time, end: res.b, best: res.p.best, off: Math.hypot(e[0], e[1]) };
}
