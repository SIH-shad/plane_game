// The computer of Columbia. You talk to it with a verb (what to do) and a noun (with which numbers), as in 1969.
import { digits } from './panel.js';
import { FT, NMI } from './saturn.js';
import { RE, len } from './heavens.js';
const GREEN = '#7dffb0', SIX = 6378165; // the computer measured heights from this radius
export const NOUNS = {
  62: { n: 'Speed, climb, height', u: ['feet a second', 'feet a second', 'tenths of a nautical mile'], f: (f, F) => [F.V / FT, F.vr / FT, (f.stage < 1 ? 0 : F.h) / NMI * 10] },
  44: { n: 'Highest point, lowest point, time to fall', u: ['tenths of a nautical mile', 'tenths of a nautical mile', 'minutes and seconds'], f: (f, F) => { const o = f.near(); if (o) return [Math.min(99999, o.top / NMI * 10), o.low / NMI * 10, o.low > 0 ? -5959 : 0]; return [(F.top + RE - SIX) / NMI * 10, (F.low + RE - SIX) / NMI * 10, F.low > 9e4 ? -5959 : 0]; } },
  65: { n: 'Mission time', u: ['hours', 'minutes', 'hundredths of a second'], f: (f) => [Math.max(0, f.T) / 3600, Math.max(0, f.T) / 60 % 60, Math.max(0, f.T) % 60 * 100] },
  36: { n: 'Time of the clock', u: ['hours', 'minutes', 'hundredths of a second'], f: (f) => [Math.max(0, f.T) / 3600, Math.max(0, f.T) / 60 % 60, Math.max(0, f.T) % 60 * 100] },
  83: { n: 'Speed gained in the burn', u: ['tenths of a foot a second', 'tenths of a foot a second', 'tenths of a foot a second'], f: (f, F, M) => [(M.gained || 0) / FT * 10, 0, 0] },
  40: { n: 'Time to the burn, speed to gain, speed gained', u: ['minutes and seconds', 'tenths of a foot a second', 'tenths of a foot a second'], f: (f) => { const N = f.next || f.last; if (!N) return [0, 0, 0]; const s = f.next ? f.T - N.T : (N.off || f.T) - N.T, a = Math.min(5959, Math.floor(Math.abs(s) / 60) * 100 + Math.floor(Math.abs(s) % 60)); return [s < 0 ? -a : a, (N.dv - (N.got || 0)) / FT * 10, (N.got || 0) / FT * 10]; } },
  54: { n: 'Distance, closing speed, angle (docking)', u: ['hundredths of a metre', 'hundredths of a metre a second', 'hundredths of a degree'], f: (f) => { if (!f.dock || f.leg !== 'free') return [0, 0, 0]; const s = f.dock.look(); return [s.x * 100, -s.close * 100, s.tilt * 100]; } },
  95: { n: 'Time to the burn, speed still to gain, speed now', u: ['minutes and seconds', 'feet a second', 'feet a second'], f: (f, F, M) => { const s = M.tli ? M.tli.T - f.T : 0; return [s > 0 ? -(Math.floor(s / 60) * 100 + Math.floor(s % 60)) : Math.floor(-s / 60) * 100 + Math.floor(-s % 60), (M.togo ?? 0) / FT, F.V / FT]; } },
};
export const PROGRAMS = { '00': 'Wait for orders', '02': 'Before lift-off: feel how the Earth turns', 11: 'Flight to Earth orbit', 40: 'Burn with Columbia\'s own engine', 47: 'Watch the engine', 52: 'Set the platform by the stars' };
export class Dsky {
  constructor(M) { this.M = M; this.prog = '02'; this.verb = '  '; this.noun = '  '; this.mode = null; this.buf = ''; this.err = false; this.mon = null; this.hist = []; }
  show(v, n) { this.verb = v; this.noun = n; this.mon = n; this.off = false; }
  run(p) { this.prog = p; if (p === '11') this.show('06', '62'); if (p === '00') { this.verb = this.noun = '  '; this.mon = null; } if (p === '47') this.show('16', '83'); if (p === '40') { this.show('06', '40'); this.M.aimBurn?.(); } if (p === '52') { this.verb = '51'; this.noun = '  '; this.mon = null; this.M.stars?.(); } }
  key(k) {
    this.hist.push(k); this.M.onKey?.(k); if (k === 'RSET') { this.err = false; return; } if (k === 'KEY REL') { this.run(this.prog); return; } if (k === 'CLR') { this.buf = ''; if (this.mode) this[this.mode] = '  '; return; } if (k === 'VERB' || k === 'NOUN') { this.mode = k.toLowerCase(); this.buf = ''; this[this.mode] = '  '; this.typing = true; return; }
    if (/^\d$/.test(k)) { if (!this.mode || this.buf.length > 1) { this.err = true; return; } this.buf += k; this[this.mode] = this.buf.padEnd(2, ' '); return; } if (k === 'ENTR') return this.enter(); if (k === 'PRO') { this.M.proceed?.(); return; } this.err = true;
  }
  enter() { const v = this.verb, n = this.noun; this.typing = false; const wait = this.wait; this.wait = null;
    if (wait === 'prog') { if (PROGRAMS[n]) this.run(n); else this.err = true; this.mode = null; return; } if (v === '37') { if (this.mode === 'noun' && PROGRAMS[n]) { this.run(n); this.mode = null; return; } this.wait = 'prog'; this.mode = 'noun'; this.buf = ''; this.noun = '  '; return; }
    if (v === '49') { this.M.turnRound?.(); this.mode = null; return; } if (v === '35') { this.test = this.M.time + 5; return; } if (v === '75') { this.did75 = true; this.M.liftoff75?.(); return; } if (v === '82') { this.show('16', '44'); this.mode = null; return; } if ((v === '06' || v === '16') && NOUNS[n]) { this.show(v, n); this.mode = null; return; } this.err = true; }
  values() { const N = NOUNS[this.mon]; return N ? N.f(this.M.f, this.M.f.tell(), this.M) : null; }
  paint(c, x, y, w, h, off) {
    c.fillStyle = '#0b0f0d'; c.fillRect(x, y, w, h); if (off) return; const all = this.test > this.M.time, G = GREEN, txt = (s, a, b) => { c.fillStyle = G; c.fillRect(a, b, 78, 17); c.fillStyle = '#06120b'; c.font = '700 13px Arial'; c.textAlign = 'center'; c.fillText(s, a + 39, b + 13); }, ln = (b) => { c.fillStyle = G; c.fillRect(x + 12, b, w - 24, 3); };
    if (this.ask) { this.verb = '99'; this.noun = '40'; } const act = all || Math.floor(this.M.time * 3) % 7 < 2; if (act) { c.fillStyle = G; c.fillRect(x + 14, y + 10, 78, 40); c.fillStyle = '#06120b'; c.font = '700 13px Arial'; c.textAlign = 'center'; c.fillText('COMP', x + 53, y + 27); c.fillText('ACTY', x + 53, y + 43); } txt('PROG', x + w - 98, y + 6); digits(c, all ? '88' : this.prog, x + w - 86, y + 28, 32, G); txt('VERB', x + 14, y + 66); txt('NOUN', x + w - 98, y + 66); const bl = this.typing && Math.floor(this.M.time * 2) % 2; digits(c, all ? '88' : bl && this.mode === 'verb' ? '' : this.verb, x + 26, y + 88, 32, G); digits(c, all ? '88' : bl && this.mode === 'noun' ? '' : this.noun, x + w - 86, y + 88, 32, G);
    const V = all ? [88888, 88888, 88888] : this.values(); this.now = V; for (let i = 0; i < 3; i++) { const b = y + 130 + i * 44; ln(b); if (V) { const v = Math.max(-99999, Math.min(99999, Math.round(V[i]))); digits(c, (v < 0 ? '-' : '+') + String(Math.abs(v)).padStart(5, '0'), x + 62, b + 9, 29, G); } } void len;
    if (this.err || all) { c.fillStyle = '#ffdf9a'; c.fillRect(x + 100, y + 14, 90, 30); c.fillStyle = '#141414'; c.font = '700 14px Arial'; c.fillText('OPR ERR', x + 145, y + 34); }
  }
}
