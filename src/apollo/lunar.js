// Close to the Moon: how it is turned, what an orbit round it looks like, and how to plan the burns that get you there.
import { MU_MOON, R_MOON, MU, RE, D, EPOCH, G0, dot, len, cross, add, sub, mul, unit, clamp, moon, pull, stride, leap, glide } from './heavens.js';
import { follow } from './guide.js';
export const SPSM = { th: 94150, isp: 315 };   // Columbia's engine as it really burned at the Moon: 10,898 kg in 357.5 s for 889 m/s
export const REACH = 66.1e6;                   // inside this distance the Moon matters more than the Earth
export const SITE = { lat: 0.67408, lon: 23.47297, T: 102.75 * 3600 };  // Tranquility Base, and when Eagle landed
const NM = 1852, tilt = 23.4443 * D, eq = ([x, y, z]) => [x, y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)];
// The Moon's own axes among the stars (Cassini's laws): x points at the Earth on average, z to its north pole
let axT = NaN, ax = null; export function moonAxes(t) {
  if (t === axT) return ax; const T = (EPOCH + t / 86400 - 2451545) / 36525, node = (125.0445479 - 1934.1362891 * T) * D + Math.PI, F = (93.2720950 + 483202.0175233 * T - 0.0036539 * T * T) * D, I = 1.54242 * D, cn = Math.cos(node), sn = Math.sin(node), ci = Math.cos(I), si = Math.sin(I);
  const at = (a) => { const x = Math.cos(a), y = Math.sin(a) * ci; return eq([cn * x - sn * y, sn * x + cn * y, Math.sin(a) * si]); }; const z = eq([sn * si, -cn * si, ci]), x = at(F); axT = t; return (ax = { x, y: cross(z, x), z });
}
export const spotAt = (lat, lon, t) => { const A = moonAxes(t), a = lat * D, o = lon * D; return add(add(mul(A.x, Math.cos(a) * Math.cos(o)), A.y, Math.cos(a) * Math.sin(o)), A.z, Math.sin(a)); };
export const spin = (t) => mul(moonAxes(t).z, 2.6617e-6);
// The orbit round the Moon, if nothing else pulled
export function moonOrbit(r, v, t) {
  const m = moon(t, true), q = sub(r, m.p), w = sub(v, m.v), R = len(q), V2 = dot(w, w), h = cross(q, w), H = len(h), E = V2 / 2 - MU_MOON / R, e = Math.sqrt(Math.max(0, 1 + 2 * E * H * H / MU_MOON ** 2)), p = H * H / MU_MOON, A = moonAxes(t), a = -MU_MOON / (2 * E), up = unit(q), x = dot(up, A.x), y = dot(up, A.y), z = dot(up, A.z);
  return { r: q, v: w, R, h: R - R_MOON, V: Math.sqrt(V2), vr: dot(w, up), E, e, a, low: p / (1 + e) - R_MOON, top: e < 1 ? p / (1 - e) - R_MOON : Infinity, period: e < 1 ? 2 * Math.PI * Math.sqrt(a ** 3 / MU_MOON) : Infinity, inc: Math.acos(clamp(dot(h, A.z) / H, -1, 1)) / D, n: mul(h, 1 / H), lat: Math.asin(clamp(z, -1, 1)) / D, lon: Math.atan2(y, x) / D, up };
}
// Is the Moon between you and the Earth?
export function hidden(r, t) { const m = moon(t), d = len(r), u = mul(r, -1 / d), q = sub(m, r), k = dot(q, u); return k > 0 && k < d && Math.sqrt(Math.max(0, dot(q, q) - k * k)) < R_MOON; }
export function shadow(r, t, s) { const m = moon(t), u = unit(sub(s, r)), q = sub(m, r), k = dot(q, u); return k > 0 && Math.sqrt(Math.max(0, dot(q, q) - k * k)) < R_MOON; } // is the Sun hidden behind it?
// Next time the Earth goes out of sight, or comes back
export function radio(r, v, t, far = 9000) { let q = { r, v, t }, was = hidden(r, t); for (let s = 0; s < far; s += 20) { q = glide(q.r, q.v, q.t, 20); if (hidden(q.r, q.t) !== was) return { t: q.t, lost: !was }; } return null; }

// ---------- burns with Columbia's own engine: a fixed direction, and a number for the speed to gain ----------
export const burnTime = (m, dv) => { const u = SPSM.isp * G0; return m * (1 - Math.exp(-dv / u)) * u / SPSM.th; };
// Works through one burn on paper. stop(state) can end it early
export function thrust(s, m, { dir, dv = 1e9 }, stop, most = 700) {
  const u = SPSM.isp * G0, flow = SPSM.th / u; let { r, v, t } = s, n = 0, got = 0, before; const end = Math.min(most, burnTime(m, Math.min(dv, 4000))); let time = 0;
  while (time < end - 1e-9) { const h = Math.min(4, end - time), acc = (r, m, t) => add(pull(r, t), dir, SPSM.th / m), a1 = acc(r, m, t), r2 = add(r, v, h / 2), v2 = add(v, a1, h / 2), a2 = acc(r2, m - flow * h / 2, t + h / 2), v3 = add(v, a2, h), r3 = add(r, v2, h), m3 = m - flow * h; before = { r, v, t, m, time, got }; r = r3; v = v3; got += u * Math.log(m / m3); m = m3; t += h; time += h; if (stop && stop({ r, v, t })) { let a = 0, b = h; for (let i = 0; i < 12; i++) { const k = (a + b) / 2, q = part(before, dir, k); stop(q) ? (b = k) : (a = k); } return part(before, dir, b); } if (n++ > 400) break; }
  return { r, v, t, m, time, got };
}
const part = (b, dir, h) => { const u = SPSM.isp * G0, flow = SPSM.th / u, a1 = add(pull(b.r, b.t), dir, SPSM.th / b.m), r2 = add(b.r, b.v, h / 2), v2 = add(b.v, a1, h / 2), a2 = add(pull(r2, b.t + h / 2), dir, SPSM.th / (b.m - flow * h / 2)), m = b.m - flow * h; return { r: add(b.r, v2, h), v: add(b.v, a2, h), t: b.t + h, m, time: b.time + h, got: b.got + u * Math.log(b.m / m) }; };
// Speed changes were always given in these three directions: forwards along the ground, out of the plane, and down
export const along = (r, v) => { const z = mul(unit(r), -1), y = unit(cross(z, v)), x = cross(y, z); return { x, y, z }; };
export const world = (r, v, [a, b, c]) => { const A = along(r, v); return add(add(mul(A.x, a), A.y, b), A.z, c); };
export const parts = (r, v, d) => { const A = along(r, v); return [dot(d, A.x), dot(d, A.y), dot(d, A.z)]; };

// Where your path would pierce a plane through the Moon, if the Moon did not pull. Missing the Moon is planned with this point.
export function pierce(b) { const { r, v } = b, V2 = dot(v, v), R = len(r), E = V2 / 2 - MU_MOON / R; if (!(E > 0)) return null; const h = cross(r, v), H = len(h), ev = sub(mul(cross(v, h), 1 / MU_MOON), mul(r, 1 / R)), e = len(ev), eh = mul(ev, 1 / e), qh = unit(cross(h, eh)), S = unit(add(mul(eh, 1 / e), qh, Math.sqrt(Math.max(0, 1 - 1 / e / e)))), inf = Math.sqrt(2 * E); return { S, inf, B: mul(unit(cross(S, h)), H / inf) }; }
// The point to aim at: pass `low` metres above the ground, against the turning of the Moon, over the landing place
function wish(p, low) { const L = spotAt(SITE.lat, SITE.lon, SITE.T), z = moonAxes(SITE.T).z, rp = R_MOON + low; let n = unit(cross(p.S, L)); if (dot(n, z) > 0) n = mul(n, -1); return mul(unit(cross(p.S, n)), Math.sqrt(rp * rp + 2 * MU_MOON * rp / (p.inf * p.inf))); }
// A course correction at time T (seconds of the mission clock): the smallest push that does the job
export function planTurn(s, { T, low = 60 * NM }) {
  const a = glide(s.r, s.v, s.t, T - s.t); let d = [0, 0, 0], best = null; const shot = (d) => { const f = follow(a.r, add(a.v, d), a.t, 5), p = f.best && pierce(f.best); if (!p) return null; const w = wish(p, low), e = sub(p.B, w), t1 = unit(cross(p.S, [0, 0, 1])), t2 = cross(p.S, t1); return { e: [dot(e, t1) / 1e6, dot(e, t2) / 1e6], f, off: len(e) }; };
  let q = shot(d); const from = q; if (!q) return { ok: false }; for (let i = 0; i < 12 && q.off > 300; i++) { const J = [[], []]; for (let k = 0; k < 3; k++) { const e = d.slice(); e[k] += 0.05; const x = shot(e); if (!x) return { ok: false }; J[0][k] = (x.e[0] - q.e[0]) / 0.05; J[1][k] = (x.e[1] - q.e[1]) / 0.05; } const g = [dot(J[0], J[0]), dot(J[0], J[1]), dot(J[1], J[1])], det = g[0] * g[2] - g[1] * g[1], l0 = (-q.e[0] * g[2] + q.e[1] * g[1]) / det, l1 = (-q.e[1] * g[0] + q.e[0] * g[1]) / det; let u = add(mul(J[0], l0), J[1], l1), n = null; const c = Math.min(1, 60 / (len(u) || 1)); u = mul(u, c); for (let j = 0; j < 6; j++) { n = shot(add(d, u)); if (n && n.off < q.off) break; n = null; u = mul(u, 0.5); } if (!n) break; d = add(d, u); q = n; }
  const dv = len(d); return { ok: q.off < 30e3, T, dv, dir: dv > 1e-6 ? mul(d, 1 / dv) : unit(a.v), xyz: parts(a.r, a.v, d), at: a, was: from.f.best, pass: q.f.best, off: q.off };
}
const flat = (q) => { const o = moonOrbit(q.r, q.v, q.t), go = unit(cross(o.n, o.up)); return { o, go }; };
// Slowing down behind the Moon. After the burn you go round between `low` and `top`
export function planCatch(s, m, { low = 60 * NM, top = 169.7 * NM } = {}) {
  const f = follow(s.r, s.v, s.t, 5), b = f.best; if (!b || b.low < 40e3) return { ok: false, why: 'low', pass: b }; if (b.low > 3e6) return { ok: false, why: 'far', pass: b }; const want = clamp(b.low, 80e3, 3e6), far = Math.max(top, want + 203e3), L = want, near = glide(s.r, s.v, s.t, b.t - s.t - 900), P = glide(near.r, near.v, near.t, b.t - near.t), F = flat(P), back = mul(F.go, -1), up = F.o.up;
  const shot = (T, a) => { const q = glide(near.r, near.v, near.t, T - near.t), dir = unit(add(mul(back, Math.cos(a)), up, Math.sin(a))), e = thrust(q, m, { dir }, (z) => { const o = moonOrbit(z.r, z.v, z.t); return o.e < 1 && o.top <= far; }, 900), o = moonOrbit(e.r, e.v, e.t); return { q, dir, e, o, x: [(o.low - L) / 1e4, o.vr / 10] }; };
  let T = b.t - 185, a = 0, q = shot(T, a); for (let i = 0; i < 25 && Math.hypot(...q.x) > 0.004; i++) { const u = shot(T + 2, a), w = shot(T, a + 0.004), J = [[(u.x[0] - q.x[0]) / 2, (w.x[0] - q.x[0]) / 0.004], [(u.x[1] - q.x[1]) / 2, (w.x[1] - q.x[1]) / 0.004]], det = J[0][0] * J[1][1] - J[0][1] * J[1][0]; let dT = (-q.x[0] * J[1][1] + q.x[1] * J[0][1]) / det, da = (-q.x[1] * J[0][0] + q.x[0] * J[1][0]) / det, n = null, k = Math.min(1, 60 / Math.abs(dT), 0.1 / Math.abs(da)); for (let j = 0; j < 7; j++) { n = shot(T + dT * k, a + da * k); if (Math.hypot(...n.x) < Math.hypot(...q.x)) break; n = null; k /= 2; } if (!n) break; T += dT * k; a += da * k; q = n; }
  return { ok: Math.hypot(...q.x) < 0.3, T, dir: q.dir, dv: q.e.got, time: q.e.time, xyz: parts(moonOrbit(q.q.r, q.q.v, T).r, moonOrbit(q.q.r, q.q.v, T).v, mul(q.dir, q.e.got)), at: q.q, end: q.e, o: q.o, tip: a, pass: b, head: mul(up, -1) };
}
// The next lowest point after time `after`
export function lowest(s, after) { let q = glide(s.r, s.v, s.t, Math.max(0, after - s.t)), o = moonOrbit(q.r, q.v, q.t), was = o.vr; for (let i = 0; i < 400; i++) { const n = glide(q.r, q.v, q.t, 30), k = moonOrbit(n.r, n.v, n.t).vr; if (was < 0 && k >= 0) return glide(q.r, q.v, q.t, 30 * was / (was - k)); was = k; q = n; } return q; }
// Making the orbit almost round
export function planRound(s, m, { after, low = 54.5 * NM, top = 66.1 * NM } = {}) {
  const now = moonOrbit(s.r, s.v, s.t), P = lowest(s, after ?? s.t + now.period * 1.55), L = Math.min(low, now.low - 1500), H = Math.max(top, L + 15e3), shot = (dT) => { const q = glide(s.r, s.v, s.t, P.t + dT - s.t), F = flat(q), dir = mul(F.go, -1), e = thrust(q, m, { dir }, (z) => moonOrbit(z.r, z.v, z.t).top <= H, 200), o = moonOrbit(e.r, e.v, e.t); return { q, dir, e, o, up: F.o.up, x: o.low - L }; };
  let a = -900, b = -8, q = shot(b); if (shot(a).x < 0 && q.x > 0) for (let i = 0; i < 18; i++) { const k = (a + b) / 2; q = shot(k); q.x < 0 ? (a = k) : (b = k); if (Math.abs(q.x) < 60) break; } return { ok: q.o.low > 15e3 && q.e.got > 0, T: q.q.t, dir: q.dir, dv: q.e.got, time: q.e.time, at: q.q, end: q.e, o: q.o, xyz: parts(moonOrbit(q.q.r, q.q.v, q.q.t).r, moonOrbit(q.q.r, q.q.v, q.q.t).v, mul(q.dir, q.e.got)), head: mul(q.up, -1) };
}
// What would happen with other numbers? shift: seconds later, more: times as long, pitch: radians
export function whatIf(s, m, B, { shift = 0, more = 1, pitch = 0 } = {}) { const q = glide(s.r, s.v, s.t, Math.max(0, B.T + shift - s.t)), up = unit(sub(q.r, B.kind === 'mcc' || B.kind === 'evade' ? [0, 0, 0] : moon(q.t))), side = unit(cross(B.dir, up)), c = unit(cross(side, B.dir)), dir = unit(add(mul(B.dir, Math.cos(pitch)), c, Math.sin(pitch))), e = thrust(q, m, { dir, dv: B.dv * more }, (z) => len(sub(z.r, moon(z.t))) < R_MOON, 900), o = moonOrbit(e.r, e.v, e.t); return { dir, T: B.T + shift, dv: B.dv * more, end: e, o, hit: o.R < R_MOON + 100 }; }
void MU; void RE; void stride; void leap;
