import test from 'node:test';
import assert from 'node:assert/strict';
import { Mission, STEPS } from '../src/apollo/mission.js';
import { STEPS2, real, save } from '../src/apollo/coast.js';
import { FT, turnV } from '../src/apollo/saturn.js';
import { follow } from '../src/apollo/guide.js';
import { LIMIT } from '../src/apollo/dock.js';
import { moonAxes, moonOrbit, planTurn, planCatch, planRound, world, spotAt, SITE, hidden, radio } from '../src/apollo/lunar.js';
import { moon, glide, height, add, dot, len, unit, mul, sub, D, R_MOON } from '../src/apollo/heavens.js';
import { LESSONS } from '../src/apollo/lessons.js';
import { TROUBLE } from '../src/apollo/trouble.js';
import { SWITCHES } from '../src/apollo/panel.js';
const NM = 1852, near = (a, b, d, w = '') => assert.ok(Math.abs(a - b) <= d, `${w}: ${a} should be ${b} (within ${d})`);
const start = (from, o = {}) => new Mission({ quick: true, help: false, from, ...o });
const act = (M, s) => (s.act === 'ptc' ? M.roll() : M.numbers(s.act));
// Does the list like a player, but lets Mike fly
const work = (M, no) => { for (let i = 0; i < 30; i++) { const s = M.step(); if (!s || s.id === no) return s; if (s.fly) { M.mike(); return s; } if (s.button) act(M, s); else if (s.seq) s.seq.forEach((k) => M.press(`k:${k}`)); else s.at.forEach((id) => { if (!s.done(M)) M.press(id); }); if (M.step() === s) return s; } return M.step(); };
const until = (M, fn, rate = 1000, dt = 1 / 30, no) => { let n = 0; while (!fn(M, M.f) && M.f.phase !== 'end' && n++ < 1e5) { work(M, no); M.rate = Math.min(M.f.leg === 'pair' ? rate : 4, M.maxRate()); M.update(dt); } assert.ok(n < 1e5, 'it never got there'); return M; };

test('the Moon is turned the way the almanac says', () => { // Meeus, example 53.a: 12 April 1992, optical libration -1.206, +4.194
  const t = (2448724.5 - 2440419.0638889) * 86400, A = moonAxes(t), e = mul(unit(moon(t)), -1); near(Math.atan2(dot(e, A.y), dot(e, A.x)) / D, -1.206, 0.02, 'longitude'); near(Math.asin(dot(e, A.z)) / D, 4.194, 0.02, 'latitude'); near(dot(A.x, A.z), 0, 1e-12); near(len(A.y), 1, 1e-12);
});
test('from NASA\'s numbers at engine stop, my path follows the real one', () => {
  let s = real(); const b = follow(s.r, s.v, s.t, 5).best; near(b.low / NM, 701.9, 45, 'miles above the Moon without another burn'); near(b.t / 3600, 75.276, 0.03, 'at the Moon after');
  s = glide(s.r, s.v, s.t, 16801.72 - s.t); near(height(s.r) / NM, 16620.8, 12, 'height after 4 h 40 min'); near(len(s.v) / FT, 14680, 8, 'speed'); s.v = add(s.v, world(s.r, s.v, [5.1 * FT, 0, 19 * FT])); near(len(s.v) / FT, 14663, 8, 'speed after the three-second burn');
  s = glide(s.r, s.v, s.t, 96298.64 - s.t); near(height(s.r) / NM, 109475.3, 250, 'height after a day'); near(len(s.v) / FT, 5025, 15, 'speed after a day');
});
test('the burns at the Moon come out like the real ones', () => {
  let s = real(); s = glide(s.r, s.v, s.t, 16801.72 - s.t); s.v = add(s.v, world(s.r, s.v, [5.1 * FT, 0, 19 * FT])); const c = planTurn(s, { T: 96300 }); assert.ok(c.ok); near(c.pass.low, 60 * NM, 300, 'aimed at'); s = { ...c.at, v: add(c.at.v, c.dir, c.dv) };
  const l = planCatch(s, 43573); assert.ok(l.ok); near(l.dv / FT, 2917.5, 60, 'speed lost'); near(l.time, 357.5, 8, 'burn time'); near(l.o.low / NM, 60, 0.5); near(l.o.top / NM, 169.7, 0.5); near(l.end.m * 2.20462, 72037.6, 350, 'pounds left'); near(l.T / 3600, 75.83, 0.15, 'engine on'); near(l.o.V / FT, 5479, 8, 'speed in orbit'); assert.ok(l.o.inc > 170, 'against the turning of the Moon'); assert.ok(hidden(l.at.r, l.at.t), 'behind the Moon');
  const r = planRound(l.end, l.end.m); assert.ok(r.ok); near(r.o.low / NM, 54.5, 0.3); near(r.o.top / NM, 66.1, 0.3); near(r.dv / FT, 158.8, 25); near(r.T / 3600, 80.19, 0.2); near(Math.asin(dot(r.o.n, spotAt(SITE.lat, SITE.lon, SITE.T))) / D, 0, 0.3, 'passes over the landing place'); const z = radio(l.end.r, l.end.v, l.end.t); near(z.t / 3600, 76.258, 0.15, 'radio back');
});
test('an orbit round the Moon keeps its size', () => { const m = moon(0, true), r = R_MOON + 111e3, s = { r: add(m.p, [r, 0, 0]), v: add(m.v, [0, 0, Math.sqrt(4.9028e12 / r)]), t: 0 }, q = glide(s.r, s.v, 0, 7140 * 3), o = moonOrbit(q.r, q.v, q.t); near(o.h, 111e3, 4000); near(o.period, 7134, 15); });
test('thrusters: push, drift, stop. Nothing slows you down by itself', () => {
  const M = start('tli'), f = M.f; M.press('probe'); M.press('csep'); assert.equal(f.leg, 'free'); const go = (p, s) => { for (let i = 0; i < s * 30; i++) { f.push = p; M.update(1 / 30); } }, v0 = f.dock.look().close; go([1, 0, 0], 3); near(v0 - f.dock.look().close, 1780 * 3 / f.M, 0.01, 'three seconds of push'); const v1 = f.dock.look().close; go([0, 0, 0], 20); near(f.dock.look().close, v1, 0.02, 'still drifting'); go([-1, 0, 0], 3); near(f.dock.look().close, v0, 0.03, 'stopped again');
});
test('Mike docks inside the limits of the probe', () => {
  const M = start('tli'), t = M.f.T; until(M, (m, f) => f.leg === 'soft'); const h = M.f.dock.hit; assert.ok(h.close <= LIMIT.fast && h.close >= LIMIT.slow && h.side < LIMIT.off && h.tilt < 5 && h.slip < LIMIT.slip, JSON.stringify(h)); assert.ok(M.f.T - t < 600); assert.ok(M.f.rcs < 60, `${M.f.rcs} kg`); until(M, (m, f) => f.leg === 'pair'); near(M.f.M * 2.20462, 96767, 350, 'pounds of both ships'); assert.ok(M.f.on.lm);
});
test('by hand: too fast, too slow and beside the hole do not work', () => {
  const ship = (v, side, ang = 0) => { const M = start('tli'), f = M.f; M.press('probe'); M.press('csep'); for (let i = 0; i < 130; i++) M.update(1 / 30); const K = f.dock; K.probe = 1; K.hold = K.fit.slice(); f.q = K.fit.slice(); f.w = [0, 0, 0]; if (ang) { const a = ang * D / 2; f.q = [f.q[0] * Math.cos(a) - f.q[2] * Math.sin(a), f.q[1] * Math.cos(a) - f.q[3] * Math.sin(a), f.q[2] * Math.cos(a) + f.q[0] * Math.sin(a), f.q[3] * Math.cos(a) + f.q[1] * Math.sin(a)]; K.hold = f.q.slice(); } const s = K.look(), X = turnV(K.q, [1, 0, 0]), Y = turnV(K.fit, [0, 1, 0]), Z = turnV(K.fit, [0, 0, 1]); K.d = add(add(add(K.d, X, s.x - 0.5), Y, s.y - side), Z, s.z); K.v = mul(X, v); for (let i = 0; i < 1500 && f.leg === 'free' && !K.why; i++) M.update(1 / 30); return [f.leg, K.why, f.broken]; };
  assert.equal(ship(0.15, 0.1)[0], 'soft'); assert.match(ship(0.6, 0)[1], /Too fast/); assert.match(ship(0.015, 0)[1], /Too slow/); assert.match(ship(0.15, 0.36)[1], /side/); assert.match(ship(0.15, 0.9)[1], /beside/); assert.match(ship(0.15, 0, 15)[1], /straight|beside|side/); assert.equal(ship(1.4, 0)[2], true, 'the probe bends');
});
test('the whole way: dock, correct, stop at the Moon, make it round', () => {
  for (const [rate, dt] of [[1000, 1 / 30], [10000, 1 / 60]]) {
    const M = start('tli'); until(M, (m) => m.flags.done, rate, dt); for (let i = 0; i < 90; i++) { work(M); M.rate = 1; M.update(dt); } const o = M.moonNow, m = M.marks; near(o.low / 1000, 100.9, 6, 'lowest'); near(o.top / 1000, 122.4, 6, 'highest'); near(M.dvs.evade / FT, 19.7, 0.4); near(M.dvs.loi / FT, 2917.5, 90); near(m.loi0.T, 272990, 700, 'engine on at the Moon'); near(m.loi0.V, 2514.6, 25); near(m.loi1.h / 1000, 111.3, 14); near(m.loi1.V, 1670, 10); near(M.f.m.sps, 7000, 500, 'fuel left'); for (const s of STEPS2) assert.ok(M.did.has(s.id), `${s.id} was done`); assert.equal(M.step(), null); const t = M.f.T; for (let i = 0; i < 4000; i++) { M.rate = 1000; M.update(1 / 60); } assert.ok(M.f.T > t + 40000 && M.luna && M.moonNow.low > 80e3, 'and it stays there');
  }
});
test('from your own launch to Moon orbit without a break', () => {
  const M = new Mission({ quick: true, help: false }); let n = 0; const all = () => { for (let i = 0; i < 30; i++) { const s = M.step(); if (!s) return; if (s.id === 'go') M.go(); else if (s.act === 'pad') M.ask(); else return work(M); if (M.step() === s) return; } }; all(); M.skipCount(); while (!M.flags.done && M.f.phase !== 'end' && n++ < 2e5) { all(); M.rate = Math.min(M.f.leg === 'pair' || M.f.phase === 'orbit' ? 1000 : 4, M.maxRate()); M.update(1 / 30); } assert.ok(M.flags.done, M.f.over); for (let i = 0; i < 90; i++) { work(M); M.rate = 1; M.update(1 / 30); } near(M.moonNow.low / 1000, 101, 8); for (const s of STEPS) assert.ok(M.did.has(s.id), s.id);
});
test('without the burn behind the Moon you come home', () => {
  const M = start('moon'); let n = 0; while (M.f.phase !== 'end' && n++ < 1e5) { work(M, 'loipro'); M.rate = 10000; M.update(1 / 60); } assert.equal(M.f.over, 'BACK AT THE EARTH'); assert.ok(M.flags.missed);
});
test('new numbers for the burn do what the card says', () => {
  const M = start('moon'); until(M, (m) => m.f.next?.kind === 'loi'); const plan = M.f.next.dv; M.tweak.more = 50; const a = M.seeAhead(); near(M.f.next.dv, plan / 2, 1e-6); assert.ok(a.luna && a.o.top > 2e6, 'a long orbit'); until(M, (m) => m.flags.loi2 || m.f.phase === 'end'); near(M.moonNow.top, a.o.top, a.o.top * 0.03, 'as promised'); const Q = start('moon'); until(Q, (m) => m.f.next?.kind === 'loi'); Q.tweak.more = 125; const c = Q.seeAhead(); assert.ok(c.hit || c.o.low < 0, 'too long means the ground'); let n = 0; while (Q.f.phase !== 'end' && n++ < 1e5) { work(Q, 'circ'); Q.rate = Math.min(100, Q.maxRate()); Q.update(1 / 30); } assert.equal(Q.f.over, 'HIT THE MOON'); Q.tweak.more = 100; const z = start('moon'); until(z, (m) => m.f.next?.kind === 'loi'); z.tweak.more = 20; assert.ok(!z.seeAhead().luna, 'too short means goodbye');
});
test('every new failure has a way out, and ignoring it is dangerous', () => {
  for (const id of ['quadb', 'latch', 'spsstop', 'spsrun']) { assert.ok(TROUBLE[id].fix); const M = start('tli', { story: 'pick', pick: id }); until(M, (m) => m.flags.done, 1000); assert.ok(M.luna, `${id}: ${M.f.over}`); assert.ok(M.f.log.some((l) => l.k === 'bad'), `${id} really happened`); }
  const M = start('moon', { story: 'pick', pick: 'spsrun' }); let n = 0; while (M.f.phase !== 'end' && n++ < 1e5) { work(M, 'dvoff'); M.rate = Math.min(100, M.maxRate()); M.update(1 / 30); } assert.equal(M.f.over, 'HIT THE MOON');
});
test('you can put the flight away and go on later', () => {
  const M = start('tli'); until(M, (m) => m.flags.mcc2); const S = JSON.parse(JSON.stringify(save(M))), N = start(S); near(len(sub(N.f.r, M.f.r)), 0, 1e-3); assert.equal(N.f.leg, 'pair'); near(N.pass.low, M.pass.low, 50); until(N, (m) => m.flags.done); near(N.moonNow.low / 1000, 101, 8);
});
test('the lessons of part two can be solved, and hold no broken numbers', () => {
  const win = [{ j: 2, t: 8 }, { v: 0.3 }, { t: 28 }, { d: 353 }, { i: 1060 }, { dv: 888 }, { t: 133 }, { lo: 15, hi: 15 }], M = start('moon'), F = start('tli'); assert.equal(LESSONS.length, 18); LESSONS.slice(10).forEach((L, i) => { const p = Object.fromEntries(L.set.map((s) => [s.k, s.v])), a = L.run(p); assert.ok(!L.hit(p, a), `${L.t}: not solved from the start`); const q = { ...p, ...win[i] }; assert.ok(L.hit(q, L.run(q)), `${L.t}: goal`); for (const s of L.set) for (const v of [s.min, s.max]) { const r = L.run({ ...p, [s.k]: v }); assert.ok(!/NaN|undefined|Infinity/.test(r.sum + r.rows.join()), `${L.t} ${s.k}=${v}: ${r.sum}`); } for (const m of [M, F]) assert.ok(!/NaN|undefined/.test(L.live(m).join()), L.t); });
  const at = SWITCHES.filter((s) => s.k !== 'key'); for (const a of at) for (const b of at) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 70, `${a.id} and ${b.id} too close`);
});
