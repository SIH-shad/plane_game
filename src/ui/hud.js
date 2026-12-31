// Everything drawn on top of the 3D picture: scores, targets, map, menu, touch buttons.
import { text, textWidth, line, ring, disc, panel } from './font.js';
import { Cockpit } from './cockpit.js';
import { RULES } from '../sim/game.js';
import { Chart } from './map.js';
import { Desk } from './desk.js';
import { gap, spot, RUNWAY } from '../sim/places.js';
import { Vector3 } from 'three';
import { COLORS, BRIGHT } from '../config.js';
import { orbit } from '../sim/orbit.js';
import { num, height, span } from './dom.js';
import { LEVELS } from '../render/post.js';
import { SPEC, KNOT, TELEGRAPH } from '../sim/sub.js';
import { ROOMS, LADDERS } from '../sim/boat.js';
import { label, solution } from './deskpics.js';
const W = '#fff7ea', DIM = '#cdbfe0', INK = '#1b1530', RED = '#ff5a4d', GOLD = '#ffcb52', GREEN = '#8df0a4';
const _a = new Vector3(), TH = (n) => `${n}${['TH', 'ST', 'ND', 'RD'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'TH'}`, clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${Math.floor(ms / 100) % 10}`;

export class Hud {
  constructor(canvas, world) {
    this.cv = canvas; this.c = canvas.getContext('2d'); this.world = world; this.cockpit = new Cockpit(world); this.feed = []; this.zones = []; this.hitMark = 0; this.hurt = 0;
    this.chart = new Chart(world); this.desk = new Desk(this.chart); this.fade = 0; this.report = null; this.banner = { t: 0, s: '' };
  }
  // w, h: size in layout units. k: real pixels in one unit
  resize(w, h, k = 1, W = w, H = h) { this.w = w; this.h = h; this.cv.width = W; this.cv.height = H; this.c.setTransform(k, 0, 0, k, 0, 0); this.c.imageSmoothingQuality = 'high'; this.cockpit.sharp = k; }

  events(list, me) {
    for (const e of list) {
      if (e.type === 'lift' && !e.soft) this.fade = 1; if (e.type === 'aboard' || e.type === 'ashore') this.fade = 0.7; if (e.type === 'torpedoed') this.report = { r: { hit: e.name, half: !!e.name && !e.kill, sea: e.ground ? 'IT RAN INTO THE SEA BED' : 'IT EXPLODED IN OPEN WATER' }, t: 6 }; if (e.type === 'fishend') this.feed.unshift({ t: 5, s: 'A torpedo ran out of battery', c: GOLD }); if (e.type === 'bombed' && !e.hit.kill) this.feed.unshift({ t: 4, s: `You damaged ${e.hit.name}`, c: GOLD }); if (e.type === 'report') this.report = { r: e.r, t: 9 }; if (e.type === 'razed' && e.by === me) this.feed.unshift({ t: 4.5, s: `You destroyed ${e.t.name}`, c: GOLD });
      if (e.type === 'hit' && e.by === me) this.hitMark = 0.14;
      if (e.type === 'hit' && e.pilot === me) this.hurt = 0.35;
      if (e.type === 'kill' && e.pilot === me) this.how = e.how;
      if (e.type === 'kill' && !(e.by === me && e.pilot.remote)) this.feed.unshift({ t: 4.5, s: e.pilot === me ? (e.by ? `${e.by.name} ${e.how === 'sunk' ? 'sank your ship' : 'shot you down'}` : e.how === 'splash' ? 'You hit the water' : e.how === 'wreck' ? 'Your car was wrecked' : 'You hit the ground') : e.by === me ? `You shot down ${e.pilot.name}` : `${e.pilot.name} crashed`, c: e.pilot === me ? RED : e.by === me ? GOLD : DIM });
    }
    this.feed.length = Math.min(this.feed.length, 4);
  }

  draw(s, dt) {
    const { c, w, h } = this, { game, view, input } = s, me = game.player, fly = game.flying, f = me.flight, air = game.airborne, ride = game.ride; this.zones = [];
    c.clearRect(0, 0, w, h);
    this.hitMark = Math.max(0, this.hitMark - dt); this.hurt = Math.max(0, this.hurt - dt);
    if (s.screen === 'apollo') { const A = s.apollo; if (input.touch && A?.M?.place === 'walk' && !A.book.shown) { const j = input.thumb; if (j) { ring(c, j.x0, j.y0, 26, 'rgba(255,247,234,.6)'); disc(c, j.x, j.y, 9, 'rgba(255,247,234,.7)'); } else { ring(c, 52, h - 60, 26, 'rgba(255,247,234,.35)'); text(c, 'MOVE', 52, h - 63, 'rgba(255,247,234,.6)', 1, 0.5); } } return; } if (s.screen === 'title') return this.#title(s);
    if (s.screen === 'map') return this.chart.full(c, w, h, game, s.way, input.touch, (...a) => this.#button(...a));
    if (s.screen === 'desk') return this.desk.draw(c, w, h, s, (...a) => this.#button(...a), this.zones);
    if (s.screen === 'space') return this.#globe(s);
    if (view.watch) { this.#flight(s); if (s.screen === 'pause') this.#menu(s); return; }
    if (view.follow) return this.#ride(s, dt);
    if (game.boat && me.alive) return this.#boat(s, dt);
    const inside = view.mode === 'cockpit' && !['heli', 'bomber'].includes(game.ride?.kind) && me.alive && fly, base = inside ? this.cockpit.H + 16 : input.touch && w < h && !game.ride ? 84 : 22;
    // low-altitude warning
    let low = false; if (me.alive && air && !f.gearDown) for (const t of [0.8, 1.6, 2.4]) if (f.pos.y + f.vel.y * t < this.world.surface(f.pos.x + f.vel.x * t, f.pos.z + f.vel.z * t) + 6) low = true;
    this.cockpit.low = low;
    if (game.net) this.#names(game, view);
    if (me.alive && s.way) this.#marker(game, view, s.way);
    if (me.alive && air) { this.#targets(game, view); this.#aims(game, view); if (ride.kind === 'bomber' && !game.seat) this.#sight(s); if (f.gearDown && ride.kind !== 'heli') this.#runway(game, view); }
    if (inside) this.cockpit.draw(c, w, h, game, view, dt);
    if (me.alive && !inside) this.#instruments(game, view, input, s.way);
    if (me.alive && fly && ride.kind !== 'heli' && input.mode === 'mouse' && !input.still && s.screen === 'play') { const x = w / 2 + input.aim.x * h * 0.42, y = h / 2 - input.aim.y * h * 0.42; line(c, w / 2, h / 2, x, y, 'rgba(255,247,234,.28)', 2); ring(c, x, y, 5, INK); ring(c, x, y, 4, W); }
    if (low && view.shared.uTime.value % 0.4 < 0.25) text(c, 'PULL UP', w / 2, h * 0.28, RED, 2, 0.5, INK);
    if (this.hurt > 0) { c.fillStyle = `rgba(226,52,52,${this.hurt * 0.9})`; for (const r of [[0, 0, w, 5], [0, h - 5, w, 5], [0, 0, 5, h], [w - 5, 0, 5, h]]) c.fillRect(...r); }
    // score and messages
    const rx = w - 8, fight = game.hunted || me.kills > 0 || (game.net && game.armed); if (fight) { text(c, me.kills, rx, 8, GOLD, 2, 1, INK); text(c, 'KILLS', rx - textWidth(me.kills, 2) - 6, 15, W, 1, 1, INK); }
    this.feed.forEach((m, i) => { m.t -= dt; if (m.t > 0) text(c, m.s, rx - (input.touch ? 30 : 0), 28 + i * 10, m.c, 1, 1, INK); }); this.feed = this.feed.filter((m) => m.t > 0);
    if (me.shield > 0 && me.alive && (game.fighting || (game.net && game.armed && air))) this.#plate(`SHIELD ${Math.ceil(me.shield)}`, w / 2, input.touch && w < h ? h * 0.18 : 12, GREEN);
    if (!me.alive) { const g = Math.max(1, Math.ceil(RULES.respawn - me.deadFor)); text(c, this.how === 'shot' ? 'SHOT DOWN' : this.how === 'sub' ? 'SUBMARINE LOST' : this.how === 'sunk' ? 'SHIP SUNK' : 'CRASHED', w / 2, h * 0.36, RED, 3, 0.5, INK); this.#plate(game.mode === 'dogfight' ? `Back in the air in ${g}` : `Waking up at the airport in ${g}`, w / 2, h * 0.36 + 32); }
    // Name of the place you have just reached
    const here = me.alive && !(air && f.pos.y > 500) ? game.placeAt(game.body.pos) : null; if (here !== this.here) { this.here = here; if (here) this.banner = { t: 3.2, s: here.name }; } if (this.banner.t > 0) { this.banner.t -= dt; const y = h * 0.16, n = textWidth(this.banner.s, 2) + 20; c.globalAlpha = Math.min(1, this.banner.t * 2); c.fillStyle = 'rgba(27,21,48,.7)'; c.fillRect(Math.round(w / 2 - n / 2), Math.round(y) - 6, n, 26); c.fillStyle = GOLD; c.fillRect(Math.round(w / 2 - n / 2), Math.round(y) + 20, n, 1); text(c, this.banner.s, w / 2, y, W, 2, 0.5); c.globalAlpha = 1; }
    if (game.net) this.#online(s, dt);
    if (me.alive && s.screen === 'play') { const p = this.#prompt(s); if (p) { const n = textWidth(p[0]) + 12, room = w / 2 - n / 2 < 150 && !input.touch && !inside ? w - n / 2 - 5 : w / 2; this.#plate(p[0], room, h - base, p[1] || W); } }
    if (s.note && s.note.t > 0) { s.note.t -= dt; this.#plate(s.note.s, w / 2, h - base - 19, DIM); }
    if (this.report) this.#told(dt, h * 0.27); if (this.fade > 0) { this.fade = Math.max(0, this.fade - dt * 1.4); c.fillStyle = `rgba(20,14,36,${Math.min(1, this.fade * 1.6)})`; c.fillRect(0, 0, w, h); }
    if (input.touch) this.#touch(s);
    if (s.screen === 'pause') this.#menu(s); if (s.screen === 'players') this.#players(s);
  }

  // ---------- in the submarine ----------
  #boat(s, dt) {
    const { c, w, h } = this, { game, view, input } = s, v = game.boat, S = v.S, touch = input.touch, wide = w >= 420, helm = !!game.ride, D = 57.29578, deg = (a) => Math.round(((a * D) % 360 + 360) % 360) % 360, three = (n) => String(n).padStart(3, '0'), play = s.screen === 'play'; if (s.screen === 'boat') { this.#latest(v, dt, 30); if (this.report) this.#told(dt, h * 0.27); return; }
    if (view.scope) this.#scope(s, v); else if (helm && view.mode !== 'cockpit') this.#sea(s, v);
    // one row of numbers
    const floor = -game.world.height(v.pos.x, v.pos.z) - v.keel, bh = wide ? 33 : 74, y0 = h - bh, cells = [['SPEED', `${Math.abs(v.u / KNOT).toFixed(1)} KN`, (TELEGRAPH.reduce((a, b) => (Math.abs(b[0] - S.spd) < Math.abs(a[0] - S.spd) ? b : a)))[1], W], ['COURSE', three(deg(v.heading)), S.head === null ? 'BY HAND' : S.way.length ? 'ROUTE' : `ORDER ${three(deg(S.head))}`, W], ['DEPTH', `${v.keel.toFixed(v.keel < 100 ? 1 : 0)} M`, S.dep < 9.5 ? 'ORDER SURFACE' : `ORDER ${Math.round(S.dep)} M`, v.keel > SPEC.test ? RED : W], ['UNDER YOU', `${Math.max(0, Math.round(floor))} M`, v.shoal ? 'CREW HOLDS 10 M' : '', floor < 8 && v.keel > 10 ? RED : W], ['BATTERY', `${Math.round(S.bat * 100)}%`, v.running ? 'DIESELS ON' : S.o2 < 18 ? `AIR ${S.o2.toFixed(1)}%` : '', S.bat < 0.15 ? RED : v.running ? GREEN : W]], cols = wide ? 5 : 3, cw = (w - 16) / cols;
    if (!(touch && !wide && !helm)) { c.fillStyle = 'rgba(27,21,48,.74)'; c.fillRect(0, y0, w, bh); cells.forEach(([a, b, o, col], i) => { const x = 9 + (i % cols) * cw, y = y0 + 4 + Math.floor(i / cols) * 36; text(c, a, x, y, DIM, 0.85); text(c, b, x, y + 8, col, 1.45); text(c, o, x, y + 21, GOLD, 0.8); }); }
    if (!helm && !view.scope) this.#plan(game, 9, 8, wide ? 150 : 128); else if (!view.scope) { const mx = 33, my = 34; this.chart.mini(c, mx, my, 26, game, view.mode === 'top' ? 0 : view.eye.yaw, 1700, s.way); // how the boat lies in the water
      const tx = mx + 40, ty = 20; text(c, `${Math.abs(v.pitch * D).toFixed(0)}° ${v.pitch > 0.009 ? 'UP' : v.pitch < -0.009 ? 'DOWN' : 'LEVEL'}`, tx, ty, W, 1, 0, INK); text(c, Math.abs(v.vel.y) < 0.06 ? 'HOLDS DEPTH' : `${Math.abs(v.vel.y).toFixed(1)} M/S ${v.vel.y > 0 ? 'RISING' : 'SINKING'}`, tx, ty + 10, DIM, 1, 0, INK); if (S.hp < 99) text(c, `HULL ${Math.round(S.hp)}%`, tx, ty + 20, S.hp < 60 ? RED : GOLD, 1, 0, INK); }
    // the lesson step, alarms, messages
    const st = s.step, top = wide ? 8 : touch ? 72 : 52; if (st && play && !view.scope) { const t = `${st.t}`, left = wide ? 168 : 0, right = touch && wide ? 62 : 8, n = Math.min(w - left - right - 4, Math.max(textWidth(t), 90) + 16), X = Math.min(Math.max(w / 2 - n / 2, left), w - right - n); panel(c, X, top, n, 26, 'rgba(27,21,48,.82)', 3); text(c, `LESSON ${st.n}, STEP ${st.k} OF ${st.of}`, X + n / 2, top + 4, GOLD, 0.85, 0.5); text(c, t, X + n / 2, top + 14, W, Math.min(1, (n - 10) / textWidth(t)), 0.5); }
    const al = v.keel > SPEC.crush ? 'THE HULL IS BEING CRUSHED. GO UP' : v.keel > SPEC.test ? 'TOO DEEP FOR THIS HULL' : S.leak > 3 ? 'WATER IS COMING IN' : v.land && Math.abs(v.u) > 1.5 && v.keel > 10 ? 'LAND AHEAD. TURN' : S.bat < 0.06 && !v.running ? 'BATTERY NEARLY EMPTY. COME UP TO 18 M' : S.o2 < 17 ? 'BAD AIR. RAISE THE SNORKEL' : ''; if (al && view.shared.uTime.value % 0.9 < 0.62) text(c, al, w / 2, h * 0.24, RED, w > 480 ? 1.7 : 1.15, 0.5, INK);
    this.#latest(v, dt, y0 - 34); if (this.feed.length) { this.feed.forEach((m, i) => { m.t -= dt; if (m.t > 0) text(c, m.s, w - 8, 28 + i * 10, m.c, 1, 1, INK); }); this.feed = this.feed.filter((m) => m.t > 0); }
    if (play) { const p = helm || view.scope ? null : this.#prompt(s), key = (k, t) => (touch ? t : `${k}   ${t}`); if (p) this.#plate(p[0], w / 2, y0 - 16, p[1] || W); else if (view.scope && !touch) this.#plate(w > 480 ? 'CLICK   NAME THE SHIP IN THE MIDDLE      WHEEL   ZOOM      E   STOP LOOKING' : 'CLICK  NAME      WHEEL  ZOOM      E  STOP', w / 2, y0 - 16, DIM); else if (helm && !touch && (s.sat < 25 || view.mode === 'cockpit')) this.#plate(w > 560 ? 'W S  SPEED     A D  TURN     SPACE X  UP, DOWN     G  ALL PANELS     V  PERISCOPE     E  LEAVE THE HELM' : 'W S  SPEED     A D  TURN     SPACE X  UP, DOWN     G  PANELS', w / 2, y0 - 16, W); else if (!helm && !view.scope && !p && !touch && s.aboard < 14) this.#plate(key('G', 'ALL PANELS, LESSONS AND A PLAN OF THE BOAT'), w / 2, y0 - 16, W); }
    if (s.note && s.note.t > 0) { s.note.t -= dt; this.#plate(s.note.s, w / 2, y0 - 50, GOLD); } if (this.report) this.#told(dt, h * 0.27); if (this.fade > 0) { this.fade = Math.max(0, this.fade - dt * 1.6); c.fillStyle = `rgba(12,10,20,${Math.min(1, this.fade * 1.3)})`; c.fillRect(0, 0, w, h); }
    if (game.net) this.#online(s, dt); if (touch && play) this.#boatTouch(s, v, helm, y0); if (s.screen === 'pause') this.#menu(s); if (s.screen === 'players') this.#players(s);
  }
  #latest(v, dt, y) { const l = v.log.at(-1); if (l !== this.boatLog) { this.boatLog = l; this.boatLogT = l ? 4.5 : 0; } if (this.boatLogT > 0) { this.boatLogT -= dt; this.#plate(l.s, this.w / 2, y, /HIT|LAND|EMERG/.test(l.s) ? RED : GREEN); } }
  // The deck you are on, seen from above
  #plan(game, x, y, W0) { const { c } = this, i = game.in; if (!i) return; const X = (z) => x + 3 + (z + 38) / 74 * (W0 - 6), Y = y + 22; panel(c, x, y, W0, 40, 'rgba(27,21,48,.74)', 3); const here = game.boatRoom(); for (const r of ROOMS) if (r.d === i.d) { c.fillStyle = r === here ? 'rgba(255,203,82,.42)' : 'rgba(127,120,170,.32)'; c.fillRect(X(r.z0) + 0.6, Y - 6, X(r.z1) - X(r.z0) - 1.2, 20); } for (const l of LADDERS) { c.fillStyle = '#9fd8ff'; c.fillRect(X(l.z) - 1.2, Y + 4 + l.x * 2.4 - 1.2, 2.4, 2.4); } disc(c, X(i.z) - 0.5, Y + 3.5 + i.x * 2.4, 1.9, GOLD); text(c, here?.name || '', x + 5, y + 5, W); }
  // Ships you hear, when you steer from outside
  #sea(s, v) { const { c } = this, { game, view } = s, used = []; for (const t of game.sonar.list()) { if (t.lost && t.key !== game.sonar.pick) continue; const on = t.key === game.sonar.pick, me = v.pos, q = view.project(_a.set(me.x + gap(t.x - me.x), Math.max(-30, Math.min(8, (t.y ?? -4) + 6)), me.z + gap(t.z - me.z))); if (!q.on) continue; const name = `${label(t)} ${t.bad > 0.6 ? '?' : t.range < 950 ? `${Math.round(t.range / 10) * 10} M` : `${(t.range / 1000).toFixed(1)} KM`}`, n = textWidth(name) + 12; if (!on && used.some((u) => Math.abs(u[0] - q.x) < (u[2] + n) / 2 && Math.abs(u[1] - q.y) < 16)) continue; used.push([q.x, q.y, n]); this.#plate(name, q.x, q.y - 14, on ? GOLD : t.kind === 'fish' ? RED : '#7fe0e6'); if (on) { ring(c, q.x, q.y, 6, INK); ring(c, q.x, q.y, 5, GOLD); const a = solution(game, v), i = v.S.tubes.findIndex((x) => x.s === 4); if (i >= 0 && a && !a.no && !a.far && !a.land) this.#plate(s.input.touch ? `FIRE TUBE ${i + 1}` : `F   FIRE TUBE ${i + 1}`, q.x, q.y + 12, RED); } } }
  #scope(s, v) {
    const { c, w, h } = this, { game, view } = s, room = h - (w >= 420 ? 33 : 74), r = Math.min(room * 0.485, w * 0.48), cx = w / 2, cy = room / 2; c.save(); c.fillStyle = '#05070a'; c.beginPath(); c.rect(0, 0, w, h); c.moveTo(cx + r, cy); c.arc(cx, cy, r, 0, 6.2832, true); c.fill(); c.restore(); ring(c, cx, cy, r, '#1b2530'); line(c, cx - r, cy, cx - 5, cy, 'rgba(10,20,24,.85)'); line(c, cx + 5, cy, cx + r, cy, 'rgba(10,20,24,.85)'); line(c, cx, cy - r, cx, cy - 5, 'rgba(10,20,24,.85)'); line(c, cx, cy + 5, cx, cy + r, 'rgba(10,20,24,.85)'); for (let i = -8; i <= 8; i++) if (i) line(c, cx + i * r / 9, cy - (i % 4 ? 2 : 4), cx + i * r / 9, cy + (i % 4 ? 2 : 4), 'rgba(10,20,24,.85)');
    const a = Math.round(((view.eye.yaw * 57.29578) % 360 + 360) % 360) % 360; this.#plate(`${String(a).padStart(3, '0')}°   X ${view.zoom > 1 ? 6 : 1.5}`, cx, cy - r + 14, GOLD); if (v.S.scope < 0.98) this.#plate(v.keel > SPEC.scope + 1 ? 'TOO DEEP FOR THE PERISCOPE' : 'PERISCOPE GOING UP', cx, cy - r * 0.5, W);
    for (const t of game.sonar.list()) if (t.scope > game.sonar.time && t.real) { const q = view.project(_a.set(v.pos.x + gap(t.real.x - v.pos.x), 14, v.pos.z + gap(t.real.z - v.pos.z))); if (q.on && Math.hypot(q.x - cx, q.y - cy) < r * 0.95) { const sp = t.real.speed / KNOT; this.#plate(`${label(t)}   ${t.range < 950 ? `${Math.round(t.range)} M` : `${(t.range / 1000).toFixed(1)} KM`}   ${sp.toFixed(0)} KN`, q.x, q.y - 14, GOLD); } }
  }
  #boatTouch(s, v, helm, y0) {
    const { c, w, h } = this, { input, view, game } = s, t = input.held, b = (id, x, y, r, l, on) => { ring(c, x, y, r, INK); ring(c, x, y, r - 1, on ? GOLD : W); text(c, l, x, y - 3, on ? GOLD : W, 1, 0.5, INK); this.zones.push({ id, x: x - r, y: y - r, w: r * 2, h: r * 2 }); }; b('pause', w - 20, 20, 12, 'II'); b('boatpanel', w - 54, 22, 17, 'PANEL', true); if (game.net) b('chat', w - 92, 21, 14, 'CHAT');
    if (view.scope) { b('mark', w - 40, y0 - 34, 24, 'NAME', true); b('scopezoom', w - 96, y0 - 28, 18, 'ZOOM'); b('use', w - 40, y0 - 90, 20, 'STOP'); return; } b('camera', w - 20, 52, 13, 'CAM');
    if (helm) { b('up', w - 34, y0 - 86, 22, 'UP', t.up); b('down', w - 34, y0 - 34, 22, 'DOWN', t.down); b('boatfire', w - 88, y0 - 34, 20, 'FIRE'); b('boatscope', w - 88, y0 - 82, 17, 'SCOPE'); b('use', w - 134, y0 - 26, 18, 'LEAVE'); } else { const A = game.boatAction(); if (A && !A.no) b('use', w - 42, y0 - 40, 27, 'DO IT', true); }
    const j = input.thumb; if (j) { ring(c, j.x0, j.y0, 26, 'rgba(255,247,234,.6)'); disc(c, j.x, j.y, 9, 'rgba(255,247,234,.7)'); } else { ring(c, 48, y0 - 40, 26, 'rgba(255,247,234,.35)'); text(c, helm ? 'STEER' : 'MOVE', 48, y0 - 43, 'rgba(255,247,234,.6)', 1, 0.5); }
  }

  // Pictures a second, and which picture quality is in use
  speed(s) { const n = Math.round(s.fps || 0); text(this.c, `${n} FPS  ${s.level?.name || ''}`, 8, 8, n >= 50 ? GREEN : n >= 30 ? GOLD : RED, 1, 0, INK); }

  // Names of the satellites on the big Earth
  #globe(s) {
    const { view } = s; if (!view.globe) return; const cam = view.camera.position, used = []; for (const L of [...view.cosmos.labels].sort((a, b) => (b.u === view.pick) - (a.u === view.pick) || !!b.u - !!a.u)) { _a.set(...L.v); const d = _a.clone().sub(cam), t = Math.max(0, Math.min(1, -cam.dot(d) / d.lengthSq())); if (t < 0.999 && cam.clone().addScaledVector(d, t).length() < 6.36) continue; const q = view.project(_a); if (!q.on) continue; const n = textWidth(L.n) + 12, clash = used.some((e) => Math.abs(e[0] - q.x) < (e[2] + n) / 2 && Math.abs(e[1] - q.y) < 16); if (!clash) { used.push([q.x, q.y, n]); this.#plate(L.n, q.x, q.y - 17, L.c); } if (L.u) this.zones.push({ id: `sat:${L.u}`, x: q.x - Math.max(n / 2, 14), y: q.y - 24, w: Math.max(n, 28), h: 36 }); }
  }
  // Watching a rocket or satellite: everything the flight computer knows
  #flight(s) {
    const { c, w, h } = this, { view, game } = s, sp = game.space, m = sp.find(view.watch); if (!m) return; if (view.seenNow?.booster) return this.#home(s, m, view.seenNow); const q = view.seenNow || sp.look(m), touch = s.input.touch, wide = w >= 420, k = sp.rate, S = sp.time(), T = S - m.jobs[0].at; c.fillStyle = 'rgba(27,21,48,.72)'; c.fillRect(0, 0, w, 20);
    const sign = T < 0 ? '-' : '+', a = Math.abs(T), day = Math.floor(a / 86400), clk = `T ${sign} ${day ? `${day} D ` : ''}${[Math.floor(a / 3600) % 24, Math.floor(a / 60) % 60, Math.floor(a) % 60].map((n) => String(n).padStart(2, '0')).join(':')}`; text(c, m.n, 10, 7, GOLD); text(c, clk, w / 2, 7, W, 1, 0.5); if (!touch) text(c, wide ? `SPACE CLOCK  X ${num(k)}` : `X ${num(k)}`, w - 10, 7, k > 1 ? GOLD : DIM, 1, 1); else this.#button('endwatch', w - 48, 2, 44, 16, 'CLOSE');
    if (!q) return; if (q.wait) { const n = Math.ceil(q.wait); text(c, n > 10 ? '' : n, w / 2, h * 0.24, n <= 3 ? GOLD : W, 8, 0.5, INK); this.#foot(s, h - 13); return; }
    const o = orbit(q.r, q.v), I = q.f.info, up = q.h > 120e3 || q.sat, v = Math.hypot(...q.v), w_ = [q.v[0] + 7.292115e-5 * q.r[1], q.v[1] - 7.292115e-5 * q.r[0], q.v[2]], ground = Math.hypot(...w_), name = q.sat ? 'SATELLITE' : `STAGE ${q.stage + 1} / ${I.stages.length}`;
    const cells = [['HEIGHT', height(q.h)], [up ? 'ORBIT SPEED' : 'SPEED', `${num(up ? v : ground)} M/S`], ['HIGHEST POINT', o.e >= 1 ? 'NONE' : height(Math.max(0, o.top))], ['LOWEST POINT', o.bottom > 0 ? height(o.bottom) : 'IN THE GROUND']], cols = wide ? 5 : 2, bh = wide ? 34 : 78, y0 = h - bh - 17, cw = (w - 20) / cols; c.fillStyle = 'rgba(27,21,48,.72)'; c.fillRect(0, y0, w, h - y0);
    cells.forEach(([t, a_], i) => { const x = 10 + (i % cols) * cw, y = y0 + 6 + Math.floor(i / cols) * 23; text(c, t, x, y, DIM); text(c, a_, x, y + 11, i === 3 && o.bottom > 140e3 ? GREEN : W, wide ? 1.35 : 1.25); }); const x = wide ? 10 + 4 * cw : 10, y = wide ? y0 + 6 : y0 + 52, bw = wide ? cw - 4 : w - 20;
    text(c, name, x, y, DIM); text(c, q.th > 0 ? `${Math.round(q.th * 100)}%` : 'OFF', x + bw, y, q.th > 0 ? GOLD : DIM, 1, 1); c.fillStyle = INK; c.fillRect(x, y + 11, bw, 5); c.fillStyle = q.fuel < 0.15 ? RED : GOLD; c.fillRect(x + 0.5, y + 11.5, (bw - 1) * Math.max(0, q.fuel), 4); text(c, `${num(q.dv)} M/S LEFT`, x, y + 19, W); if (q.lit) this.#plate('BOOSTERS BURNING', w / 2, y0 - 32, GOLD);
    // the line of the program it is on, and the last thing that happened
    const st = q.f.jobs[q.job]?.steps, now = st?.[q.pc]; if (now && !q.over) this.#plate(`${q.th > 0 && ['burn', 'round', 'shape'].includes(now.act.k) ? 'NOW' : 'NEXT'}   ${now.text}`, w / 2, y0 - 15, W); let last = null; for (const l of q.f.log) { if (l.t > S + 0.01) break; last = l; } if (last !== this.lastLog) { this.lastLog = last; this.lastAt = performance.now(); } const age = performance.now() - (this.lastAt || 0); if (last && !q.over && age < 5000) { c.globalAlpha = Math.min(1, (5000 - age) / 600); text(c, last.what, w / 2, 30, last.kind === 'bad' ? RED : last.kind === 'good' ? GREEN : GOLD, wide ? 2 : 1.3, 0.5, INK); c.globalAlpha = 1; }
    if (q.over) { text(c, 'LOST', w / 2, h * 0.26, RED, 3, 0.5, INK); this.#plate(q.over, w / 2, h * 0.26 + 30, W); } this.#foot(s, h - 13, now); void span;
  }
  // Watching a booster on its way home: the gyroscope, the little engines, and how far it still is
  #home(s, m, q) {
    const { c, w, h } = this, { view, game } = s, sp = game.space, touch = s.input.touch, wide = w >= 420, trial = m === sp.trial, b = q.booster, B = q.B, k = trial ? 1 : sp.rate, lean = Math.acos(Math.max(-1, Math.min(1, B[8]))) * 57.2958, a = Math.hypot(B[6], B[7]), le = a > 1e-6 ? B[6] / a : 0, ln = a > 1e-6 ? B[7] / a : 0, foot = Math.max(0, q.x[2] - q.cm * B[8] - 1.7 * B[8]), off = Math.hypot(q.x[0], q.x[1]), miss = Math.hypot(...q.hit), T = q.T;
    c.fillStyle = 'rgba(27,21,48,.72)'; c.fillRect(0, 0, w, 20); text(c, trial ? 'PRACTICE DROP' : `${m.n}  BOOSTER`, 10, 7, GOLD); text(c, `${Math.floor(T / 60)}:${String(Math.floor(T) % 60).padStart(2, '0')} ON ITS OWN`, w / 2, 7, W, 1, 0.5); if (!touch) text(c, trial ? '' : wide ? `SPACE CLOCK  X ${num(k)}` : `X ${num(k)}`, w - 10, 7, k > 1 ? GOLD : DIM, 1, 1); else this.#button('endwatch', w - 48, 2, 44, 16, 'CLOSE');
    const side = (e, n) => `${Math.abs(n) > Math.abs(e) * 0.4 ? (n > 0 ? 'NORTH' : 'SOUTH') : ''}${Math.abs(n) > Math.abs(e) * 0.4 && Math.abs(e) > Math.abs(n) * 0.4 ? ' ' : ''}${Math.abs(e) > Math.abs(n) * 0.4 ? (e > 0 ? 'EAST' : 'WEST') : ''}`, down = q.v[2] < 0;
    const cells = [['HEIGHT', height(foot)], [down ? 'FALLING' : 'RISING', `${num(Math.abs(q.v[2]))} M/S`], [`FROM THE PAD${off > 30 ? `, ${side(q.x[0], q.x[1])}` : ''}`, height(off)], ['WOULD HIT', q.over ? '-' : `${height(miss)} OFF`]], cols = wide ? 5 : 2, bh = wide ? 34 : 78, y0 = h - bh - 17, cw = (w - 20) / cols; c.fillStyle = 'rgba(27,21,48,.72)'; c.fillRect(0, y0, w, h - y0);
    cells.forEach(([t, v], i) => { const x = 10 + (i % cols) * cw, y = y0 + 6 + Math.floor(i / cols) * 23; text(c, t, x, y, DIM, wide && w < 520 && i === 2 ? 0.85 : 1); text(c, v, x, y + 11, i === 3 && miss < 60 ? GREEN : W, wide ? 1.35 : 1.25); }); const x = wide ? 10 + 4 * cw : 10, y = wide ? y0 + 6 : y0 + 52, bw = wide ? cw - 4 : w - 20, bar = (yy, name, v, col, right) => { text(c, name, x, yy, DIM); text(c, right, x + bw, yy, W, 1, 1); c.fillStyle = INK; c.fillRect(x, yy + 8, bw, 3); c.fillStyle = col; c.fillRect(x, yy + 8, bw * Math.max(0, Math.min(1, v)), 3); };
    bar(y - 1, 'FUEL', q.fuel / Math.max(1, b.used.fuel), q.fuel < 1500 ? RED : GOLD, `${num(q.fuel / 1000, 1)} T`); bar(y + 13, 'GAS', q.gas / Math.max(1, b.used.gas), '#9fd8ff', `${num(q.gas)} KG`);
    // Gyroscope: seen from above. The dot is the nose; in the middle it points straight up.
    const r = wide ? 34 : 29, gy = y0 - r - 20, dial = (cx, name) => { disc(c, cx, gy, r + 2, 'rgba(27,21,48,.78)'); ring(c, cx, gy, r, '#6b6192', 1); text(c, name, cx, gy + r + 6, W, 1, 0.5, INK); }, gx = r + 14, R = (d) => r * Math.sqrt(Math.min(1, d / 90)); dial(gx, `LEAN ${num(lean, 1)}°`);
    for (const d of [5, 20, 45]) ring(c, gx, gy, R(d), '#4b426c', 0.8); line(c, gx - r, gy, gx + r, gy, '#4b426c'); line(c, gx, gy - r, gx, gy + r, '#4b426c'); text(c, 'N', gx, gy - r + 3, DIM, 0.8, 0.5); text(c, 'E', gx + r - 3, gy - 3, DIM, 0.8, 1); const px = gx + le * R(lean), py = gy - ln * R(lean); line(c, gx, gy, px, py, GOLD); disc(c, px, py, 3, lean < 3 ? GREEN : GOLD);
    // The little engines, seen from above: gold when they push
    const jx = w - r - 14, up = B[8] > 0.5, to = (p) => { let e = p[0], n = p[1]; if (up) { e = B[0] * p[0] + B[3] * p[1]; n = B[1] * p[0] + B[4] * p[1]; } return [e, -n]; }, body = r * 0.42; dial(jx, 'LITTLE ENGINES'); ring(c, jx, gy, body, '#8f86ad', 1.2); b.jets.forEach((j, i) => { const [u, v] = to([Math.cos(j.a), Math.sin(j.a)]), [du, dv] = to(j.d), p = q.jets[i] || 0, d = body + 4 + (j.ring % 2) * 5, X = jx + u * d, Y = gy + v * d; if (p > 0.03) line(c, X, Y, X - du * (5 + 8 * p), Y - dv * (5 + 8 * p), W); disc(c, X, Y, 1.8, b.broken.has(i) ? RED : p > 0.03 ? GOLD : '#7c719e'); });
    if (q.th > 0) { const e = Math.sin(q.sw[0] / 57.3) * 60, n = Math.sin(q.sw[1] / 57.3) * 60; disc(c, jx + e, gy - n, 2 + 2.6 * q.th, '#ffb04a'); text(c, `${q.lit} X ${Math.round(q.th * 100)}%`, jx, gy - r + 5, GOLD, 0.8, 0.5); } else disc(c, jx, gy, 2, '#5b5280');
    let last = null; for (const l of b.log) { if (l.t > T + 0.01) break; last = l; } if (last !== this.lastLog) { this.lastLog = last; this.lastAt = performance.now(); } const age = performance.now() - (this.lastAt || 0); if (last && !q.over && age < 5000) { c.globalAlpha = Math.min(1, (5000 - age) / 600); text(c, last.what.toUpperCase(), w / 2, 30, last.kind === 'bad' ? RED : last.kind === 'good' ? GREEN : last.kind === 'say' ? '#9fd8ff' : GOLD, Math.min(wide ? 2 : 1.3, (w - 20) / Math.max(1, textWidth(last.what))), 0.5, INK); c.globalAlpha = 1; }
    if (q.over) { const good = b.good, t = b.touch; text(c, good ? 'LANDED' : b.stood ? 'STANDING' : 'LOST', w / 2, h * 0.2, good ? GREEN : b.stood ? GOLD : RED, 3, 0.5, INK); this.#plate(q.over, w / 2, h * 0.2 + 30, W); if (t && b.stood) this.#plate(`TOUCHED DOWN AT ${t.down.toFixed(1)} M/S WITH ${num(t.fuel / 1000, 1)} T OF FUEL LEFT`, w / 2, h * 0.2 + 47, W); }
    if (trial) { if (touch) { this.#button('again', w / 2 - 40, h - 18, 80, 16, 'DROP IT AGAIN'); } else { text(c, 'E   BACK TO THE CODE', 10, h - 13, DIM); text(c, 'R   DROP IT AGAIN', w - 10, h - 13, DIM, 1, 1); } } else this.#foot(s, h - 13, null, true);
  }
  #foot(s, y, _now, home) { const { c, w } = this, m = s.view.watch && s.game.space.find(s.view.watch), can = m?.d.back && m.f?.back && s.game.space.time() < m.f.back.t + 1500; if (can) { const t = home ? 'SEE THE ROCKET' : 'SEE THE BOOSTER'; if (s.input.touch) this.#button('swap', 10, y - 5, 86, 16, t); else { const y1 = home ? 26 : 26; void y1; this.#plate(`B   ${t}`, w / 2, y - 3, GOLD); } } if (s.input.touch) { ['1', '10', '100', '1000'].forEach((n, i) => this.#button(`x${n}`, w - 150 + i * 36, y - 5, 34, 16, `X ${n}`, s.game.space.rate === +n)); return; } text(c, 'E   STOP WATCHING', 10, y, DIM); text(c, w >= 420 ? '1 2 3 4   TIME X 1, X 10, X 100, X 1000' : '1 2 3 4   TIME', w - 10, y, DIM, 1, 1); }

  // Following a missile on its way
  #ride(s, dt) {
    const { c, w, h } = this, m = s.view.follow, km = m.aim ? Math.hypot(gap(m.aim.x - m.pos.x), gap(m.aim.z - m.pos.z)) : null; for (const y of [0, h - 20]) { c.fillStyle = INK; c.fillRect(0, y, w, 20); }
    text(c, `TIME ${m.t.toFixed(1)} S`, 10, 7, W); text(c, `HEIGHT ${Math.max(0, Math.round(m.pos.y))} M`, w / 2, 7, W, 1, 0.5); text(c, `SPEED ${Math.round(Math.hypot(m.vel.x, m.vel.y, m.vel.z))} M/S`, w - 10, 7, W, 1, 1);
    if (!m.done && km !== null) w < 380 ? text(c, `${Math.round(km)} M LEFT`, s.input.touch ? 10 : w - 10, h - 13, GOLD, 1, s.input.touch ? 0 : 1) : text(c, `${Math.round(km)} M TO YOUR TARGET`, w / 2, h - 13, GOLD, 1, 0.5); if (s.input.touch) this.#button('stopride', w - 56, h - 18, 50, 16, 'SKIP'); else text(c, 'E   STOP WATCHING', 10, h - 13, DIM);
    if (m.aim && !m.done) { const q = s.view.project(_a.set(m.pos.x + gap(m.aim.x - m.pos.x), this.world.surface(m.aim.x, m.aim.z) + 5, m.pos.z + gap(m.aim.z - m.pos.z))); if (q.on) { ring(c, q.x, q.y, 9, INK); ring(c, q.x, q.y, 8, '#ff7ad0'); } } if (this.report) this.#told(dt, h * 0.2);
  }
  // Where it came down
  #told(dt, y) { const { c, w } = this, { r } = this.report, side = r.sea ? r.sea : r.near !== undefined ? `IT WENT OFF ${r.near} M FROM THE TARGET` : r.far === undefined ? '' : `${Math.abs(r.far)} M ${r.far < 0 ? 'SHORT' : 'LONG'}, ${Math.abs(r.right)} M TOO FAR ${r.right < 0 ? 'LEFT' : 'RIGHT'}`; this.report.t -= dt; text(c, !r.hit ? 'MISSED' : r.half ? 'DAMAGED' : 'TARGET HIT!', w / 2, y, r.hit && !r.half ? GREEN : GOLD, w > 400 ? 3 : 2, 0.5, INK); this.#plate(r.hit && (!r.half || r.sea) ? r.hit : side || 'IT CAME DOWN IN THE WILD', w / 2, y + 28); if (this.report.t <= 0) this.report = null; }

  // Things a helicopter or jet can shoot at on the ground
  #aims(game, view) {
    const { c, h } = this, me = game.body.pos, bomber = game.ride.kind === 'bomber' && !game.seat; if (!game.armed && !bomber) return;
    const L = []; for (const t of game.war.targets) { if (!t.alive) continue; const dx = gap(t.x - me.x), dz = gap(t.z - me.z), d = Math.hypot(dx, dz); if (d < (bomber ? (t.air ? 2500 : 7000) : t.mover ? 4000 : 2600)) L.push([d, t, dx, dz]); } L.sort((a, b) => a[0] - b[0]);
    const used = bomber ? [[this.w / 2, view.mode === 'top' ? (this.w < 420 ? 88 : 26) : h * 0.25, 240], [this.w / 2, this.h / 2 + 32, view.mode === 'top' ? 130 : 0]] : []; // nearest first; names that would cover each other are left out
    for (const [d, t, dx, dz] of L) { const q = view.project(_a.set(me.x + dx, t.y + ({ dish: 16, ship: 19 }[t.kind] || 8), me.z + dz)); if (!q.on) continue; const s = `${t.name} ${d < 1000 ? `${Math.round(d)} M` : `${(d / 1000).toFixed(1)} KM`}`, n = textWidth(s) + 14, y = q.y - 16; if (!used.some((u) => Math.abs(u[0] - q.x) < (u[2] + n) / 2 && Math.abs(u[1] - y) < 17)) { used.push([q.x, y, n]); this.#plate(s, q.x, y, '#ff9a4d'); } c.fillStyle = INK; c.fillRect(Math.round(q.x) - 11, Math.round(q.y) - 3, 22, 4); c.fillStyle = '#ff9a4d'; c.fillRect(Math.round(q.x) - 10, Math.round(q.y) - 2, Math.round(20 * t.hp / 100), 2); }
  }

  // Bomber: the spot you chose, and whether it is in reach
  #sight(s) {
    const { c, w, h } = this, { game, view, input } = s, f = game.ride.flight, W_ = game.war, touch = input.touch, top = view.mode === 'top', y = top ? (w < 420 ? 88 : 26) : h * 0.25, p = W_.pick, P = '#ff7ad0', cross = (x, y, r, col) => { for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { line(c, x + a * r, y + b * r, x + a * (r + 8), y + b * (r + 8), INK); line(c, x + a * (r + 1), y + b * (r + 1), x + a * (r + 7), y + b * (r + 7), col); } };
    if (top) { const x = Math.round(w / 2), Y = Math.round(h / 2), on = p && view.held; if (!on) { for (const [r, k] of [[12, INK], [11, P], [10, INK]]) ring(c, x, Y, r, k); cross(x, Y, 11, P); c.fillStyle = INK; c.fillRect(x - 2, Y - 2, 5, 5); c.fillStyle = P; c.fillRect(x - 1, Y - 1, 3, 3); const n = view.gaze && W_.near(view.gaze, 60); this.#plate(`${touch ? 'TAP ANYWHERE' : 'CLICK'} TO BOMB ${touch ? 'THERE' : n ? n.name : 'THIS SPOT'}`, x, Y + 32, n ? GOLD : W); } if (!touch) text(c, 'MOUSE   LOOK AROUND      WASD   FLY', x, h - 14, DIM, 1, 0.5, INK); }
    if (!p && top) return; if (!p) { const S = W_.sight(f), q = view.project(_a.set(S.x, S.y, S.z)); if (q.on) { const x = Math.round(q.x), Y = Math.round(q.y); ring(c, x, Y, 8, INK); ring(c, x, Y, 7, GREEN); cross(x, Y, 8, GREEN); } if (!top) this.#plate(touch ? 'TAP THE GROUND TO CHOOSE WHERE TO BOMB' : w > 400 ? 'CHOOSE WHERE TO BOMB:  C BOMBSIGHT   M MAP   T TARGETS' : 'C BOMBSIGHT   M MAP   T TARGETS', w / 2, y, GOLD); return; }
    const k = W_.solve(f, p), me = f.pos, q = view.project(_a.set(me.x + gap(p.x - me.x), p.t ? p.t.y + 2 : this.world.surface(p.x, p.z), me.z + gap(p.z - me.z))); if (q.on) { const x = Math.round(q.x), Y = Math.round(q.y), r = 13, col = k.ok ? RED : P; for (const a of [-1, 1]) for (const b of [-1, 1]) { line(c, x + a * r, Y + b * r, x + a * (r - 6), Y + b * r, col); line(c, x + a * r, Y + b * r, x + a * r, Y + b * (r - 6), col); } c.fillStyle = col; c.fillRect(x - 1, Y - 1, 3, 3); }
    const name = p.name || 'YOUR SPOT', km = Math.hypot(k.ahead, k.right), far = km < 1000 ? `${Math.round(km)} M` : `${(km / 1000).toFixed(1)} KM`; if (k.ok) { text(c, game.player.missiles ? 'IN REACH' : 'NO BOMBS LEFT', w / 2, y - 6, RED, 2, 0.5, INK); this.#plate(`${touch ? 'BOMB' : 'F'}   BOMB ${name}`, w / 2, y + 17, GOLD); return; }
    const turn = Math.abs(k.right) > 200 && Math.abs(k.right) > k.ahead * 0.12; this.#plate(`${name}   ${far}   ${k.low ? 'FLY HIGHER' : k.ahead < 0 || k.a < 0 ? 'TOO LATE, FLY ROUND AGAIN' : turn ? `TURN ${k.right > 0 ? 'RIGHT' : 'LEFT'}` : `IN REACH IN ${Math.ceil(k.wait)} S`}`, w / 2, y, W);
  }

  // Friends' names float over them, with what they just said
  #names(game, view) {
    const { c, w } = this, me = game.body.pos; for (const o of game.others.values()) {
      if (!o.seen || (o.ride && o.ride === game.ride)) continue; if (o.pilot === game.player.target && game.armed) continue; const d = o.at.distanceTo(me), sky = o.ride?.spec.plane && !o.ride.flight.landed; if (d > (sky ? 5000 : 700)) continue;
      const up = o.ride ? (o.ride.kind === 'ship' ? 19 : o.ride.spec.plane ? 4.5 : 2.5) + o.seat * 0.55 : o.state === 'swim' ? 0.9 : 2.15, q = view.project(_a.copy(o.at).setY(o.at.y + up)); if (!q.on) continue; const away = o.flags & 1024 ? ' (AWAY)' : ''; this.#plate(o.name + away + (d > 90 ? ` ${d < 1000 ? `${Math.round(d)} M` : `${(d / 1000).toFixed(1)} KM`}` : ''), q.x, q.y - 12, BRIGHT(o.color));
      if (o.saidAt && game.net.now() - o.saidAt < 6500) { const t = o.said.length > 44 ? `${o.said.slice(0, 43)}...` : o.said, n = textWidth(t) + 10, x = Math.max(n / 2 + 4, Math.min(w - n / 2 - 4, q.x)), y = Math.round(q.y - 33); c.fillStyle = INK; c.fillRect(Math.round(x - n / 2) - 1, y - 5, n + 2, 17); c.fillStyle = W; c.fillRect(Math.round(x - n / 2), y - 4, n, 15); c.fillRect(Math.round(q.x) - 1, y + 11, 3, 3); text(c, t, x, y, INK, 1, 0.5); }
    }
  }

  // Connection trouble, incoming missiles and the race
  #online(s, dt) {
    const { c, w, h } = this, { game } = s, net = game.net, r = net.race, me = net.id; if (net.state !== 'on') this.#plate('CONNECTION LOST. TRYING AGAIN...', w / 2, h * 0.42, RED);
    if (s.missileWarn > 0) { s.missileWarn -= dt; if (s.missileWarn % 0.3 < 0.18) text(c, 'MISSILE!', w / 2, h * 0.24, RED, 2, 0.5, INK); }
    if (!r) return; const mine = r.in.includes(me), left = Math.max(0, (net.raceAt - net.now()) / 1000), y = s.input.touch && w < h ? h * 0.2 : 12;
    if (r.phase === 'lobby') this.#plate(`RACE TO ${r.label} STARTS IN ${Math.ceil(left)}   ${r.in.length} IN`, w / 2, y, GOLD);
    else if (r.phase === 'count' && mine) text(c, Math.min(3, Math.ceil(left)) || 1, w / 2, h * 0.24, GOLD, 8, 0.5, INK);
    else if (r.phase === 'go' && mine) { const togo = (x) => Math.hypot(gap(x.x - r.x), gap(x.z - r.z)), my = togo(game.body.pos), done = r.done.findIndex((d) => d.id === me); let place = 1; for (const id of r.in) { if (id === me) continue; const o = game.others.get(id); if (r.done.some((d) => d.id === id) || (o && togo(o.at) < my)) place++; } const t = net.now() - net.raceAt; if (t < 900) text(c, 'GO!', w / 2, h * 0.24, GREEN, 8, 0.5, INK); this.#plate(done >= 0 ? `FINISHED ${TH(done + 1)}` : `${TH(place)} OF ${r.in.length}   ${(my / 1000).toFixed(1)} KM LEFT   ${clock(t)}`, w / 2, y, GOLD); }
    else if (r.phase === 'over' && (mine || r.done.length)) { const n = Math.min(6, r.done.length), x = w / 2, y0 = Math.round(h * 0.2); c.fillStyle = 'rgba(27,21,48,.84)'; c.fillRect(Math.round(x - 95), y0 - 8, 190, 30 + n * 12); text(c, r.done.length ? `${net.nameOf(r.done[0].id)} WINS` : 'NOBODY FINISHED', x, y0, GOLD, 1, 0.5); r.done.slice(0, n).forEach((d, i) => { text(c, `${i + 1}  ${net.nameOf(d.id)}`, x - 84, y0 + 17 + i * 12, W); text(c, clock(d.ms), x + 84, y0 + 17 + i * 12, DIM, 1, 1); }); }
  }

  // Who is here, what they are doing, and a button to go there
  #players(s) {
    const { c, w, h } = this, { game } = s, net = game.net, L = [{ me: true, name: net.name, color: net.me.color, ...net.card }, ...game.others.values()], cols = L.length > 10 && w > 520 ? 2 : 1, rows = Math.ceil(L.length / cols), cw = Math.min(300, w / cols - 10), rh = Math.min(20, Math.floor((h - 62) / rows)); c.fillStyle = 'rgba(27,21,48,.8)'; c.fillRect(0, 0, w, h);
    text(c, `${L.length} OF ${net.max} IN THE WORLD`, w / 2, 12, W, 1, 0.5); text(c, `PING ${net.ping} MS`, w / 2, 24, DIM, 1, 0.5); const x0 = w / 2 - (cw * cols + (cols - 1) * 10) / 2;
    L.forEach((o, i) => { const x = Math.round(x0 + Math.floor(i / rows) * (cw + 10)), y = 38 + (i % rows) * rh; c.fillStyle = '#2b2542'; c.fillRect(x, y, cw, rh - 2); c.fillStyle = COLORS[o.color]; c.fillRect(x + 3, y + 3, 5, rh - 8); text(c, o.name, x + 12, y + (rh - 9) / 2, o.me ? GOLD : W);
      const doing = o.me ? 'YOU' : !o.seen ? '' : o.ride ? o.ride.spec.label : o.on ? (o.on.spec.sub ? 'IN THE SUBMARINE' : 'ON THE SHIP') : { swim: 'SWIMMING', chute: 'PARACHUTE' }[o.state] || 'ON FOOT'; if (cw > 230) text(c, doing, x + 104, y + (rh - 9) / 2, DIM); text(c, `K${o.kills || 0} W${o.wins || 0}`, x + cw - (o.me ? 6 : 48), y + (rh - 9) / 2, DIM, 1, 1); if (!o.me && o.seen) this.#button(`visit:${o.id}`, x + cw - 42, y + 1, 40, rh - 4, 'GO TO'); });
    this.#button('resume', w / 2 - 45, h - 20, 90, 16, 'CLOSE', true);
  }

  // One line at the bottom that says what you can do right now
  #prompt(s) {
    const { game, input } = s, v = game.ride, me = game.player, key = (k, t) => (input.touch ? t : `${k}   ${t}`), kmh = (d) => (d < 1000 ? `${Math.round(d / 10) * 10} M` : `${(d / 1000).toFixed(1)} KM`);
    const race = game.net?.race; if (race?.phase === 'lobby' && v && !game.seat && !race.in.includes(game.net.id)) return [key('J', `JOIN THE RACE TO ${race.label}`), GOLD];
    if (v && game.seat) return [key('E', `GET OUT      ${game.net.nameOf(v.seats?.[0])} IS DRIVING`), DIM];
    if (!v) { const b = game.boatAction(); if (b) return b.no ? [b.say, DIM] : [key('E', b.say), GOLD]; }
    if (!v && game.centre.action()) return [key('E', 'USE THE ROCKET COMPUTER'), GOLD]; if (s.toWatch && s.toWatch.jobs[0].at + 30 > game.space.time()) return [key('J', `WATCH THE LAUNCH OF ${s.toWatch.n}`), GOLD];
    if (!v) { const a = game.war.action(); if (a) return a.no ? [a.say, DIM] : [key('E', a.say), GOLD]; const base = game.war.cave(game.person.pos); if (base) return [game.war.hint(base), GREEN]; const n = game.nearRide(), with_ = n?.seats?.[0], free = !with_ || n.seats.includes(0); if (n && with_) return free ? [key('E', `RIDE WITH ${game.net.nameOf(with_)}`), GOLD] : null; if (n) return [key('E', `${n.spec.sea ? 'SAIL' : n.spec.plane ? 'FLY' : 'DRIVE'} THE ${n.spec.label}`), GOLD]; const p = game.person; if (p.state === 'chute') return ['STEER YOUR PARACHUTE']; if (p.state === 'swim') { const f = game.solids.floor(p.pos.x + Math.sin(p.heading) * 1.5, 2.8, p.pos.z - Math.cos(p.heading) * 1.5, 0); if (f > 0.4) return [key('SPACE', 'CLIMB UP'), GOLD]; } return null; }
    if (game.filling) return [`FILLING UP  ${Math.round(v.fuel * 100)}%`, GREEN];
    if (v.fuel <= 0) return [v.spec.plane && game.airborne ? key('L', 'NO FUEL. GLIDE DOWN AND LAND') : v.spec.plane ? 'NO FUEL. FIND ANOTHER PLANE' : key('E', 'NO FUEL. GET OUT AND WALK'), RED];
    const far = v.fuel < 0.25 ? game.nearestFuel() : null;
    if (v.kind === 'heli') { const f = v.flight, up = f.pos.y - this.world.surface(f.pos.x, f.pos.z); if (f.landed) return s.race ? null : [input.touch ? 'HOLD UP TO TAKE OFF' : 'SPACE   HOLD TO TAKE OFF      E   GET OUT']; if (far) return [`LOW FUEL. ${far.at.name} ${kmh(far.d)}`, RED]; if (f.noLand) return ['TOO STEEP TO LAND HERE', GOLD]; const F = s.game.solids.floor(f.pos.x, f.pos.y, f.pos.z), roof = F > this.world.ground(f.pos.x, f.pos.z) + 2; if (f.pos.y - F < 45 && f.speed < 16 && s.flown > 6 && F > 0.6) return [input.touch ? `HOLD DOWN TO LAND${roof ? ' ON THE ROOF' : ''}` : key('X', `HOLD TO LAND${roof ? ' ON THE ROOF' : ''}`)]; return null; }
    if (v.spec.plane) { const f = v.flight;
      if (f.landed && s.race) return null; if (f.landed) return f.speed < 3 ? [key('W', input.touch ? 'PUSH UP TO TAKE OFF' : 'HOLD TO TAKE OFF      E   GET OUT')] : f.speed > f.spec.lift * 0.9 ? [key('W', 'PULL UP'), GOLD] : null;
      if (far) return [`LOW FUEL. ${far.at.name} ${kmh(far.d)}`, RED]; if (f.gearDown && s.autoGear) return [f.pos.y - this.world.surface(f.pos.x, f.pos.z) > 45 ? 'AIM FOR THE RUNWAY AND LET IT SINK' : 'HANDS OFF, IT WILL SETTLE', GREEN];
      const near = game.nearestBase(), d = Math.hypot(gap(near.x - f.pos.x), gap(near.z - f.pos.z)); if (game.mode === 'explore' && d < 3200 && f.pos.y < 600 && !game.fighting && game.up !== 0 && s.flown > 25) return [key('L', 'LAND HERE')]; return null; }
    if (v.flooded) return [key('E', 'THE ENGINE IS FLOODED. SWIM OUT'), RED]; if (far) return [`LOW FUEL. ${far.at.name} ${kmh(far.d)}`, RED]; if (Math.abs(v.speed) < 1.5 && s.sat > 1.5 && !s.race) return [key('E', v.kind === 'ship' ? 'WALK ON DECK' : 'GET OUT')]; return null;
  }

  // Pink marker for the spot you picked on the map
  #marker(game, view, way) {
    const { c, w, h } = this, p = game.body.pos, dx = gap(way.x - p.x), dz = gap(way.z - p.z), d = Math.hypot(dx, dz), P = '#ff7ad0', q = view.project(_a.set(p.x + dx, this.world.surface(way.x, way.z) + 8, p.z + dz)); let x = q.x, y = q.y - 6;
    if (q.behind) { x = w - x; y = h * 0.4; x = x < w / 2 ? 14 : w - 14; } x = Math.max(14, Math.min(w - 14, x)); y = Math.max(34, Math.min(h * 0.62, y)); for (let i = 0; i < 5; i++) { c.fillStyle = INK; c.fillRect(Math.round(x) - 5 + i, Math.round(y) - 4 + i, 11 - i * 2, 2); c.fillStyle = P; c.fillRect(Math.round(x) - 4 + i, Math.round(y) - 4 + i, 9 - i * 2, 1); } text(c, d < 1000 ? `${Math.round(d)} M` : `${(d / 1000).toFixed(1)} KM`, x, y - 14, P, 1, x < 40 ? 0 : x > w - 40 ? 1 : 0.5, INK);
  }

  // Brackets on both ends of the nearest runway while you are landing
  #runway(game, view) {
    const { c } = this, b = game.nearestBase(), p = game.body.pos; if (Math.hypot(gap(b.x - p.x), gap(b.z - p.z)) > 7000) return; const at = (u, v) => { const q = spot(b, u, RUNWAY.v + v); return view.project(_a.set(p.x + gap(q.x - p.x), b.y + 0.5, p.z + gap(q.z - p.z))); };
    for (const u of [-RUNWAY.half, RUNWAY.half]) { const l = at(u, -RUNWAY.wide), r = at(u, RUNWAY.wide); if (l.behind || r.behind) continue; if (l.on || r.on) line(c, l.x, l.y, r.x, r.y, GREEN); for (const q of [l, r]) if (q.on) { c.fillStyle = GREEN; c.fillRect(Math.round(q.x) - 1, Math.round(q.y) - 1, 3, 3); } }
    const m = at(0, 0); if (m.on) this.#plate(`RUNWAY ${(Math.hypot(gap(b.x - p.x), gap(b.z - p.z)) / 1000).toFixed(1)}`, m.x, m.y - 20, GREEN);
  }

  #plate(s, x, y, col = W) { const n = textWidth(s) + 12; this.c.fillStyle = 'rgba(27,21,48,.78)'; this.c.fillRect(Math.round(x - n / 2), Math.round(y) - 4, n, 15); text(this.c, s, x, y, col, 1, 0.5); }

  #targets(game, view) {
    const { c, w, h } = this, me = game.player, f = me.flight;
    for (const p of game.pilots) {
      if (p.team === me.team || !p.alive || (game.seat && game.ride)) continue;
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

  #instruments(game, view, input, way) {
    const { c, w, h } = this, me = game.player, ride = game.ride, fly = game.flying, f = me.flight, top = view.mode === 'top';
    if (!top && game.airborne && game.armed) { // gun sight sits where the bullets go
      const s = view.project(f.forward(_a).multiplyScalar(f.spec.heli ? 450 : 900).add(f.pos)); if (s.on) { const x = Math.round(s.x), y = Math.round(s.y), col = this.hitMark > 0 ? RED : W; ring(c, x, y, 7, INK); ring(c, x, y, 6, col); c.fillStyle = col; c.fillRect(x, y, 1, 1); if (this.hitMark > 0) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) line(c, x + a * 4, y + b * 4, x + a * 9, y + b * 9, RED); }
    }
    const R = Math.round(Math.min(34, h * 0.13)), mx = R + 9, my = h - R - (input.touch ? h - 2 * R - 18 : 9), kind = game.body.kind, turn = fly ? f.heading : top ? 0 : view.eye.yaw;
    this.chart.mini(c, mx, my, R, game, top && !fly ? 0 : turn, fly ? 3000 : kind === 'ship' ? 1400 : kind === 'foot' ? 330 : 620, way);
    // numbers beside the map
    const x = mx + R + 10, tall = ride ? 51 : 27, y = input.touch ? 14 : h - tall, bar = (y2, v, col) => { c.fillStyle = INK; c.fillRect(x, y2, 62, 5); c.fillStyle = col; c.fillRect(x + 1, y2 + 1, Math.round(60 * v), 3); };
    if (!ride) { text(c, { run: 'RUNNING', swim: 'SWIMMING', chute: 'PARACHUTE' }[game.person.state] || 'ON FOOT', x, y, W, 1, 0, INK); text(c, view.under ? 'UNDERGROUND' : `HEIGHT ${Math.max(0, Math.round(game.person.pos.y))} M`, x, y + 10, DIM, 1, 0, INK); return; }
    const speed = Math.round(Math.abs(ride.speed) * 3.6); text(c, speed, x, y, W, 2, 0, INK); text(c, 'KM/H', x + textWidth(speed, 2) + 5, y + 7, DIM, 1, 0, INK);
    text(c, fly ? `ALT ${Math.round(f.pos.y)} M` : ride.spec.label, x, y + 19, W, 1, 0, INK);
    const hp = fly ? me.hp : ride.hp; bar(y + 31, hp / 100, hp < 35 ? RED : GREEN); const lowFuel = ride.fuel < 0.25, blink = lowFuel && view.shared.uTime.value % 0.6 < 0.3; bar(y + 38, ride.fuel, lowFuel ? RED : GOLD); text(c, 'FUEL', x + 66, y + 37, blink ? RED : lowFuel ? W : GOLD, 1, 0, INK);
    if (!input.touch && (ride.kind === 'heli' || ride.kind === 'bomber') && !game.seat) { const bomb = ride.kind === 'bomber', bx = w - 9, n = bomb ? RULES.bombs : RULES.rockets, per = n / 2; for (let i = 0; i < n; i++) { const X = bx - (i % per) * 6 - 3, Y = h - 24 + Math.floor(i / per) * 9, on = i < me.missiles; c.fillStyle = INK; c.fillRect(X - 1, Y - 1, 5, 9); c.fillStyle = on ? W : '#5b5280'; c.fillRect(X, Y, 3, 7); c.fillStyle = on ? RED : '#5b5280'; c.fillRect(X, Y, 3, 2); } text(c, bomb ? (game.war.bay > 0 ? 'BOMBS   SEEN BY RADAR' : 'BOMBS   HIDDEN') : 'ROCKETS', bx, h - 36, bomb && game.war.bay > 0 ? RED : DIM, 1, 1, INK); }
    else if (!input.touch && fly && game.armed) { const bx = w - 9; for (let i = 0; i < RULES.missileMax; i++) { const X = bx - i * 7 - 3, Y = h - 22, on = i < me.missiles; c.fillStyle = INK; c.fillRect(X - 2, Y - 2, 6, 17); c.fillStyle = on ? W : '#5b5280'; c.fillRect(X, Y, 2, 12); c.fillStyle = on ? RED : '#5b5280'; c.fillRect(X, Y, 2, 3); c.fillRect(X - 1, Y + 10, 4, 2); } text(c, 'MISSILES', bx, h - 34, DIM, 1, 1, INK); }
  }

  #button(id, x, y, W2, H2, label, hot) { const { c } = this; x = Math.round(x); y = Math.round(y); panel(c, x - 0.6, y - 0.6, W2 + 1.2, H2 + 1.2, 'rgba(20,14,34,.75)', 4); panel(c, x, y, W2, H2, hot ? '#d8323a' : 'rgba(62,55,92,.94)', 3.5); c.fillStyle = 'rgba(255,255,255,.09)'; c.fillRect(x + 3, y + 0.5, W2 - 6, 0.7); text(c, label, x + W2 / 2, y + H2 / 2 - 3, W, 1, 0.5); this.zones.push({ id, x, y, w: W2, h: H2 }); }

  #title(s) {
    const { c, w, h } = this, big = w > 400 ? 6 : 4, y = h * 0.13;
    text(c, 'PLANE GAME', w / 2, y, W, big, 0.5, INK);
    const F = s.finder, up = F.state === 'up', show = F.state !== 'off' && F.state !== 'old', B = [...(show ? [['online', up ? `PLAY ONLINE  ${F.players}/${F.max}` : 'PLAY ONLINE', true]] : []), ['explore', show ? 'EXPLORE ALONE' : 'EXPLORE THE WORLD', !show], ['dogfight', show ? 'DOGFIGHT BOTS' : 'DOGFIGHT', false], ['apollo', 'APOLLO 11', false]];
    const by = Math.round(y + big * 7 + 14), bw = 124, wide = w > B.length * (bw + 8); B.forEach(([id, l, hot], i) => this.#button(id, wide ? w / 2 - (B.length * (bw + 8) - 8) / 2 + i * (bw + 8) : w / 2 - bw / 2, by + (wide ? 0 : i * 26), bw, 22, l, hot)); if (F.state === 'looking') text(c, 'WAKING THE ONLINE SERVER...', w / 2, by + (wide ? 28 : B.length * 26 + 3), W, 1, 0.5, INK);
    const K = s.input.touch ? [['LEFT THUMB', 'MOVE AND STEER'], ['RIGHT SIDE', 'LOOK AROUND'], ['BUTTONS', 'CHANGE WITH WHAT YOU DRIVE']] : [['WASD OR ARROWS', 'WALK, DRIVE, SAIL, FLY'], ['MOUSE', 'LOOK, OR STEER A PLANE'], ['E', 'GET IN AND OUT'], ['SHIFT', 'RUN, BOOST'], ['SPACE', 'JUMP, HANDBRAKE, GUNS'], ['M', 'MAP'], ['L', 'LAND A PLANE'], ['SPACE, X', 'HELICOPTER UP, DOWN'], ['F', 'ROCKETS, MISSILES, BOMBS'], ['B', 'PARACHUTE OUT'], ['C', 'CHANGE CAMERA'], ['P', 'PAUSE AND SETTINGS'], ...(show ? [['ENTER, TAB', 'CHAT, PLAYERS']] : [])];
    // Two columns of controls on wide screens, one on phones held upright
    const cols = w > 460 && K.length > 3 ? 2 : 1, rows = Math.ceil(K.length / cols), cw = cols === 2 ? Math.min(250, w / 2 - 6) : 0, y0 = h - rows * 11 - 5;
    c.fillStyle = 'rgba(27,21,48,.72)'; c.fillRect(0, y0 - 7, w, h);
    K.forEach(([a, b], i) => { const x = cols === 2 ? w / 2 + (i < rows ? -cw * 0.62 : cw * 0.4) : w / 2 - 30, y2 = y0 + (i % rows) * 11; text(c, a, x - 5, y2, GOLD, 1, 1); text(c, b, x + 6, y2, W); });
  }

  #menu(s) {
    const { c, w, h } = this, o = s.options, g = s.game; c.fillStyle = 'rgba(27,21,48,.72)'; c.fillRect(0, 0, w, h);
    const on = !!g.net, rows = [['resume', 'KEEP GOING', 1], ['openmap', 'MAP'], ...(on ? [['players', 'PLAYERS'], ['race', s.way ? 'RACE TO MY MARKER' : 'START A RACE'], ['invite', s.copied ? 'LINK COPIED' : 'COPY THE LINK FOR FRIENDS']] : []), ...(g.mode === 'explore' && !on ? [['hunted', `ENEMY JETS  ${g.hunted ? 'ON' : 'OFF'}`]] : []), ['rescue', 'GO TO THE NEAREST AIRPORT'], ['tosub', 'GO TO THE SUBMARINE'], ['apollo', 'APOLLO 11: FLY TO THE MOON'], ['style', `FLYING  ${o.easy ? 'EASY' : 'PRO (FULL LOOPS AND ROLLS)'}`], ['invert', `UP MEANS  ${o.invert ? 'NOSE DOWN' : 'NOSE UP'}`], ['quality', `PICTURE QUALITY  ${LEVELS[o.quality - 1]?.name || `AUTO (${s.level?.name || ''})`}`], ['fps', `SHOW FPS  ${o.fps ? 'ON' : 'OFF'}`], ['sound', `SOUND  ${o.sound ? 'ON' : 'OFF'}`], ...(on ? [['quit', 'LEAVE THE ONLINE WORLD']] : [])];
    const gapY = Math.min(23, (h - 50) / rows.length), y = Math.round((h - rows.length * gapY) / 2 + 12); text(c, on ? 'MENU' : 'PAUSED', w / 2, y - 22, W, 2, 0.5, INK); rows.forEach(([id, l, hot], i) => this.#button(id, w / 2 - 108, y + i * gapY, 216, gapY - 4, l, hot));
  }

  #touch(s) {
    const { c, w, h } = this, { input, game } = s, t = input.held, v = game.ride, air = game.airborne; const b = (id, x, y, r, l, on) => { ring(c, x, y, r, INK); ring(c, x, y, r - 1, on ? GOLD : W); text(c, l, x, y - 3, on ? GOLD : W, 1, 0.5, INK); this.zones.push({ id, x: x - r, y: y - r, w: r * 2, h: r * 2 }); };
    if (game.net) { b('chat', w - 20, 72, 13, 'CHAT'); const q = game.net.race; if (q?.phase === 'lobby' && v && !game.seat && !q.in.includes(game.net.id)) b('joinrace', w / 2, h * 0.32, 22, 'RACE!', true); }
    b('pause', w - 20, 42, 12, 'II'); b('openmap', w - 50, 42, 13, 'MAP'); b('camera', w - 82, 42, 13, 'CAM');
    if (v && game.seat) { b('use', w - 40, h - 42, 26, 'GET OUT'); }
    else if (v?.kind === 'heli') { b('up', w - 34, h - 104, 20, 'UP', t.up); b('down', w - 34, h - 58, 18, 'DOWN', t.down); if (air) { b('gun', w - 84, h - 34, 25, 'GUN', t.gun); b('missile', w - 86, h - 88, 20, 'RKT', t.missile); b('boost', w - 134, h - 24, 17, 'FAST', t.boost); } else b('use', w - 92, h - 34, 22, 'GET OUT'); }
    else if (!v) { const A = game.boatAction() || game.centre.action() || game.war.action(); if (s.toWatch) b('launchwatch', w - 40, h - 104, 20, 'WATCH', true); if (A && !A.no) b('use', w - 100, h - 34, 22, 'DO IT', true); b('jump', w - 40, h - 42, 26, 'JUMP', t.jump); if (!A && game.nearRide()) b('use', w - 100, h - 34, 22, 'GET IN', true); }
    else if (v.spec.plane) { if (air) { if (v.kind === 'jet') { b('gun', w - 40, h - 42, 28, 'GUN', t.gun); b('missile', w - 94, h - 28, 20, 'MSL', t.missile); } if (v.kind === 'bomber') { b('missile', w - 40, h - 42, 28, 'BOMB', t.missile); b('nexttarget', w - 34, h - 146, 18, 'NEXT'); b('bombsight', w - 84, h - 122, 18, 'SIGHT', s.view.mode === 'top'); } b('boost', w - 32, h - 98, 20, 'BOOST', t.boost); b('gear', w - 84, h - 76, 18, 'LAND', v.flight.gearDown); b('bail', w - 124, h - 60, 13, 'OUT'); } else { b('boost', w - 42, h - 46, 28, 'GO', t.boost); b('brake', w - 100, h - 32, 20, 'STOP', t.brake); if (v.speed < 6) b('use', w - 34, h - 106, 22, 'GET OUT'); } }
    else { b('boost', w - 40, h - 42, 26, 'BOOST', t.boost); b('brake', w - 96, h - 30, 20, 'BRAKE', t.brake); if (Math.abs(v.speed) < 9) b('use', w - 34, h - 102, 22, 'GET OUT'); }
    const j = input.thumb; if (j) { ring(c, j.x0, j.y0, 26, 'rgba(255,247,234,.6)'); disc(c, j.x, j.y, 9, 'rgba(255,247,234,.7)'); } else { ring(c, 52, h - 52, 26, 'rgba(255,247,234,.35)'); text(c, v ? 'STEER' : 'MOVE', 52, h - 55, 'rgba(255,247,234,.6)', 1, 0.5); }
  }
}
