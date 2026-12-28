// All rockets and satellites, and the clock they run on. The server and every player keep the same short
// list (design, program, start time, later orders); each computer works out the flights itself.
import { Flight, tidy, describe, EXAMPLE, SATS } from './rocket.js';
import { parse, LIMIT } from './program.js';
import { RE, orbit, len } from './orbit.js';
import { Booster, check, toPad, toSpace, windOf, HOME_KIT } from './booster.js';
import { ROOM } from './code.js';
import { HOME_CODE } from './homecode.js';

export const EPOCH = Date.UTC(2026, 11, 25) / 1000, COUNT = 10, RATES = [1, 10, 100, 1000], MAX = 24, HOMEWARD = 660; // seconds a booster may need to get home
const UP = (turn, H, extra = '') => `ENGINE 100
AT HEIGHT 0.5 KM TURN ${turn}
AT HEIGHT 2 KM FOLLOW
WHEN STAGE EMPTY DROP STAGE
ENGINE 100
WHEN HEIGHT 110 KM DROP NOSE
BURN UNTIL ROUND AT ${H} KM
${extra}`;
const BIG = [{ e: 'K', n: 5, fuel: 200 }, { e: 'V', n: 1, fuel: 50 }, { e: 'H', n: 1, fuel: 20 }], NEXT = 'DROP STAGE\nBURN UNTIL ROUND AT 200 KM\n';
export const EXAMPLES = [
  { name: 'COMES BACK', about: 'THE FIRST STAGE FLIES HOME AND LANDS ON THE PAD', design: { boosters: 0, stages: [{ e: 'K', n: 7, fuel: 300 }, { e: 'V', n: 1, fuel: 50 }], sat: 'CAM', back: HOME_KIT }, code: UP(10, 300, 'RELEASE SATELLITE').replace('WHEN STAGE EMPTY', 'WHEN FUEL 19 %') },
  { name: 'FIRST ORBIT', about: 'A CAMERA SATELLITE 400 KM UP', design: { boosters: 0, stages: [{ e: 'K', n: 4, fuel: 200 }, { e: 'H', n: 1, fuel: 20 }], sat: 'CAM' }, code: UP(10, 400, 'RELEASE SATELLITE') },
  { name: 'STAY STILL', about: 'HANGS ABOVE OUR ISLANDS FOR EVER, 35,786 KM UP', design: { boosters: 0, stages: BIG, sat: 'COM' }, code: `${UP(12, 200, NEXT)}WHEN HOME 110 DEG AHEAD BURN UNTIL TOP 35786 KM\nAT TOP BURN UNTIL ROUND\nRELEASE SATELLITE` },
  { name: 'GPS', about: 'ROUND TWICE A DAY, 20,200 KM UP, TILTED 55 DEGREES', design: { boosters: 0, stages: BIG, sat: 'NAV' }, code: `HEADING 27\n${UP(12, 200, NEXT)}BURN UNTIL TOP 20200 KM\nAT TOP BURN UNTIL ROUND\nRELEASE SATELLITE` },
];
const num = (v, a, b, d) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d), text = (s, n) => String(s ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, n), key = (s) => text(s, 12).replace(/[^a-z0-9]/g, ''), own = (s) => { const c = text(String(s ?? '').replace(/\t/g, '    '), ROOM.chars); return c === HOME_CODE ? '' : c; }; // '' means: the code every booster starts with

export class Space {
  constructor(wall = Date.now) { this.wall = wall; this.pad = { d: tidy(EXAMPLES[0].design), c: EXAMPLES[0].code, b: '' }; this.lz = { e: 128, n: 0, h: -4.85 }; this.trial = null; this.list = []; this.gone = []; this.clk = { s: null, r: 0, k: 1, stop: 0 }; this.rev = 0; }

  // ---------- the space clock ----------
  // Seconds. Runs with real time, unless somebody speeds it up. It slows down again by itself when an engine starts.
  time(wall = this.wall()) { const c = this.clk; if (c.s === null) return wall / 1000 - EPOCH; const d = Math.max(0, (wall - c.r) / 1000), t = c.s + d * c.k; if (c.k === 1 || !(t > c.stop)) return t; return c.stop + (d - (c.stop - c.s) / c.k); }
  get rate() { return this.clk.k > 1 && this.time() < this.clk.stop ? this.clk.k : 1; }
  #setRate(k) {
    const S = this.time(); let stop = 0; if (k > 1) { stop = S + 60 * 86400; for (const m of this.list) { const f = this.flight(m); if (f.burning(S) || S < m.jobs[0].at + 1) { k = Math.min(k, 10); const g = f.segs.find((q) => q.kind === 'power' && q.t1 > S); if (g && g.t1 < 1e14) stop = Math.min(stop, Math.max(S + 1, f.nextFire(g.t1 + 1))); } else stop = Math.min(stop, f.nextFire(S)); } for (const m of this.list) { const B = this.flight(m).back; if (B && S < B.t + HOMEWARD) k = Math.min(k, 10); } if (stop - S < 0.5) k = 1; }
    this.clk = { s: S, r: this.wall(), k, stop: Math.min(stop, 1e15) };
  }

  // ---------- flights ----------
  flight(m) { if (!m.f) Object.defineProperty(m, 'f', { value: new Flight({ design: m.d, jobs: m.jobs }), writable: true, configurable: true, enumerable: false }); return m.f; }
  find(u) { return u === 'trial' ? this.trial : this.list.find((m) => m.u === u); }
  // Where a rocket or satellite is now, and what it is doing
  look(m, S = this.time()) { const t0 = m.jobs[0].at; if (S < t0) return { wait: t0 - S }; const f = this.flight(m); f.run(S); const s = f.at(S); return s && { ...s, f, m, h: len(s.r) - RE, over: s.over || null, up: !s.over && !s.pad }; }
  // The first stage on its way home. Worked out only by the computers that look at it.
  booster(m) { if (m.bo) return m.bo; const f = m.d.back && this.flight(m); if (!f?.back) return null; const q = f.back; Object.defineProperty(m, 'bo', { value: new Booster({ info: f.info, code: m.b || HOME_CODE, start: { ...toPad(q.r, q.v, q.n, q.t, this.lz), fuel: q.fuel }, lz: this.lz, wind: windOf(m.u) }), enumerable: false }); return m.bo; }
  lookBooster(m, S = this.time()) {
    if (m === this.trial) { const T = Math.max(0, (this.wall() - m.t0) / 1000), s = m.bo.at(T); return { ...s, booster: m.bo, m, T, h: s.x[2], time: S }; } const f = this.flight(m); if (!m.d.back || S < m.jobs[0].at) return null; f.run(S); if (!f.back || S < f.back.t) return null; const b = this.booster(m), T = S - f.back.t, s = b.at(T), q = toSpace(s.x, s.v, S, this.lz); return { ...s, booster: b, m, T, r: q.r, vi: q.v, h: len(q.r) - RE, time: S };
  }
  // Practice: only this booster, only on your own screen
  practise(drop, wind, broken) { const d = this.pad.d, info = describe({ ...d, back: d.back || HOME_KIT }), b = new Booster({ info, code: this.pad.b || HOME_CODE, start: { ...drop, fuel: Math.min(drop.fuel, info.stages[0].fuel * 0.9) }, lz: this.lz, wind, broken }); this.trial = { u: 'trial', n: 'PRACTICE', d: info.d, jobs: [{ at: 0, code: '' }], bo: b, t0: this.wall() + 1500 }; return b; }
  alive(S = this.time()) { return this.list.filter((m) => { const s = this.look(m, S); return s && !s.over; }); }
  // Somebody is counting down, or the last rocket has only just left
  busy(S = this.time()) { return this.list.find((m) => S < m.jobs[0].at + 45 && S > m.jobs[0].at - COUNT - 1) || null; }

  // Work new flights out a little at a time, so that a small server never has to stop for one
  warm() { for (const m of this.list) { const f = this.flight(m); if (m.w === f) continue; if (f.done || f.t > this.time() + 1200) { Object.defineProperty(m, 'w', { value: f, writable: true, configurable: true, enumerable: false }); continue; } f.run(f.t + 40); return; } }

  // ---------- changes. The server (or you, when alone) checks and does them; everybody gets the answer ----------
  apply(op, by = 'YOU') {
    switch (op?.o) {
      case 'pad': { if (this.busy()) return { bad: 'WAIT: A ROCKET IS LEAVING' }; const out = { o: 'pad', by }; if (op.d) out.d = tidy(op.d); if (typeof op.c === 'string') out.c = text(op.c, LIMIT.chars); if (typeof op.b === 'string') out.b = own(op.b); return out; }
      case 'launch': { if (this.busy()) return { bad: 'WAIT: A ROCKET IS LEAVING' }; const p = parse(this.pad.c); if (p.errors.length) return { bad: `LINE ${p.errors[0].line}: ${p.errors[0].why}` }; if (!p.steps.length) return { bad: 'THE PROGRAM IS EMPTY' }; if (this.pad.d.back && this.pad.b) { const e = check(this.pad.b).errors[0]; if (e) return { bad: `BOOSTER CODE, LINE ${e.line}: ${e.why}` }; } if (this.alive().length >= MAX) return { bad: `ONLY ${MAX} AT A TIME. REMOVE AN OLD SATELLITE FIRST` };
        this.#setRate(1); let u = key(op.u); if (!u || this.find(u) || this.gone.includes(u)) u = Math.random().toString(36).slice(2, 10); const n = this.list.filter((m) => m.d.sat === this.pad.d.sat).length + 1, used = new Set(this.list.map((m) => m.n)); let i = n; const word = { NAV: 'GPS', COM: 'RADIO', CAM: 'CAMERA' }[this.pad.d.sat]; while (used.has(`${word} ${i}`)) i++; return { o: 'launch', by, m: { u, by: text(by, 14), n: `${word} ${i}`, d: tidy(this.pad.d), jobs: [{ at: Math.round(this.time() + COUNT), code: this.pad.c }], ...(this.pad.d.back && this.pad.b ? { b: this.pad.b } : {}) }, clk: this.clk }; }
      case 'order': { const m = this.find(key(op.u)), S = this.time(); if (!m) return { bad: 'THAT SATELLITE IS GONE' }; const s = this.look(m, S); if (!s || s.wait || s.over) return { bad: 'IT DOES NOT ANSWER ANY MORE' }; if (!s.sat) return { bad: 'WAIT UNTIL THE SATELLITE IS RELEASED' }; if (m.jobs.length >= 12) return { bad: 'ITS MEMORY IS FULL: 12 PROGRAMS' }; const c = text(op.c, LIMIT.chars), p = parse(c); if (p.errors.length) return { bad: `LINE ${p.errors[0].line}: ${p.errors[0].why}` }; if (!p.steps.length) return { bad: 'THE PROGRAM IS EMPTY' }; this.#setRate(1); return { o: 'order', by, u: m.u, job: { at: Math.ceil(this.time() + 1), code: c }, clk: this.clk }; }
      case 'rate': { const k = RATES.includes(op.k) ? op.k : 1; this.#setRate(k); return { o: 'clock', by, clk: this.clk, want: k }; }
      case 'retire': { const m = this.find(key(op.u)); return m && !(this.busy() === m) ? { o: 'retire', by, u: m.u } : { bad: 'NOT NOW' }; }
      case 'recall': return this.#recall(op);
    }
    return null;
  }
  take(m) {
    this.rev++; if (m.clk) this.clk = { ...m.clk };
    switch (m.o) {
      case 'pad': if (m.d) this.pad.d = m.d; if (m.c !== undefined) this.pad.c = m.c; if (m.b !== undefined) this.pad.b = m.b; break; case 'launch': if (!this.find(m.m.u)) this.list.push(m.m); break;
      case 'order': { const s = this.find(m.u); if (s) { s.jobs.push(m.job); s.f = null; } break; } case 'retire': this.list = this.list.filter((q) => q.u !== m.u); this.gone = [...this.gone, m.u].slice(-60); break;
    }
    if (m.o === 'launch') this.#sweep(); return m;
  }
  // Forget wrecks after an hour, so the list stays short
  #sweep() { const S = this.time(); this.list = this.list.filter((m) => { if (S < m.jobs[0].at) return true; const f = this.flight(m); return !(f.done && S > f.t + 3600); }); }

  // ---------- memory ----------
  pack() { return { pad: this.pad, list: this.list, gone: this.gone, clk: this.clk }; }
  load(p) { if (!p) return; this.rev++; if (p.pad) this.pad = { d: tidy(p.pad.d), c: text(p.pad.c, LIMIT.chars), b: own(p.pad.b) }; this.gone = (p.gone || []).map(key).slice(-60); this.list = (p.list || []).map(clean).filter(Boolean).slice(0, 60); if (p.clk) this.clk = { s: p.clk.s === null ? null : num(p.clk.s, -1e10, 1e11, null), r: num(p.clk.r, 0, 1e14, 0), k: RATES.includes(p.clk.k) ? p.clk.k : 1, stop: num(p.clk.stop, 0, 1e15, 0) }; }
  // The free server forgets everything when it sleeps. The first players back hand it their copies.
  #recall(op) {
    if (this.settled) return null; const m = clean(op.m); if (op.clk && Number.isFinite(op.clk.s) && Number.isFinite(op.clk.r)) { const mine = this.time(), old = Object.assign(new Space(this.wall), { clk: { s: num(op.clk.s, -1e10, 1e11, 0), r: num(op.clk.r, 0, this.wall(), 0), k: 1, stop: 0 } }).time(); if (old > mine + 0.5) this.clk = { s: old, r: this.wall(), k: 1, stop: 0 }; }
    for (const u of (op.gone || []).slice(0, 60)) if (!this.gone.includes(key(u))) this.gone.push(key(u)); if (!m || this.find(m.u) || this.gone.includes(m.u) || this.list.length >= 60) return { o: 'clock', clk: this.clk, quiet: true }; return { o: 'launch', by: m.by, m, clk: this.clk, quiet: true };
  }
}
function clean(m) { if (!m || !key(m.u) || !Array.isArray(m.jobs) || !m.jobs.length) return null; const jobs = m.jobs.slice(0, 12).filter((j) => Number.isFinite(j?.at)).map((j) => ({ at: j.at, code: text(j.code, LIMIT.chars) })).filter((j) => !parse(j.code).errors.length); return jobs.length ? { u: key(m.u), by: text(m.by, 14), n: text(m.n, 16) || SATS[tidy(m.d).sat].name, d: tidy(m.d), jobs, ...(own(m.b) && tidy(m.d).back ? { b: own(m.b) } : {}) } : null; }
export { EXAMPLE, orbit };
