// Where the Earth, the Moon and the Sun are, and how they pull. Metres, seconds, kilograms. Nothing is scaled down.
// Axes: z points north along the Earth's axis, x points at the spring point among the stars. They do not turn with the Earth.
// Time t is in seconds after 16 July 1969, 13:32:00 universal time: the moment Apollo 11 left the ground.
import { air } from '../sim/orbit.js';
export const MU = 3.986004418e14, MU_MOON = 4.9028e12, MU_SUN = 1.32712440018e20;   // gravity times mass
export const RE = 6378137, FLAT = 1 / 298.257223563, J2 = 1.08262668e-3, R_MOON = 1737400, SPIN = 7.292115e-5, G0 = 9.80665;
export const PAD = { lat: 28.608422, lon: -80.604133 };     // Kennedy Space Center, launch complex 39, pad A
export const EPOCH = Date.UTC(1969, 6, 16, 13, 32, 0) / 864e5 + 2440587.5, D = Math.PI / 180;
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.sqrt(dot(a, a)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], unit = (a) => mul(a, 1 / (len(a) || 1)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// How far the Earth has turned (Greenwich against the stars)
const G00 = (() => { const d = EPOCH - 2451545, T = d / 36525; return (((280.46061837 + 360.98564736629 * d + 0.000387933 * T * T) % 360) + 360) % 360 * D; })();
export const turned = (t) => G00 + SPIN * t;
export const fixed = (r, t) => { const a = -turned(t), c = Math.cos(a), s = Math.sin(a); return [r[0] * c - r[1] * s, r[0] * s + r[1] * c, r[2]]; };   // axes that turn with the Earth
export const free = (r, t) => { const a = turned(t), c = Math.cos(a), s = Math.sin(a); return [r[0] * c - r[1] * s, r[0] * s + r[1] * c, r[2]]; };
// A place on the Earth. The Earth is a little flat at the poles.
export function place(lat, lon, h = 0) { const p = lat * D, l = lon * D, e2 = FLAT * (2 - FLAT), n = RE / Math.sqrt(1 - e2 * Math.sin(p) ** 2); return [(n + h) * Math.cos(p) * Math.cos(l), (n + h) * Math.cos(p) * Math.sin(l), (n * (1 - e2) + h) * Math.sin(p)]; }
export function where(r, t) { const f = fixed(r, t), e2 = FLAT * (2 - FLAT), p = Math.hypot(f[0], f[1]); let lat = Math.atan2(f[2], p * (1 - e2)), h = 0; for (let i = 0; i < 4; i++) { const n = RE / Math.sqrt(1 - e2 * Math.sin(lat) ** 2); h = p > 1 ? p / Math.cos(lat) - n : Math.abs(f[2]) - RE; lat = Math.atan2(f[2], p * (1 - e2 * n / (n + h))); } return { lat: lat / D, lon: Math.atan2(f[1], f[0]) / D, h }; }
export const height = (r) => { const R = len(r), s = r[2] / R; return R - RE * (1 - FLAT * s * s * (1 + 1.5 * FLAT * (1 - s * s))); };   // quick, good to a few metres
export const wind = (r) => [-SPIN * r[1], SPIN * r[0], 0];   // the air turns with the Earth

// ---------- the Moon (J. Meeus, Astronomical Algorithms, chapter 47: the largest terms, good to about twenty kilometres) ----------
const LR = [0, 0, 1, 0, 6288774, -20905355, 2, 0, -1, 0, 1274027, -3699111, 2, 0, 0, 0, 658314, -2955968, 0, 0, 2, 0, 213618, -569925, 0, 1, 0, 0, -185116, 48888, 0, 0, 0, 2, -114332, -3149, 2, 0, -2, 0, 58793, 246158, 2, -1, -1, 0, 57066, -152138, 2, 0, 1, 0, 53322, -170733, 2, -1, 0, 0, 45758, -204586, 0, 1, -1, 0, -40923, -129620, 1, 0, 0, 0, -34720, 108743, 0, 1, 1, 0, -30383, 104755, 2, 0, 0, -2, 15327, 10321, 0, 0, 1, 2, -12528, 0, 0, 0, 1, -2, 10980, 79661, 4, 0, -1, 0, 10675, -34782, 0, 0, 3, 0, 10034, -23210, 4, 0, -2, 0, 8548, -21636, 2, 1, -1, 0, -7888, 24208, 2, 1, 0, 0, -6766, 30824, 1, 0, -1, 0, -5163, -8379, 1, 1, 0, 0, 4987, -16675, 2, -1, 1, 0, 4036, -12831, 2, 0, 2, 0, 3994, -10445, 4, 0, 0, 0, 3861, -11650, 2, 0, -3, 0, 3665, 14403, 0, 1, -2, 0, -2689, -7003, 2, 0, -1, 2, -2602, 0, 2, -1, -2, 0, 2390, 10056, 1, 0, 1, 0, -2348, 6322, 2, -2, 0, 0, 2236, -9884];
const LB = [0, 0, 0, 1, 5128122, 0, 0, 1, 1, 280602, 0, 0, 1, -1, 277693, 2, 0, 0, -1, 173237, 2, 0, -1, 1, 55413, 2, 0, -1, -1, 46271, 2, 0, 0, 1, 32573, 0, 0, 2, 1, 17198, 2, 0, 1, -1, 9266, 0, 0, 2, -1, 8822, 2, -1, 0, -1, 8216, 2, 0, -2, -1, 4324, 2, 0, 1, 1, 4200, 2, 1, 0, -1, -3359];
export function moonAngles(jd) {
  const T = (jd - 2451545) / 36525, L = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T, d = (297.8501921 + 445267.1114034 * T - 0.0018819 * T * T) * D, M = (357.5291092 + 35999.0502909 * T) * D, m = (134.9633964 + 477198.8675055 * T + 0.0087414 * T * T) * D, F = (93.2720950 + 483202.0175233 * T - 0.0036539 * T * T) * D, E = 1 - 0.002516 * T;
  let l = 0, r = 0, b = 0; for (let i = 0; i < LR.length; i += 6) { const a = LR[i] * d + LR[i + 1] * M + LR[i + 2] * m + LR[i + 3] * F, k = E ** Math.abs(LR[i + 1]); l += LR[i + 4] * k * Math.sin(a); r += LR[i + 5] * k * Math.cos(a); } for (let i = 0; i < LB.length; i += 5) b += LB[i + 4] * E ** Math.abs(LB[i + 1]) * Math.sin(LB[i] * d + LB[i + 1] * M + LB[i + 2] * m + LB[i + 3] * F);
  const A1 = (119.75 + 131.849 * T) * D, A2 = (53.09 + 479264.290 * T) * D, A3 = (313.45 + 481266.484 * T) * D, Lr = L * D; l += 3958 * Math.sin(A1) + 1962 * Math.sin(Lr - F) + 318 * Math.sin(A2); b += -2235 * Math.sin(Lr) + 382 * Math.sin(A3) + 175 * Math.sin(A1 - F) + 175 * Math.sin(A1 + F) + 127 * Math.sin(Lr - m) - 115 * Math.sin(Lr + m);
  return { lon: L + l / 1e6, lat: b / 1e6, dist: 385000560 + r };
}
const tilt = (jd) => (23.4392911 - 0.0130042 * (jd - 2451545) / 36525) * D, toEq = (lon, lat, R, e) => { const x = Math.cos(lat) * Math.cos(lon), y = Math.cos(lat) * Math.sin(lon), z = Math.sin(lat); return [R * x, R * (y * Math.cos(e) - z * Math.sin(e)), R * (y * Math.sin(e) + z * Math.cos(e))]; };
const moonAt = (jd) => { const q = moonAngles(jd); return toEq(q.lon * D, q.lat * D, q.dist, tilt(jd)); };
const knots = new Map(), H = 3600, knot = (i) => { let k = knots.get(i); if (!k) { const jd = EPOCH + i * H / 86400, e = 60 / 86400, a = moonAt(jd - e), b = moonAt(jd + e); k = { p: moonAt(jd), v: mul(sub(b, a), 1 / 120) }; knots.set(i, k); if (knots.size > 4000) knots.delete(knots.keys().next().value); } return k; };
export function moon(t, vel) { // smooth curve through one point an hour
  const i = Math.floor(t / H), s = t / H - i, a = knot(i), b = knot(i + 1), s2 = s * s, s3 = s2 * s, h0 = 2 * s3 - 3 * s2 + 1, h1 = (s3 - 2 * s2 + s) * H, h2 = 3 * s2 - 2 * s3, h3 = (s3 - s2) * H, o = [0, 0, 0]; for (let k = 0; k < 3; k++) o[k] = a.p[k] * h0 + a.v[k] * h1 + b.p[k] * h2 + b.v[k] * h3; if (!vel) return o;
  const d0 = (6 * s2 - 6 * s) / H, d1 = 3 * s2 - 4 * s + 1, d3 = 3 * s2 - 2 * s, v = [0, 0, 0]; for (let k = 0; k < 3; k++) v[k] = a.p[k] * d0 + a.v[k] * d1 - b.p[k] * d0 + b.v[k] * d3; return { p: o, v };
}
export function sun(t) { const jd = EPOCH + t / 86400, T = (jd - 2451545) / 36525, M = (357.52911 + 35999.05029 * T) * D, C = (1.914602 - 0.004817 * T) * Math.sin(M) + 0.019993 * Math.sin(2 * M), L = (280.46646 + 36000.76983 * T + C) * D, R = 1.495978707e11 * (1.000001018 * (1 - 0.016708634 ** 2)) / (1 + 0.016708634 * Math.cos(M + C * D)); return toEq(L, 0, R, tilt(jd)); }

// ---------- the pull of all three ----------
let sunT = -1e18, sunP = null;
export function pull(r, t) {
  const R2 = dot(r, r), R = Math.sqrt(R2), k = -MU / (R2 * R), q = 1.5 * J2 * RE * RE / R2, z2 = 5 * r[2] * r[2] / R2, a = [r[0] * k * (1 + q * (1 - z2)), r[1] * k * (1 + q * (1 - z2)), r[2] * k * (1 + q * (3 - z2))]; if (Math.abs(t - sunT) > 1800) { sunT = t; sunP = sun(t); }
  const M = moon(t); for (const [P, mu] of [[M, MU_MOON], [sunP, MU_SUN]]) { const x = P[0] - r[0], y = P[1] - r[1], z = P[2] - r[2], d3 = (x * x + y * y + z * z) ** 1.5, p3 = (P[0] * P[0] + P[1] * P[1] + P[2] * P[2]) ** 1.5; a[0] += mu * (x / d3 - P[0] / p3); a[1] += mu * (y / d3 - P[1] / p3); a[2] += mu * (z / d3 - P[2] / p3); } return a;
}
// Free flight with the engines off. Small steps where gravity changes quickly, long ones far out.
export const stride = (r, t) => { const R = len(r), M = moon(t), m = Math.hypot(r[0] - M[0], r[1] - M[1], r[2] - M[2]); return clamp(Math.min(Math.sqrt(R * R * R / MU), Math.sqrt(m * m * m / MU_MOON)) * 0.036, 2, 1800); };
export function leap(r, v, t, h) { // Runge-Kutta, fourth order
  const a1 = pull(r, t), r2 = add(r, v, h / 2), v2 = add(v, a1, h / 2), a2 = pull(r2, t + h / 2), r3 = add(r, v2, h / 2), v3 = add(v, a2, h / 2), a3 = pull(r3, t + h / 2), r4 = add(r, v3, h), v4 = add(v, a3, h), a4 = pull(r4, t + h), k = h / 6;
  return { r: [r[0] + k * (v[0] + 2 * v2[0] + 2 * v3[0] + v4[0]), r[1] + k * (v[1] + 2 * v2[1] + 2 * v3[1] + v4[1]), r[2] + k * (v[2] + 2 * v2[2] + 2 * v3[2] + v4[2])], v: [v[0] + k * (a1[0] + 2 * a2[0] + 2 * a3[0] + a4[0]), v[1] + k * (a1[1] + 2 * a2[1] + 2 * a3[1] + a4[1]), v[2] + k * (a1[2] + 2 * a2[2] + 2 * a3[2] + a4[2])] };
}
export function glide(r, v, t, dt, each) { const end = t + dt; let q = { r, v }; while (t < end - 1e-6) { const h = Math.min(stride(q.r, t), end - t); q = leap(q.r, q.v, t, h); t += h; if (each && each(q, t) === false) break; } return { ...q, t }; }
// The orbit you would follow if only the Earth pulled
export function orbit(r, v) { const R = len(r), V2 = dot(v, v), h = cross(r, v), hh = len(h), E = V2 / 2 - MU / R, a = -MU / (2 * E), e = Math.sqrt(Math.max(0, 1 + 2 * E * hh * hh / (MU * MU))), p = hh * hh / MU; return { a, e, E, inc: Math.acos(h[2] / hh) / D, low: p / (1 + e) - RE, top: e < 1 ? p / (1 - e) - RE : Infinity, period: e < 1 ? 2 * Math.PI * Math.sqrt(a ** 3 / MU) : Infinity, h }; }
export { air };
