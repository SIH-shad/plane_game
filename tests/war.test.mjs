import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/sim/world.js';
import { Game } from '../src/sim/game.js';
import { gap, spot } from '../src/sim/places.js';
import { ROOM, DOOR, SILO, at, measure, wind, G, PARTS } from '../src/sim/forts.js';

const world = new World(7), P = world.places, fresh = () => { const g = new Game(world); g.explore(); return g; };
const run = (g, sec, fn) => { for (let i = 0; i < sec * 60; i++) { fn?.(i / 60); g.update(1 / 60); } };
const flat = (a, b) => Math.hypot(gap(a.x - b.x), gap(a.z - b.z));
const go = (g, f, [x, z], sec = 14) => { const q = at(f, x, z), p = g.person; run(g, sec, () => { const dx = gap(q.x - p.pos.x), dz = gap(q.z - p.pos.z); g.input.yaw = Math.atan2(dx, -dz); g.input.y = Math.hypot(dx, dz) > 0.5 ? 1 : 0; g.input.x = 0; }); g.input.y = 0; };
const heli = (g, n = 0) => { const v = g.vehicles.filter((q) => q.kind === 'heli')[n]; g.person.place(v.pos.x, v.pos.y, v.pos.z); g.enter(v); return v; };
const stick = (g, o) => Object.assign(g.player.input, { x: 0, y: 0, yaw: 0, lift: 0, aim: 0, boost: false, gun: false, missile: false }, o);

test('four missile bases with a road, two helicopters and room for them, and twelve targets', () => {
  assert.equal(P.forts.length, 4); assert.equal(P.targets.length, 12); for (const f of P.forts) { for (const x of [-16, 16]) { const q = at(f, x, 14); assert.ok(Math.abs(world.ground(q.x, q.z) - f.y) < 0.6); assert.ok(world.forestAt(q.x, q.z) < 0.3); } console.log(f.name, 'road', world.roadGap(at(f, 0, 44).x, at(f, 0, 44).z).toFixed(1), 'nearest target', Math.min(...P.targets.filter((t) => t.fort !== f.id).map((t) => flat(t, f))) | 0, 'm'); }
});
test('helicopter: takes off, hovers when you let go, flies, turns, and lands again', () => {
  const g = fresh(), v = heli(g), f = v.flight, y0 = f.pos.y; stick(g, { lift: 1 }); run(g, 5); assert.ok(!f.landed && f.pos.y > y0 + 25, `height ${f.pos.y - y0}`); stick(g, {}); run(g, 4); const a = f.pos.clone(); run(g, 4); assert.ok(f.pos.distanceTo(a) < 0.5, `drifted ${f.pos.distanceTo(a)}`);
  stick(g, { y: 1 }); run(g, 6); assert.ok(f.speed > 50, `speed ${f.speed}`); const h = f.heading; stick(g, { y: 0.4, x: 1 }); run(g, 1.5); assert.ok(f.heading - h > 1.2); stick(g, { y: -1 }); run(g, 2); stick(g, {}); run(g, 5); f.pos.x = a.x; f.pos.z = a.z; stick(g, { lift: -1 }); run(g, 12); assert.ok(g.player.alive && f.landed, `landed ${f.landed} alive ${g.player.alive}`); assert.ok(g.leave());
});
test('easy helicopter flying clears mountains and never drowns', () => {
  let safe = 0; for (let n = 0; n < 24; n++) { const g = fresh(), f = heli(g).flight; f.landed = false; f.pos.set(n * 677, 60 + world.surface(n * 677, n * 1931), n * 1931); f.prevPos.copy(f.pos); f.heading = n; stick(g, { y: 1, boost: true, lift: -0.6 }); g.ride.fuel = 1; run(g, 40, (t) => { stick(g, { y: 1, boost: true, lift: -0.6, x: Math.sin(t * 0.7 + n) * 0.5 }); }); if (g.player.alive) safe++; } assert.ok(safe >= 23, `${safe} of 24`);
});
test('rockets and the gun destroy a raft, and it comes back later', () => {
  const g = fresh(), f = heli(g).flight, t = g.war.targets.find((q) => q.kind === 'raft'); f.landed = false; f.pos.set(t.x, 60, t.z + 330); f.prevPos.copy(f.pos); f.heading = 0; const aim = () => { const a = Math.atan2(2 - f.pos.y + 6, Math.hypot(gap(t.x - f.pos.x), gap(t.z - f.pos.z))); return (a + 0.03 + 0.02) / 0.62; }; run(g, 22, () => stick(g, { aim: aim(), missile: true, gun: true })); assert.equal(t.alive, false); assert.equal(g.war.score, 1); stick(g, {}); run(g, 185); assert.ok(t.alive);
});
test('carry the parts, build the missile in the right order, and only then launch', () => {
  const g = fresh(), F = g.war.forts[0], f = F.f, d = at(f, ...DOOR), use = () => g.war.action()?.go(); g.person.place(d.x, f.y, d.z); run(g, 0.2); assert.equal(g.war.action().say, 'GO UNDERGROUND'); use(); run(g, 0.5); assert.ok(Math.abs(g.person.pos.y - f.floor) < 0.1, `floor ${g.person.pos.y} vs ${f.floor}`); assert.equal(g.war.cave(g.person.pos), f);
  go(g, f, [6, 10], 8); go(g, f, ROOM.racks[3], 9); assert.equal(g.war.action().say, 'PICK UP THE NOSE CONE'); use(); go(g, f, [0.6, 1.5], 6); assert.ok(g.war.action().no, 'nose cone cannot go first'); go(g, f, ROOM.racks[3], 6); use(); assert.equal(g.person.carry, 0);
  for (let i = 0; i < 4; i++) { go(g, f, [7.5, ROOM.racks[i][1]], 5); go(g, f, ROOM.racks[i], 3); assert.equal(g.war.action().say, `PICK UP THE ${PARTS[i]}`); use(); go(g, f, [7.5, 1.5], 5); go(g, f, [-1, 1.5], 4); assert.equal(g.war.action().say, `FIT THE ${PARTS[i]}`); use(); assert.equal(F.parts, i + 1); }
  go(g, f, [0, -5], 5); go(g, f, [0, -11], 4); go(g, f, ROOM.console, 4); assert.equal(g.war.action().say, 'USE THE LAUNCH DESK'); assert.equal(use(), 'console'); assert.equal(g.war.blocked(F), ''); go(g, f, [0, -30], 3); assert.ok(g.person.pos.distanceTo({ x: g.person.pos.x, y: f.floor, z: g.person.pos.z }) < 0.2, 'walls hold');
});
test('the school formula really hits: speed = root(distance x 10 / sin(2 x angle)), then correct for wind', () => {
  let hits = 0; const out = []; for (const F0 of P.forts) { const g = fresh(), F = g.war.forts[F0.id], t = g.war.targets.filter((q) => q.fort !== F0.id).sort((a, b) => flat(a, F0) - flat(b, F0))[1], w = wind(), el = 55, S = Math.sin(2 * el * Math.PI / 180); let aim = { x: t.x, z: t.z }, m = measure(F0, aim.x, aim.z), v = Math.sqrt(m.dist * G / S), T = 2 * v * Math.sin(el * Math.PI / 180) / G; m = measure(F0, t.x - w.x * T, t.z - w.z * T); v = Math.sqrt(m.dist * G / S);
    F.parts = 4; g.war.launch(F, { az: +m.dir.toFixed(1), el, v: Math.round(v) }, aim); let secs = 0; while (g.war.flying.length && secs < 120) { g.update(1 / 60); secs += 1 / 60; } const r = F.shots[0]; out.push(`${t.name} ${m.dist | 0} m: ${r.far} m ${r.far < 0 ? 'short' : 'long'}, ${Math.abs(r.right)} m to the side, ${secs | 0} s, ${r.hit ? 'HIT' : 'miss'}`); if (r.hit === t.name) hits++; } console.log(out.join(' | ')); assert.ok(hits >= 3, `${hits} of 4 hit`);
});
test('a near miss only damages, and says so', () => { const g = fresh(), F = g.war.forts[0], t = g.war.targets.find((q) => q.kind === 'raft'), m = measure(F.f, t.x, t.z), w = wind(), el = 45; let best = null; for (let v = 60; v < 400 && !best; v += 0.05) { const T = 2 * v * Math.SQRT1_2 / G, k = measure(F.f, t.x - w.x * T, t.z - w.z * T); if (Math.abs(v * v / G - (k.dist + 72)) < 4) best = { az: k.dir, el, v }; } F.parts = 4; g.war.launch(F, best, { x: t.x, z: t.z }); while (g.war.flying.length) g.update(1 / 60); const r = F.shots[0]; assert.ok(t.alive && t.hp === 50 && r.half, JSON.stringify(r)); });
test('a destroyed radar stops launches from that base', () => { const g = fresh(), F = g.war.forts[1]; F.parts = 4; g.war.strike(g.war.radar(F.f), 100); assert.match(g.war.blocked(F), /radar/i); assert.equal(g.war.launch(F, { az: 0, el: 45, v: 200 }, null), false); });
