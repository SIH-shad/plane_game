// The rocket computer: a panel over the game where you build the rocket, write its program, launch it and talk to satellites.
import { ENGINES, FUELS, SATS, tidy, describe, report, Flight } from '../sim/rocket.js';
import { EXAMPLES, RATES, EPOCH } from '../sim/space.js';
import { parse, LIMIT } from '../sim/program.js';
import { orbit, below, seen, DAY } from '../sim/orbit.js';
import { TINT } from '../render/space.js';
import { $, svg, num, soft, height, span } from './dom.js';
import { BoosterTab } from './booster.js';

export { num, soft, height, span };
export const ring = (o) => (o.e >= 1 ? 'Leaving the Earth for ever' : o.bottom < 0 ? `Falls back. Highest point ${height(o.top)}` : `${o.top - o.bottom < 0.01 * (o.a) ? 'Round orbit' : 'Orbit'} ${num(o.bottom / 1000)} to ${num(o.top / 1000)} km`);
const still = (o) => o.e < 0.01 && Math.abs(o.period - DAY) < 240 && o.inc < 0.026;

// Buttons that write a line for you, in the order a flight needs them
const LINES = [
  ['Engine', [['ENGINE 100', 'Full power. The first ENGINE line lifts the rocket off the ground.'], ['AT HEIGHT 10 KM ENGINE 70', 'Less push, from 40 to 100.'], ['ENGINE OFF', 'Stop the engine and coast.']]],
  ['Steer', [['HEADING 90', 'Compass direction to fly in. 90 is east, the way the Earth turns, so you get 465 m/s for free.'], ['AT HEIGHT 0.5 KM TURN 10', 'Lean over 10 degrees from straight up.'], ['AT HEIGHT 2 KM FOLLOW', 'Keep the nose along the path. Gravity bends it over by itself.'], ['POINT FORWARD', 'In space: turn the nose FORWARD, BACK, UP or DOWN.']]],
  ['Let go', [['WHEN FUEL 19 % DROP STAGE', 'Let the first stage go while it still has fuel to fly home.'], ['WHEN BOOSTERS EMPTY DROP BOOSTERS', 'Throw away empty side boosters.'], ['WHEN STAGE EMPTY DROP STAGE', 'Throw away the empty lower part.'], ['WHEN HEIGHT 110 KM DROP NOSE', 'The nose is only needed in the air.'], ['RELEASE SATELLITE', 'The satellite flies on alone and opens its wings.']]],
  ['Orbit', [['BURN UNTIL ROUND AT 200 KM', 'Fly into a round orbit at this height. The computer steers.'], ['BURN UNTIL TOP 35786 KM', 'Push forward until the highest point is there.'], ['AT TOP BURN UNTIL ROUND', 'Make the orbit round at its highest point.'], ['BURN FORWARD 50 M/S', 'Change the speed by exactly this much. BACK slows down.']]],
  ['When', [['WAIT 10 MIN', 'Do nothing for a while.'], ['WHEN HOME 110 DEG AHEAD', 'Wait until our islands are this far ahead round the Earth. Write a job after it.'], ['AT BOTTOM', 'At the lowest point of the orbit. Write a job after it.']]],
];
const GOALS = [[9000, 'Low orbit'], [12600, 'Stay still, GPS']];

export class SpaceDesk {
  // o: { game, view, send(op), watch(uid), close(), name() }
  constructor(root, o) { Object.assign(this, o); this.root = root; this.tab = 'build'; this.pick = null; this.told = null; this.test = null; this.undo = null; this.dirty = 0; this.shown = false; this.#frame(); }
  get sp() { return this.game.space; }

  // ---------- the frame ----------
  #frame() {
    const tab = (id, name) => $('button', { type: 'button', role: 'tab', id: `sp-${id}`, on: { click: () => this.go(id) } }, name); this.tabs = { build: tab('build', 'Build'), code: tab('code', 'Program'), home: tab('home', 'Booster'), fly: tab('fly', 'In space') };
    this.body = $('div', { className: 'body', role: 'tabpanel', tabIndex: -1 }); this.status = $('p', { className: 'status', role: 'status' }); this.launch_ = $('button', { type: 'button', className: 'hot', on: { click: () => this.launch() } }, 'Launch'); this.test_ = $('button', { type: 'button', on: { click: () => this.tryIt() } }, 'Test flight');
    this.area = $('textarea', { className: 'code', spellcheck: false, autocomplete: 'off', autocapitalize: 'characters', maxLength: LIMIT.chars, rows: 13, 'aria-label': 'Flight program', on: { input: () => this.#typed(), keydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.tryIt(); } }, scroll: () => { this.marks.scrollTop = this.area.scrollTop; }, blur: () => this.flush() } }); this.marks = $('div', { className: 'marks', 'aria-hidden': 'true' }); this.wrong = $('div', { className: 'wrong', role: 'status' });
    this.home = new BoosterTab(this); this.root.append($('header', {}, $('h2', {}, 'Rocket computer'), $('button', { type: 'button', className: 'x', 'aria-label': 'Close', on: { click: () => this.close() } }, 'Close')), $('nav', { role: 'tablist' }, ...Object.values(this.tabs)), this.body, $('footer', {}, this.status, $('div', { className: 'row' }, this.test_, this.launch_)));
    this.root.addEventListener('click', (e) => { if (performance.now() - this.born < 350) { e.stopPropagation(); e.preventDefault(); } }, true); // the tap that opened the panel must not press a button in it
    this.root.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') this.close(); });
  }
  open(tab) { this.shown = true; this.born = performance.now(); this.root.classList.add('on'); this.area.value = this.sp.pad.c; this.home.load(); this.told = null; this.go(tab || this.tab); this.tabs[this.tab].focus({ preventScroll: true }); }
  hide() { if (!this.shown) return; this.flush(); this.home.flush(); this.shown = false; this.root.classList.remove('on'); }
  go(tab) { this.flush(); this.home.flush(); this.tab = tab; for (const [k, b] of Object.entries(this.tabs)) b.setAttribute('aria-selected', k === tab); this.camera(tab); this.draw(); this.body.scrollTop = 0; }
  say(t, bad = false) { this.told = { t, bad, until: performance.now() + 6000 }; this.#foot(); }
  draw() { this.rows = null; const top = this.body.scrollTop; this.body.replaceChildren(...(this.tab === 'build' ? this.#build() : this.tab === 'code' ? this.#code() : this.tab === 'home' ? this.home.build() : this.#fly())); this.body.scrollTop = top; if (this.tab === 'code') this.#mark(); this.#foot(); }

  // Somebody (maybe you) changed something in space
  changed(m, mine, who) {
    if (m.o === 'pad' && m.b !== undefined) this.home.changed(m, mine); if (m.o === 'pad' && !mine) { this.test = null; if (m.c !== undefined && !(this.dirty && document.activeElement === this.area)) this.area.value = m.c; if (this.shown) { this.draw(); this.say(`${who} is changing the rocket`); } return; }
    if (m.o === 'pad' && m.c !== undefined && !this.dirty && this.area.value !== m.c && document.activeElement !== this.area) this.area.value = m.c; if (this.shown && (m.o !== 'pad' || this.tab === 'build')) this.draw();
  }

  // ---------- step 1: build ----------
  set(d) { this.#set(d); } edit(fn) { this.#edit(fn); }
  #set(d) { this.test = null; this.home.test = null; this.sp.pad.d = d; this.send({ o: 'pad', d }); this.draw(); }
  #edit(fn) { const d = structuredClone(this.sp.pad.d); fn(d); this.#set(d); }
  #step(name, value, less, more) { return $('div', { className: 'step' }, $('span', {}, name), $('button', { type: 'button', disabled: !less, 'aria-label': `${name}: less`, on: { click: less || (() => {}) } }, '-'), $('b', {}, value), $('button', { type: 'button', disabled: !more, 'aria-label': `${name}: more`, on: { click: more || (() => {}) } }, '+')); }
  #pickOne(name, list, now, set) { return $('div', { className: 'pick', role: 'group', 'aria-label': name }, list.map(([id, l]) => $('button', { type: 'button', 'aria-pressed': id === now, on: { click: () => id !== now && set(id) } }, l))); }
  #build() {
    const d = this.sp.pad.d, I = describe(d), n = d.stages.length, out = [];
    out.push($('section', {}, $('h3', {}, 'Start with a rocket that works'), $('div', { className: 'pick wide' }, EXAMPLES.map((e) => $('button', { type: 'button', title: soft(e.about), on: { click: () => { this.undo = { d: structuredClone(this.sp.pad.d), c: this.area.value, b: this.sp.pad.b }; this.area.value = e.code; this.dirty = 0; this.sp.pad.c = e.code; const d = tidy(e.design); this.send({ o: 'pad', d, c: e.code }); this.sp.pad.d = d; this.test = null; this.draw(); this.say(`${soft(e.name)}: ${soft(e.about).toLowerCase().replace('gps', 'GPS')}`); } } }, soft(e.name)))), this.undo && $('button', { type: 'button', className: 'link', on: { click: () => { const u = this.undo; this.undo = null; this.area.value = u.c; this.sp.pad = { d: u.d, c: u.c, b: u.b }; this.send({ o: 'pad', ...u }); this.home.load(); this.draw(); } } }, 'Bring back my rocket')));
    out.push($('section', {}, $('h3', {}, 'Satellite'), this.#pickOne('Satellite', Object.entries(SATS).map(([k]) => [k, { NAV: 'GPS', COM: 'Radio', CAM: 'Camera' }[k]]), d.sat, (v) => this.#edit((q) => { q.sat = v; })), $('p', {}, `${soft(SATS[d.sat].about)}. ${num(I.sat.dry + I.sat.fuel)} kg, and its own small engine can change its speed by ${num(I.satDv)} m/s.`)));
    if (n < 3) out.push($('button', { type: 'button', className: 'add', on: { click: () => this.#edit((q) => { q.stages.push({ e: 'H', n: 1, fuel: 20 }); }) } }, 'Add a stage on top'));
    for (let i = n - 1; i >= 0; i--) { const s = I.stages[i], F = s.F.sizes, k = F.indexOf(d.stages[i].fuel), weak = i === 0 ? s.e !== 'K' && 'Made for space. Too weak at the ground.' : s.twr < 0.35 && 'Very little push for its weight. It may fall back before it is fast enough.';
      out.push($('section', { className: 'stage' }, $('h3', {}, `Stage ${i + 1}`, $('small', {}, i ? (i === n - 1 ? 'top' : 'middle') : 'bottom, lights first')), this.#pickOne('Engine', [['K', 'Kerosene'], ['V', 'Kerosene, space'], ['H', 'Hydrogen, space']], s.e, (v) => this.#edit((q) => { const t = q.stages[i], z = FUELS[ENGINES[v].fuel].sizes; t.e = v; t.n = Math.min(t.n, ENGINES[v].max); t.fuel = z.reduce((a, b) => (Math.abs(b - t.fuel) < Math.abs(a - t.fuel) ? b : a), z[0]); })),
        $('div', { className: 'steps' }, this.#step('Engines', String(s.n), s.n > 1 && (() => this.#edit((q) => { q.stages[i].n--; })), s.n < s.E.max && (() => this.#edit((q) => { q.stages[i].n++; }))), this.#step('Fuel', `${d.stages[i].fuel} t`, k > 0 && (() => this.#edit((q) => { q.stages[i].fuel = F[k - 1]; })), k < F.length - 1 && (() => this.#edit((q) => { q.stages[i].fuel = F[k + 1]; })))),
        $('p', {}, 'Adds ', $('b', {}, `${num(s.dv)} m/s`), `. Pushes ${num(s.twr, 2)} times its weight for ${span(s.time)}.`), weak && $('p', { className: 'bad' }, weak), !i && n > 1 && $('p', {}, d.back ? `Flies home by itself. Its landing kit weighs ${num(s.kit / 1000, 1)} t. ` : 'Falls into the sea. ', $('button', { type: 'button', className: 'link', on: { click: () => this.go('home') } }, d.back ? 'Change how it lands' : 'Bring it back')), n > 1 && $('button', { type: 'button', className: 'link', on: { click: () => this.#edit((q) => { q.stages.splice(i, 1); }) } }, 'Remove this stage'))); }
    out.push($('section', {}, $('h3', {}, 'Side boosters'), this.#pickOne('Side boosters', [[0, 'None'], [2, 'Two'], [4, 'Four']], d.boosters, (v) => this.#edit((q) => { q.boosters = v; })), $('p', {}, d.boosters ? 'Solid fuel. They light together with stage 1 and burn out after about 90 seconds. Drop them in your program.' : 'Extra push for a heavy start.')));
    const lift = I.twr, max = 16000, bar = $('div', { className: 'reach' }, $('i', { style: `width:${Math.min(100, I.dv / max * 100)}%` }), GOALS.map(([v, t]) => $('span', { style: `left:${v / max * 100}%` }, t)));
    out.push($('section', {}, $('h3', {}, 'The whole rocket'), $('dl', {}, $('div', {}, $('dt', {}, 'Weight'), $('dd', {}, `${num(I.total / 1000)} t`)), $('div', {}, $('dt', {}, 'Tall'), $('dd', {}, `${num(I.tall)} m`)), $('div', {}, $('dt', {}, 'Push at start'), $('dd', {}, `${num(lift, 2)} × weight`)), $('div', {}, $('dt', {}, 'Total speed change'), $('dd', {}, `${num(I.dv)} m/s`))), bar, lift < 1 ? $('p', { className: 'bad' }, 'It cannot lift off: the push must be more than its weight. Add engines or take fuel out.') : lift < 1.15 ? $('p', { className: 'bad' }, 'It rises very slowly and wastes fuel. Aim for 1.2 or more.') : I.dv < 9000 ? $('p', { className: 'bad' }, 'Not enough speed for any orbit yet.') : $('p', {}, I.dv > 12600 ? 'Enough for every orbit here, if your program is good.' : 'Enough for a low orbit, if your program is good.')));
    return out;
  }

  // ---------- step 2: the program ----------
  #typed() { this.dirty = performance.now(); this.test = null; this.report_?.replaceChildren(); this.#mark(); this.#foot(); }
  // Send what was typed. Called when you stop typing for a moment.
  flush() { if (!this.dirty) return; this.dirty = 0; if (this.sp.pad.c === this.area.value) return; this.sp.pad.c = this.area.value; this.send({ o: 'pad', c: this.area.value }); }
  #mark() { const p = parse(this.area.value), bad = new Set(p.errors.map((e) => e.line)), n = this.area.value.split('\n').length; this.marks.replaceChildren(...Array.from({ length: n }, (_, i) => $('span', { className: bad.has(i + 1) ? 'bad' : '' }, String(i + 1)))); this.marks.scrollTop = this.area.scrollTop; this.wrong.replaceChildren(...p.errors.slice(0, 3).map((e) => $('button', { type: 'button', className: 'link bad', on: { click: () => this.#line(this.area, e.line) } }, `Line ${e.line}: ${soft(e.why)}`))); }
  #line(a, n) { const L = a.value.split('\n'), s = L.slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0); a.focus(); a.setSelectionRange(s, s + L[n - 1].length); }
  // Put a new line under the one you are on, and select its number so you can type your own
  #insert(a, t, then) { const v = a.value, at = document.activeElement === a || a.touched ? a.selectionStart : v.length, e = v.indexOf('\n', at), end = e < 0 ? v.length : e, start = v.lastIndexOf('\n', end - 1) + 1, empty = !v.slice(start, end).trim(), pos = empty ? start : end + 1; a.value = empty ? v.slice(0, start) + t + v.slice(end) : `${v.slice(0, end)}\n${t}${v.slice(end)}`; a.touched = true; a.focus({ preventScroll: true }); const m = /\d[\d.]*/.exec(t); if (m) a.setSelectionRange(pos + m.index, pos + m.index + m[0].length); else a.setSelectionRange(pos + t.length, pos + t.length); then(); }
  #chips(a, then, groups = LINES) { return groups.map(([name, L]) => $('div', { className: 'chips' }, $('span', {}, name), $('div', {}, L.map(([t, why]) => $('button', { type: 'button', title: why, on: { mousedown: (e) => e.preventDefault(), click: () => { this.#insert(a, t, then); this.say(why); } } }, t))))); }
  #code() {
    this.report_ = $('div', { className: 'report' }); if (this.test) this.report_.append(...this.#answer(this.test));
    return [$('section', {}, $('p', {}, 'The rocket does one line after the other. Tap a line below to add it, then change the numbers.'), $('div', { className: 'edit' }, this.marks, this.area), this.wrong, this.report_), $('section', {}, $('h3', {}, 'Add a line'), this.#chips(this.area, () => this.#typed()))];
  }
  tryIt() {
    if (this.tab === 'home') return this.home.tryWhole();
    this.flush(); const p = parse(this.area.value); if (this.tab !== 'code') this.go('code'); if (p.errors.length || !p.steps.length) { this.say(p.errors.length ? `Fix line ${p.errors[0].line} first` : 'Write a program first', true); if (p.errors.length) this.#line(this.area, p.errors[0].line); return; }
    this.test = report(this.sp.pad.d, this.area.value, this.sp.time() + 10); this.test.home = this.home.whole(this.test); this.draw(); this.report_.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  #answer(r) {
    const o = r.orbit, f = r.flight, S = r.state, good = r.ok; let head, more;
    if (good) { head = 'It works'; more = still(o) ? `The satellite stays above one place for ever: longitude ${num(below(S.r, S.t).lon, 1)}°. Our islands are at 90°.` : `${ring(o)}. Once round takes ${span(o.period)}.`; }
    else if (r.end) { head = 'It fails'; more = soft(r.end); } else if (o?.bottom > 140e3) { head = 'Nearly'; more = 'It is in orbit, but the satellite was never released. End with RELEASE SATELLITE.'; } else { head = 'It fails'; more = o ? `It is not fast enough to stay up. ${ring(o)}.` : 'It never got to space.'; }
    const L = f.lost, paid = f.paid, H = r.home, out = [$('h3', { className: good ? 'good' : 'bad' }, head), $('p', {}, more), H && $('p', { className: H.good ? 'good' : 'bad' }, `The booster: ${soft(H.done).replace(/^./, (c) => c.toLowerCase())}. `, $('button', { type: 'button', className: 'link', on: { click: () => { this.home.test = { b: H, whole: true }; this.go('home'); this.home.show(); } } }, 'See its flight'))];
    const P = r.path.filter((p) => p[0] <= Math.min(1500, r.path.at(-1)?.[0] ?? 0)); if (P.length > 5) out.push(this.#graph('Height', 'km', P.map((p) => [p[0], p[1] / 1000]), r.log), this.#graph('Speed', 'm/s', P.map((p) => [p[0], p[2]]), r.log));
    if (paid) { const rows = [['Real speed gained', paid.speed - 465, ''], ['Fighting gravity', paid.gravity, 'less if you lean over earlier'], ['Pushing in a different direction than you fly', paid.steer, 'less with gentle turns'], ['Pushing through air', paid.air, '']], top = Math.max(...rows.map((q) => q[1])); out.push($('h4', {}, `Where ${num(paid.used)} m/s went on the way up`), $('table', { className: 'paid' }, $('tbody', {}, rows.map(([t, v, tip]) => $('tr', {}, $('th', { scope: 'row' }, t, tip && $('small', {}, tip)), $('td', {}, $('i', { style: `width:${Math.max(1, v / top * 100)}%` })), $('td', {}, num(v))))))); }
    else if (L.used > 1) out.push($('p', {}, `The engines gave ${num(L.used)} m/s. A low orbit needs about 9,000.`));
    out.push($('h4', {}, 'What happened'), $('ol', { className: 'log' }, r.log.slice(0, 40).map((l) => $('li', { className: l.kind === 'bad' ? 'bad' : '' }, $('time', {}, `+${span(l.t)}`), soft(l.what))))); return out;
  }
  // One line against time, with a cursor you can move over it
  graph(...a) { return this.#graph(...a); }
  #graph(name, unit, P, log, dec) {
    const W = 400, H = 92, l = 6, r = 76, t = 18, b = 16, T = P.at(-1)[0], lo = Math.min(0, ...P.map((p) => p[1])) * 1.06, raw = Math.max(...P.map((p) => p[1]), dec ? 0.01 : 1), M = raw * 1.06, X = (s) => l + s / T * (W - l - r), Y = (v) => t + (1 - (v - lo) / (M - lo)) * (H - t - b), N = Math.max(1, Math.floor(P.length / 220)), Q = P.filter((_, i) => i % N === 0 || i === P.length - 1), end = P.at(-1), fmt = (v) => `${num(v, dec ?? (unit === 'km' && v < 100 ? 1 : 0))}${unit === '°' ? '' : ' '}${unit}`;
    const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${name} during the climb. At the end ${fmt(end[1])}` }), txt = (x, y, s, o = {}) => { const e = svg('text', { x, y, ...o }); e.textContent = s; return e; };
    g.append(svg('line', { x1: l, x2: W - r, y1: Y(0), y2: Y(0), class: 'axis' })); for (const e of log) if (/DROPPED|ENGINES? ON|ENGINES OFF|^NOW /.test(e.what) && e.t < T) g.append(svg('line', { x1: X(e.t), x2: X(e.t), y1: t, y2: H - b, class: 'mark' }));
    const step = T > 900 ? 300 : T > 300 ? 120 : T > 120 ? 60 : T > 60 ? 20 : 10; for (let s = 0; s <= T; s += step) g.append(txt(X(s), H - 4, step < 60 ? `${s} s` : `${s / 60} min`, { 'text-anchor': s ? 'middle' : 'start' })); g.append(txt(l, 11, name, { class: 'name' }));
    g.append(svg('path', { d: `M${Q.map((p) => `${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('L')}`, class: 'curve' }), svg('circle', { cx: X(T), cy: Y(end[1]), r: 4, class: 'dot' }), txt(X(T) + 8, Math.max(12, Y(end[1]) + 4), fmt(end[1]), { class: 'end' }));
    const cur = svg('line', { y1: t, y2: H - b, class: 'cursor', visibility: 'hidden' }), dot = svg('circle', { r: 4, class: 'dot', visibility: 'hidden' }), tip = txt(0, 11, '', { class: 'end', visibility: 'hidden' }); g.append(cur, dot, tip);
    const move = (e) => { const R = g.getBoundingClientRect(), s = ((e.clientX - R.left) / R.width * W - l) / (W - l - r) * T, i = P.findIndex((p) => p[0] >= s), p = P[i < 0 ? P.length - 1 : i], x = X(p[0]); for (const q of [cur, dot, tip]) q.setAttribute('visibility', 'visible'); cur.setAttribute('x1', x); cur.setAttribute('x2', x); dot.setAttribute('cx', x); dot.setAttribute('cy', Y(p[1])); tip.textContent = `${fmt(p[1])} at ${span(p[0])}`; tip.setAttribute('x', Math.min(W - 4, Math.max(160, x))); tip.setAttribute('text-anchor', 'end'); }, out = () => { for (const q of [cur, dot, tip]) q.setAttribute('visibility', 'hidden'); }; g.addEventListener('pointermove', move); g.addEventListener('pointerdown', move); g.addEventListener('pointerleave', out); return g;
  }

  // ---------- step 3: launch, and talk to what is up there ----------
  launch() { this.flush(); this.home.flush(); const u = Math.random().toString(36).slice(2, 10); this.mine = u; this.send({ o: 'launch', u }); }
  order(code) { const u = this.pick; this.send({ o: 'order', u, c: code }); }
  #fly() {
    const S = this.sp.time(), L = this.sp.list.filter((m) => { const s = this.sp.look(m, S); return s && (!s.over || S - s.f.t < 600); }), sel = L.find((m) => m.u === this.pick); if (!sel) this.pick = null; this.rows = new Map(); const out = [];
    this.clock_ = $('b', {}); this.rates = RATES.map((k) => $('button', { type: 'button', 'aria-pressed': false, on: { click: () => this.send({ o: 'rate', k }) } }, `× ${num(k)}`)); this.ratesK = null;
    out.push($('section', {}, $('h3', {}, 'Space clock'), $('p', {}, this.clock_), $('div', { className: 'pick', role: 'group', 'aria-label': 'Speed of the space clock' }, this.rates), $('p', {}, 'Make time in space run faster. It goes back to normal when an engine starts. Everyone shares this clock.')));
    if (!L.length) out.push($('section', {}, $('h3', {}, 'Nothing up there yet'), $('p', {}, 'Build a rocket, test its program, then press Launch.')));
    else out.push($('section', {}, $('h3', {}, `Up there: ${L.length}`), $('ul', { className: 'sats' }, L.map((m) => { const what = $('small', {}), b = $('button', { type: 'button', 'aria-pressed': m.u === this.pick, on: { click: () => { this.pick = this.pick === m.u ? null : m.u; this.preview = null; this.camera('fly'); this.draw(); } } }, $('i', { style: `background:${TINT[m.d.sat]}` }), $('span', {}, m.n, m.by && m.by !== 'YOU' && $('em', {}, `by ${m.by}`), what)); this.rows.set(m.u, what); return $('li', {}, b, m.u === this.pick && this.#one(m)); }))));
    this.live(true); return out;
  }
  #one(m) {
    const s = this.sp.look(m), box = $('div', { className: 'one' }); this.facts = $('dl', {}); box.append(this.facts, $('div', { className: 'row' }, $('button', { type: 'button', on: { click: () => this.watch(m.u) } }, 'Watch it fly'), this.sp.lookBooster(m) && this.sp.time() < m.f.back.t + 1500 && $('button', { type: 'button', on: { click: () => this.watch(m.u, true) } }, 'Watch the booster'), $('button', { type: 'button', on: { click: () => this.retire(m) } }, this.sure === m.u ? 'Really remove it?' : 'Remove')));
    if (!s?.sat || s.over) return box; if (!this.note || this.note.u !== m.u) { this.note = $('textarea', { className: 'code', spellcheck: false, rows: 4, maxLength: LIMIT.chars, 'aria-label': `New program for ${m.n}`, on: { input: () => { this.preview = null; this.after?.replaceChildren(); } } }); this.note.u = m.u; }
    const to = $('input', { type: 'number', min: 160, max: 60000, step: 10, value: Math.round(orbit(s.r, s.v).top / 1000 / 10) * 10 + 100, 'aria-label': 'New height in kilometres' }), write = () => { const km = Math.max(160, Math.min(60000, +to.value || 400)), o = orbit(s.r, s.v), up = km * 1000 > (o.top + o.bottom) / 2; this.note.value = up ? `BURN UNTIL TOP ${km} KM\nAT TOP BURN UNTIL ROUND` : `BURN UNTIL BOTTOM ${km} KM\nAT BOTTOM BURN UNTIL ROUND`; this.#check(m); };
    this.after = $('div', { role: 'status' }); if (this.preview) this.after.append(this.preview); box.append($('h4', {}, 'Send it a new program'), $('div', { className: 'row move' }, $('label', {}, 'Move to ', to, ' km'), $('button', { type: 'button', on: { click: write } }, 'Write it for me')), this.note, ...this.#chips(this.note, () => { this.preview = null; this.after.replaceChildren(); }, [['Try', [['BURN FORWARD 20 M/S', 'Faster now means higher on the other side of the Earth.'], ['BURN BACK 20 M/S', 'Slower now means lower on the other side of the Earth.'], ['AT TOP BURN UNTIL ROUND', 'Make the orbit round.'], ['WAIT 30 MIN', 'Do nothing for a while.']]]]), this.after, $('div', { className: 'row' }, $('button', { type: 'button', on: { click: () => this.#check(m) } }, 'What would happen?'), $('button', { type: 'button', className: 'hot', on: { click: () => { const p = parse(this.note.value); if (p.errors.length || !p.steps.length) return this.#check(m); this.order(this.note.value); this.preview = null; } } }, 'Send'))); return box;
  }
  // Fly the new program in the head first
  #check(m) {
    const p = parse(this.note.value), put = (t, c = '') => { this.preview = $('p', { className: c }, t); this.after.replaceChildren(this.preview); }; if (p.errors.length) return put(`Line ${p.errors[0].line}: ${soft(p.errors[0].why)}`, 'bad'); if (!p.steps.length) return put('Write a program first', 'bad');
    const at = this.sp.time() + 2, was = this.sp.look(m, at), f = new Flight({ design: m.d, jobs: [...m.jobs, { at, code: this.note.value }] }), s = f.at(at + 5 * 86400), trouble = f.log.filter((l) => l.t >= at && l.kind === 'bad' && l.what !== f.done); if (f.done) return put(`${soft(f.done)}, ${span(f.t - at)} from now.`, 'bad'); const o = orbit(s.r, s.v); put(`${still(o) ? 'Stays above one place' : ring(o)}. Uses ${num(was.dv - s.dv)} m/s, and leaves ${num(s.dv)}.${trouble.length ? ` ${soft(trouble[0].what)}.` : ''}`, trouble.length ? 'bad' : 'good');
  }
  retire(m) { if (this.sure !== m.u) { this.sure = m.u; this.draw(); return; } this.sure = null; this.pick = null; this.send({ o: 'retire', u: m.u }); }

  // The numbers that move
  live(now) {
    if (!this.shown || !this.rows || this.tab !== 'fly') return; const t = performance.now(); if (!now && t - (this.lived || 0) < 250) return; this.lived = t; const S = this.sp.time(), k = this.sp.rate; this.clock_.textContent = `${new Date((S + EPOCH) * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}${k > 1 ? `, running ${num(k)} times faster` : ''}`; if (this.ratesK !== k) { this.ratesK = k; this.rates.forEach((b, i) => b.setAttribute('aria-pressed', RATES[i] === k)); }
    for (const [u, e] of this.rows) { const m = this.sp.find(u), s = m && this.sp.look(m, S); if (!s) continue; const o = s.wait ? null : orbit(s.r, s.v); const w = s.wait ? `Starts in ${Math.ceil(s.wait)} s` : s.over ? soft(s.over) : s.th > 0 ? `Engine on. ${height(s.h)} up` : o.bottom > 140e3 ? (still(o) ? 'Stays above one place' : ring(o)) : `Climbing. ${height(s.h)} up`; if (e.textContent !== w) e.textContent = w;
      if (u === this.pick && !s.wait) { const b = below(s.r, S), up = seen(s.r, S).up, D = [['Height', height(s.h)], ['Speed', `${num(Math.hypot(...s.v))} m/s`], ['Above', `${num(Math.abs(b.lat), 1)}° ${b.lat < 0 ? 'S' : 'N'}, ${num(Math.abs(b.lon), 1)}° ${b.lon < 0 ? 'W' : 'E'}`], ['Once round', o.e < 1 ? span(o.period) : 'never'], ['Tilt', `${num(o.inc * 180 / Math.PI, 1)}°`], ['Speed change left', `${num(s.dv)} m/s`], ['From our islands', up > 0 ? `${num(up)}° above the horizon` : 'behind the Earth']]; if (this.facts.children.length !== D.length) this.facts.replaceChildren(...D.map(([a]) => $('div', {}, $('dt', {}, a), $('dd', {})))); D.forEach((q, i) => { const d = this.facts.children[i].lastChild; if (d.textContent !== q[1]) d.textContent = q[1]; }); } }
    const n = this.sp.list.map((m) => { const s = this.sp.look(m, S); return `${m.u}${!!s?.sat}${!!s?.over}`; }).join(); if (this.sig !== undefined && this.sig !== n && !now) { this.sig = n; this.draw(); } this.sig = n;
  }
  #foot() {
    const p = parse(this.area.value), I = describe(this.sp.pad.d), busy = this.sp.busy(), told = this.told && performance.now() < this.told.until ? this.told : null, why = busy ? `${busy.n} is leaving` : p.errors.length ? `Line ${p.errors[0].line} of the program needs a fix` : this.sp.pad.d.back && this.home.errors[0] ? `Line ${this.home.errors[0].line} of the booster code needs a fix` : !p.steps.length ? 'The program is empty' : I.twr < 1 ? 'Too heavy to lift off' : '';
    this.status.textContent = told ? told.t : why || (this.tab === 'home' && this.home.test ? (this.home.test.b.good ? 'Tested: it lands' : 'Tested: it does not land yet') : this.test ? (this.test.ok ? 'Tested: it works' : 'Tested: it fails. You can still launch it') : 'Not tested yet'); this.status.className = `status${(told ? told.bad : why) ? ' bad' : ''}`; this.launch_.disabled = !!why; this.launch_.parentNode.hidden = this.tab === 'fly'; if (this.tab === 'fly') { this.status.textContent = told ? told.t : ''; this.status.parentNode.hidden = !told; } else this.status.parentNode.hidden = false; this.footed = performance.now();
  }
  tick() { if (!this.shown) return; const t = performance.now(); this.home.tick(t); if (this.dirty && t - this.dirty > 700) this.flush(); if (t - (this.footed || 0) > 500) this.#foot(); this.live(); }
}
