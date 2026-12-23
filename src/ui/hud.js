// Everything drawn on top of the 3D picture: scores, targets, map, menu, touch buttons.
import { text, textWidth, line, ring, disc } from './font.js';
import { Cockpit } from './cockpit.js';
import { RULES } from '../sim/game.js';
import { SIZE } from '../sim/world.js';
import { Vector3 } from 'three';
const W = '#fff7ea', DIM = '#cdbfe0', INK = '#1b1530', RED = '#ff5a4d', GOLD = '#ffcb52', GREEN = '#8df0a4';
const _a = new Vector3();

export class Hud {
  constructor(canvas, world) {
    this.cv = canvas; this.c = canvas.getContext('2d'); this.world = world; this.cockpit = new Cockpit(world); this.feed = []; this.zones = []; this.hitMark = 0; this.hurt = 0;
    // A small painted map for the round radar
    const M = 256, k = document.createElement('canvas'); k.width = k.height = M; const q = k.getContext('2d'), im = q.createImageData(M, M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const h = world.height(i / M * SIZE, j / M * SIZE), l = world.lit[(j * 4) * 1024 + i * 4], s = 0.65 + 0.35 * l;
      const c = h < -14 ? [34, 58, 120] : h < 0 ? [74, 150, 176] : h < 5 ? [236, 206, 150] : h > 210 ? [150 * s, 128 * s, 170 * s] : world.forest[(j * 4) * 1024 + i * 4] > 0.45 ? [196 * s, 82 * s, 42 * s] : [176 * s, 156 * s, 76 * s]; im.data.set([...c, 255], (j * M + i) * 4); }
    q.putImageData(im, 0, 0); this.map = k; this.mapScale = M / SIZE;
  }
  resize(w, h) { this.w = this.cv.width = w; this.h = this.cv.height = h; this.c.imageSmoothingEnabled = false; }

  events(list, me) {
    for (const e of list) {
      if (e.type === 'hit' && e.by === me) this.hitMark = 0.14;
      if (e.type === 'hit' && e.pilot === me) this.hurt = 0.35;
      if (e.type === 'kill' && e.pilot === me) this.how = e.how;
      if (e.type === 'kill') this.feed.unshift({ t: 4.5, s: e.pilot === me ? (e.by ? `${e.by.name} got you` : e.how === 'splash' ? 'You hit the water' : 'You hit the ground') : e.by === me ? `You shot down ${e.pilot.name}` : `${e.pilot.name} crashed`, c: e.pilot === me ? RED : e.by === me ? GOLD : DIM });
    }
    this.feed.length = Math.min(this.feed.length, 4);
  }

  draw(s, dt) {
    const { c, w, h } = this, { game, view, input } = s, me = game.player, f = me.flight; this.zones = [];
    c.clearRect(0, 0, w, h);
    this.hitMark = Math.max(0, this.hitMark - dt); this.hurt = Math.max(0, this.hurt - dt);
    if (s.screen === 'title') return this.#title(s);
    const inside = view.mode === 'cockpit' && me.alive;
    // low-altitude warning
    let low = false; if (me.alive) for (const t of [0.8, 1.6, 2.4]) if (f.pos.y + f.vel.y * t < this.world.surface(f.pos.x + f.vel.x * t, f.pos.z + f.vel.z * t) + 6) low = true;
    this.cockpit.low = low;
    if (me.alive) this.#targets(game, view);
    if (inside) this.cockpit.draw(c, w, h, game, view, dt);
    if (me.alive && !inside) this.#instruments(game, view, input);
    if (me.alive && input.mode === 'mouse' && s.screen === 'play') { const x = w / 2 + input.aim.x * h * 0.42, y = h / 2 - input.aim.y * h * 0.42; line(c, w / 2, h / 2, x, y, 'rgba(255,247,234,.28)', 2); ring(c, x, y, 5, INK); ring(c, x, y, 4, W); }
    if (low && me.alive && view.shared.uTime.value % 0.4 < 0.25) text(c, 'PULL UP', w / 2, h * 0.28, RED, 2, 0.5, INK);
    if (this.hurt > 0) { c.fillStyle = `rgba(226,52,52,${this.hurt * 0.9})`; for (const r of [[0, 0, w, 5], [0, h - 5, w, 5], [0, 0, 5, h], [w - 5, 0, 5, h]]) c.fillRect(...r); }
    // score and messages
    const rx = w - 8; text(c, me.kills, rx, 8, GOLD, 2, 1, INK); text(c, 'KILLS', rx - textWidth(me.kills, 2) - 6, 15, W, 1, 1, INK);
    this.feed.forEach((m, i) => { m.t -= dt; if (m.t > 0) text(c, m.s, rx - (input.touch ? 30 : 0), 28 + i * 10, m.c, 1, 1, INK); }); this.feed = this.feed.filter((m) => m.t > 0);
    if (me.shield > 0 && me.alive) this.#plate(`SHIELD ${Math.ceil(me.shield)}`, w / 2, input.touch && w < h ? h * 0.18 : 12, GREEN);
    if (!me.alive) { text(c, this.how === 'shot' ? 'SHOT DOWN' : 'CRASHED', w / 2, h * 0.36, RED, 3, 0.5, INK); text(c, `Back in the air in ${Math.max(1, Math.ceil(RULES.respawn - me.deadFor))}`, w / 2, h * 0.36 + 30, W, 1, 0.5, INK); }
    if (s.note && s.note.t > 0) { s.note.t -= dt; this.#plate(s.note.s, w / 2, h - (inside ? this.cockpit.H + 16 : 22)); }
    if (input.touch) this.#touch(input);
    if (s.screen === 'pause') this.#menu(s);
  }

  #plate(s, x, y, col = W) { const n = textWidth(s) + 12; this.c.fillStyle = 'rgba(27,21,48,.78)'; this.c.fillRect(Math.round(x - n / 2), Math.round(y) - 4, n, 15); text(this.c, s, x, y, col, 1, 0.5); }

  #targets(game, view) {
    const { c, w, h } = this, me = game.player, f = me.flight;
    for (const p of game.pilots) {
      if (p.team === me.team || !p.alive) continue;
      const d = p.flight.pos.distanceTo(f.pos); if (d > 7000) continue;
      const s = view.project(p.flight.pos), on = p === me.target, col = on ? (me.lock === 1 ? RED : GOLD) : '#e9a08c';
      if (s.on) {
        const r = Math.max(5, Math.min(20, 2600 / d)), x = Math.round(s.x), y = Math.round(s.y);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { line(c, x + a * r, y + b * r, x + a * (r - 3), y + b * r, col); line(c, x + a * r, y + b * r, x + a * r, y + b * (r - 3), col); }
        if (on) {
          this.#plate(`${p.name} ${(d / 1000).toFixed(1)}`, x, y - r - (me.lock === 1 ? 17 : 13), col);
          c.fillStyle = INK; c.fillRect(x - 11, y + r + 6, 22, 4); c.fillStyle = col; c.fillRect(x - 10, y + r + 7, Math.round(20 * p.hp / 100), 2);
          if (me.lock > 0 && me.lock < 1) { const q = r + 18 * (1 - me.lock) + 3; for (const [a, b] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) line(c, x + a * q, y + b * q, x + a * (q + 3), y + b * (q + 3), W); }
          if (me.lock === 1) { ring(c, x, y, r + 4, RED); this.#plate('LOCK', x + r + 26, y - 3, RED); }
          // Put your sight on this dot to hit a moving target
          if (d < 1500) { const a = view.project(game.aimPoint(me, p, _a)); if (a.on) { line(c, x, y, a.x, a.y, 'rgba(255,203,82,.45)', 2); ring(c, a.x, a.y, 3, GOLD); c.fillStyle = GOLD; c.fillRect(Math.round(a.x), Math.round(a.y), 1, 1); } }
        }
      } else if (view.mode !== 'cockpit' || on) {
        // Arrow at the screen edge pointing to someone out of view
        let x = s.x - w / 2, y = s.y - h / 2; if (s.behind) { x = -x; y = -y; } const q = Math.min((w / 2 - 14) / Math.abs(x || 1), (h / 2 - 14) / Math.abs(y || 1)); x = w / 2 + x * q; y = h / 2 + y * q;
        const a = Math.atan2(y - h / 2, x - w / 2); for (let i = 0; i < 6; i++) { const ww = 5 - i; line(c, x + Math.cos(a) * i - Math.sin(a) * ww * 0.8, y + Math.sin(a) * i + Math.cos(a) * ww * 0.8, x + Math.cos(a) * i + Math.sin(a) * ww * 0.8, y + Math.sin(a) * i - Math.cos(a) * ww * 0.8, col); }
      }
    }
  }

  #instruments(game, view, input) {
    const { c, w, h } = this, me = game.player, f = me.flight, top = view.mode === 'top';
    if (!top) { // gun sight sits where the bullets go
      const s = view.project(f.forward(_a).multiplyScalar(900).add(f.pos)); if (s.on) { const x = Math.round(s.x), y = Math.round(s.y), col = this.hitMark > 0 ? RED : W; ring(c, x, y, 7, INK); ring(c, x, y, 6, col); c.fillStyle = col; c.fillRect(x, y, 1, 1); if (this.hitMark > 0) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) line(c, x + a * 4, y + b * 4, x + a * 9, y + b * 9, RED); }
    }
    // round map, bottom left
    const R = Math.round(Math.min(34, h * 0.13)), mx = R + 9, my = h - R - (input.touch ? h - 2 * R - 18 : 9), reach = 3000, k = this.mapScale;
    disc(c, mx, my, R + 2, INK); c.save(); c.beginPath(); c.arc(mx, my, R, 0, 7); c.clip(); c.translate(mx, my); c.rotate(-f.heading); const z = R / reach / k; c.scale(z, z);
    const px = ((f.pos.x % SIZE) + SIZE) % SIZE * k, pz = ((f.pos.z % SIZE) + SIZE) % SIZE * k; for (const i of [-256, 0, 256]) for (const j of [-256, 0, 256]) c.drawImage(this.map, i - px, j - pz); c.restore();
    ring(c, mx, my, R + 1, DIM);
    for (const p of game.pilots) { if (!p.bot || !p.alive) continue; const dx = p.flight.pos.x - f.pos.x, dz = p.flight.pos.z - f.pos.z, a = Math.atan2(dx, -dz) - f.heading, d = Math.min(1, Math.hypot(dx, dz) / reach) * (R - 2), x = Math.round(mx + Math.sin(a) * d), y = Math.round(my - Math.cos(a) * d); c.fillStyle = INK; c.fillRect(x - 2, y - 2, 5, 5); c.fillStyle = p === me.target ? GOLD : RED; c.fillRect(x - 1, y - 1, 3, 3); }
    c.fillStyle = INK; c.fillRect(mx - 2, my - 3, 5, 7); c.fillStyle = W; c.fillRect(mx, my - 2, 1, 5); c.fillRect(mx - 1, my, 3, 1);
    // numbers beside the map
    const x = mx + R + 10, y = input.touch ? 14 : h - 49; text(c, Math.round(f.speed * 3.6), x, y, W, 2, 0, INK); text(c, 'KM/H', x + textWidth(Math.round(f.speed * 3.6), 2) + 5, y + 7, DIM, 1, 0, INK);
    text(c, `ALT ${Math.round(f.pos.y)} M`, x, y + 19, W, 1, 0, INK);
    const bar = (y2, v, col) => { c.fillStyle = INK; c.fillRect(x, y2, 62, 5); c.fillStyle = col; c.fillRect(x + 1, y2 + 1, Math.round(60 * v), 3); }; bar(y + 31, me.hp / 100, me.hp < 35 ? RED : GREEN); if (!input.touch) bar(y + 37, f.throttle, f.boost > 0.4 ? GOLD : DIM);
    if (!input.touch) { const bx = w - 9; for (let i = 0; i < RULES.missileMax; i++) { const X = bx - i * 7 - 3, Y = h - 22, on = i < me.missiles; c.fillStyle = INK; c.fillRect(X - 2, Y - 2, 6, 17); c.fillStyle = on ? W : '#5b5280'; c.fillRect(X, Y, 2, 12); c.fillStyle = on ? RED : '#5b5280'; c.fillRect(X, Y, 2, 3); c.fillRect(X - 1, Y + 10, 4, 2); } text(c, 'MISSILES', bx, h - 34, DIM, 1, 1, INK); }
  }

  #button(id, x, y, W2, H2, label, hot) { const { c } = this; x = Math.round(x); y = Math.round(y); c.fillStyle = INK; c.fillRect(x - 1, y - 1, W2 + 2, H2 + 2); c.fillStyle = hot ? '#d8323a' : '#3a3357'; c.fillRect(x, y, W2, H2); c.fillStyle = hot ? '#ff8a7a' : '#6b6192'; c.fillRect(x, y, W2, 1); text(c, label, x + W2 / 2, y + H2 / 2 - 3, W, 1, 0.5); this.zones.push({ id, x, y, w: W2, h: H2 }); }

  #title(s) {
    const { c, w, h } = this, big = w > 400 ? 6 : 4, y = h * 0.15;
    text(c, 'PLANE GAME', w / 2, y, W, big, 0.5, INK);
    const by = Math.round(y + big * 7 + 14); this.#button('start', w / 2 - 50, by, 100, 20, 'TAKE OFF', true);
    const K = s.input.touch ? [['LEFT THUMB', 'STEER'], ['RIGHT BUTTONS', 'SHOOT, MISSILE, BOOST']] : [['MOUSE OR ARROWS', 'STEER'], ['LEFT CLICK OR SPACE', 'GUNS'], ['RIGHT CLICK OR F', 'MISSILE'], ['SHIFT', 'AFTERBURNER'], ['X', 'BRAKE'], ['C', 'CHANGE CAMERA'], ['P', 'PAUSE AND SETTINGS']];
    // Two columns of controls on wide screens, one on phones held upright
    const cols = w > 460 && K.length > 3 ? 2 : 1, rows = Math.ceil(K.length / cols), cw = cols === 2 ? Math.min(240, w / 2 - 6) : 0, y0 = h - rows * 12 - 7;
    c.fillStyle = 'rgba(27,21,48,.72)'; c.fillRect(0, y0 - 7, w, h);
    K.forEach(([a, b], i) => { const x = cols === 2 ? w / 2 + (i < rows ? -cw * 0.5 : cw * 0.42) : w / 2, y2 = y0 + (i % rows) * 12; text(c, a, x - 5, y2, GOLD, 1, 1); text(c, b, x + 6, y2, W); });
  }

  #menu(s) {
    const { c, w, h } = this, o = s.options; c.fillStyle = 'rgba(27,21,48,.72)'; c.fillRect(0, 0, w, h);
    const rows = [['resume', 'KEEP FLYING', 1], ['style', `CONTROLS  ${o.easy ? 'EASY' : 'PRO (FULL LOOPS AND ROLLS)'}`], ['invert', `UP MEANS  ${o.invert ? 'NOSE DOWN' : 'NOSE UP'}`], ['pixels', `PIXEL SIZE  ${o.pixels ? o.pixels : 'AUTO'}`], ['sound', `SOUND  ${o.sound ? 'ON' : 'OFF'}`]];
    const y = h / 2 - 62; text(c, 'PAUSED', w / 2, y - 24, W, 2, 0.5, INK); rows.forEach(([id, l, hot], i) => this.#button(id, w / 2 - 108, y + i * 25, 216, 19, l, hot));
  }

  #touch(input) {
    const { c, w, h } = this; const b = (id, x, y, r, l, on) => { ring(c, x, y, r, INK); ring(c, x, y, r - 1, on ? GOLD : W); text(c, l, x, y - 3, on ? GOLD : W, 1, 0.5, INK); this.zones.push({ id, x: x - r, y: y - r, w: r * 2, h: r * 2 }); };
    const t = input.held; b('gun', w - 40, h - 42, 28, 'GUN', t.gun); b('missile', w - 94, h - 28, 20, 'MSL', t.missile); b('boost', w - 32, h - 98, 20, 'BOOST', t.boost); b('camera', w - 80, h - 80, 16, 'CAM'); b('pause', w - 20, 42, 12, 'II');
    const j = input.thumb; if (j) { ring(c, j.x0, j.y0, 26, 'rgba(255,247,234,.6)'); disc(c, j.x, j.y, 9, 'rgba(255,247,234,.7)'); } else { ring(c, 52, h - 52, 26, 'rgba(255,247,234,.35)'); text(c, 'STEER', 52, h - 55, 'rgba(255,247,234,.6)', 1, 0.5); }
  }
}
