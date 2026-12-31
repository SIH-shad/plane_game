import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight } from '../src/apollo/saturn.js';
import { plan, follow } from '../src/apollo/guide.js';
import { TROUBLE } from '../src/apollo/trouble.js';
import { Mission, STEPS } from '../src/apollo/mission.js';
import { LESSONS, LAB, paper, nominal } from '../src/apollo/lessons.js';
import { SWITCHES } from '../src/apollo/panel.js';
import { moon, sun, len, orbit, glide, where, PAD, RE, MU } from '../src/apollo/heavens.js';
const near = (a, b, d, w = '') => assert.ok(Math.abs(a - b) <= d, `${w}: ${a} should be ${b} (within ${d})`);
const fly = (cfg, act) => { const f = new Flight(cfg); let n = 0; while (f.phase !== 'end' && f.phase !== 'orbit' && n++ < 2e5) { f.step(f.T < 170 || f.capsule ? 0.02 : 0.05); act?.(f); } return f; };
// Does the list like a player: one step after the other
const ready = (o = {}) => { const M = new Mission({ quick: true, help: false, ...o }); return M; };
const work = (M) => { for (let i = 0; i < 40; i++) { const s = M.step(); if (!s) return null; if (s.id === 'go') M.go(); else if (s.act === 'pad') M.ask(); else if (s.seq) s.seq.forEach((k) => M.press(`k:${k}`)); else if (s.at[0] === 'abort') { M.press('abort'); M.press('abort'); } else s.at.forEach((id) => { if (!s.done(M)) M.press(id); }); if (M.step() === s) return s; } return M.step(); };
const until = (M, fn, rate = 4, dt = 1 / 30) => { let n = 0; while (!fn(M) && M.f.phase !== 'end' && n++ < 4e5) { work(M); M.rate = Math.min(rate, M.maxRate()); M.update(dt); } return M; };

test('the Moon stands where the almanac puts it', () => {
  // Meeus, Astronomical Algorithms, example 47.a: 12 April 1992, 0h dynamical time
  const t = (2448724.5 - 2440419.0638889) * 86400, m = moon(t), ra = (Math.atan2(m[1], m[0]) * 180 / Math.PI + 360) % 360, dec = Math.asin(m[2] / len(m)) * 180 / Math.PI;
  near(ra, 134.688, 0.02, 'right ascension'); near(dec, 13.768, 0.02, 'declination'); near(len(m) / 1000, 368409.7, 30, 'distance'); near(len(sun(0)) / 1.495978707e11, 1.0164, 0.0015, 'the Sun in July');
});
test('an empty orbit keeps its energy and closes', () => {
  const r = RE + 185e3, s = glide([r, 0, 0], [0, Math.sqrt(MU / r), 0], 0, 5300), o = orbit(s.r, s.v); near(o.period, 5293, 12, 'round the Earth'); near(o.a, r, 9000, 'size');
});
test('the Saturn V flies like the one of 16 July 1969', () => {
  const M = ready(); work(M); M.skipCount(); until(M, (m) => m.f.phase === 'orbit'); until(M, (m) => m.f.T > 712); const m = M.marks, f = M.f;
  for (const [k, T, h, V] of [['ceco', 135.2, 44.0, 1979], ['oeco', 161.63, 66.1, 2764.4], ['ceco2', 460.62, 180.2, 5707.5], ['orbit', 699.33, 191.1, 7791.2]]) { near(m[k].T, T, 6, `${k} time`); near(m[k].h / 1000, h, h * 0.04 + 0.4, `${k} height`); near(m[k].V, V, V * 0.012, `${k} speed`); }
  near(f.max.q / 1000, 35.2, 2.5, 'push of the air'); near(f.max.g, 3.94, 0.12, 'g'); const q = f.tell(); near(q.inc, 32.52, 0.15, 'tilt of the orbit'); near(q.low / 1852, 98.9, 2.5, 'lowest'); near(q.top / 1852, 100.4, 2.5, 'highest'); near(f.log.length > 10 ? 1 : 0, 1, 0);
});
test('every fast-forward gives the same flight', () => {
  const run = (rate, dt) => { const M = ready(); work(M); M.skipCount(); until(M, (m) => m.f.phase === 'orbit', rate, dt); return M.f; }, a = run(1, 1 / 60); assert.equal(a.phase, 'orbit'); for (const [r, d] of [[2, 1 / 30], [4, 1 / 60], [4, 0.05]]) { const b = run(r, d); assert.equal(b.phase, 'orbit'); near(b.T, a.T, 0.5, 'cut-off'); near(len(b.v), len(a.v), 1.5, 'speed'); }
});
test('the whole list can be done, and it ends at the Moon', () => {
  for (const [ask, rate, dt] of [[760, 1000, 1 / 60], [3000, 100, 1 / 25]]) {
    const M = ready(); assert.equal(M.step().id, 'eds'); work(M); assert.ok(M.counting); M.skipCount(); until(M, (m) => m.f.phase === 'orbit'); while (M.f.T < ask) { M.rate = 10; M.update(dt); } until(M, (m) => m.f.phase === 'coast', rate, dt); assert.equal(M.f.phase, 'coast');
    near(M.tli.T, 9856, 60, 'engine on (the real one: 2:44:16)'); near(M.marks.tli?.T || M.f.T, 10203, 40, 'engine off'); near(M.marks.tli?.V || len(M.f.v), 10841, 60, 'speed'); for (let i = 0; i < 100 && !M.pass; i++) M.update(dt); assert.ok(M.pass.low > -1.7e6 && M.pass.low < 1.5e6, `passes at ${M.pass.low / 1000} km`); near((M.pass.t) / 3600, 75, 2.5, 'at the Moon after');
    for (const s of STEPS) assert.ok(M.did.has(s.id), `${s.id} was done`); let n = 0; while (M.f.phase === 'coast' && n++ < 1e5) { M.rate = 10000; M.update(1 / 60); } assert.equal(M.f.phase, 'end'); assert.ok(M.home || M.f.over);
  }
});
test('free return: past the Moon and back without an engine', () => {
  const f = fly({}, () => {}); while (f.T < 720) f.step(0.05); const p = plan(f, { from: 8200 }); assert.ok(p.ok); near(p.best.low / 1000, 111, 5, 'as planned'); const w = follow(p.end.r, p.end.v, p.end.t, 9, true); assert.ok(w.back < RE + 2e6, `comes back to ${(w.back - RE) / 1000} km`);
});
test('one stopped engine is survivable, three are not', () => {
  for (const id of ['lightning', 'engine', 'center2', 'pair2']) { const f = fly({ fail: id }, (g) => { g.eds = g.T < 120; }); assert.equal(f.phase, 'orbit', id); } const p = fly({ fail: 'pair' }, (g) => { g.eds = true; }); assert.ok(p.aborted === 1 && !p.lost, 'the tower saves them'); assert.equal(fly({ fail: 'pair' }, (g) => { g.eds = false; }).lost, true); assert.equal(fly({ engines: 4 }).over, 'TOO HEAVY');
});
test('getting away works at every moment, and in the right order', () => {
  for (const t of [-8, 0, 12, 20, 33, 60, 83, 120, 165, 250, 350, 450, 520, 560, 650]) { const f = fly({}, (g) => { if (g.T >= t && !g.did_) { g.did_ = 1; g.abort(); } }); assert.ok(!f.lost, `${t} s: ${f.over}`); if (f.phase === 'orbit') { assert.ok(t > 500); continue; } const at = (s) => f.log.find((l) => l.s.startsWith(s))?.T; if (f.aborted === 1) assert.ok(at('Escape tower fires') < at('Escape tower thrown') && at('Escape tower thrown') < at('Small'), `${t}: tower first`); assert.ok(at('Small') + 11 < at('Three'), `${t}: small parachutes first`); assert.ok(f.max.g < 18, `${t}: ${f.max.g} g`); const s = Math.hypot(...f.w); assert.ok(s < 2, `${t}: spins ${s}`); }
});
test('when the platform fails, you can fly it to orbit by hand', () => {
  const M = ready({ story: 'pick', pick: 'platform' }); work(M); M.skipCount(); let n = 0; while (!['orbit', 'end'].includes(M.f.phase) && n++ < 1e5) { work(M); const f = M.f; if (f.manual && f.guide.aim) { const q = f.q, a = f.guide.aim, c = [q[0], -q[1], -q[2], -q[3]], d = [c[0] * a[0] - c[1] * a[1] - c[2] * a[2] - c[3] * a[3], c[0] * a[1] + c[1] * a[0] + c[2] * a[3] - c[3] * a[2], c[0] * a[2] - c[1] * a[3] + c[2] * a[0] + c[3] * a[1], c[0] * a[3] + c[1] * a[2] - c[2] * a[1] + c[3] * a[0]], s = d[0] < 0 ? -1 : 1; for (const i of [0, 1, 2]) f.stick[i] = Math.max(-1, Math.min(1, s * d[i + 1] * 14)); } M.rate = 1; M.update(1 / 30); }
  assert.equal(M.f.phase, 'orbit', M.f.over); const o = M.f.tell(); assert.ok(o.low > 160e3 && o.top < 230e3, `orbit ${o.low / 1000} to ${o.top / 1000} km`); assert.ok(M.did.has('iu')); const left = ready({ story: 'pick', pick: 'platform' }); work(left); left.skipCount(); n = 0; while (!['orbit', 'end'].includes(left.f.phase) && n++ < 1e5) left.update(1 / 20); assert.equal(left.f.phase, 'end', 'nobody flies: lost');
});
test('every failure has a way out on the list', () => {
  for (const id of Object.keys(TROUBLE)) { if (id === 'platform') continue; const M = ready({ story: 'pick', pick: id }); work(M); M.skipCount(); until(M, (m) => m.f.phase === 'coast' || m.noMoon || m.f.T > 25000, 1000, 1 / 30); assert.ok(!M.f.lost, `${id}: ${M.f.over}`); if (!M.f.aborted && !['restart', 'engine'].includes(id)) assert.equal(M.f.phase, 'coast', id); }
});
test('you walk to the lift, ride up, cross the arm and climb in', () => {
  const M = new Mission({ quick: false }), w = M.walker, to = (x, z) => { for (let i = 0; i < 4000 && Math.hypot(w.x - x, w.z - z) > 0.3; i++) M.walk(1 / 30, { x: 0, y: 1, run: 1, yaw: Math.atan2(x - w.x, -(z - w.z)) }); near(w.x, x, 0.35, 'x'); near(w.z, z, 0.35, 'z'); }; assert.equal(M.place, 'walk'); assert.equal(M.step(), null);
  to(-10, w.z); to(-10, -13); to(-2.6, -13); const a = (() => { for (let i = 0; i < 900 && !M.action(); i++) M.walk(1 / 30, { x: 0, y: 1, yaw: Math.atan2(-2.6 - w.x, -(-25.7 - w.z)) }); return M.action(); })(); assert.match(a.say, /Ride up/); a.go(); for (let i = 0; i < 2000 && M.riding; i++) M.walk(1 / 30, { x: 0, y: 0, yaw: 0 }); assert.equal(w.level, 'arm'); to(-1, -21); to(1.6, -19.5); to(1.6, -6); to(0.6, -4); assert.match(M.action().say, /Climb/); M.action().go(); assert.equal(M.place, 'cabin');
});
test('all lessons: numbers without holes, and a goal you can reach', () => {
  const win = [{ n: 4, fuel: 52 }, { cargo: 2 }, { lean: 86 }, { h: 30, v: 1960 }, { h: 280 }, { az: 90 }, { a1: 1.4 }, { dv: 3137 }, { d: 3.05 }, { e: 1.5 }], M = ready(); assert.equal(win.length, LESSONS.length);
  LESSONS.forEach((L, i) => { const p = Object.fromEntries(L.set.map((s) => [s.k, s.v])), a = L.run(p); assert.ok(!L.hit(p, a), `${L.t}: not solved from the start`); for (const [, v] of [...a.rows, ...L.live(M)]) assert.ok(!/NaN|undefined|Infinity/.test(v), `${L.t}: ${v}`); assert.ok(!/NaN|undefined/.test(a.sum), a.sum); const q = { ...p, ...win[i] }; assert.ok(L.hit(q, L.run(q)), `${L.t}: goal`); for (const s of L.set) for (const v of [s.min, s.max]) { const r = L.run({ ...p, [s.k]: v }); assert.ok(!/NaN|undefined/.test(r.sum + r.rows.map((x) => x[1])), `${L.t} ${s.k}=${v}`); } });
});
test('the lab: 1969 works, and the wrong rocket does not', () => {
  assert.ok(nominal().p.ok && nominal().p.left > 73000); for (const l of LAB) for (const v of [l.min, l.max]) { const r = paper({ [l.k]: l.get(v) }); assert.ok(typeof r.ok === 'boolean' && Number.isFinite(r.f.T), `${l.k}=${v}`); } assert.ok(!paper({ f1: 0.85 }).ok); assert.equal(new Set(SWITCHES.map((s) => s.id)).size, SWITCHES.length); near(where(nominal().p.f.site, 0) ? PAD.lat : 0, 28.608, 0.01);
});
