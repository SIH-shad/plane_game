// How one moving thing is squeezed into 29 bytes. Used by the game and by the server.
export const PROTOCOL = 7, BYTES = 29, WORLD = 16384;
export const FLAG = { boost: 1, brake: 2, gun: 4, gear: 8, landed: 16, dead: 32, air: 64, away: 1024, cabin: 32768 }; // bits 7..9 hold the walking state, 11..13 the missile part being carried, 14 open bomb doors, 15 inside a submarine
export const STATES = ['stand', 'walk', 'run', 'swim', 'fall', 'chute'];
const wrap = (v) => ((v % WORLD) + WORLD) % WORLD, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const put24 = (d, o, v) => { v = clamp(Math.round(v), 0, 0xffffff); d.setUint16(o, v >> 8); d.setUint8(o + 2, v & 255); }, get24 = (d, o) => (d.getUint16(o) << 8) | d.getUint8(o + 2);
const K = 0xffffff / WORLD, Q = 511 * Math.SQRT2;

// s: { ride, on, t, x, y, z, q: [x, y, z, w], v: [x, y, z], sx, sy, thr, flags, state, fuel, hp }
export function write(d, o, s) {
  d.setUint8(o, s.ride); d.setUint8(o + 1, s.on); d.setUint16(o + 2, s.t & 0xffff);
  put24(d, o + 4, (s.on ? s.x + 4096 : wrap(s.x)) * K); put24(d, o + 7, (s.y + 600) * 2000); put24(d, o + 10, (s.on ? s.z + 4096 : wrap(s.z)) * K);
  // A rotation has four numbers, but the largest can be worked out from the other three.
  const q = s.q; let m = 0; for (let i = 1; i < 4; i++) if (Math.abs(q[i]) > Math.abs(q[m])) m = i; const f = q[m] < 0 ? -1 : 1; let b = m; for (let i = 0; i < 4; i++) if (i !== m) b = b * 1024 + clamp(Math.round(q[i] * f * Q) + 512, 0, 1023); d.setUint32(o + 13, b);
  for (let i = 0; i < 3; i++) d.setInt16(o + 17 + i * 2, clamp(Math.round(s.v[i] * 50), -32767, 32767));
  d.setInt8(o + 23, clamp(Math.round(s.sx * 127), -127, 127)); d.setInt8(o + 24, clamp(Math.round(s.sy * 127), -127, 127)); d.setUint8(o + 25, clamp(Math.round(s.thr * 255), 0, 255));
  d.setUint16(o + 26, s.flags | (Math.max(0, STATES.indexOf(s.state)) << 7)); d.setUint8(o + 28, (clamp(Math.ceil(s.fuel * 15), 0, 15) << 4) | clamp(Math.ceil(s.hp / 100 * 15), 0, 15));
}
export function read(d, o, s = {}) {
  s.ride = d.getUint8(o); s.on = d.getUint8(o + 1); s.t = d.getUint16(o + 2); const k = s.on ? 4096 : 0;
  s.x = get24(d, o + 4) / K - k; s.y = get24(d, o + 7) / 2000 - 600; s.z = get24(d, o + 10) / K - k;
  let b = d.getUint32(o + 13); const m = Math.floor(b / 1073741824), q = [0, 0, 0, 0]; let sum = 0; for (let i = 3; i >= 0; i--) if (i !== m) { q[i] = ((b & 1023) - 512) / Q; b = Math.floor(b / 1024); sum += q[i] * q[i]; } q[m] = Math.sqrt(Math.max(0, 1 - sum)); s.q = q;
  s.v = [d.getInt16(o + 17) / 50, d.getInt16(o + 19) / 50, d.getInt16(o + 21) / 50]; s.sx = d.getInt8(o + 23) / 127; s.sy = d.getInt8(o + 24) / 127; s.thr = d.getUint8(o + 25) / 255;
  const f = d.getUint16(o + 26); s.flags = f; s.state = STATES[(f >> 7) & 7] || 'stand'; const e = d.getUint8(o + 28); s.fuel = (e >> 4) / 15; s.hp = (e & 15) / 15 * 100; return s;
}
export const near = (v, ref) => ref + (v - ref - WORLD * Math.round((v - ref) / WORLD)); // the copy of v closest to ref
