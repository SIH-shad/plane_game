// The inside of the jet: canopy frame, dashboard, working dials and radar.
import { text, line, ring, disc } from './font.js';
const DEG = 180 / Math.PI;

export class Cockpit {
  constructor(world) { this.world = world; this.radar = document.createElement('canvas'); this.sweep = 0; }

  // The dashboard is drawn for a screen 480 units wide and centred on wider ones.
  #plan(w, h) {
    this.w = w; this.h = h; const H = this.H = Math.round(Math.min(h * 0.36, 104)), top = this.top = h - H, k = this.k = Math.min(1, w / 470), m = w / 2;
    const r = this.r = Math.max(11, Math.floor(H * 0.185)), y1 = top + 13 + r, y2 = y1 + r * 2 + 5, g = r * 2 + 6, x0 = Math.round(m - 58 * k - r - g * 2 - 4);
    this.dials = { speed: [x0, y1], ball: [x0 + g, y1], alt: [x0 + g * 2, y1], g: [x0, y2], compass: [x0 + g, y2], climb: [x0 + g * 2, y2] };
    this.scope = { x: Math.round(m - 47 * k), y: top + 10, w: Math.round(94 * k), h: H - 20 };
    const s = Math.floor(r * 0.8), xr = Math.round(m + 58 * k + s + 6); this.small = { s, x: xr, dx: s * 2 + 6, y1: top + 16 + s, y2: top + 22 + s * 3 };
    const b = this.back = document.createElement('canvas'); const z = this.zoom = this.sharp || 1; b.width = Math.ceil(w * z); b.height = Math.ceil(h * z); const c = b.getContext('2d'); c.scale(z, z);
    const INK = '#151126', A = '#2b2542', B = '#3a3357', C = '#4d4570', D = '#6b6192';
    // canopy bars
    const curve = (off, side) => { const P = []; for (let y = -2; y <= top + 6; y += 3) { const t = Math.max(0, y / top); P.push([m + side * (w * 0.5 - 4 + 10 * (1 - t) - Math.pow(t, 2.2) * w * 0.085) + off, y]); } return P; }, stroke = (P, col, wd) => { c.strokeStyle = col; c.lineWidth = wd; c.lineJoin = c.lineCap = 'round'; c.beginPath(); P.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke(); };
    for (const q of [-1, 1]) { stroke(curve(0, q), INK, 9); stroke(curve(0, q), A, 6); stroke(curve(-q * 2.4, q), B, 2); stroke(curve(-q * 3.6, q), D, 0.6); }
    // dashboard with a curved top edge
    const edge = (dy) => { const P = []; for (let x = -4; x <= w + 4; x += 6) P.push([x, top + 1 + dy + Math.pow(Math.abs((x - m) / (w / 2)), 2.4) * 15]); return P; }, G = c.createLinearGradient(0, top, 0, h); G.addColorStop(0, '#453d63'); G.addColorStop(0.25, B); G.addColorStop(1, '#241f38'); c.fillStyle = G; c.beginPath(); c.moveTo(-4, h + 4); edge(0).forEach((p) => c.lineTo(...p)); c.lineTo(w + 4, h + 4); c.fill(); stroke(edge(-1), INK, 3); stroke(edge(1), D, 0.9);
    const rr = (x, y, W, HH, q, col) => { c.fillStyle = col; c.beginPath(); c.roundRect ? c.roundRect(x, y, W, HH, q) : c.rect(x, y, W, HH); c.fill(); }, panel = (x, y, W, HH) => { rr(x - 1, y - 1, W + 2, HH + 2, 5, INK); rr(x, y, W, HH, 4, C); rr(x + 0.5, y + 0.8, W - 1, HH - 1.3, 3.6, A); for (const [a, b2] of [[4, 4], [W - 4, 4], [4, HH - 4], [W - 4, HH - 4]]) { disc(c, x + a - 0.5, y + b2 - 0.5, 0.9, INK); disc(c, x + a - 0.7, y + b2 - 0.8, 0.5, D); } };
    panel(x0 - r - 5, top + 8, g * 3 + 4, H - 12); const S = this.scope; panel(S.x - 5, S.y - 5, S.w + 10, S.h + 10);
    panel(xr - s - 5, top + 8, this.small.dx * 2 + 4, H - 12);
    // speaker grilles at both ends
    for (const s2 of [-1, 1]) { const px = m + s2 * (w * 0.5 - 24); if (w > 430) for (let i = -2; i <= 2; i++) for (let j = 0; j < 5; j++) { disc(c, px + i * 7, top + 35 + j * 9, 1.3, INK); } }
    // dial faces
    const face = (x, y, R, ticks) => { disc(c, x, y, R + 2, INK); disc(c, x, y, R + 1, C); disc(c, x, y, R, '#120e20'); for (let i = 0; i < ticks; i++) { const a = i / ticks * Math.PI * 2; line(c, x + Math.sin(a) * (R - 1), y - Math.cos(a) * (R - 1), x + Math.sin(a) * (R - (i % 2 ? 2 : 4)), y - Math.cos(a) * (R - (i % 2 ? 2 : 4)), '#cfc7e6'); } };
    for (const n in this.dials) face(...this.dials[n], r, n === 'ball' ? 0 : 12);
    for (let i = 0; i < 2; i++) for (const y of [this.small.y1, this.small.y2]) face(this.small.x + i * this.small.dx, y, s, 8);
  }

  #needle(c, [x, y], a, len, col = '#f6f1ff') { line(c, x, y, x + Math.sin(a) * len, y - Math.cos(a) * len, col); disc(c, x, y, 1.1, '#d8323a'); }

  draw(c, w, h, game, view, dt) {
    if (w !== this.w || h !== this.h || this.zoom !== (this.sharp || 1)) this.#plan(w, h);
    const me = game.player, f = me.flight, d = this.dials, r = this.r, m = Math.round(w / 2), top = this.top;
    this.#glass(c, w, h, game, view);
    c.drawImage(this.back, 0, 0, this.back.width / this.zoom, this.back.height / this.zoom);
    // left dials
    this.#needle(c, d.speed, f.speed / (f.spec.maxSpeed * 1.66) * 5.6 - 2.8, r - 4); this.#needle(c, d.alt, f.pos.y / 1000 * Math.PI * 2, r - 4); this.#needle(c, d.alt, f.pos.y / 10000 * Math.PI * 2, r - 8, '#f2b632');
    this.#needle(c, d.g, (f.g - 1) * 0.4, r - 4); this.#needle(c, d.climb, -Math.PI / 2 + Math.max(-2.4, Math.min(2.4, f.vel.y / 60)), r - 4);
    { const [x, y] = d.compass; for (const [i, l] of ['N', 'E', 'S', 'W'].entries()) { const a = i * Math.PI / 2 - f.heading; text(c, l, x + Math.sin(a) * (r - 7) - 2, y - Math.cos(a) * (r - 7) - 3, i ? '#cfc7e6' : '#ff6a5a'); } c.fillStyle = '#f2b632'; c.fillRect(x, y - 3, 1, 7); c.fillRect(x - 2, y, 5, 1); }
    { // attitude ball
      const [x, y] = d.ball, R = r - 1, off = f.pitch * R * 1.5;
      c.save(); c.beginPath(); c.arc(x + 0.5, y + 0.5, R, 0, 7); c.clip(); c.translate(x + 0.5, y + 0.5); c.rotate(-f.bank); c.fillStyle = '#5d9bd0'; c.fillRect(-R * 2, -R * 4, R * 4, R * 4 + off); c.fillStyle = '#a45a34'; c.fillRect(-R * 2, off, R * 4, R * 6); c.fillStyle = '#fff6e4'; c.fillRect(-R * 2, off - 0.5, R * 4, 1); c.restore();
      c.fillStyle = '#f2b632'; c.fillRect(x - 6, y, 4, 1); c.fillRect(x + 3, y, 4, 1); c.fillRect(x, y, 1, 1);
    }
    // engine dials
    const sm = this.small, tm = view.shared.uTime.value, rev = -2.3 + (0.25 + f.throttle * 0.5 + f.boost * 0.25) * 4.4;
    this.#needle(c, [sm.x, sm.y1], rev + Math.sin(tm * 21) * 0.02, sm.s - 3); this.#needle(c, [sm.x + sm.dx, sm.y1], rev + Math.sin(tm * 23 + 1) * 0.02, sm.s - 3);
    this.#needle(c, [sm.x, sm.y2], -2.3 + me.hp / 100 * 4.4, sm.s - 3, me.hp < 35 ? '#ff6a5a' : '#8df0a4'); this.#needle(c, [sm.x + sm.dx, sm.y2], -2.3 + (game.ride?.fuel ?? 1) * 4.4, sm.s - 3, '#f2b632');
    // warning lights along the top edge
    const blink = tm % 0.5 < 0.25, lamps = [['LOCK', me.lock === 1, '#8df0a4'], ['PULL', this.low, '#ff6a5a'], ['FUEL', (game.ride?.fuel ?? 1) < 0.25, '#ff6a5a'], ['GEAR', f.gear > 0.5, '#8df0a4']];
    const L = 26, x0 = sm.x + sm.dx * 2 - sm.s; if (x0 + L + 4 < w - 44) lamps.forEach(([n, on, col], i) => { const y = top + 16 + i * 14; const lit = on && (col !== '#ff6a5a' || blink); c.fillStyle = '#151126'; c.fillRect(x0, y - 1, L + 3, 12); c.fillStyle = lit ? col : '#241f38'; c.fillRect(x0 + 1, y, L + 1, 10); text(c, n, x0 + 3, y + 2, lit ? '#151126' : '#5b5280'); });
    this.#scope(c, game, dt);
    // stick and throttle move with your hands
    const tx = d.speed[0] - r - 18; if (tx > 52) { c.fillStyle = '#151126'; c.fillRect(tx - 5, top + 14, 13, this.H - 24); const ty = top + 18 + (1 - Math.min(1, f.throttle * 0.8 + f.boost * 0.2)) * (this.H - 42); c.fillStyle = '#d8323a'; c.fillRect(tx - 4, Math.round(ty), 5, 7); c.fillRect(tx + 2, Math.round(ty), 5, 7); c.fillStyle = '#ff8a7a'; c.fillRect(tx - 4, Math.round(ty), 5, 1); c.fillRect(tx + 2, Math.round(ty), 5, 1); }
  }

  // Green glass in front of you
  #glass(c, w, h, game, view) {
    const me = game.player, f = me.flight, m = w / 2, G = '#8dffb0', D = '#4fce86', top = this.top;
    const bw = Math.min(190, w * 0.42), x0 = Math.round(m - bw / 2), x1 = Math.round(m + bw / 2), y0 = 14;
    for (const x of [x0, x1]) { c.fillStyle = '#1c1730'; c.fillRect(x - 1, y0 + 6, 3, top - y0); c.fillStyle = '#5a5180'; c.fillRect(x, y0 + 6, 1, top - y0); }
    c.fillStyle = '#1c1730'; c.fillRect(x0 + 6, y0 - 1, x1 - x0 - 12, 2); line(c, x0, y0 + 6, x0 + 6, y0, '#1c1730'); line(c, x1, y0 + 6, x1 - 6, y0, '#1c1730');
    c.save(); c.beginPath(); c.rect(x0 + 3, y0 + 2, x1 - x0 - 5, top - y0 - 4); c.clip();
    const cx = m, cy = h / 2, ppr = h / (2 * Math.tan(view.camera.fov * Math.PI / 360)), s = Math.sin(f.bank), co = Math.cos(f.bank);
    for (let a = -80; a <= 80; a += 10) {
      const e = a / DEG - f.pitch; if (Math.abs(e) > 0.6) continue; const y = -Math.tan(e) * ppr, L = a ? 26 : 70, g = 14;
      const P = (x, yy) => [cx + x * co + yy * s, cy - x * s + yy * co];
      for (const q of [-1, 1]) { line(c, ...P(q * g, y), ...P(q * (g + L), y), G, a < 0 ? 3 : 0); if (a) line(c, ...P(q * (g + L), y), ...P(q * (g + L), y + (a > 0 ? 4 : -4)), G); }
      if (a) { const [tx, ty] = P(g + L + 10, y); text(c, Math.abs(a), tx - 5, ty - 3, D); }
    }
    ring(c, cx, cy, 3, G); line(c, cx - 9, cy, cx - 4, cy, G); line(c, cx + 4, cy, cx + 9, cy, G); line(c, cx, cy - 7, cx, cy - 4, G);
    const hd = (Math.round(f.heading * DEG) + 360) % 360; for (let i = -30; i <= 30; i++) { const v = hd + i; if (v % 5) continue; const x = cx + (i + hd - (f.heading * DEG + 360) % 360) * 2.4; line(c, x, y0 + 14, x, y0 + (v % 10 ? 16 : 18), G); }
    text(c, String(hd).padStart(3, '0'), cx, y0 + 4, G, 1, 0.5);
    c.restore();
    for (const [v, x, al] of [[Math.round(f.speed * 3.6), x0 + 5, 0], [Math.round(f.pos.y), x1 - 4, 1]]) { const t = String(v), W = 28, bx = al ? x - W : x; c.fillStyle = 'rgba(10,40,30,.55)'; c.fillRect(bx, cy - 6, W, 11); line(c, bx, cy - 6, bx + W, cy - 6, G); line(c, bx, cy + 5, bx + W, cy + 5, G); text(c, t, al ? bx + W - 2 : bx + 3, cy - 4, G, 1, al); }
    text(c, `G ${f.g.toFixed(1)}`, x0 + 5, cy + 10, D); if (game.armed) text(c, `MSL ${me.missiles}`, x1 - 4, cy + 10, D, 1, 1);
  }

  // Amber radar that paints the real land ahead of you
  #scope(c, game, dt) {
    const S = this.scope, f = game.player.flight, R = this.radar;
    if (R.width !== S.w || R.height !== S.h) { R.width = S.w; R.height = S.h; const q = R.getContext('2d'); q.fillStyle = '#140d0c'; q.fillRect(0, 0, S.w, S.h); }
    const q = R.getContext('2d'), reach = 3600, ax = S.w / 2, ay = S.h - 8, len = S.h - 12, open = 0.86;
    this.dir = this.dir || 1; const from = this.sweep; this.sweep += this.dir * dt * 1.3; if (Math.abs(this.sweep) > open) { this.sweep = Math.sign(this.sweep) * open; this.dir *= -1; }
    const n = Math.max(1, Math.ceil(Math.abs(this.sweep - from) * len));
    for (let i = 0; i <= n; i++) { const a = from + (this.sweep - from) * i / n, H = f.heading + a, sh = Math.sin(H), ch = Math.cos(H); let prev = 0;
      for (let p = 2; p < len; p++) { const dist = p / len * reach, g = this.world.height(f.pos.x + sh * dist, f.pos.z - ch * dist), up = g - prev; prev = g;
        q.fillStyle = g < 0 ? '#1c1110' : up > 14 ? '#ffc861' : up > 3 ? '#e08a2c' : g > 60 ? '#a3551f' : Math.random() < 0.25 ? '#8a4519' : '#5c2d15'; q.fillRect(Math.round(ax + Math.sin(a) * p), Math.round(ay - Math.cos(a) * p), 1, 1); } }
    c.fillStyle = '#0b0708'; c.fillRect(S.x - 2, S.y - 2, S.w + 4, S.h + 4); c.drawImage(R, S.x, S.y);
    const X = S.x + ax, Y = S.y + ay; line(c, X, Y, X + Math.sin(this.sweep) * len, Y - Math.cos(this.sweep) * len, '#ffe9ad');
    for (const e of [-open, open]) line(c, X, Y, X + Math.sin(e) * len, Y - Math.cos(e) * len, '#c9772a');
    for (const p of game.pilots) { if (!(p.bot || p.remote) || !p.alive) continue; const dx = p.flight.pos.x - f.pos.x, dz = p.flight.pos.z - f.pos.z, dd = Math.hypot(dx, dz) / reach, a = Math.atan2(dx, -dz) - f.heading, b = Math.atan2(Math.sin(a), Math.cos(a)); if (dd > 1 || Math.abs(b) > open) continue; const x = Math.round(X + Math.sin(b) * dd * len), y = Math.round(Y - Math.cos(b) * dd * len); c.fillStyle = '#ff5145'; c.fillRect(x - 1, y - 1, 3, 3); }
    const T = '#e08a2c'; text(c, 'TER', S.x + 1, S.y + 1, T); text(c, '3.6', S.x + S.w - 1, S.y + 1, T, 1, 1);
  }
}
