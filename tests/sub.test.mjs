import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/sim/world.js';
import { Game } from '../src/sim/game.js';
import { gap } from '../src/sim/places.js';
import { Sub, SPEC, KNOT, FISH, lead, pressure } from '../src/sim/sub.js';
import { ROOMS, STATIONS, LADDERS, BLOCKS, HATCH, TOWER, doorway } from '../src/sim/boat.js';
import { LESSONS } from '../src/sim/lessons.js';
import { solution } from '../src/ui/deskpics.js';

let clock = 1.8e12; Date.now = () => clock; // ships follow the real clock: here it stands still between games, so every run is the same
const world = new World(7), sea = { world: { height: () => -400 }, moving: [], push: () => 0 };
const sail = (s, sec, f) => { for (let i = 0; i < sec * 60; i++) { s.step(1 / 60, null, sea); if (f?.()) return i / 60; } return sec; };
const play = (g, sec, f) => { for (let i = 0; i < sec * 60; i++) { clock += 1000 / 60; g.update(1 / 60); if (f?.()) return true; } return false; };
const boat = () => new Sub(0, -3.2, 0, 0, 'TEST');
// Puts the boat in deep water, within reach of a cargo ship, with nothing in between
function hunt(D = 1500, n = 0) {
  const g = new Game(world); g.explore(); const B = g.vehicles.find((v) => v.kind === 'sub'), t = g.war.targets.filter((q) => q.kind === 'ship')[n]; let best = null;
  for (let a = 0; a < 48; a++) { const x = t.x + Math.sin(a * 0.13) * D, z = t.z - Math.cos(a * 0.13) * D, d = world.height(x, z); let ok = d < -45; for (let k = 0.1; k < 1 && ok; k += 0.1) if (world.height(x + (t.x - x) * k, z + (t.z - z) * k) > -14) ok = false; if (ok && (!best || d < best[0])) best = [d, x, z]; }
  if (!best) return hunt(D - 300, n);
  g.toQuay(0); g.inside(B, -1.6, -18.4, 0); put(B, best[1], best[2], 18); B.heading = B.S.head = Math.atan2(gap(t.x - best[1]), -gap(t.z - best[2])) - 0.5; B.S.spd = 0.25; g.enter(B); return { g, B, t };
}
function put(B, x, z, keel) { B.pos.set(x, 5 - keel, z); B.prevPos.copy(B.pos); B.S.nf = B.S.na = keel > 9 ? 0 : SPEC.tank * 1.35; B.S.dep = keel; B.S.wt = SPEC.trim / 2; B.u = B.w = B.q = B.pitch = 0; }

test('it floats like Archimedes says, dives, holds its depth and comes back up', () => {
  const s = boat(); sail(s, 40); let F = s.forces(); assert.ok(Math.abs(F.lift / F.weight - 1) < 0.02, 'weight = water pushed away'); assert.ok(F.wet > 0.8 && F.wet < 0.97, `hull under water ${F.wet}`); assert.ok(Math.abs(s.keel - 8.2) < 0.8);
  s.order({ a: 'spd', v: 0.5 }); sail(s, 50); s.order({ a: 'dep', v: 60 }); let deep = 0; sail(s, 200, () => { deep = Math.max(deep, s.keel); }); assert.ok(Math.abs(s.keel - 60) < 1.5, `at ${s.keel}`); assert.ok(deep < 66, `went to ${deep}`); assert.ok(s.water(0) + s.water(1) > 719);
  s.order({ a: 'spd', v: 0 }); sail(s, 240); assert.ok(Math.abs(s.u) < 0.5 && Math.abs(s.keel - 60) < 2.5, `hovers at ${s.keel}`);
  s.order({ a: 'spd', v: 0.4 }); s.order({ a: 'dep', v: 8 }); sail(s, 200); assert.ok(s.keel < 9.6, `up at ${s.keel}`); assert.equal(s.hp, 100);
});
test('without the crew nothing happens by itself: a heavy boat sinks, a light one rises', () => {
  for (const [wt, way] of [[90, 1], [30, -1]]) { const s = boat(); put(s, 0, 0, 80); s.order({ a: 'crew', v: false }); s.S.wt = wt; sail(s, 40); assert.ok((s.keel - 80) * way > 3, `trim ${wt}: ${s.keel}`); }
});
test('twice the speed costs eight times the power', () => { const use = [5, 10].map((k) => SPEC.drag * (k * KNOT) ** 3); assert.ok(Math.abs(use[1] / use[0] - 8) < 1e-9); const s = boat(); put(s, 0, 0, 50); s.order({ a: 'spd', v: 1 }); sail(s, 200); assert.ok(Math.abs(s.u / KNOT - 20) < 1.5, `${s.u / KNOT} knots`); const b = s.S.bat; sail(s, 60); assert.ok(b - s.S.bat > 0.08, 'flank speed empties the battery'); });
test('emergency blow: up like a cork, and it uses up the air', () => { const s = boat(); put(s, 0, 0, 120); s.order({ a: 'spd', v: 0.5 }); sail(s, 20); const air = s.S.air; s.order({ a: 'emer', v: true }); const t = sail(s, 200, () => s.keel < 9.5); assert.ok(t < 120, `took ${t} s`); assert.ok(s.S.air < air * 0.6); });
test('battery, snorkel and air to breathe', () => {
  const s = boat(); put(s, 0, 0, 18); s.S.bat = 0.3; s.S.spd = 0.2; s.S.o2 = 18; sail(s, 30); assert.ok(!s.running && s.S.bat < 0.3); s.order({ a: 'snort', v: true }); sail(s, 120); assert.ok(s.running && s.S.bat > 0.34, `battery ${s.S.bat}`); assert.ok(s.S.o2 > 20);
  s.order({ a: 'dep', v: 60 }); sail(s, 120); assert.ok(!s.running && s.S.snort === 0, 'too deep for the snorkel');
});
test('too deep: the hull groans, then breaks', () => { const s = boat(); put(s, 0, 0, 240); sail(s, 5); assert.equal(s.hp, 100); put(s, 0, 0, 312); s.order({ a: 'crew', v: false }); sail(s, 60); assert.ok(s.hp < 100); });
test('the crew does not run the boat into the sea bed', () => {
  const g = new Game(world); g.explore(); const B = g.vehicles.find((v) => v.kind === 'sub'); g.toQuay(0); g.inside(B, 0, -18, 0); B.order({ a: 'spd', v: 0.5 }); play(g, 100); B.order({ a: 'dep', v: 250 }); play(g, 420); assert.ok(B.hp > 99, `hull ${B.hp}`); assert.ok(world.height(B.pos.x, B.pos.z) < 5 - B.keel);
});
test('every room, station and ladder can be reached on foot', () => {
  for (const d of [0, 1]) {
    const q = 0.1, seen = new Set(), S = [[0, d ? -80 : -83]], free = (x, z) => !BLOCKS.some(([D, a, b, c, e]) => D === d && x > a - 0.28 && x < c + 0.28 && z > b - 0.28 && z < e + 0.28) && Math.abs(x) < 3.2; seen.add(S[0].join());
    while (S.length) { const [i, j] = S.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [i + a, j + b]; if (seen.has(n.join()) || !free(n[0] * q, n[1] * q)) continue; seen.add(n.join()); S.push(n); } }
    const near = (p, r) => [...seen].some((k) => { const [i, j] = k.split(','); return Math.hypot(i * q - p.x, j * q - p.z) < r; });
    for (const r of ROOMS.filter((n) => n.d === d)) assert.ok(near(doorway(r), 0.15), `room ${r.id}`); for (const s of STATIONS.filter((n) => n.d === d)) assert.ok(near(s, s.r * 0.7), `station ${s.id}`); for (const l of LADDERS) assert.ok(near(l, 0.75), 'ladder'); if (!d) for (const l of [HATCH, TOWER]) assert.ok(near(l, 0.7), 'hatch');
  }
});
test('go aboard, take the helm, sail, dive, and walk through the boat while it is under water', () => {
  const g = new Game(world); g.explore(); g.toQuay(0); const B = g.vehicles.find((v) => v.kind === 'sub'); g.person.place(B.pos.x + Math.cos(B.heading) * 8.5, 2.4, B.pos.z + Math.sin(B.heading) * 8.5); play(g, 0.5); const a = g.boatAction(); assert.match(a.say, /GO ABOARD/); a.go(); assert.equal(g.cabin, B); play(g, 1);
  g.in.x = STATIONS[0].x; g.in.z = STATIONS[0].z + 0.3; play(g, 0.2); assert.equal(g.boatAction().go(), 'helm'); g.enter(B); g.input.y = 1; play(g, 2); g.input.y = 0; assert.ok(B.S.spd > 0.3); play(g, 120); g.input.lift = -1; play(g, 4); g.input.lift = 0; play(g, 90); assert.ok(B.submerged, `keel ${B.keel}`);
  g.leave(); assert.ok(g.cabin && !g.ride); const z = g.in.z; g.input.y = 1; g.input.yaw = B.heading + Math.PI; play(g, 2.5); assert.ok(g.in.z - z > 3, 'walked towards the stern'); assert.ok(g.person.pos.distanceTo(B.pos) < 40 && g.person.state !== 'swim', 'dry and on board'); assert.equal(B.hp, 100);
});
test('the course to aim at: torpedo and ship meet', () => { for (let i = 0; i < 200; i++) { const a = i * 0.7, dx = Math.sin(a) * 2500, dz = Math.cos(a) * 2500, vx = Math.cos(i) * 9, vz = Math.sin(i) * 9, s = lead(dx, dz, vx, vz); assert.ok(Math.hypot(Math.sin(s.head) * FISH.speed * s.t - (dx + vx * s.t), -Math.cos(s.head) * FISH.speed * s.t - (dz + vz * s.t)) < 1e-6); } assert.equal(pressure(100), 11); });
test('periscope, torpedo, hit (a ship that turns may get away)', () => {
  clock = 1.8e12; let hits = 0; for (let n = 0; n < 4; n++) { const { g, B, t } = hunt(1500, n); play(g, 5); B.order({ a: 'scope', v: true }); play(g, 8); g.sonar.mark('t' + t.id); play(g, 1); assert.equal(g.sonar.target?.name, t.name); assert.ok(Math.abs(g.sonar.target.range - Math.hypot(gap(t.x - B.pos.x), gap(t.z - B.pos.z))) < 60); B.order({ a: 'flood', i: 0 }); let s; play(g, 5); assert.ok(play(g, 240, () => { s = solution(g, B); return s && !s.no && !s.land && !s.far; }), 'a clear shot'); B.order({ a: 'fire', i: 0, h: s.head, d: s.dep, arm: s.arm, key: g.sonar.target.key }); assert.ok(play(g, 300, () => !t.alive || !g.fish.length)); if (!t.alive) hits++; g.events.length = 0; }
  console.log(`${hits} of 4 torpedoes hit`); assert.ok(hits >= 3);
});
test('hidden and silent: a contact far away has no distance until you turn', () => {
  const { g, B } = hunt(3500); B.S.dep = 40; play(g, 30); const c = g.sonar.list().find((k) => k.kind === 'ship'); assert.ok(c, 'hears a ship'); g.sonar.pick = c.key; const before = c.bad; B.order({ a: 'head', v: B.heading + 1.4 }); play(g, 150); const d = g.sonar.list().find((k) => k.key === c.key); assert.ok(d && d.bad < before, `${before} -> ${d?.bad}`);
});
test('all twelve lessons can be done, step by step', () => {
  const { g, B, t } = hunt(1500), L = { rooms: [], looked: false, fired: false, hit: false }, deep = { x: B.pos.x, z: B.pos.z }; const O = (o) => B.order(o); let step = 0;
  const walk = (id) => { const r = ROOMS.find((q) => q.id === id); L.rooms.push(r.id); }, fix = () => { if (Math.hypot(gap(B.pos.x - deep.x), gap(B.pos.z - deep.z)) > 1200 || B.under < 15) { const S = B.S, d = S.dep; put(B, deep.x, deep.z, B.keel); S.dep = d; } };
  const acts = [
    [() => walk('control'), () => walk('torpedo'), () => walk('engine')], [() => { put(B, deep.x, deep.z, 8); O({ a: 'spd', v: 0.25 }); }, () => {}], [() => O({ a: 'dep', v: 40 }), () => {}, () => {}],
    [() => O({ a: 'spd', v: 0.75 }), () => {}, () => O({ a: 'dep', v: 70 })], [() => O({ a: 'spd', v: 0 }), () => {}, () => {}], [() => O({ a: 'spd', v: 0.5 }), () => O({ a: 'crew', v: false }), () => O({ a: 'planes', b: 0.4, s: 0.25 }), () => O({ a: 'crew', v: true })],
    [() => { O({ a: 'spd', v: 0.25 }); O({ a: 'dep', v: 18 }); }, () => O({ a: 'scope', v: true }), () => { L.looked = true; }], [() => { O({ a: 'spd', v: 0.2 }); O({ a: 'dep', v: 30 }); }, () => {}, () => { g.sonar.pick = g.sonar.list().find((c) => c.kind === 'ship').key; }],
    [() => {}, () => g.boatOrder({ a: 'ping' })], [() => {}, () => O({ a: 'flood', i: 0 }), () => { L.fired = true; }, () => { L.hit = true; }], [() => { O({ a: 'spd', v: 0.4 }); O({ a: 'dep', v: 100 }); }, () => O({ a: 'emer', v: true }), () => {}], [() => { B.S.bat = 0.85; O({ a: 'spd', v: 0.2 }); O({ a: 'dep', v: 18 }); }, () => O({ a: 'snort', v: true }), () => {}],
  ];
  assert.equal(acts.length, LESSONS.length); LESSONS.forEach((T, i) => { assert.equal(acts[i].length, T.steps.length, T.t); T.steps.forEach(([say, ok], k) => { acts[i][k](); const m = {}; assert.ok(play(g, 600, () => { if (step++ % 30) return false; if (i !== 3 || k !== 2) fix(); return ok(B, g, L, m); }), `lesson ${i + 1} "${T.t}": ${say}. keel ${B.keel.toFixed(1)}, ${(B.u / KNOT).toFixed(1)} knots`); const sum = T.sum(B, g); if (sum) for (const [a, b] of sum) assert.ok(!/NaN|undefined|Infinity/.test(a + b), `${T.t}: ${a} ${b}`); }); });
});
