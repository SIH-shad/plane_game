// Real space physics. Metres, seconds, kilograms. Nothing here is scaled down.
// Axes: z points north along the Earth's axis, x and y lie in the equator and do not turn with the Earth.
export const MU = 3.986004418e14;       // Earth's gravity: G times its mass
export const RE = 6378137;              // radius of the Earth at the equator, where we launch (as a perfect ball)
export const DAY = 86164.0905;          // one turn of the Earth against the stars
export const SPIN = 2 * Math.PI / DAY;
export const G0 = 9.80665;              // standard gravity, used in engine figures
export const HOME = { lon: 90 };        // our islands: on the equator, 90 degrees east

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.sqrt(dot(a, a));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], unit = (a) => mul(a, 1 / (len(a) || 1));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- the air: US Standard Atmosphere 1976 ----------
const LAYERS = [[0, 288.15, -0.0065, 101325], [11000, 216.65, 0, 22632.06], [20000, 216.65, 0.001, 5474.889], [32000, 228.65, 0.0028, 868.0187], [47000, 270.65, 0, 110.9063], [51000, 270.65, -0.0028, 66.93887], [71000, 214.65, -0.002, 3.95642]];
const HIGH = [[86, 6.958e-6], [90, 3.416e-6], [100, 5.604e-7], [110, 9.708e-8], [120, 2.222e-8], [130, 8.152e-9], [140, 3.831e-9], [150, 2.076e-9], [160, 1.233e-9], [180, 5.194e-10], [200, 2.541e-10], [250, 6.073e-11], [300, 1.916e-11], [350, 7.014e-12], [400, 2.803e-12], [450, 1.184e-12], [500, 5.215e-13], [600, 1.137e-13], [700, 3.070e-14], [800, 1.136e-14], [1000, 3.561e-15]];
export function air(h) { // height in metres: density, pressure, speed of sound
  if (h < 0) h = 0;
  if (h < 86000) { const H = h * 6356766 / (6356766 + h); let L = LAYERS[0]; for (const q of LAYERS) if (H >= q[0]) L = q; const [b, Tb, a, Pb] = L, T = Tb + a * (H - b), p = a ? Pb * Math.pow(Tb / T, 0.0341631947 / a) : Pb * Math.exp(-0.0341631947 * (H - b) / Tb); return { rho: p / (287.05287 * T), p, c: Math.sqrt(1.4 * 287.05287 * T) }; }
  const k = h / 1000; if (k >= 1000) return { rho: 0, p: 0, c: 300 }; let i = 0; while (HIGH[i + 1][0] < k) i++; const [a, ra] = HIGH[i], [b, rb] = HIGH[i + 1], rho = Math.exp(Math.log(ra) + (Math.log(rb) - Math.log(ra)) * (k - a) / (b - a)); return { rho, p: 0, c: 300 };
}

// ---------- orbits ----------
// Everything about the orbit through position r with velocity v
export function orbit(r, v) {
  const R = len(r), V2 = dot(v, v), vr = dot(r, v) / R, h = cross(r, v), H = len(h), E = V2 / 2 - MU / R, a = -MU / (2 * E), ev = add(mul(cross(v, h), 1 / MU), r, -1 / R), e = len(ev), p = H * H / MU;
  return { a, e, vr, H, h, ev, inc: Math.acos(clamp(h[2] / (H || 1), -1, 1)), top: e < 1 ? a * (1 + e) - RE : Infinity, bottom: p / (1 + e) - RE, period: e < 1 ? 2 * Math.PI * Math.sqrt(a * a * a / MU) : Infinity };
}
const stumpff = (z) => { if (z > 1e-6) { const s = Math.sqrt(z); return [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (z * s)]; } if (z < -1e-6) { const s = Math.sqrt(-z); return [(Math.cosh(s) - 1) / -z, (Math.sinh(s) - s) / (-z * s)]; } return [0.5 - z / 24, 1 / 6 - z / 120]; };
// Where a body is after dt seconds when only gravity acts on it (Kepler's problem, universal variables)
export function coast(r, v, dt) {
  const r0 = len(r), alpha = 2 / r0 - dot(v, v) / MU, k = Math.sqrt(MU), vr = dot(r, v) / r0; if (alpha > 0) { const T = 2 * Math.PI / (k * Math.pow(alpha, 1.5)); dt -= T * Math.floor(dt / T); } if (!dt) return { r: r.slice(), v: v.slice() };
  let x = alpha > 0 ? k * alpha * dt : Math.sign(dt) * k * Math.abs(dt) / r0 / (1 + Math.abs(dt) * k / Math.pow(r0, 1.5)), C, S, z; if (alpha > 0) { const s = 2 * Math.PI / Math.sqrt(alpha); let lo = 0, hi = s; // always converges: the time grows with x
    const F = (x) => { z = alpha * x * x; [C, S] = stumpff(z); return r0 * vr / k * x * x * C + (1 - alpha * r0) * x * x * x * S + r0 * x - k * dt; }, D = (x) => r0 * vr / k * x * (1 - z * S) + (1 - alpha * r0) * x * x * C + r0;
    for (let i = 0; i < 60; i++) { const f = F(x); if (f > 0) hi = x; else lo = x; let n = x - f / D(x); if (!(n > lo && n < hi)) n = (lo + hi) / 2; if (Math.abs(n - x) < 1e-9 * s) { x = n; break; } x = n; } F(x);
  } else for (let i = 0; i < 80; i++) { z = alpha * x * x; [C, S] = stumpff(z); const f = r0 * vr / k * x * x * C + (1 - alpha * r0) * x * x * x * S + r0 * x - k * dt, d = r0 * vr / k * x * (1 - z * S) + (1 - alpha * r0) * x * x * C + r0, n = f / d; x -= n; if (Math.abs(n) < 1e-7) break; }
  z = alpha * x * x; [C, S] = stumpff(z); const f = 1 - x * x / r0 * C, g = dt - x * x * x * S / k, rn = add(mul(r, f), v, g), R = len(rn), fd = k / (R * r0) * (alpha * x * x * x * S - x), gd = 1 - x * x / R * C; return { r: rn, v: add(mul(r, fd), v, gd) };
}
// Seconds until the highest (or lowest) point
export function toTop(r, v, low = false) {
  const o = orbit(r, v); if (o.e >= 1) return low && o.vr < 0 ? NaN : Infinity; if (o.e < 1e-9) return 0; const R = len(r), cE = (1 - R / o.a) / o.e, sE = dot(r, v) / (o.e * Math.sqrt(MU * o.a)); let M = Math.atan2(sE, cE) - o.e * sE; const n = Math.sqrt(MU / (o.a ** 3)), goal = low ? 0 : Math.PI; let d = goal - M; const T = 2 * Math.PI; d -= T * Math.floor(d / T); if (T - d < 1e-7) d = 0; return d / n;
}
export const circular = (h) => Math.sqrt(MU / (RE + h));

// ---------- over which place on the ground ----------
export const site = (S) => { const a = SPIN * S; return { r: [RE * Math.cos(a), RE * Math.sin(a), 0], v: [-RE * SPIN * Math.sin(a), RE * SPIN * Math.cos(a), 0] }; };
export const fixed = (r, S) => { const a = -SPIN * S, c = Math.cos(a), s = Math.sin(a); return [r[0] * c - r[1] * s, r[0] * s + r[1] * c, r[2]]; }; // turns with the Earth; x points at our islands
const wrap = (d) => d - 360 * Math.round(d / 360);
export const below = (r, S) => { const f = fixed(r, S); return { lat: Math.asin(clamp(f[2] / len(f), -1, 1)) * 180 / Math.PI, lon: wrap(Math.atan2(f[1], f[0]) * 180 / Math.PI + HOME.lon) }; };
// Seen from our islands: how high above the horizon, which way, how far
export function seen(r, S) { const f = fixed(r, S), d = [f[0] - RE, f[1], f[2]], L = len(d); return { up: Math.asin(clamp(d[0] / L, -1, 1)) * 180 / Math.PI, az: (Math.atan2(d[1], d[2]) * 180 / Math.PI + 360) % 360, dist: L, dir: { x: d[1] / L, y: d[0] / L, z: -d[2] / L } }; }
