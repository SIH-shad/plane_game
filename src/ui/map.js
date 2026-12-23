// The painted map: small round one in the corner, and the full-screen one on M.
import { text, textWidth, line, ring, disc } from './font.js';
import { COLORS, BRIGHT } from '../config.js';
import { SIZE, N } from '../sim/grid.js';
import { gap, spot, RUNWAY } from '../sim/places.js';
const W = '#fff7ea', INK = '#1b1530', RED = '#ff5a4d', GOLD = '#ffcb52', DIM = '#cdbfe0', TEAL = '#7fe0e6', GREEN = '#8df0a4';

// Tiny 9x9 pictures: plane, house, anchor, fuel pump
const ICON = { base: ['....#....', '....#....', '...###...', '.#######.', '#########', '....#....', '....#....', '...###...', '..#.#.#..'], town: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.##...##.', '.##.#.##.', '.##.#.##.', '.##.#.##.'], port: ['....#....', '...#.#...', '....#....', '..#####..', '....#....', '#...#...#', '##..#..##', '.#######.', '...###...'], station: ['#####....', '#...#.#..', '#...#..#.', '#####..##', '#####.#.#', '#####.#.#', '#####.##.', '#####....', '#######..'] };
const COL = { base: GOLD, town: W, port: TEAL, station: GREEN };
export function icon(c, kind, x, y, col = COL[kind]) { x = Math.round(x) - 4; y = Math.round(y) - 4; for (const [dx, dy, k] of [[-1, 0, INK], [1, 0, INK], [0, -1, INK], [0, 1, INK], [0, 0, col]]) { c.fillStyle = k; ICON[kind].forEach((r, j) => { for (let i = 0; i < 9; i++) if (r[i] === '#') c.fillRect(x + i + dx, y + j + dy, 1, 1); }); } }

export class Chart {
  constructor(world) {
    this.world = world; const k = this.big = document.createElement('canvas'); k.width = k.height = N; const q = k.getContext('2d'), im = q.createImageData(N, N), D = im.data;
    for (let i = 0; i < N * N; i++) { const h = world.h[i], s = 0.62 + 0.38 * world.lit[i]; const c = h < -14 ? [34, 58, 120] : h < -5 ? [46, 92, 150] : h < 0 ? [86, 164, 184] : h < 5 ? [236, 206, 150] : h > 300 ? [196 * s, 180 * s, 206 * s] : h > 190 ? [150 * s, 128 * s, 170 * s] : world.forest[i] > 0.45 ? [198 * s, 88 * s, 44 * s] : [186 * s, 164 * s, 84 * s]; D[i * 4] = c[0]; D[i * 4 + 1] = c[1]; D[i * 4 + 2] = c[2]; D[i * 4 + 3] = 255; }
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
    disc(c, mx, my, R + 2, INK); c.save(); c.beginPath(); c.arc(mx, my, R, 0, 7); c.clip(); c.translate(mx, my); c.rotate(-turn); c.scale(z, z); c.imageSmoothingEnabled = !near; const S = img.width, px = ((f.x % SIZE) + SIZE) % SIZE * k, pz = ((f.z % SIZE) + SIZE) % SIZE * k;
    for (const i of [-S, 0, S]) for (const j of [-S, 0, S]) if (Math.abs(i - px + S / 2) < S / 2 + reach * k * 1.5 && Math.abs(j - pz + S / 2) < S / 2 + reach * k * 1.5) c.drawImage(img, i - px, j - pz); c.restore(); c.imageSmoothingEnabled = false; ring(c, mx, my, R + 1, DIM);
    const put = (x, z2, fn, stick) => { const dx = gap(x - f.x), dz = gap(z2 - f.z), a = Math.atan2(dx, -dz) - turn; let d = Math.hypot(dx, dz) / reach; if (d > 1 && !stick) return; d = Math.min(1, d) * (R - 3); fn(Math.round(mx + Math.sin(a) * d), Math.round(my - Math.cos(a) * d)); }, dot = (col) => (x, y) => { c.fillStyle = INK; c.fillRect(x - 2, y - 2, 5, 5); c.fillStyle = col; c.fillRect(x - 1, y - 1, 3, 3); };
    if (near) for (const v of game.vehicles) if (v !== game.ride && v.alive) put(v.pos.x, v.pos.z, (x, y) => { c.fillStyle = INK; c.fillRect(x - 1, y - 1, 3, 3); c.fillStyle = v.spec.sea ? TEAL : v.spec.plane ? GOLD : W; c.fillRect(x, y, 2, 2); });
    const fuel = game.ride && game.ride.fuel < 0.35 ? game.nearestFuel().at : null; for (const s of P.stations) if (near) put(s.x, s.z, dot(GREEN)); if (fuel) put(fuel.x, fuel.z, dot(GREEN), true);
    for (const o of game.others.values()) if (o.seen) put(o.at.x, o.at.z, dot(COLORS[o.color]), true);
    for (const p of game.pilots) if (p.bot && p.alive) put(p.flight.pos.x, p.flight.pos.z, dot(p === game.player.target ? GOLD : RED), true);
    if (way) put(way.x, way.z, (x, y) => { ring(c, x, y, 3, INK); ring(c, x, y, 2, '#ff7ad0'); c.fillStyle = '#ff7ad0'; c.fillRect(x, y, 1, 1); }, true);
    c.fillStyle = INK; c.fillRect(mx - 2, my - 3, 5, 7); c.fillStyle = W; c.fillRect(mx, my - 2, 1, 5); c.fillRect(mx - 1, my, 3, 1);
  }

  open(game, w, h) { const p = game.body.pos; this.at = { x: p.x, z: p.z, k: Math.max(w, h) / SIZE * 1.01 }; this.min = this.at.k; }
  zoom(d, x, y, w, h) { const a = this.at, k = Math.min(0.5, Math.max(this.min, a.k * (d > 0 ? 1.35 : 1 / 1.35))), px = (x - w / 2) / a.k, py = (y - h / 2) / a.k; a.x += px - (x - w / 2) / k; a.z += py - (y - h / 2) / k; a.k = k; }
  drag(dx, dy) { this.at.x -= dx / this.at.k; this.at.z -= dy / this.at.k; }
  world_(x, y, w, h) { return { x: this.at.x + (x - w / 2) / this.at.k, z: this.at.z + (y - h / 2) / this.at.k }; }

  full(c, w, h, game, way, touch, button) {
    const a = this.at, k = a.k, P = this.world.places, X = (x) => w / 2 + gap(x - a.x) * k, Y = (z) => h / 2 + gap(z - a.z) * k, S = SIZE * k; c.fillStyle = '#223a78'; c.fillRect(0, 0, w, h);
    const ox = w / 2 - ((a.x % SIZE) + SIZE) % SIZE * k, oy = h / 2 - ((a.z % SIZE) + SIZE) % SIZE * k; c.imageSmoothingEnabled = k < 0.06; for (let j = Math.floor(-oy / S); j * S + oy < h; j++) for (let i = Math.floor(-ox / S); i * S + ox < w; i++) c.drawImage(this.big, i * S + ox, j * S + oy, S, S); c.imageSmoothingEnabled = false;
    const used = []; const label = (s, x, y, col) => { const n = textWidth(s) + 4; let ty = y + 7; for (const q of used) if (Math.abs(q[0] - x) < (q[2] + n) / 2 && Math.abs(q[1] - ty) < 9) ty = y - 15; used.push([x, ty, n]); c.fillStyle = 'rgba(27,21,48,.72)'; c.fillRect(Math.round(x - n / 2), Math.round(ty) - 1, n, 9); text(c, s, x, ty, col, 1, 0.5); };
    if (k > 0.03) for (const s of P.stations) icon(c, 'station', X(s.x), Y(s.z)); else for (const s of P.stations) { const x = Math.round(X(s.x)), y = Math.round(Y(s.z)); c.fillStyle = INK; c.fillRect(x - 2, y - 2, 4, 4); c.fillStyle = GREEN; c.fillRect(x - 1, y - 1, 2, 2); }
    for (const p of P.ports) icon(c, 'port', X(p.x), Y(p.z)); for (const t of P.towns) { icon(c, 'town', X(t.x), Y(t.z)); } for (const b of P.bases) icon(c, 'base', X(b.x), Y(b.z));
    for (const b of P.bases) label(b.name, X(b.x), Y(b.z), GOLD); for (const t of P.towns) label(t.name, X(t.x), Y(t.z), W); if (k > 0.05) for (const p of P.ports) label(p.name, X(p.x), Y(p.z), TEAL);
    for (const p of game.pilots) if (p.bot && p.alive) { c.fillStyle = RED; c.fillRect(Math.round(X(p.flight.pos.x)) - 1, Math.round(Y(p.flight.pos.z)) - 1, 3, 3); }
    for (const o of game.others.values()) if (o.seen) { const x = Math.round(X(o.at.x)), y = Math.round(Y(o.at.z)); c.fillStyle = INK; c.fillRect(x - 3, y - 3, 7, 7); c.fillStyle = COLORS[o.color]; c.fillRect(x - 2, y - 2, 5, 5); label(o.name, x, y, BRIGHT(o.color)); }
    const me = game.body, mx = X(me.pos.x), my = Y(me.pos.z), dir = me.heading;
    if (way) { const x = Math.round(X(way.x)), y = Math.round(Y(way.z)); line(c, mx, my, x, y, '#ff7ad0', 3); ring(c, x, y, 5, INK); ring(c, x, y, 4, '#ff7ad0'); c.fillStyle = '#ff7ad0'; c.fillRect(x - 1, y - 1, 3, 3); }
    for (const [r, col] of [[8, INK], [6, RED]]) { c.fillStyle = col; c.beginPath(); for (const [q, m] of [[0, 1], [2.5, 0.9], [Math.PI, 0.3], [-2.5, 0.9]]) c.lineTo(mx + Math.sin(dir + q) * r * m, my - Math.cos(dir + q) * r * m); c.fill(); }
    c.fillStyle = 'rgba(27,21,48,.85)'; c.fillRect(0, h - 15, w, 15); const L = [['base', 'AIRPORT'], ['town', 'TOWN'], ['port', 'PORT'], ['station', 'FUEL']]; let x = 8; for (const [i, s] of L) { icon(c, i, x + 4, h - 7); text(c, s, x + 12, h - 11, W); x += textWidth(s) + 24; }
    const tip = touch ? 'TAP TO SET A MARKER' : 'CLICK: MARKER   DRAG: MOVE   WHEEL: ZOOM   M: CLOSE'; if (x + textWidth(tip) + 8 < w) text(c, tip, w - 8, h - 11, DIM, 1, 1);
    button('closemap', w - 62, 6, 56, 17, 'CLOSE', true); button('zoomin', w - 62, 28, 26, 17, '+'); button('zoomout', w - 32, 28, 26, 17, '-'); if (way) button('clearway', w - 62, 50, 56, 17, 'CLEAR');
  }
}
