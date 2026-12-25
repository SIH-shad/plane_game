// The launch desk under a missile base. You read the map, do the sums and type the numbers in.
import { text, textWidth, line, ring } from './font.js';
import { measure, wind, SILO, DIAL, at } from '../sim/forts.js';
import { gap } from '../sim/places.js';
import { degrees } from './map.js';
const W = '#fff7ea', DIM = '#cdbfe0', INK = '#1b1530', GOLD = '#ffcb52', GREEN = '#8df0a4', PINK = '#ff7ad0', TEAL = '#7fe0e6';
const TABLE = [[55, '0.94', '0.16', '0.70'], [45, '1.00', '0.14', '1.00'], [60, '0.87', '0.17', '0.58'], [70, '0.64', '0.19', '0.36'], [30, '0.87', '0.10', '1.73']], NAMES = ['DIRECTION', 'ANGLE', 'SPEED'], UNIT = ['DEG', 'DEG', 'M/S'], RANGE = [[0, 360], DIAL.el, DIAL.v];

export class Desk {
  constructor(chart) { this.chart = chart; this.val = ['0', '55', '200']; this.f = 0; this.fresh = true; this.ruler = true; this.box = [0, 0, 1, 1]; }
  open(F, game) { if (this.F !== F) { this.aim = null; this.view = null; this.track = null; } this.F = F; this.game = game; this.fresh = true; this.view ||= { x: F.f.x, z: F.f.z, k: 0 }; }
  get set() { return { az: +this.val[0], el: +this.val[1], v: +this.val[2] }; }
  // What still stops a launch, in words
  get wrong() { const b = this.game.war.blocked(this.F); if (b) return b; for (let i = 0; i < 3; i++) { const n = +this.val[i]; if (this.val[i] === '' || !(n >= RANGE[i][0] && n <= RANGE[i][1])) return `${NAMES[i][0]}${NAMES[i].slice(1).toLowerCase()} must be ${RANGE[i][0]} to ${RANGE[i][1]}`; } return ''; }
  press(k) {
    if (k === 'ruler') this.ruler = !this.ruler; else if (k[0] === 'f') { this.f = +k[1]; this.fresh = true; } else if (k === '<') { this.val[this.f] = this.fresh ? '' : this.val[this.f].slice(0, -1); this.fresh = false; }
    else { let v = this.fresh ? '' : this.val[this.f]; this.fresh = false; if (k === '.' && (v.includes('.') || !v)) return; if (v.length < 5) this.val[this.f] = v + k; }
  }
  get contact() { return this.track && this.game.war.radar(this.F.f).alive ? this.game.war.contacts().find((c) => c.key === this.track) : null; }
  measure() { const w = wind(this.game.war.ms), c = this.contact; return { ...measure(this.F.f, this.aim.x, this.aim.z), wx: w.x, wz: w.z, wait: c && this.game.war.ahead(c, this.aim.x, this.aim.z).s, up: c?.air ? c.y - this.F.f.y : 0 }; }
  key(c) { const m = /^(?:Digit|Numpad)(\d)$/.exec(c); if (m) this.press(m[1]); else if (c === 'Period' || c === 'NumpadDecimal') this.press('.'); else if (c === 'Backspace' || c === 'Delete') this.press('<'); else if (c === 'Tab' || c === 'Enter' || c === 'ArrowDown' || c === 'NumpadEnter') this.press(`f${(this.f + 1) % 3}`); else if (c === 'ArrowUp') this.press(`f${(this.f + 2) % 3}`); }
  tap(x, y) {
    const [X, Y, w, h] = this.box, v = this.view, war = this.game.war; if (x < X || y < Y || x > X + w || y > Y + h) return; let p = { x: v.x + (x - X - w / 2) / v.k, z: v.z + (y - Y - h / 2) / v.k, name: 'THIS SPOT' };
    // Something moving: follow it. Click its way again to choose where to meet it.
    const c = this.contact, near = (o) => Math.hypot(gap(o.x - p.x), gap(o.z - p.z)) * v.k; if (war.radar(this.F.f).alive) { const hit = war.contacts().filter((o) => near(o) < 9 && o.key !== this.track).sort((a, b) => near(a) - near(b))[0]; if (hit) { this.track = hit.key; this.aim = null; return; } }
    if (c) { const q = war.ahead(c, p.x, p.z); if (q.off * v.k < 12) { this.aim = { x: q.x, z: q.z, name: 'MEETING POINT' }; return; } }
    this.track = null; for (const t of war.targets) if (!t.mover && near(t) < 9) p = { x: t.x, z: t.z, name: t.name }; this.aim = p;
  }
  drag(dx, dy) { this.view.x -= dx / this.view.k; this.view.z -= dy / this.view.k; }
  zoom(d) { const v = this.view; v.k = Math.min(0.3, Math.max(this.min, v.k * (d > 0 ? 1.35 : 1 / 1.35))); }

  draw(c, w, h, s, button, zones) {
    const { F, game } = this, war = game.war, tall = h > w, pw = tall ? Math.min(w - 14, 264) : 176, touch = s.input.touch, small = h < 262, kh = touch && h > 300 ? 18 : 14, kw = Math.floor((pw - 104) / 3); c.fillStyle = '#231c3c'; c.fillRect(0, 0, w, h);
    text(c, F.f.name, 7, 7, GOLD); button('leavedesk', w - 48, 3, 44, 14, 'CLOSE', true);
    const box = this.box = tall ? [6, 20, w - 12, Math.max(110, h - 326)] : [6, 20, w - pw - 18, h - 26], [X, Y, mw, mh] = box; if (!this.view.k) { this.view.k = Math.min(mw, mh) / 10500; } this.min = Math.min(mw, mh) / 16384;
    const T = this.contact; if (this.track && !T) { this.track = null; if (this.aim?.name === 'MEETING POINT') this.aim = null; }
    this.chart.desk(c, box, this.view, F, war, this.aim, false, this.track); if (this.aim && this.ruler) { const q = this.chart.on(box, this.view, this.aim.x, this.aim.z), p = at(F.f, ...SILO), o = this.chart.on(box, this.view, p.x, p.z); c.save(); c.beginPath(); c.rect(...box); c.clip(); line(c, o[0], o[1], q[0], q[1], PINK, 3); c.restore(); }
    button('d:ruler', X + 3, Y + mh - 17, 60, 14, `RULER ${this.ruler ? 'ON' : 'OFF'}`); button('deskin', X + mw - 41, Y + mh - 17, 18, 14, '+'); button('deskout', X + mw - 21, Y + mh - 17, 18, 14, '-');
    // the numbers you need
    const x = tall ? Math.round((w - pw) / 2) : w - pw - 6, A = this.aim, m = A && measure(F.f, A.x, A.z), wd = wind(war.ms), end = h - 3, foot = Math.max(59, kh * 4 + 3) + (small ? 18 : 40); let y = tall ? Y + mh + 6 : 21;
    const lower = A && !T?.air ? F.f.y - this.chart.world.surface(A.x, A.z) : 0, low = lower > 12, useC = T?.air || low; const lh = small ? 9 : 10, row = (a, b, col = W) => { text(c, a, x, y, DIM); text(c, b, x + pw, y, col, 1, 1); y += lh; }, rule = () => { c.fillStyle = '#4a4070'; c.fillRect(x, y, pw, 1); y += 4; }, say = (t, col = GOLD) => { text(c, t, x, y, col); y += lh; };
    if (T) { row('FOLLOWING', T.name, TEAL); row('GOING', `${T.speed.toFixed(T.speed < 20 ? 1 : 0)} M/S TO ${degrees(T.heading)} DEG`); if (T.air) row('ABOVE YOU', `${Math.round(T.y - F.f.y)} M`); }
    if (low) row('BELOW YOU', `${Math.round(lower)} M`);
    if (!A) { say(T ? `${touch ? 'TAP' : 'CLICK'} THE DOTS AHEAD OF IT` : `${touch ? 'TAP' : 'CLICK'} A TARGET ON THE MAP`); say(T ? 'TO CHOOSE WHERE TO MEET' : 'ARROWS ARE MOVING THINGS', DIM); }
    else { if (!T) row('TARGET', A.name, PINK); if (this.ruler) { row('DISTANCE', `${Math.round(m.dist)} M`); row('DIRECTION', `${m.dir.toFixed(1)} DEG`); } else { row(m.east < 0 ? 'WEST' : 'EAST', `${Math.round(Math.abs(m.east))} M`); row(m.north < 0 ? 'SOUTH' : 'NORTH', `${Math.round(Math.abs(m.north))} M`); } if (T) row('GETS THERE IN', `${war.ahead(T, A.x, A.z).s.toFixed(1)} S`, GREEN); }
    const left = Math.ceil((600e3 - war.ms % 600e3) / 1000); if (left < 180 && Math.floor(left / 3) % 2) row('WIND CHANGES IN', `${left} S`, GOLD); else row('WIND TO', `${wd.way} ${wd.speed} M/S`, left > 597 ? GOLD : TEAL); rule();
    say('SPEED = ROOT(DIST X 10 / S)'); say('TIME = SPEED X T'); if (!T || h > 285) say('WIND PUSH = WIND X TIME'); if (T?.air) { say('IT FLIES: DIST + HEIGHT X C', TEAL); say('AND TAKE 1 S OFF THE TIME', TEAL); } if (low) say('IT IS LOWER: DIST - HEIGHT X C', TEAL); if (T) say('LAUNCH WHEN IT IS TIME AWAY', GREEN); y += 1;
    const n = Math.max(1, Math.min(5, Math.floor((end - foot - 6 - y) / 9) - 1)), cols = [30, 74, 118, 160].map((k) => x + Math.round(k * pw / 176)); for (const r of [['ANGLE', 'S', 'T', useC ? 'C' : ''], ...TABLE.slice(0, n).sort((a, b) => a[0] - b[0])]) { const head = r[0] === 'ANGLE'; r.slice(0, useC ? 4 : 3).forEach((t, i) => text(c, t, cols[i], y, head ? DIM : W, 1, 1)); y += 9; } rule();
    for (let i = 0; i < 3; i++) { const Y2 = y + i * 19, on = this.f === i; text(c, NAMES[i], x, Y2 + 1, on ? GOLD : DIM); text(c, UNIT[i], x, Y2 + 9, '#8d80ad'); const bx = x + 58; c.fillStyle = on ? GOLD : '#6b6192'; c.fillRect(bx, Y2, 42, 17); c.fillStyle = on && this.fresh ? '#5a4a2a' : INK; c.fillRect(bx + 1, Y2 + 1, 40, 15); text(c, this.val[i] + (on && !this.fresh && performance.now() % 800 < 400 ? '-' : ''), bx + 5, Y2 + 5, W); zones.push({ id: `d:f${i}`, x: x, y: Y2, w: 100, h: 18 }); }
    ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', '<'].forEach((k, i) => button(`d:${k}`, x + 106 + (i % 3) * kw, y + Math.floor(i / 3) * kh, kw - 2, kh - 2, k)); y += Math.max(59, kh * 4 + 3);
    const no = this.wrong; button(no ? 'nothing' : 'launch', x, y, pw, 16, no ? (small ? no : 'NOT READY') : touch ? 'LAUNCH' : 'L   LAUNCH', !no); y += 20; if (small) return; if (no) text(c, no, x + pw / 2, y, GOLD, 1, 0.5);
    else if (F.shots[0]) { const r = F.shots[0], good = r.hit && !r.half; text(c, `LAST ${r.az} / ${r.el} / ${r.v}`, x, y, DIM); y += 9; text(c, good ? 'HIT' : r.near !== undefined ? `${r.near} M FROM IT` : r.far === undefined ? 'MISSED' : `${Math.abs(r.far)} M ${r.far < 0 ? 'SHORT' : 'LONG'}, ${Math.abs(r.right)} M ${r.right < 0 ? 'LEFT' : 'RIGHT'}`, x, y, good ? GREEN : GOLD); }
    else { text(c, 'WIND CARRIES IT AWAY, SO', x, y, DIM); text(c, 'AIM A LITTLE INTO THE WIND', x, y + 9, DIM); }
  }
}
