// Small maths helpers shared by the world, the trees and the towns.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Exactly the same hash the graphics card uses, so trees you see are trees you bump into.
export function hash(x, y) {
  let n = Math.imul(Math.imul(x, 1597334677) ^ Math.imul(y, -482951495), 1597334677) >>> 0;
  n = (n ^ (n >>> 15)) >>> 0; n = Math.imul(n, -2048144777) >>> 0;
  return (n >>> 8) / 16777216;
}
export function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  return mix(mix(hash(i, j), hash(i + 1, j), f), mix(hash(i, j + 1), hash(i + 1, j + 1), f), g);
}
