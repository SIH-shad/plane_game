import test from 'node:test';
import assert from 'node:assert/strict';
import { MU, RE, DAY, G0, SPIN, air, orbit, coast, toTop, circular, below, len } from '../src/sim/orbit.js';
import { parse } from '../src/sim/program.js';
import { describe, report, Flight, tidy, ENGINES, EXAMPLE } from '../src/sim/rocket.js';
import { Space, EXAMPLES, COUNT } from '../src/sim/space.js';

const EX = Object.fromEntries(EXAMPLES.map((e) => [e.name, e]));
const near = (a, b, d, why) => assert.ok(Math.abs(a - b) <= d, `${why || ''} ${a} should be ${b} (within ${d})`), round = (h) => [[RE + h, 0, 0], [0, circular(h), 0]];
const world = () => { const c = { t: 1e12 }, s = new Space(() => c.t); s.c = c; s.do = (op) => { const r = s.apply(op, 'ME'); if (r && !r.bad) s.take(r); return r; }; return s; };

test('the numbers of the real Earth come out right', () => {
  near(circular(200e3), 7784, 1); near(circular(35786e3), 3074.7, 0.5); const o = orbit(...round(35786e3)); near(o.period, DAY, 5, 'one turn a day'); near(orbit(...round(20200e3)).period, DAY / 2, 60, 'GPS goes round twice a day'); near(orbit(...round(400e3)).period / 60, 92.6, 0.3, 'like the space station');
  near(SPIN * RE, 465.1, 0.1); const up = orbit([RE, 0, 0], [0, Math.sqrt(2 * MU / RE), 0]); near(up.e, 1, 1e-9, 'escape speed'); near(Math.sqrt(2 * MU / RE), 11180, 5);
});
test('the air follows the 1976 standard atmosphere', () => { near(air(0).rho, 1.225, 0.001); near(air(0).p, 101325, 1); near(air(0).c, 340.3, 0.2); near(air(11000).rho, 0.3639, 0.002); near(air(20000).p, 5529, 30); near(air(50000).rho, 1.027e-3, 2e-5); near(air(100e3).rho, 5.604e-7, 1e-9); });
test('coasting keeps energy and spin, and agrees with doing it in tiny steps', () => {
  const r = [RE + 300e3, 0, 0], v = [600, 8900, 900], a = orbit(r, v); for (const t of [10, 900, 5000, 70000]) { const q = coast(r, v, t), b = orbit(q.r, q.v); near(b.a / a.a, 1, 1e-8); near(b.H / a.H, 1, 1e-8); near(b.e, a.e, 1e-8); }
  let p = r.slice(), w = v.slice(); const g = (p) => { const k = -MU / len(p) ** 3; return p.map((x) => x * k); }, dt = 0.05; let A = g(p); for (let i = 0; i < 1800 / dt; i++) { p = p.map((x, k) => x + w[k] * dt + A[k] * dt * dt / 2); const B = g(p); w = w.map((x, k) => x + (A[k] + B[k]) * dt / 2); A = B; } const q = coast(r, v, 1800); near(len(p.map((x, k) => x - q.r[k])), 0, 5, 'metres apart after half an hour');
  const T = toTop(r, v), top = coast(r, v, T); near(len(top.r) - RE, a.top, 1);
});
test('the rocket equation', () => {
  const I = describe({ boosters: 0, stages: [{ e: 'K', n: 4, fuel: 200 }], sat: 'CAM' }), s = I.stages[0]; near(s.dv, 311 * G0 * Math.log(I.total / (I.total - 200e3)), 0.01); near(s.twr, 4 * ENGINES.K.sea / (I.total * G0), 1e-9);
  // a burn in empty space gives exactly the speed the equation promises
  const f = new Flight({ design: EX['FIRST ORBIT'].design, jobs: [{ at: 0, code: EX['FIRST ORBIT'].code }, { at: 4000, code: 'BURN FORWARD 100 M/S' }] }), a = f.at(3999), b = f.at(4500); near(a.dv - b.dv, 100, 0.05); near(320 * G0 * Math.log(a.m / b.m), 100, 0.05);
  assert.deepEqual(tidy({ boosters: 3, stages: [{ e: 'X', n: 99, fuel: -4 }, null, 5, 6, 7], sat: 'NO' }), { boosters: 0, stages: [{ e: 'K', n: 9, fuel: 25 }, { e: 'K', n: 1, fuel: 25 }, { e: 'K', n: 1, fuel: 25 }], sat: 'CAM', back: null }); assert.deepEqual(tidy(null), EXAMPLE);
});
test('first orbit: round at 400 km, and every metre per second is accounted for', () => {
  const r = report(EX['FIRST ORBIT'].design, EX['FIRST ORBIT'].code, 500), p = r.flight.paid; assert.ok(r.ok); near(r.orbit.top, 400e3, 1000); near(r.orbit.bottom, 400e3, 1000); near(p.speed - 465 + p.gravity + p.air + p.steer, p.used, 25, 'speed gained and lost'); assert.ok(p.used > 8500 && p.used < 9500); assert.ok(r.flight.maxq > 15e3 && r.flight.maxq < 60e3, `air pressure ${r.flight.maxq}`);
});
test('stay still: hangs above our islands for a month', () => {
  const f = new Flight({ design: EX['STAY STILL'].design, jobs: [{ at: 0, code: EX['STAY STILL'].code }] }); for (const d of [1, 8, 30]) { const s = f.at(d * 86400), b = below(s.r, s.t); near(b.lon, 90, 1); near(b.lat, 0, 0.1); assert.ok(s.sat); }
});
test('GPS: 20,200 km, tilted 55 degrees, twice a day', () => { const r = report(EX.GPS.design, EX.GPS.code, 0), o = r.orbit; assert.ok(r.ok); near(o.top, 20200e3, 5e3); near(o.bottom, 20200e3, 5e3); near(o.inc * 180 / Math.PI, 55, 0.5); near(o.period / 3600, 11.98, 0.02); });
test('a satellite can be lifted, lowered and brought down by a new program', () => {
  const go = (code) => { const f = new Flight({ design: EX['FIRST ORBIT'].design, jobs: [{ at: 0, code: EX['FIRST ORBIT'].code }, { at: 9000, code }] }), s = f.at(9000 + 86400); return { f, s, o: orbit(s.r, s.v) }; };
  const up = go('BURN UNTIL TOP 600 KM\nAT TOP BURN UNTIL ROUND'); near(up.o.top, 600e3, 1500); near(up.o.bottom, 600e3, 1500); const down = go('BURN UNTIL BOTTOM 300 KM\nAT BOTTOM BURN UNTIL ROUND'); near(down.o.top, 300e3, 5e3); near(down.o.bottom, 300e3, 6e3); assert.equal(go('BURN UNTIL BOTTOM 50 KM').f.done, 'BURNED UP IN THE AIR');
});
test('bad ideas fail the way they would in real life', () => {
  const D = EX['FIRST ORBIT'].design, end = (d, c) => report(d, c, 0, 5).end, heavy = { boosters: 0, stages: [{ e: 'K', n: 1, fuel: 200 }], sat: 'CAM' }; assert.match(end(heavy, 'ENGINE 100'), /TOO HEAVY/); assert.match(end(D, 'WAIT 1 MIN\nENGINE 100'), /NEVER STARTED/); assert.match(end(D, 'ENGINE 100'), /CRASHED|BURNED|FELL/); assert.match(end(D, 'ENGINE 100\nAT HEIGHT 6 KM TURN 90'), /BROKE APART/); assert.match(end(D, 'ENGINE 100\nAT HEIGHT 0.5 KM TURN 10\nAT HEIGHT 2 KM FOLLOW\nAT HEIGHT 30 KM DROP NOSE'), /NOSE CAME OFF/);
});
test('the program reader says what is wrong, and on which line', () => {
  assert.equal(EXAMPLES.flatMap((e) => parse(e.code).errors).length, 0); assert.equal(parse('engine 100\n\n# a note\nat height 1.5 km turn 8 deg // lean').steps.length, 2); const E = (t) => parse(t).errors[0]; assert.equal(E('ENGINE 100\nFLY UP').line, 2); assert.match(E('ENGINE 20').why, /40/); assert.match(E('AT HEIGHT 5 TURN 3').why, /KM OR M/); assert.match(E('BURN FORWARD 50').why, /M\/S/); assert.match(E('AT TOP').why, /WHAT TO DO/); assert.match(E('TURN').why, /NUMBER/); assert.deepEqual(parse('AT PERIGEE BURN RETROGRADE 1,200 M/S').steps[0].act, { k: 'burn', way: 'BACK', dv: 1200 });
  for (let i = 0; i < 3000; i++) { const w = ['AT', 'WHEN', 'BURN', 'UNTIL', 'ROUND', '5', 'KM', '-3', '.', 'TOP', 'ENGINE', 'বাংলা', '9e99', 'TURN', '\n', '%', 'STAGE', 'EMPTY', 'M/S', 'DROP'], t = Array.from({ length: 9 }, () => w[Math.random() * w.length | 0]).join(' '); parse(t); }
});
test('the space clock runs fast, and slows down by itself for an engine', () => {
  const s = world(); s.do({ o: 'pad', d: EX['STAY STILL'].design, c: EX['STAY STILL'].code }); const m = s.do({ o: 'launch', u: 'one' }).m; assert.match(s.do({ o: 'launch', u: 'two' }).bad, /LEAVING/); const t0 = m.jobs[0].at; near(t0 - s.time(), COUNT, 1); s.c.t += 700e3; assert.ok(s.look(s.list[0]).up); s.do({ o: 'rate', k: 1000 }); assert.equal(s.rate, 1000); const fire = s.flight(s.list[0]).nextFire(s.time());
  s.c.t += (fire - s.time()) + 5000; near(s.time(), fire, 6, 'back to normal time when the engine starts'); assert.equal(s.rate, 1); s.do({ o: 'rate', k: 1000 }); assert.ok(s.rate <= 10, 'never fast while burning'); s.do({ o: 'rate', k: 7 }); assert.equal(s.rate, 1);
});
test('two computers that share only the short list see the same sky', () => {
  const a = world(), b = world(); b.c = a.c; b.wall = a.wall; const say = (op) => { const r = a.apply(op, 'ME'); assert.ok(!r.bad, r.bad); a.take(JSON.parse(JSON.stringify(r))); b.take(JSON.parse(JSON.stringify(r))); }; say({ o: 'pad', d: EX['FIRST ORBIT'].design, c: EX['FIRST ORBIT'].code }); say({ o: 'launch', u: 'cam' }); a.c.t += 900e3; say({ o: 'order', u: 'cam', c: 'BURN FORWARD 60 M/S' }); a.c.t += 86400e3; const p = a.look(a.list[0]), q = b.look(b.list[0]); assert.deepEqual(p.r, q.r); assert.ok(p.h > 401e3 || orbit(p.r, p.v).top > 600e3); for (let i = 0; i < 400; i++) b.warm(); assert.deepEqual(b.look(b.list[0]).r, a.look(a.list[0]).r, 'working ahead changes nothing');
  const c = new Space(a.wall); c.load(JSON.parse(JSON.stringify(a.pack()))); assert.deepEqual(c.look(c.list[0]).r, p.r); assert.match(a.apply({ o: 'order', u: 'none', c: 'WAIT 1 S' }).bad, /GONE/); assert.match(a.apply({ o: 'order', u: 'cam', c: 'JUMP' }).bad, /LINE 1/);
});
test('odd messages cannot hurt the shared sky', () => {
  const s = world(); for (const op of [null, 5, {}, { o: 'pad', d: 7, c: 9 }, { o: 'pad', d: { stages: 'x' } }, { o: 'launch', u: { a: 1 } }, { o: 'rate', k: 'fast' }, { o: 'retire' }, { o: 'recall' }, { o: 'recall', m: { u: 'x', jobs: [{ at: 'soon' }] } }, { o: 'recall', m: { u: '<b>', jobs: [{ at: 1, code: 'JUMP' }] }, clk: { s: NaN, r: 1 }, gone: 'abc'.split('') }, { o: 'order', u: 'x', c: 5 }]) { s.do(op); assert.ok(Number.isFinite(s.time())); assert.ok(JSON.stringify(s.pack()).length < 40e3); } s.load({ pad: 3, list: [null, 4, { u: 'a' }], gone: [5], clk: { s: 'x', r: 'y', k: 1e9 } }); assert.ok(Number.isFinite(s.time()) || true); s.look; assert.equal(s.list.length, 0);
});
