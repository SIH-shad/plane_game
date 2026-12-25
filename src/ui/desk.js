// The launch desk under a missile base. You read the map, do the sums and type the numbers in.
import { text, textWidth, line, ring } from './font.js';
import { measure, wind, SILO, DIAL, REACH, at } from '../sim/forts.js';
import { gap } from '../sim/places.js';
const W = '#fff7ea', DIM = '#cdbfe0', INK = '#1b1530', RED = '#ff5a4d', GOLD = '#ffcb52', GREEN = '#8df0a4', PINK = '#ff7ad0', TEAL = '#7fe0e6';
const TABLE = [[30, '0.87', '0.10'], [45, '1.00', '0.14'], [55, '0.94', '0.16'], [60, '0.87', '0.17'], [70, '0.64', '0.19']], NAMES = ['DIRECTION', 'ANGLE', 'SPEED'], UNIT = ['DEG', 'DEG', 'M/S'], RANGE = [[0, 360], DIAL.el, DIAL.v];

export class Desk {
  constructor(chart) { this.chart = chart; this.val = ['0', '45', '200']; this.f = 0; this.fresh = true; this.ruler = true; this.box = [0, 0, 1, 1]; }
  open(F, game) { if (this.F !== F) { this.aim = null; this.view = null; } this.F = F; this.game = game; this.fresh = true; this.view ||= { x: F.f.x, z: F.f.z, k: 0 }; }
  get set() { return { az: +this.val[0], el: +this.val[1], v: +this.val[2] }; }
  // What still stops a launch, in words
  get wrong() { const b = this.game.war.blocked(this.F); if (b) return b; for (let i = 0; i < 3; i++) { const n = +this.val[i]; if (this.val[i] === '' || !(n >= RANGE[i][0] && n <= RANGE[i][1])) return `${NAMES[i][0]}${NAMES[i].slice(1).toLowerCase()} must be ${RANGE[i][0]} to ${RANGE[i][1]}`; } return ''; }
  press(k) {
    if (k === 'ruler') this.ruler = !this.ruler; else if (k[0] === 'f') { this.f = +k[1]; this.fresh = true; } else if (k === '<') { this.val[this.f] = this.fresh ? '' : this.val[this.f].slice(0, -1); this.fresh = false; }
    else { let v = this.fresh ? '' : this.val[this.f]; this.fresh = false; if (k === '.' && (v.includes('.') || !v)) return; if (v.length < 5) this.val[this.f] = v + k; }
  }
  measure() { const w = wind(); return { ...measure(this.F.f, this.aim.x, this.aim.z), wx: w.x, wz: w.z }; }
  key(c) { const m = /^(?:Digit|Numpad)(\d)$/.exec(c); if (m) this.press(m[1]); else if (c === 'Period' || c === 'NumpadDecimal') this.press('.'); else if (c === 'Backspace' || c === 'Delete') this.press('<'); else if (c === 'Tab' || c === 'Enter' || c === 'ArrowDown' || c === 'NumpadEnter') this.press(`f${(this.f + 1) % 3}`); else if (c === 'ArrowUp') this.press(`f${(this.f + 2) % 3}`); }
  tap(x, y) {
    const [X, Y, w, h] = this.box, v = this.view; if (x < X || y < Y || x > X + w || y > Y + h) return; let p = { x: v.x + (x - X - w / 2) / v.k, z: v.z + (y - Y - h / 2) / v.k, name: 'THIS SPOT' };
    for (const t of this.game.war.targets) if (Math.hypot(gap(t.x - p.x), gap(t.z - p.z)) * v.k < 9) p = { x: t.x, z: t.z, name: t.name }; this.aim = p;
  }
  drag(dx, dy) { this.view.x -= dx / this.view.k; this.view.z -= dy / this.view.k; }
  zoom(d) { const v = this.view; v.k = Math.min(0.3, Math.max(this.min, v.k * (d > 0 ? 1.35 : 1 / 1.35))); }

  draw(c, w, h, s, button, zones) {
    const { F, game } = this, war = game.war, tall = h > w, pw = tall ? Math.min(w - 14, 264) : 170, small = h < 262, touch = s.input.touch, kh = touch && !small ? 18 : 14, kw = Math.floor((pw - 104) / 3); c.fillStyle = '#231c3c'; c.fillRect(0, 0, w, h);
    text(c, F.f.name, 7, 7, GOLD); button('leavedesk', w - 48, 3, 44, 14, 'CLOSE', true);
    const box = this.box = tall ? [6, 20, w - 12, Math.max(120, h - 288)] : [6, 20, w - pw - 18, h - 26], [X, Y, mw, mh] = box; if (!this.view.k) { this.view.k = Math.min(mw, mh) / 10500; } this.min = Math.min(mw, mh) / 16384;
    this.chart.desk(c, box, this.view, F, war, this.aim); if (this.aim && this.ruler) { const q = this.chart.on(box, this.view, this.aim.x, this.aim.z), p = at(F.f, ...SILO), o = this.chart.on(box, this.view, p.x, p.z); c.save(); c.beginPath(); c.rect(...box); c.clip(); line(c, o[0], o[1], q[0], q[1], PINK, 3); c.restore(); }
    button('d:ruler', X + 3, Y + mh - 17, 76, 14, `RULER ${this.ruler ? 'ON' : 'OFF'}`); button('deskin', X + mw - 41, Y + mh - 17, 18, 14, '+'); button('deskout', X + mw - 21, Y + mh - 17, 18, 14, '-');
    // the numbers you need
    const x = tall ? Math.round((w - pw) / 2) : w - pw - 6; let y = tall ? Y + mh + 7 : 21; const row = (a, b, col = W) => { text(c, a, x, y, DIM); text(c, b, x + pw, y, col, 1, 1); y += 10; }, A = this.aim, m = A && measure(F.f, A.x, A.z), wd = wind(), rule = () => { c.fillStyle = '#4a4070'; c.fillRect(x, y, pw, 1); y += 5; };
    if (!A) { text(c, `${touch ? 'TAP' : 'CLICK'} A TARGET ON THE MAP`, x, y, GOLD); y += 10; text(c, 'TO MEASURE THE WAY TO IT', x, y, DIM); y += 20; } else { row('TARGET', A.name, PINK); if (this.ruler) { row('DISTANCE', `${Math.round(m.dist)} M`); row('DIRECTION', `${m.dir.toFixed(1)} DEG`); } else { row(m.east < 0 ? 'WEST' : 'EAST', `${Math.round(Math.abs(m.east))} M`); row(m.north < 0 ? 'SOUTH' : 'NORTH', `${Math.round(Math.abs(m.north))} M`); } }
    row('WIND TO', `${wd.way} ${wd.speed} M/S`, TEAL); y += 1; rule();
    text(c, 'SPEED = ROOT(DIST X 10 / S)', x, y, GOLD); y += 10; text(c, 'TIME = SPEED X T', x, y, GOLD); y += 10; text(c, 'WIND PUSH = WIND X TIME', x, y, GOLD); y += 12;
    for (const [i, r] of [['ANGLE', 'S', 'T'], ...TABLE].entries()) { if (small && (i === 1 || i > 3)) continue; const col = i ? W : DIM; text(c, r[0], x + 30, y, col, 1, 1); text(c, r[1], x + 92, y, col, 1, 1); text(c, r[2], x + 148, y, col, 1, 1); y += 9; } y += 1; rule();
    for (let i = 0; i < 3; i++) { const Y2 = y + i * 19, on = this.f === i; text(c, NAMES[i], x, Y2 + 1, on ? GOLD : DIM); text(c, UNIT[i], x, Y2 + 9, '#8d80ad'); const bx = x + 58; c.fillStyle = on ? GOLD : '#6b6192'; c.fillRect(bx, Y2, 42, 17); c.fillStyle = on && this.fresh ? '#5a4a2a' : INK; c.fillRect(bx + 1, Y2 + 1, 40, 15); text(c, this.val[i] + (on && !this.fresh && s.view.shared.uTime.value % 0.8 < 0.4 ? '-' : ''), bx + 5, Y2 + 5, W); zones.push({ id: `d:f${i}`, x: x, y: Y2, w: 100, h: 18 }); }
    ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', '<'].forEach((k, i) => button(`d:${k}`, x + 106 + (i % 3) * kw, y + Math.floor(i / 3) * kh, kw - 2, kh - 2, k)); y += Math.max(59, kh * 4 + 3);
    const no = this.wrong; button(no ? 'nothing' : 'launch', x, y, pw, 17, no ? (small ? no : 'NOT READY') : touch ? 'LAUNCH' : 'L   LAUNCH', !no); y += 22; if (no && small) return; if (no) { text(c, no, x + pw / 2, y, GOLD, 1, 0.5); } else if (!F.shots[0] && !small) { text(c, 'WIND CARRIES IT AWAY, SO', x, y, DIM); text(c, 'AIM A LITTLE INTO THE WIND', x, y + 10, DIM); } else if (F.shots[0] && !small) { const r = F.shots[0]; text(c, `LAST ${r.az} / ${r.el} / ${r.v}`, x, y, DIM); y += 10; text(c, r.hit && !r.half ? 'HIT' : r.far === undefined ? 'MISSED' : `${Math.abs(r.far)} M ${r.far < 0 ? 'SHORT' : 'LONG'}, ${Math.abs(r.right)} M ${r.right < 0 ? 'LEFT' : 'RIGHT'}`, x, y, r.hit && !r.half ? GREEN : GOLD); }
  }
}
