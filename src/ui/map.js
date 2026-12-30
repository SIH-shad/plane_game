// The painted map: small round one in the corner, and the full-screen one on M.
import { text, textWidth, line, ring, disc } from './font.js';
import { COLORS, BRIGHT } from '../config.js';
import { SIZE, N } from '../sim/grid.js';
import { gap, spot, RUNWAY } from '../sim/places.js';
import { SILO, at } from '../sim/forts.js';
import { along, loopLength } from '../sim/traffic.js';
const deg = (h) => Math.round(((h * 180 / Math.PI) % 360 + 360) % 360); export const degrees = deg;
const W = '#fff7ea', INK = '#1b1530', RED = '#ff5a4d', GOLD = '#ffcb52', DIM = '#cdbfe0', TEAL = '#7fe0e6', GREEN = '#8df0a4';

// Small signs, drawn in a square from -4.5 to 4.5: plane, house, anchor, fuel pump, missile, target
const P2 = (d) => (typeof Path2D === 'undefined' ? null : new Path2D(d)), ICON = {
  base: ['M0-4.6C.7-4.6 .9-3.4 .9-2.2L.9-1.2 4.5 1.2 4.5 2.2 .9 1.2 .7 3 1.8 4 1.8 4.7 0 4.2-1.8 4.7-1.8 4-.7 3-.9 1.2-4.5 2.2-4.5 1.2-.9-1.2-.9-2.2C-.9-3.4-.7-4.6 0-4.6Z'],
  town: ['M-4.6 0L0-4.4 4.6 0 3.5 0 3.5 4.2 1.1 4.2 1.1 1.2-1.1 1.2-1.1 4.2-3.5 4.2-3.5 0Z'],
  port: ['M-.55-1.3L-2-1.3-2-2.3-.8-2.3A1.5 1.5 0 1 1 .8-2.3L2-2.3 2-1.3 .55-1.3 .55 3.2C2 3 3 2.1 3.2 .9L2.3 1.2 3.7-.7 4.7 1.5 4.1 1.2C3.7 3.3 2 4.6 0 4.7-2 4.6-3.7 3.3-4.1 1.2L-4.7 1.5-3.7-.7-2.3 1.2-3.2 .9C-3 2.1-2 3-.55 3.2Z'],
  station: ['M-3.8-4.3L1-4.3 1 0 1.8 0C2.4 0 2.6 .5 2.6 1L2.6 2.4C2.6 3 3.4 3 3.4 2.4L3.4-1 2.2-2.4 2.9-3.1 4.4-1.3 4.4 2.5C4.4 4.3 1.6 4.3 1.6 2.5L1.6 1 1 1 1 4.4-3.8 4.4ZM-2.7-3.2L-2.7-1-.1-1-.1-3.2Z'],
  fort: ['M0-4.8C1-3.8 1.3-2.8 1.3-1.6L1.3 1.4 3 3 3 4.6 1.2 3.6-1.2 3.6-3 4.6-3 3-1.3 1.4-1.3-1.6C-1.3-2.8-1-3.8 0-4.8Z'],
  centre: ['M-4.6 0A4.6 1.7 -28 1 0 4.1-2.2 4.6 1.7 -28 1 0-4.1 2.2ZM-3.3 .4A3.4 .8 -28 1 1 3.2-2 3.4 .8 -28 1 1-3.3 .4ZM0-2.7A2.7 2.7 0 1 1-.01-2.7Z'],
  aim: ['M0-4.4A4.4 4.4 0 1 1-.01-4.4ZM0-3.2A3.2 3.2 0 1 0 .01-3.2ZM0-1.6A1.6 1.6 0 1 1-.01-1.6Z'],
}; for (const k in ICON) ICON[k] = P2(ICON[k][0]);
const COL = { base: GOLD, town: W, port: TEAL, station: GREEN, fort: '#ff9a4d', centre: '#b9a5ff', aim: RED };
export function icon(c, kind, x, y, col = COL[kind]) { c.save(); c.translate(x + 0.5, y + 0.5); c.lineJoin = 'round'; c.lineWidth = 2; c.strokeStyle = INK; c.stroke(ICON[kind]); c.fillStyle = col; c.fill(ICON[kind], 'evenodd'); c.restore(); }

export class Chart {
  constructor(world) {
    this.world = world; const k = this.big = document.createElement('canvas'); k.width = k.height = N; const q = k.getContext('2d'), im = q.createImageData(N, N), D = im.data;
    for (let i = 0; i < N * N; i++) { const h = world.h[i], s = 0.62 + 0.38 * world.lit[i]; const c = h < -170 ? [20, 34, 84] : h < -60 ? [27, 46, 102] : h < -14 ? [34, 58, 120] : h < -5 ? [46, 92, 150] : h < 0 ? [86, 164, 184] : h < 5 ? [236, 206, 150] : h > 300 ? [196 * s, 180 * s, 206 * s] : h > 190 ? [150 * s, 128 * s, 170 * s] : world.forest[i] > 0.45 ? [198 * s, 88 * s, 44 * s] : [186 * s, 164 * s, 84 * s]; D[i * 4] = c[0]; D[i * 4 + 1] = c[1]; D[i * 4 + 2] = c[2]; D[i * 4 + 3] = 255; }
    q.putImageData(im, 0, 0); const m = 1 / 16;
    const pass = (fn) => { for (const ox of [-N, 0, N]) for (const oz of [-N, 0, N]) { q.save(); q.translate(ox, oz); fn(); q.restore(); } };
    for (const [w, col] of [[3.6, 'rgba(60,36,58,.75)'], [1.9, '#fff0cf']]) pass(() => { q.lineWidth = w; q.strokeStyle = col; q.lineJoin = q.lineCap = 'round'; for (const { pts } of world.places.roads) { q.beginPath(); pts.forEach((p, i) => (i ? q.lineTo(p.x * m, p.z * m) : q.moveTo(p.x * m, p.z * m))); q.stroke(); } });
    for (const b of world.places.bases) pass(() => { const a = spot(b, -RUNWAY.half, RUNWAY.v), e = spot(b, RUNWAY.half, RUNWAY.v); for (const [w, col] of [[6.5, '#e9dfe8'], [4.5, '#4a4262']]) { q.lineWidth = w; q.lineCap = 'butt'; q.strokeStyle = col; q.beginPath(); q.moveTo(a.x * m, a.z * m); q.lineTo(e.x * m, e.z * m); q.stroke(); } });
    const s = this.small = document.createElement('canvas'); s.width = s.height = 256; const t = s.getContext('2d'); t.imageSmoothingQuality = 'high'; t.drawImage(k, 0, 0, 256, 256);
    this.at = { x: 0, z: 0, k: 0.03 };
  }

  // Round map in the corner. Up is the way you are heading.
  mini(c, mx, my, R, game, turn, reach, way) {
    const P = this.world.places, f = game.body.pos, near = reach < 1500, img = near ? this.big : this.small, k = img.width / SIZE, z = R / reach / k;
    disc(c, mx, my, R + 2, INK); c.save(); c.beginPath(); c.arc(mx, my, R, 0, 7); c.clip(); c.translate(mx, my); c.rotate(-turn); c.scale(z, z);  const S = img.width, px = ((f.x % SIZE) + SIZE) % SIZE * k, pz = ((f.z % SIZE) + SIZE) % SIZE * k;
    for (const i of [-S, 0, S]) for (const j of [-S, 0, S]) if (Math.abs(i - px + S / 2) < S / 2 + reach * k * 1.5 && Math.abs(j - pz + S / 2) < S / 2 + reach * k * 1.5) c.drawImage(img, i - px, j - pz); c.restore(); ring(c, mx, my, R + 1, DIM);
    const put = (x, z2, fn, stick) => { const dx = gap(x - f.x), dz = gap(z2 - f.z), a = Math.atan2(dx, -dz) - turn; let d = Math.hypot(dx, dz) / reach; if (d > 1 && !stick) return; d = Math.min(1, d) * (R - 3); fn(mx + Math.sin(a) * d, my - Math.cos(a) * d); }, dot = (col) => (x, y) => { disc(c, x, y, 2.3, INK); disc(c, x, y, 1.4, col); };
    if (near) for (const v of game.vehicles) if (v !== game.ride && v.alive) put(v.pos.x, v.pos.z, (x, y) => { disc(c, x, y, 1.3, INK); disc(c, x, y, 0.7, v.spec.sea ? TEAL : v.spec.plane ? GOLD : W); });
    const fuel = game.ride && game.ride.fuel < 0.35 ? game.nearestFuel().at : null; for (const s of P.stations) if (near) put(s.x, s.z, dot(GREEN)); if (fuel) put(fuel.x, fuel.z, dot(GREEN), true);
    for (const o of game.others.values()) if (o.seen) put(o.at.x, o.at.z, dot(COLORS[o.color]), true);
    for (const p of game.pilots) if (p.bot && p.alive) put(p.flight.pos.x, p.flight.pos.z, dot(p === game.player.target ? GOLD : RED), true);
    for (const o of P.forts) put(o.x, o.z, dot('#ff9a4d')); put(P.centre.x, P.centre.z, dot('#b9a5ff')); for (const t of game.war.targets) if (t.alive) put(t.x, t.z, dot(t.mover ? TEAL : RED)); for (const m of game.war.flying) put(m.pos.x, m.pos.z, dot(W), true);
    if (way) put(way.x, way.z, (x, y) => { ring(c, x, y, 3, INK); ring(c, x, y, 2, '#ff7ad0'); }, true);
    this.blip(c, mx + 0.5, my + 0.5, 0, W, 4);
  }

  // A small arrow for something that moves
  blip(c, x, y, h, col, r = 5) { for (const [q, k] of [[r + 2, INK], [r, col]]) { c.fillStyle = k; c.beginPath(); for (const [a, m] of [[0, 1], [2.45, 0.85], [Math.PI, 0.25], [-2.45, 0.85]]) c.lineTo(x + Math.sin(h + a) * q * m, y - Math.cos(h + a) * q * m); c.fill(); } }

  // Map on the launch desk and on the wall behind it
  on([X, Y, w, h], v, x, z) { return [X + w / 2 + gap(x - v.x) * v.k, Y + h / 2 + gap(z - v.z) * v.k]; }
  desk(c, box, v, F, war, aim, plain, track) {
    const [X, Y, w, h] = box, S = SIZE * v.k; c.save(); c.beginPath(); c.rect(X, Y, w, h); c.clip(); const ox = X + w / 2 - ((v.x % SIZE) + SIZE) % SIZE * v.k, oy = Y + h / 2 - ((v.z % SIZE) + SIZE) % SIZE * v.k; for (let j = Math.floor((Y - oy) / S); j * S + oy < Y + h; j++) for (let i = Math.floor((X - ox) / S); i * S + ox < X + w; i++) c.drawImage(this.big, i * S + ox, j * S + oy, S, S);
    if (!plain) { // one square is one kilometre
      const p = at(F.f, ...SILO), step = 1000 * v.k, o = this.on(box, v, p.x, p.z); c.fillStyle = 'rgba(27,21,48,.28)'; for (let x = o[0] % step; x < X + w; x += step) if (x > X) c.fillRect(Math.round(x), Y, 1, h); for (let y = o[1] % step; y < Y + h; y += step) if (y > Y) c.fillRect(X, Math.round(y), w, 1); }
    const P = this.world.places, tag = (s, x, y, col) => { const n = textWidth(s) + 4; c.fillStyle = 'rgba(27,21,48,.75)'; c.fillRect(Math.round(x - n / 2), Math.round(y) + 6, n, 9); text(c, s, x, y + 7, col, 1, 0.5); };
    for (const b of [...P.bases, ...P.towns]) { const q = this.on(box, v, b.x, b.z); disc(c, q[0], q[1], 1.9, INK); disc(c, q[0], q[1], 1.1, W); }
    for (const t of war.targets) { const q = this.on(box, v, t.x, t.z); if (t.fort === F.f.id || t.mover) continue; icon(c, 'aim', q[0], q[1], t.alive ? RED : '#8d86a0'); if (!plain) tag(t.name, q[0], q[1], t.alive ? W : DIM); }
    if (!plain) for (const r of F.shots) { const q = this.on(box, v, r.x, r.z); for (const k of [-1, 0, 1]) line(c, q[0] - 3 + k, q[1] - 3, q[0] + 3 + k, q[1] + 3, k ? INK : GOLD); line(c, q[0] + 3, q[1] - 3, q[0] - 3, q[1] + 3, GOLD); }
    // The radar: a line sweeps round, and everything that moves shows up
    if (war.radar(F.f).alive) { const o = this.on(box, v, F.f.x, F.f.z), a = performance.now() / 1000 * 1.3, R = Math.hypot(w, h); for (let i = 0; i < 7; i++) { c.strokeStyle = `rgba(141,240,164,${0.42 - i * 0.06})`; c.lineWidth = 1; c.beginPath(); c.moveTo(...o); c.lineTo(o[0] + Math.sin(a - i * 0.025) * R, o[1] - Math.cos(a - i * 0.025) * R); c.stroke(); }
      for (const m of war.contacts()) { const q = this.on(box, v, m.x, m.z); if (plain) { q[0] = Math.max(8, Math.min(w - 8, q[0])); q[1] = Math.max(8, Math.min(h - 8, q[1])); } const on = m.key === track, col = m.o ? COLORS[m.o.color] : m.bot ? RED : m.air ? TEAL : GOLD;
        if (on) { c.fillStyle = col; if (m.t) { const r = m.t.route, T = loopLength(r), step = Math.max(10, 4 / v.k); for (let d = 0; d < T; d += step) { const e = this.on(box, v, along(r, d).x, along(r, d).z); c.beginPath(); c.arc(e[0], e[1], 0.95, 0, 7); c.fill(); } } else for (let d = 0; d < 90 * m.speed; d += Math.max(10, 5 / v.k)) { const e = this.on(box, v, m.x + Math.sin(m.heading) * d, m.z - Math.cos(m.heading) * d); c.beginPath(); c.arc(e[0], e[1], 0.95, 0, 7); c.fill(); } ring(c, q[0], q[1], 9, col); }
        this.blip(c, q[0], q[1], m.heading, col, plain ? 6 : 5); if (plain) { if (q[0] > 16 && q[0] < w - 16 && q[1] > 9 && q[1] < h - 18) tag(`${Math.round(m.speed)}`, q[0], q[1] + 1, col); } else if (on || v.k > 0.035) tag(on ? m.name : `${m.name} ${Math.round(m.speed)} M/S`, q[0], q[1] + 2, col); } }
    else if (!plain) text(c, 'RADAR DOWN', X + w / 2, Y + 16, RED, 2, 0.5, INK);
    for (const m of war.flying) { const q = this.on(box, v, m.pos.x, m.pos.z); disc(c, q[0], q[1], 2.3, INK); disc(c, q[0], q[1], 1.4, W); }
    const me = this.on(box, v, F.f.x, F.f.z); icon(c, 'fort', me[0], me[1]); if (aim) { const q = this.on(box, v, aim.x, aim.z); ring(c, q[0], q[1], 7, INK); ring(c, q[0], q[1], 6, '#ff7ad0'); } if (!plain) { text(c, 'N', X + w - 9, Y + 4, W, 1, 0, INK); text(c, 'ONE SQUARE = 1 KM', X + 4, Y + 4, W, 1, 0, INK); } c.restore();
  }
  wall(cv, f, war) { const c = cv.getContext('2d'), z = 4, w = cv.width / z, h = cv.height / z; c.setTransform(z, 0, 0, z, 0, 0); this.desk(c, [0, 0, w, h], { x: f.x, z: f.z, k: w / SIZE }, war.forts[f.id], war, null, true); }

  open(game, w, h) { const p = game.body.pos; this.at = { x: p.x, z: p.z, k: Math.max(w, h) / SIZE * 1.01 }; this.min = this.at.k; }
  zoom(d, x, y, w, h) { const a = this.at, k = Math.min(0.5, Math.max(this.min, a.k * (d > 0 ? 1.35 : 1 / 1.35))), px = (x - w / 2) / a.k, py = (y - h / 2) / a.k; a.x += px - (x - w / 2) / k; a.z += py - (y - h / 2) / k; a.k = k; }
  drag(dx, dy) { this.at.x -= dx / this.at.k; this.at.z -= dy / this.at.k; }
  world_(x, y, w, h) { return { x: this.at.x + (x - w / 2) / this.at.k, z: this.at.z + (y - h / 2) / this.at.k }; }

  full(c, w, h, game, way, touch, button) {
    const a = this.at, k = a.k, P = this.world.places, X = (x) => w / 2 + gap(x - a.x) * k, Y = (z) => h / 2 + gap(z - a.z) * k, S = SIZE * k; c.fillStyle = '#223a78'; c.fillRect(0, 0, w, h);
    const ox = w / 2 - ((a.x % SIZE) + SIZE) % SIZE * k, oy = h / 2 - ((a.z % SIZE) + SIZE) % SIZE * k; for (let j = Math.floor(-oy / S); j * S + oy < h; j++) for (let i = Math.floor(-ox / S); i * S + ox < w; i++) c.drawImage(this.big, i * S + ox, j * S + oy, S, S);
    const used = []; const label = (s, x, y, col) => { const n = textWidth(s) + 4; let ty = y + 7; for (const q of used) if (Math.abs(q[0] - x) < (q[2] + n) / 2 && Math.abs(q[1] - ty) < 9) ty = y - 15; used.push([x, ty, n]); c.fillStyle = 'rgba(27,21,48,.72)'; c.fillRect(Math.round(x - n / 2), Math.round(ty) - 1, n, 9); text(c, s, x, ty, col, 1, 0.5); };
    if (k > 0.03) for (const s of P.stations) icon(c, 'station', X(s.x), Y(s.z)); else for (const s of P.stations) { const x = Math.round(X(s.x)), y = Math.round(Y(s.z)); disc(c, x, y, 1.9, INK); disc(c, x, y, 1.1, GREEN); }
    for (const p of P.ports) icon(c, 'port', X(p.x), Y(p.z)); for (const t of P.towns) { icon(c, 'town', X(t.x), Y(t.z)); } for (const b of P.bases) icon(c, 'base', X(b.x), Y(b.z));
    for (const t of game.war.targets) if (!t.mover) icon(c, 'aim', X(t.x), Y(t.z), t.alive ? RED : '#8d86a0'); else if (t.alive) this.blip(c, X(t.x), Y(t.z), t.heading, t.air ? TEAL : GOLD); for (const f of P.forts) icon(c, 'fort', X(f.x), Y(f.z)); for (const f of P.forts) label(f.name, X(f.x), Y(f.z), '#ff9a4d'); icon(c, 'centre', X(P.centre.x), Y(P.centre.z)); label(P.centre.name, X(P.centre.x), Y(P.centre.z), '#cfc1ff'); if (k > 0.05) for (const t of game.war.targets) if (!t.mover || t.alive) label(t.name, X(t.x), Y(t.z), t.mover ? TEAL : t.alive ? RED : DIM); for (const m of game.war.flying) { const x = Math.round(X(m.pos.x)), y = Math.round(Y(m.pos.z)); disc(c, x, y, 2.3, INK); disc(c, x, y, 1.4, W); }
    for (const q of P.subs) { disc(c, X(q.x), Y(q.z), 3, INK); disc(c, X(q.x), Y(q.z), 2.2, '#b9a5ff'); if (k > 0.05) label(q.name, X(q.x), Y(q.z), '#cfc1ff'); } for (const b of P.bases) label(b.name, X(b.x), Y(b.z), GOLD); for (const t of P.towns) label(t.name, X(t.x), Y(t.z), W); if (k > 0.05) for (const p of P.ports) label(p.name, X(p.x), Y(p.z), TEAL);
    for (const p of game.pilots) if (p.bot && p.alive) { c.fillStyle = RED; c.fillRect(Math.round(X(p.flight.pos.x)) - 1, Math.round(Y(p.flight.pos.z)) - 1, 3, 3); }
    for (const o of game.others.values()) if (o.seen) { const x = Math.round(X(o.at.x)), y = Math.round(Y(o.at.z)); disc(c, x, y, 3.2, INK); disc(c, x, y, 2.3, COLORS[o.color]); label(o.name, x, y, BRIGHT(o.color)); }
    const me = game.body, mx = X(me.pos.x), my = Y(me.pos.z), dir = me.heading;
    if (way) { const x = Math.round(X(way.x)), y = Math.round(Y(way.z)); line(c, mx, my, x, y, '#ff7ad0', 3); ring(c, x, y, 5, INK); ring(c, x, y, 4, '#ff7ad0'); c.fillStyle = '#ff7ad0'; c.fillRect(x - 1, y - 1, 3, 3); }
    for (const [r, col] of [[8, INK], [6, RED]]) { c.fillStyle = col; c.beginPath(); for (const [q, m] of [[0, 1], [2.5, 0.9], [Math.PI, 0.3], [-2.5, 0.9]]) c.lineTo(mx + Math.sin(dir + q) * r * m, my - Math.cos(dir + q) * r * m); c.fill(); }
    c.fillStyle = 'rgba(27,21,48,.85)'; c.fillRect(0, h - 15, w, 15); const L = [['base', 'AIRPORT'], ['town', 'TOWN'], ['port', 'PORT'], ['station', 'FUEL'], ...(w > 480 ? [['fort', 'MISSILE BASE'], ['centre', 'SPACE CENTRE'], ...(w > 560 ? [['aim', 'TARGET']] : [])] : [])]; let x = 8; for (const [i, s] of L) { icon(c, i, x + 4, h - 7); text(c, s, x + 12, h - 11, W); x += textWidth(s) + 24; }
    const bomb = game.ride?.kind === 'bomber' && !game.seat && game.airborne; if (bomb) { const t = way ? `BOMBS GO TO ${way.name || 'YOUR SPOT'}` : `${touch ? 'TAP' : 'CLICK'} WHERE YOU WANT TO BOMB`, n = textWidth(t, 2) + 14; c.fillStyle = INK; c.fillRect(Math.round(w / 2 - n / 2), 6, n, 21); text(c, t, w / 2, 10, way ? '#ff7ad0' : GOLD, 2, 0.5); }
    const tip = touch ? 'TAP TO SET A MARKER' : 'CLICK: MARKER   DRAG: MOVE   WHEEL: ZOOM   M: CLOSE'; if (x + textWidth(tip) + 8 < w) text(c, tip, w - 8, h - 11, DIM, 1, 1);
    button('closemap', w - 62, 6, 56, 17, 'CLOSE', true); button('zoomin', w - 62, 28, 26, 17, '+'); button('zoomout', w - 32, 28, 26, 17, '-'); if (way) button('clearway', w - 62, 50, 56, 17, 'CLEAR');
  }
}
