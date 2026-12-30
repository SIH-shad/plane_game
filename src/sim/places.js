// Puts airports, towns, ports, petrol stations, roads and bridges on the islands,
// and reshapes the ground so they fit. Everything comes from the world seed.
import { rng, smooth, mix, clamp } from './noise.js';
import { N, CELL, SIZE } from './grid.js';
import { planForts } from './forts.js';
import { planCentre } from './centre.js';

const RIVERS = ['PADMA', 'JAMUNA', 'MEGHNA', 'SURMA', 'TEESTA', 'RUPSHA', 'KARNAPHULI', 'TITAS', 'GORAI', 'BHAIRAB', 'TURAG', 'MADHUMATI'];
export const gap = (d) => d - SIZE * Math.round(d / SIZE);            // shortest way round the world
export const RUNWAY = { v: -90, half: 480, wide: 18 };                 // in an airport's own coordinates
export const ROAD = 5.2;                                               // half the width of a road
export const RN = 4096;                                                // detail of the road picture

// A place has its own axes: u runs along its heading, v points to its right.
export const spot = (p, u, v) => ({ x: p.x + Math.sin(p.heading) * u + Math.cos(p.heading) * v, z: p.z - Math.cos(p.heading) * u + Math.sin(p.heading) * v });
export const local = (p, x, z) => { const dx = gap(x - p.x), dz = gap(z - p.z); return { u: dx * Math.sin(p.heading) - dz * Math.cos(p.heading), v: dx * Math.cos(p.heading) + dz * Math.sin(p.heading) }; };

export function plan(world) {
  const r = rng(world.seed * 31 + 5), H = (x, z) => world.height(x, z), h = world.h, m = N - 1;
  const names = [...RIVERS]; const name = () => names.splice(Math.floor(r() * names.length), 1)[0] || 'ISLAND';
  const far = (list, x, z, d) => list.every((o) => Math.hypot(gap(o.x - x), gap(o.z - z)) > d);
  // Visit every height sample within `reach` metres of a point.
  const around = (x, z, reach, fn) => {
    const i0 = Math.floor((x - reach) / CELL), i1 = Math.ceil((x + reach) / CELL), j0 = Math.floor((z - reach) / CELL), j1 = Math.ceil((z + reach) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn((j & m) * N + (i & m), i * CELL, j * CELL);
  };

  // ---------- airports: long flat ground with a clear way in ----------
  const bases = [];
  for (let n = 0; n < 5; n++) {
    let best = -1e9, pick = null;
    for (let t = 0; t < 2600; t++) {
      const b = { x: r() * SIZE, z: r() * SIZE, heading: r() * Math.PI * 2 };
      if (H(b.x, b.z) < 4 || H(b.x, b.z) > 95 || !far(bases, b.x, b.z, 4300)) continue;
      let sum = 0, low = 0, k = 0; const hs = [];
      for (let u = -560; u <= 560; u += 112) for (let v = -150; v <= 190; v += 85) { const p = spot(b, u, v), y = H(p.x, p.z); hs.push(y); sum += Math.max(0, y); k++; if (y < 1) low++; }
      const y = clamp(sum / k, 7, 80); let s = -low * 5; for (const q of hs) s -= Math.abs(Math.max(q, -10) - y) * 0.5;
      for (const e of [-1, 1]) for (let d = 750; d < 2600; d += 230) { const p = spot(b, e * d, RUNWAY.v); s -= Math.max(0, H(p.x, p.z) - y - (d - 600) * 0.07) * 0.8; }
      if (s > best) { best = s; pick = { ...b, y }; }
    }
    if (!pick) break;
    pick.kind = 'base'; pick.r = 620; bases.push(pick);
    around(pick.x, pick.z, 950, (i, x, z) => {
      const { u, v } = local(pick, x, z), out = Math.hypot(Math.max(0, Math.abs(u) - 560), Math.max(0, Math.abs(v - 10) - 185));
      h[i] = mix(h[i], pick.y, 1 - smooth(0, 250, out));
    });
  }

  // ---------- towns near the coast, each with a port if the water is deep enough ----------
  const towns = [], ports = [];
  const shore = (x, z) => {
    let best = null;
    for (let a = 0; a < 56; a++) {
      const dx = Math.sin(a / 56 * 6.2832), dz = -Math.cos(a / 56 * 6.2832); let d = 170;
      while (d < 1100 && H(x + dx * d, z + dz * d) > 1.6) d += 12;
      if (d >= 1100 || (best && d > best.d)) continue;
      let ok = true; for (let e = 110; e <= 900; e += 60) if (H(x + dx * (d + e), z + dz * (d + e)) > -5) { ok = false; break; }
      if (ok) best = { d, x: x + dx * d, z: z + dz * d, heading: Math.atan2(dx, -dz) };
    }
    return best;
  };
  for (let n = 0; n < 7; n++) {
    let best = -1e9, pick = null;
    for (let t = 0; t < 900; t++) {
      const x = r() * SIZE, z = r() * SIZE, y = H(x, z); if (y < 5 || y > 60 || !far(bases, x, z, 1500) || !far(towns, x, z, 2700)) continue;
      let s = 0; for (let a = 0; a < 12; a++) for (const d of [80, 170]) { const q = H(x + Math.sin(a / 2) * d, z + Math.cos(a / 2) * d); s -= Math.abs(q - y) + (q < 2 ? 14 : 0); }
      if (s < best - 260) continue; const p = shore(x, z); s += p ? 260 - p.d * 0.12 : 0;
      if (s > best) { best = s; pick = { x, z, y: Math.max(5, y), heading: p ? p.heading : r() * 6.28, port: p }; }
    }
    if (!pick) break;
    pick.kind = 'town'; pick.r = 260; towns.push(pick);
    around(pick.x, pick.z, 400, (i, x, z) => { const d = Math.hypot(x - pick.x, z - pick.z); h[i] = mix(h[i], mix(h[i], pick.y, 0.88), 1 - smooth(175, 390, d)); });
  }
  // One more town within a short drive of each airport that has none yet
  const r2 = rng(world.seed * 211 + 7), MORE = ['ATRAI', 'KARATOA', 'MAHANANDA', 'DHALESHWARI', 'SANGU'], extra = [];
  for (const b of bases) { if (!far(towns, b.x, b.z, 2300)) continue; let best = -1e9, pick = null;
    for (let t = 0; t < 1500; t++) { const a = r2() * 6.2832, d = 1250 + r2() * 1100, x = b.x + Math.sin(a) * d, z = b.z + Math.cos(a) * d, y = H(x, z), q = local(b, x, z); if (y < 5 || y > 90 || (Math.abs(q.v + 90) < 420) || !far(bases, x, z, 1200) || !far(towns, x, z, 1500)) continue; let s = 0; for (let k = 0; k < 12; k++) for (const e of [80, 170]) { const w = H(x + Math.sin(k / 2) * e, z + Math.cos(k / 2) * e); s -= Math.abs(w - y) + (w < 2 ? 14 : 0); } if (s > best) { best = s; pick = { x, z, y, heading: r2() * 6.28 }; } }
    if (!pick) continue; pick.kind = 'town'; pick.r = 260; pick.name = MORE[extra.length]; extra.push(pick); towns.push(pick); around(pick.x, pick.z, 400, (i, x, z) => { const d = Math.hypot(x - pick.x, z - pick.z); h[i] = mix(h[i], mix(h[i], pick.y, 0.88), 1 - smooth(175, 390, d)); }); }
  for (const b of bases) b.name = `${name()} AIRPORT`;
  for (const t of towns) {
    const nm = t.name || name(); t.name = nm; if (!t.port) continue;
    const p = { ...t.port, kind: 'port', name: `${nm} PORT`, y: 2.4, long: 96, r: 190 }; ports.push(p); t.port = p;
    const dig = (u, v, reach, deep) => { const c = spot(p, u, v); around(c.x, c.z, reach + 60, (i, x, z) => { const d = Math.hypot(x - c.x, z - c.z); h[i] = Math.min(h[i], mix(-deep, h[i], smooth(reach, reach + 60, d))); }); };
    dig(150, 0, 90, 12); dig(75, 0, 34, 5);
    const c = spot(p, -30, 0); around(c.x, c.z, 90, (i, x, z) => { const { u, v } = local(p, x, z); if (u < 6) h[i] = mix(h[i], 2.3, (1 - smooth(20, 46, Math.abs(v))) * (1 - smooth(45, 90, -u))); });
  }

  // ---------- roads: cheapest way over the land, bridges where they must ----------
  const G = 512, GC = SIZE / G, cost = new Float32Array(G * G), GH = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const k = j * G + i, x = i * GC, z = j * GC, y = GH[k] = H(x, z), sl = Math.hypot(H(x + 24, z) - H(x - 24, z), H(x, z + 24) - H(x, z - 24)) / 48;
    cost[k] = y < 1 ? 7 : 1 + (sl * 7) ** 2 + Math.max(0, y - 90) * 0.05;
  }
  for (const b of bases) around(b.x, b.z, 720, (_, x, z) => { const { u, v } = local(b, x, z); if (Math.abs(u) < 610 && v < 150 && v > -190) cost[((Math.round(z / GC) % G + G) % G) * G + (Math.round(x / GC) % G + G) % G] = 60; });
  const from = new Int32Array(G * G), best = new Float32Array(G * G);
  function route(a, b) {
    best.fill(1e9); const cell = (p) => ((Math.round(p.z / GC) % G + G) % G) * G + ((Math.round(p.x / GC) % G + G) % G), s = cell(a), e = cell(b), ei = e % G, ej = (e / G) | 0;
    const w = (d) => { d = Math.abs(d); return d > G / 2 ? G - d : d; }, heur = (k) => Math.hypot(w(k % G - ei), w(((k / G) | 0) - ej)) * 0.9;
    const Q = [[heur(s), s]]; best[s] = 0; from[s] = -1; let steps = 0;
    const push = (it) => { let i = Q.push(it) - 1; while (i) { const p = (i - 1) >> 1; if (Q[p][0] <= it[0]) break; Q[i] = Q[p]; i = p; } Q[i] = it; };
    const pop = () => { const t = Q[0], l = Q.pop(); if (Q.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1][0] < Q[c][0]) c++; if (Q[c][0] >= l[0]) break; Q[i] = Q[c]; i = c; } Q[i] = l; } return t; };
    while (Q.length && steps++ < 160000) {
      const [f, k] = pop(); if (k === e) break; if (f > best[k] + heur(k) + 1e-3) continue; const i = k % G, j = (k / G) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const q = ((j + dj + G) % G) * G + (i + di + G) % G, L = di && dj ? 1.414 : 1;
        const c = best[k] + L * (cost[q] + (Math.max(0, GH[q]) - Math.max(0, GH[k])) ** 2 / 90); if (c < best[q]) { best[q] = c; from[q] = k; push([c + heur(q), q]); } }
    }
    if (best[e] > 1e8) return null; const out = []; for (let k = e; k !== -1; k = from[k]) out.push(k); out.reverse();
    let wet = 0, worst = 0; for (const k of out) { wet = GH[k] < 0.5 ? wet + 1 : 0; worst = Math.max(worst, wet); } if (worst * GC > 420) return null;
    for (const k of out) cost[k] = Math.min(cost[k], 0.45);
    // Back to metres, unrolled across the world's edge, with the true end points
    const pts = [{ x: a.x, z: a.z }]; for (const k of out.slice(1, -1)) { const l = pts.at(-1); pts.push({ x: l.x + gap((k % G) * GC - l.x), z: l.z + gap(((k / G) | 0) * GC - l.z) }); }
    const l = pts.at(-1); pts.push({ x: l.x + gap(b.x - l.x), z: l.z + gap(b.z - l.z) }); return pts;
  }
  // Press each road into the ground as soon as it is laid, so the next one that joins it matches.
  const roads = [], near = new Float32Array(N * N).fill(1e9);
  const press = (pts) => { const best = new Map(); for (const p of pts) if (!p.wet) around(p.x, p.z, 48, (i, x, z) => { const d = Math.hypot(x - p.x, z - p.z), o = best.get(i); if (!o || d < o[0]) best.set(i, [d, p.y]); });
    for (const [i, [d, y]] of best) { near[i] = Math.min(near[i], d); if (d < 46) h[i] = mix(h[i], y, 1 - smooth(18, 46, d)); } };
  const lay = (pts, half, ya, yb) => {
    for (let n = 0; n < 5; n++) pts = pts.map((p, i) => (i && i < pts.length - 1 ? { x: (pts[i - 1].x + p.x * 2 + pts[i + 1].x) / 4, z: (pts[i - 1].z + p.z * 2 + pts[i + 1].z) / 4 } : p));
    const P = [pts[0]]; let left = 10; // even 10 m steps
    for (let i = 1; i < pts.length; i++) { let a = pts[i - 1]; const b = pts[i]; let d = Math.hypot(b.x - a.x, b.z - a.z); while (d >= left) { const t = left / d; a = { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) }; P.push(a); d -= left; left = 10; } left -= d; }
    if (P.length < 2) return; const raw = P.map((p) => { const y = H(p.x, p.z); p.wet = y < 0.8; return p.wet ? 7.5 : Math.max(2.4, y); });
    let y = raw.slice(); if (ya !== undefined) y[0] = ya; if (yb !== undefined) y[y.length - 1] = yb;
    for (let n = 0; n < 70; n++) y = y.map((v, i) => (i && i < y.length - 1 ? (P[i].wet ? Math.max(7, (y[i - 1] + v * 2 + y[i + 1]) / 4) : (y[i - 1] + v * 2 + y[i + 1]) / 4) : v));
    P.forEach((p, i) => { p.y = y[i]; }); for (let i = 0; i < P.length; i++) P[i].bridge = P[i].wet || P[i - 1]?.wet || P[i + 1]?.wet;
    roads.push({ pts: P, half }); press(P);
  };
  const nodes = [...bases.map((b) => ({ ...spot(b, 40, 178), of: b, y: b.y })), ...towns.map((t) => ({ x: t.x, z: t.z, of: t, y: H(t.x, t.z) }))];
  for (const p of ports) { const t = towns.find((q) => q.port === p), q = route(t, spot(p, -6, 0)); if (q) lay(q, 4.6, H(t.x, t.z), 2.4); }
  const pairs = []; nodes.forEach((a, i) => nodes.forEach((b, j) => { if (j > i) pairs.push([Math.hypot(gap(a.x - b.x), gap(a.z - b.z)), i, j]); })); pairs.sort((a, b) => a[0] - b[0]);
  const group = nodes.map((_, i) => i), links = nodes.map(() => 0);
  for (const [d, i, j] of pairs) { if (d > 7500 || (group[i] === group[j] && (links[i] > 1 || links[j] > 1 || d > 4200))) continue; const q = route(nodes[i], nodes[j]); if (!q) continue; let L = 0; for (let k = 1; k < q.length; k++) L += Math.hypot(q[k].x - q[k - 1].x, q[k].z - q[k - 1].z); if (L > d * 2.6) continue; lay(q, ROAD, nodes[i].y, nodes[j].y); links[i]++; links[j]++; const g = group[j]; group.forEach((v, k) => { if (v === g) group[k] = group[i]; }); }
  for (const b of bases) lay([spot(b, 40, 60), spot(b, 40, 120), spot(b, 40, 178)], ROAD, b.y, b.y);
  for (const t of towns) for (const [u0, v0, u1, v1] of [[-135, 0, 175, 0], [0, -105, 0, 105], [-130, -84, 130, -84], [-130, 84, 130, 84], [-92, -84, -92, 84], [92, -84, 92, 84]]) { const a = [], n = 12; for (let k = 0; k <= n; k++) a.push(spot(t, mix(u0, u1, k / n), mix(v0, v1, k / n))); lay(a, 3.8); }

  for (const b of bases) around(b.x, b.z, 660, (i, x, z) => { const { u, v } = local(b, x, z); if (Math.abs(u) < 540 && Math.abs(v - 10) < 165) h[i] = b.y; });

  // Petrol stations: one per town and some on long lonely roads
  const stations = towns.map((t) => ({ ...spot(t, 152, 22), heading: t.heading + Math.PI / 2 + Math.PI, name: `${t.name} FUEL` }));
  for (const { pts, half } of roads) { if (half !== ROAD || pts.length < 170) continue; for (let i = 85; i < pts.length - 60; i += 200) for (let k = i; k < Math.min(i + 60, pts.length - 2); k += 4) {
    const p = pts[k], q = pts[k + 2], a = Math.atan2(q.x - p.x, -(q.z - p.z)), s = { x: p.x + Math.cos(a) * 24, z: p.z + Math.sin(a) * 24 };
    if (pts.slice(Math.max(0, k - 6), k + 7).some((o) => o.bridge) || H(s.x, s.z) < 3 || Math.abs(H(s.x + Math.cos(a) * 16, s.z + Math.sin(a) * 16) - p.y) > 7 || !far(stations, s.x, s.z, 1100) || !far(bases, s.x, s.z, 800)) continue;
    stations.push({ ...s, heading: a - Math.PI / 2, name: 'ROADSIDE FUEL', y: p.y }); break; } }
  for (const s of stations) { s.kind = 'station'; s.r = 30; s.y ??= H(s.x, s.z); around(s.x, s.z, 62, (i, x, z) => { const d = Math.hypot(x - s.x, z - s.z); h[i] = mix(h[i], s.y, 1 - smooth(27, 60, d)); near[i] = Math.min(near[i], Math.max(0, d - 14)); }); s.y = H(s.x, s.z); }

  const war = planForts(world, { bases, towns, ports, near, around, H, route, lay, nodes, mix, smooth });
  const space = planCentre(world, { bases, towns, ports, forts: war.forts, targets: war.targets, stations, near, around, H, route, lay, nodes, mix, smooth });

  // A fine picture of all roads, for drawing and for tyre grip. 255 = middle of a road, 0 = 16 m away.
  const pic = new Uint8Array(RN * RN), RC = SIZE / RN;
  for (const { pts, half } of roads) for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1, R = 18;
    for (let j = Math.floor((Math.min(a.z, b.z) - R) / RC); j <= (Math.max(a.z, b.z) + R) / RC; j++) for (let i = Math.floor((Math.min(a.x, b.x) - R) / RC); i <= (Math.max(a.x, b.x) + R) / RC; i++) {
      const x = i * RC, z = j * RC, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / L2, 0, 1), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t) + ROAD - half, v = Math.round(255 * (1 - Math.min(d, 16) / 16)), q = (j & (RN - 1)) * RN + (i & (RN - 1)); if (v > pic[q]) pic[q] = v; }
  }

  for (const s of stations) for (let dz = -20; dz <= 20; dz += 2) for (let dx = -20; dx <= 20; dx += 2) { const { u, v } = local(s, s.x + dx, s.z + dz); if (Math.abs(v) > 13.5 || Math.abs(u - 1) > 12.5) continue; const q = (Math.round((s.z + dz) / RC) & (RN - 1)) * RN + (Math.round((s.x + dx) / RC) & (RN - 1)); pic[q] = Math.max(pic[q], 153); } // gravel forecourt

  // ---------- buildings ----------
  const roadGap = (x, z) => 16 * (1 - pic[(Math.round(z / RC) & (RN - 1)) * RN + (Math.round(x / RC) & (RN - 1))] / 255);
  // Leave room for the roads: nothing is built where its corners would touch one.
  const free = (p, u, v, a, b) => { for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const q = spot(p, u + i * a, v + j * b); if (roadGap(q.x, q.z) < 7.2) return false; } return true; };
  const things = []; const put = (p, type, u, v, turn, extra) => { const s = spot(p, u, v); if (extra?.w && !free(p, u, v, extra.w, extra.d)) return; things.push({ type, x: s.x, z: s.z, y: H(s.x, s.z), heading: p.heading + turn, seed: r(), site: p, ...extra }); };
  for (const b of bases) {
    for (const u of [-150, -112, -74]) put(b, 'hangar', u, 112, -Math.PI / 2, { w: 15, d: 13, h: 10 });
    put(b, 'tower', 105, 112, -Math.PI / 2); put(b, 'terminal', 170, 114, -Math.PI / 2, { w: 24, d: 8, h: 7 });
    for (const [u, v] of [[-205, 96], [-205, 112], [-221, 96], [-221, 112]]) put(b, 'tank', u, v, 0); put(b, 'pump', -190, 74, 0); put(b, 'sock', 0, -52, 0);
  }
  // Towns: tall buildings and shops in the middle, homes with gardens around them
  for (const t of towns) {
    const L = [[152, 22, 17, 15]]; let pads = 0, count = 0; // what is already taken: middle and half sizes along u and v
    const fits = (u, v, a, b, m = 1) => { if (L.some((q) => Math.abs(q[0] - u) < q[2] + a + m && Math.abs(q[1] - v) < q[3] + b + m) || !free(t, u, v, a, b)) return false; let lo = 1e9, hi = -1e9; for (const i of [-1, 1]) for (const j of [-1, 1]) { const q = spot(t, u + i * a, v + j * b), y = H(q.x, q.z); lo = Math.min(lo, y); hi = Math.max(hi, y); } return lo > 1.6 && hi - lo < 4; };
    const set = (type, u, v, turn, o, side) => { const a = side ? o.d : o.w, b = side ? o.w : o.d; if (!fits(u, v, a, b, 0.35)) return false; L.push([u, v, a, b]); const p = spot(t, u, v); let y = 1e9; for (const i of [-1, 1]) for (const j of [-1, 1]) { const q = spot(t, u + i * a, v + j * b); y = Math.min(y, H(q.x, q.z)); } things.push({ type, x: p.x, z: p.z, y: y + 0.15, heading: t.heading + turn, seed: r(), site: t, ...o }); count++; return true; };
    const block = (tall) => { const pad = pads < 3 && tall, w = pad ? 10.5 : 7.5 + r() * 3, d = pad ? 10 : 7 + r() * 2.5; return { w, d, h: (tall ? 6 + Math.floor(r() * 6) : 3 + Math.floor(r() * 3)) * 3.2 + 0.8, pad }; }, shop = () => ({ w: 4.6 + r() * 2.6, d: 5.5 + r() * 1.5, h: (2 + Math.floor(r() * 3)) * 3.2 + 0.4 }), home = () => ({ w: 5 + r() * 2.2, d: 4.2 + r() * 1.2, h: r() < 0.55 ? 6.4 : 3.6 });
    for (const v0 of [0, -84, 84]) for (const s of [-1, 1]) for (let u = -128; u < 130;) { const mid = Math.abs(u) < 80 && (v0 === 0 || v0 * s < 0), k = r(), [type, o] = mid && k < 0.42 ? ['block', block(v0 === 0)] : mid ? ['shop', shop()] : k < 0.16 ? ['block', block(false)] : ['house', home()], back = type === 'house' ? 13.5 : 10.4; if (set(type, u + o.w, v0 + s * (back + o.d), s > 0 ? -Math.PI / 2 : Math.PI / 2, o, false)) { if (o.pad) pads++; u += o.w * 2 + (type === 'house' ? 3 + r() * 4 : 0.5 + r() * 1.2); } else u += 4; }
    for (const u0 of [0, -92, 92]) for (const s of [-1, 1]) for (let v = -72; v < 74;) { const k = r(), [type, o] = k < 0.3 ? ['block', block(u0 === 0)] : k < 0.6 ? ['shop', shop()] : ['house', home()], back = type === 'house' ? 12.5 : 10.4; if (set(type, u0 + s * (back + o.d), v + o.w, s > 0 ? Math.PI : 0, o, true)) { if (o.pad) pads++; v += o.w * 2 + 1 + r() * 2; } else v += 4; }
    const small = (type, u, v, a, turn = 0, o = {}) => { if (L.some((q) => Math.abs(q[0] - u) < q[2] + a && Math.abs(q[1] - v) < q[3] + a)) return; const q = spot(t, u, v), y = H(q.x, q.z); if (y < 1.8 || roadGap(q.x, q.z) < 7.6) return; L.push([u, v, a, a]); things.push({ type, x: q.x, z: q.z, y, heading: t.heading + turn, seed: r(), site: t, ...o }); }, parked = (u, v) => [[-50, 7.6], [62, -7.6], [100, 91.6]].some((c) => u > c[0] - 6 && u < c[0] + 46 && Math.abs(v - c[1]) < 4);
    for (const v0 of [0, -84, 84]) for (let u = -120; u <= 144; u += 24) for (const s of [-1, 1]) { small('lamp', u, v0 + s * 8.6, 0.3, s > 0 ? Math.PI : 0); if (!parked(u + 12, v0 + s * 8.9)) small(r() < 0.75 ? 'tree' : 'bench', u + 12, v0 + s * 8.9, 0.6, s > 0 ? 0 : Math.PI, { size: 0.62 + r() * 0.2 }); }
    for (let n = 0; n < 120; n++) small(r() < 0.86 ? 'tree' : 'stall', -135 + r() * 270, -112 + r() * 224, 2.4, r() * 6.28, { size: 0.8 + r() * 0.6 });
    t.count = count; t.pads = pads;
  }
  for (const s of stations) things.push({ type: 'station', x: s.x, z: s.z, y: s.y, heading: s.heading, seed: r(), site: s });
  for (const p of ports) { things.push({ type: 'dock', x: p.x, z: p.z, y: p.y, heading: p.heading, seed: r(), site: p, long: p.long }); put(p, 'shed', -30, 24, Math.PI, { w: 9, d: 6, h: 5 }); put(p, 'lighthouse', -14, -34, 0); }

  things.push(...war.things, ...space.things);
  // ---------- the deep sea, and two quays for submarines ----------
  const plant = world.plant; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, d = -12 - h[k]; if (d > 0) h[k] = -12 - d * (1 + 4 * d / 58) * (1 + 0.16 * Math.min(1, d / 30) * (plant(i / N, j / N) - 0.3)); }
  const subs = [], mid = bases[0], good = ports.filter((p) => { for (let u = 170; u < 1200; u += 30) for (const v of [-75, -43, -10]) { const q = spot(p, u, v); if (H(q.x, q.z) > (u < 480 ? -8 : -20)) return false; } return true; }).sort((a, b) => Math.hypot(gap(a.x - mid.x), gap(a.z - mid.z)) - Math.hypot(gap(b.x - mid.x), gap(b.z - mid.z)));
  for (const p of good.length > 1 ? [good[0], good.at(-1)] : good) {
    const c = spot(p, 110, -46); around(c.x, c.z, 480, (i, x, z) => { const { u, v } = local(p, x, z), d = Math.hypot(Math.max(0, 40 - u, u - 480), Math.max(0, Math.abs(v + 46) - 14 - Math.max(0, u - 150) * 0.1)), to = -15 - Math.max(0, u - 150) * 0.05; h[i] = Math.min(h[i], mix(to, h[i], smooth(0, 40, d))); });
    const s = spot(p, 88, -44.4), n = subs.length; subs.push({ kind: 'quay', x: s.x, z: s.z, heading: p.heading, r: 95, name: 'SUBMARINE QUAY', boat: ['SHUSHUK', 'KUMIR'][n], port: p }); const q = spot(p, 72, -32); things.push({ type: 'quay', x: q.x, z: q.z, y: p.y, heading: p.heading, seed: 0.5, site: subs[n], name: subs[n].boat });
  }
  return { bases, towns, ports, stations, roads, things, near, pic, free, centre: space.centre, forts: war.forts, targets: war.targets, subs };
}
