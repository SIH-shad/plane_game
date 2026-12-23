// The world: one seeded heightmap that repeats forever in every direction.
// No graphics code here, so a multiplayer server can load this same file and
// agree with every player about where the ground is.

export const N = 1024;          // samples per side
export const CELL = 16;         // metres between samples
export const SIZE = N * CELL;   // 16.4 km, then it wraps around

// Direction TO the sun you see in the sky, and to the light that paints the land.
const norm = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
export const SUN = norm([-0.42, 0.155, -0.9]);
export const LIGHT = norm([-0.88, 0.62, -0.28]);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Gradient noise that tiles after P cells. u and v run 0..1 across the world.
function layer(P, rand) {
  const gx = new Float32Array(P * P), gz = new Float32Array(P * P);
  for (let i = 0; i < P * P; i++) {
    const a = rand() * Math.PI * 2;
    gx[i] = Math.cos(a); gz[i] = Math.sin(a);
  }
  return (u, v) => {
    const x = u * P, z = v * P;
    const xf = Math.floor(x), zf = Math.floor(z);
    const fx = x - xf, fz = z - zf;
    const x0 = ((xf % P) + P) % P, z0 = ((zf % P) + P) % P;
    const x1 = x0 + 1 === P ? 0 : x0 + 1, z1 = z0 + 1 === P ? 0 : z0 + 1;
    const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const sz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const a = z0 * P + x0, b = z0 * P + x1, c = z1 * P + x0, d = z1 * P + x1;
    const na = gx[a] * fx + gz[a] * fz;
    const nb = gx[b] * (fx - 1) + gz[b] * fz;
    const nc = gx[c] * fx + gz[c] * (fz - 1);
    const nd = gx[d] * (fx - 1) + gz[d] * (fz - 1);
    const t = na + (nb - na) * sx, w = nc + (nd - nc) * sx;
    return (t + (w - t) * sz) * 1.5;
  };
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

export class World {
  constructor(seed = 7) {
    this.seed = seed;
    this.h = new Float32Array(N * N);       // ground height in metres, sea level is 0
    this.forest = new Float32Array(N * N);  // 0 meadow .. 1 thick forest
    this.lit = new Float32Array(N * N);     // 0 in a mountain's shadow .. 1 in the light
    this.#raise();
    this.#shade();
    this.spawn = this.#findSpawn();
  }

  #raise() {
    const r = rng(this.seed * 7919 + 13);
    const W1 = layer(5, r), W2 = layer(5, r);
    const C = [layer(5, r), layer(10, r), layer(21, r), layer(43, r), layer(90, r)];
    const R = [layer(9, r), layer(19, r), layer(40, r), layer(83, r)];
    const river = layer(7, r), river2 = layer(23, r);
    const F1 = layer(26, r), F2 = layer(70, r);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u0 = i / N, v0 = j / N;
      const u = u0 + W1(u0, v0) * 0.035, v = v0 + W2(u0, v0) * 0.035;
      const land = C[0](u, v) * 0.62 + C[1](u, v) * 0.34 + C[2](u, v) * 0.17
                 + C[3](u, v) * 0.08 + C[4](u, v) * 0.035 + 0.055;
      let h;
      if (land < 0) h = Math.max(-70, land * 260);
      else {
        let ridge = 0, amp = 0.55, carry = 1;
        for (const L of R) {
          let n = 1 - Math.abs(L(u, v)) * 1.5; n = Math.max(0, n); n *= n * carry;
          ridge += n * amp; carry = Math.min(1, n * 1.6); amp *= 0.5;
        }
        const inland = smooth(0.13, 0.46, land);
        h = land * 60 + smooth(0.02, 0.16, land) * (12 + 13 * C[3](u, v)) + inland * ridge * 520;
        // Rivers wind through the low ground and fade out in the mountains.
        const rv = Math.abs(river(u, v) + river2(u, v) * 0.13);
        const cut = (1 - smooth(0.022, 0.062, rv)) * (1 - smooth(0.25, 0.5, inland));
        h = mix(h, -13, cut);
      }
      const k = j * N + i;
      this.h[k] = h;
      const f = F1(u, v) * 0.8 + F2(u, v) * 0.5 + 0.3;
      this.forest[k] = smooth(0.0, 0.22, f) * smooth(2.5, 7, h) * (1 - smooth(190, 270, h));
    }
    // Trees thin out on cliffs.
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const dx = this.h[j * N + ((i + 1) & (N - 1))] - this.h[k];
      const dz = this.h[((j + 1) & (N - 1)) * N + i] - this.h[k];
      this.forest[k] *= 1 - smooth(0.75, 1.15, Math.hypot(dx, dz) / CELL);
    }
  }

  // Long mountain shadows, worked out once because the sun stands still.
  #shade() {
    const flat = Math.hypot(LIGHT[0], LIGHT[2]);
    const dx = LIGHT[0] / flat, dz = LIGHT[2] / flat, rise = LIGHT[1] / flat;
    const M = N / 2, half = new Float32Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const y = Math.max(0, this.h[j * 2 * N + i * 2]);
      let over = -20;
      for (let s = 1; s < 26; s++) {
        const d = s * 1.6;
        const a = Math.round(i * 2 + dx * d) & (N - 1), b = Math.round(j * 2 + dz * d) & (N - 1);
        const o = this.h[b * N + a] - d * CELL * rise - y;
        if (o > over) over = o;
      }
      half[j * M + i] = 1 - smooth(-6, 16, over);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = i >> 1, b = j >> 1, a1 = (a + (i & 1)) & (M - 1), b1 = (b + (j & 1)) & (M - 1);
      this.lit[j * N + i] = (half[b * M + a] + half[b * M + a1] + half[b1 * M + a] + half[b1 * M + a1]) / 4;
    }
  }

  // Ground height anywhere (negative means under water).
  height(x, z) {
    const gx = x / CELL, gz = z / CELL;
    const xf = Math.floor(gx), zf = Math.floor(gz);
    const fx = gx - xf, fz = gz - zf, m = N - 1;
    const i0 = xf & m, i1 = (xf + 1) & m, j0 = (zf & m) * N, j1 = ((zf + 1) & m) * N;
    const h = this.h;
    const a = h[j0 + i0] + (h[j0 + i1] - h[j0 + i0]) * fx;
    const b = h[j1 + i0] + (h[j1 + i1] - h[j1 + i0]) * fx;
    return a + (b - a) * fz;
  }

  forestAt(x, z) { return this.forest[(Math.round(z / CELL) & (N - 1)) * N + (Math.round(x / CELL) & (N - 1))]; }

  // What you would crash into: land or the sea.
  surface(x, z) { return Math.max(0, this.height(x, z)); }

  // Start over open water, facing the sun, with forest on both sides.
  #findSpawn() {
    const fl = Math.hypot(SUN[0], SUN[2]), fx = SUN[0] / fl, fz = SUN[2] / fl;
    const r = rng(this.seed + 99);
    let best = -1e9, out = { x: 0, z: 0 };
    for (let n = 0; n < 6000; n++) {
      const x = r() * SIZE, z = r() * SIZE;
      let s = 0;
      for (let d = -100; d <= 1500; d += 100) s += this.height(x + fx * d, z + fz * d) < -2 ? 1 : -1.6;
      for (let d = 300; d <= 2100; d += 200) for (const w of [-1, 1]) {
        const o = w * (260 + d * 0.33), h = this.height(x + fx * d - fz * o, z + fz * d + fx * o);
        s += h > 4 && h < 130 ? 0.9 : 0;
      }
      for (let d = 3400; d <= 6000; d += 400) s += Math.min(1, this.height(x + fx * d, z + fz * d) / 180) * 0.8;
      if (s > best) { best = s; out = { x, z }; }
    }
    return { ...out, heading: Math.atan2(fx, -fz) };
  }
}
