import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/sim/world.js';
import { Game } from '../src/sim/game.js';
import { gap, spot, local } from '../src/sim/places.js';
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
test('helicopter lands softly on a roof, you can step out there, and it takes off again', () => {
  const pads = world.places.things.filter((t) => t.pad); assert.ok(pads.length >= 30, `${pads.length} pads`);
  for (const t of [pads[0], pads[14], world.places.things.find((q) => q.type === 'shop' && q.h > 6)]) { const g = fresh(), f = heli(g).flight; f.landed = false; f.pos.set(t.x, t.y + t.h + 30, t.z); f.prevPos.copy(f.pos); f.vel.set(0, 0, 0); stick(g, { lift: -1 }); run(g, 14); assert.ok(f.landed && g.player.alive && Math.abs(f.pos.y - t.y - t.h) < 3.5, `${t.type}: landed ${f.landed}, ${(f.pos.y - t.y - t.h).toFixed(1)} m over the roof`); stick(g, {}); g.leave(); run(g, 1); assert.ok(g.person.pos.y > t.y + t.h - 0.5, 'standing on the roof'); g.enter(g.vehicles.find((q) => q.flight === f)); stick(g, { lift: 1 }); run(g, 4); assert.ok(!f.landed && f.pos.y > t.y + t.h + 8, 'up again'); }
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
  let hits = 0; const out = []; for (const F0 of P.forts) { const g = fresh(), F = g.war.forts[F0.id], t = g.war.targets.filter((q) => !q.mover && q.fort !== F0.id).sort((a, b) => flat(a, F0) - flat(b, F0))[1], w = wind(), el = 55, S = Math.sin(2 * el * Math.PI / 180); let aim = { x: t.x, z: t.z }, m = measure(F0, aim.x, aim.z), v = Math.sqrt(m.dist * G / S), T = 2 * v * Math.sin(el * Math.PI / 180) / G; m = measure(F0, t.x - w.x * T, t.z - w.z * T); v = Math.sqrt((m.dist + (t.y - F0.y) * 0.7) * G / S);
    F.parts = 4; g.war.launch(F, { az: +m.dir.toFixed(1), el, v: Math.round(v) }, aim); let secs = 0; while (g.war.flying.length && secs < 120) { g.update(1 / 60); secs += 1 / 60; } const r = F.shots[0]; out.push(`${t.name} ${m.dist | 0} m: ${r.far} m ${r.far < 0 ? 'short' : 'long'}, ${Math.abs(r.right)} m to the side, ${secs | 0} s, ${r.hit ? 'HIT' : 'miss'}`); if (r.hit === t.name) hits++; } console.log(out.join(' | ')); assert.ok(hits >= 3, `${hits} of 4 hit`);
});
test('a near miss only damages, and says so', () => { const g = fresh(), F = g.war.forts[0], t = g.war.targets.find((q) => q.kind === 'raft'), m = measure(F.f, t.x, t.z), w = wind(), el = 45; let best = null; for (let v = 60; v < 400 && !best; v += 0.05) { const T = 2 * v * Math.SQRT1_2 / G, k = measure(F.f, t.x - w.x * T, t.z - w.z * T); if (Math.abs(v * v / G - (k.dist + 72 - F.f.y - 2)) < 4) best = { az: k.dir, el, v }; } F.parts = 4; g.war.launch(F, best, { x: t.x, z: t.z }); while (g.war.flying.length) g.update(1 / 60); const r = F.shots[0]; assert.ok(t.alive && t.hp === 50 && r.half, JSON.stringify(r)); });
test('a destroyed radar stops launches from that base', () => { const g = fresh(), F = g.war.forts[1]; F.parts = 4; g.war.strike(g.war.radar(F.f), 100); assert.match(g.war.blocked(F), /radar/i); assert.equal(g.war.launch(F, { az: 0, el: 45, v: 200 }, null), false); });

import { along, loopLength, planTraffic } from '../src/sim/traffic.js';
import { AIR } from '../src/sim/forts.js';
test('drones: ships stay in deep water, planes clear the hills, speeds are what the radar says', () => {
  const R = planTraffic(world); assert.equal(R.length, 12); for (const r of R) { let last = null; for (let s = 0; s < loopLength(r); s += r.speed) { const p = along(r, s); if (r.kind === 'ship') assert.ok(world.height(p.x, p.z) < -2, `${r.name} aground`); else assert.ok(r.y - world.surface(p.x, p.z) > 40, `${r.name} too low`); if (last) assert.ok(Math.abs(flat(p, last) - r.speed) < r.speed * 0.03); last = p; } }
  const g = fresh(), t = g.war.targets.find((q) => q.kind === 'plane'), a = { x: t.x, z: t.z }; run(g, 2); assert.ok(Math.abs(flat(a, t) - 92) < 3);
});
// Plays the desk the way a person would: pick a meeting point on its way, do the sums from the table, wait, press launch
let SMART = true, START = 0; // SMART: do the sums again when the desk says the wind has changed
function meet(kind, n, el, S, T, C) {
  const g = fresh(); if (START) g.war.t0 = START; const t = g.war.targets.filter((q) => q.kind === kind)[n], F = g.war.forts.slice().sort((a, b) => flat(a.f, t.route) - flat(b.f, t.route))[0], f = F.f, D = (q) => measure(f, q.x, q.z); run(g, 0.1);
  let best = null; const c = g.war.contacts().find((q) => q.key === `t${t.id}`); for (let d = 60; d < 400; d += 5) { const p = along(t.route, t.s + d * t.speed), l = along(t.route, t.s + d * t.speed + 1).lean; if (!l && Math.abs(along(t.route, t.s + (d - 30) * t.speed).lean) < 1e-9) { best = p; break; } } const aim = { x: best.x, z: best.z }; assert.ok(g.war.ahead(c, aim.x, aim.z).off < 6);
  let m, v, time, seen; const sums = () => { const w = wind(g.war.ms), up = t.y - f.y; m = D(aim); let dist = m.dist + up * C; v = Math.sqrt(dist * G / S); time = v * T; const e = m.east - w.x * time, o = m.north + w.z * time; m = { dist: Math.hypot(e, o), dir: (Math.atan2(e, o) * 180 / Math.PI + 360) % 360 }; dist = m.dist + up * C; v = Math.round(Math.sqrt(dist * G / S)); time = v * T - (t.air ? 1 : 0); seen = w; }; sums();
  let guard = 0; while (g.war.ahead(g.war.contacts().find((q) => q.key === c.key), aim.x, aim.z).s > time && guard++ < 60 * 500) { g.update(1 / 60); const n = wind(g.war.ms); if (SMART && (n.speed !== seen.speed || n.way !== seen.way)) sums(); } F.parts = 4; assert.ok(g.war.launch(F, { az: +m.dir.toFixed(1), el, v }, aim, c.key)); while (g.war.flying.length) g.update(1 / 60); return { r: F.shots[0], t, m };
}
test('hit a moving ship: choose where to meet it, launch when it is one flight time away', () => {
  let hits = 0; const out = []; for (let n = 0; n < 4; n++) { const { r, t, m } = meet('ship', n, 55, 0.94, 0.16, 0.7); out.push(`${t.name} ${m.dist | 0} m: ${r.near} m${r.hit ? ' HIT' : ''}`); if (r.hit === t.name) hits++; } console.log(out.join(' | ')); assert.ok(hits >= 3, `${hits} of 4`);
});
test('hit things that fly: add height x C, take one second off', () => {
  let hits = 0; const out = []; for (const [k, n] of [['plane', 0], ['plane', 1], ['plane', 2], ['plane', 3], ['plane', 4], ['copter', 0], ['copter', 1], ['copter', 2]]) { const { r, t, m } = meet(k, n, 55, 0.94, 0.16, 0.7); out.push(`${t.name} ${m.dist | 0} m: ${r.near} m${r.hit ? ' HIT' : ''}`); if (r.hit === t.name) hits++; } console.log(out.join(' | ')); assert.ok(hits >= 7, `${hits} of 8`);
});
test('bomber: takes off, bombs a raft with the sight, leaves people alone, lands again', () => {
  const g = fresh(), v = g.vehicles.find((q) => q.kind === 'bomber'); g.person.place(v.pos.x, v.pos.y, v.pos.z); g.enter(v); const f = v.flight, I = g.player.input; assert.equal(g.player.missiles, 16);
  // taxi to the runway, line up, go
  const b = world.places.bases[0], st = spot(b, -430, -90); f.pos.x += gap(st.x - f.pos.x); f.pos.z += gap(st.z - f.pos.z); f.heading = b.heading + Math.PI / 2; for (const h of [f.heading, f.heading + Math.PI]) { const q = { x: f.pos.x + Math.sin(h) * 100, z: f.pos.z - Math.cos(h) * 100 }, e = spot(b, 430, -90); if (flat(q, e) < flat(f.pos, e)) f.heading = h; }
  let off = 0; run(g, 14, (t) => { Object.assign(I, { x: 0, y: f.landed ? 1 : 0.3, throttle: 0.8 }); if (f.landed) off = t; }); assert.ok(g.player.alive && !f.landed, 'took off'); f.gearDown = false; console.log(`bomber off the ground after ${off.toFixed(1)} s`);
  const T = g.war.targets.find((t) => t.kind === 'raft'); f.pos.set(T.x, 420, T.z + 4200); f.prevPos.copy(f.pos); f.quat.set(0, 0, 0, 1); f.vel.set(0, 0, -140); f.speed = 140; f.sync(); let dropped = false; run(g, 45, () => { Object.assign(I, { x: 0, y: 0, throttle: 0.65, missile: false }); const s = g.war.sight(f); if (!dropped && Math.abs(gap(s.z - T.z)) < 4) { I.missile = true; dropped = true; } }); assert.ok(dropped); assert.equal(T.alive, false, `raft hp ${T.hp}`); assert.ok(g.player.alive);
  // Come home: down a steady slope to the start of the runway, wheels out
  for (const e of world.places.bases) { const s0 = spot(e, -2600, -90); I.missile = false; f.landed = false; f.crash = null; f.pos.set(s0.x, e.y + 260, s0.z); f.prevPos.copy(f.pos); f.quat.setFromAxisAngle({ x: 0, y: 1, z: 0 }, -e.heading); f.speed = 90; f.sync(); f.forward(f.vel).multiplyScalar(90); f.gearDown = true; I.throttle = 0; I.brake = false; g.ride.fuel = 1;
    run(g, 75, () => { if (f.landed) { I.x = 0; I.y = -1; return; } const { u, v: q } = local(e, f.pos.x, f.pos.z), slope = Math.atan2(e.y + 6 - f.pos.y, Math.max(150, -380 - u)), aim = e.heading - Math.max(-0.4, Math.min(0.4, (q + 90) / 260)); I.x = Math.max(-1, Math.min(1, Math.atan2(Math.sin(aim - f.heading), Math.cos(aim - f.heading)) * 2.5)); I.y = f.pos.y - e.y < 30 && u > -560 ? 0 : Math.max(-1, Math.min(1, (slope - f.pitch) * 3)); });
    const at_ = local(e, f.pos.x, f.pos.z); assert.ok(g.player.alive && f.landed && f.speed < 1, `${e.name}: alive ${g.player.alive} landed ${f.landed} at ${at_.u | 0}, speed ${f.speed.toFixed(0)}`); }
  assert.ok(g.leave()); run(g, 1); assert.ok(g.nearRide() === v, 'can get back in');
});
test('easy bomber flying clears the mountains', () => {
  let safe = 0; for (let n = 0; n < 20; n++) { const g = fresh(), v = g.vehicles.find((q) => q.kind === 'bomber'); g.person.place(v.pos.x, v.pos.y, v.pos.z); g.enter(v); const f = v.flight; f.landed = false; f.gearDown = false; f.pos.set(n * 811, world.surface(n * 811, n * 1733) + 120, n * 1733); f.prevPos.copy(f.pos); f.quat.setFromAxisAngle({ x: 0, y: 1, z: 0 }, n); f.speed = 140; f.sync(); f.forward(f.vel).multiplyScalar(140); run(g, 40, (t) => Object.assign(g.player.input, { x: Math.sin(t * 0.4 + n) * 0.6, y: -0.3, throttle: 0.7 })); if (g.player.alive) safe++; } assert.ok(safe >= 19, `${safe} of 20`);
});
test('near an airport a friend cannot be bombed, out at sea a moving ship can', () => { const g = fresh(), b = world.places.bases[0]; assert.ok(g.harbour({ x: b.x + 300, z: b.z }, true)); const r = planTraffic(world)[0]; assert.ok(!g.harbour(along(r, 0), false)); });
const bomberAt = (x, y, z) => { const g = fresh(), v = g.vehicles.find((q) => q.kind === 'bomber'); g.person.place(v.pos.x, v.pos.y, v.pos.z); g.enter(v); const f = v.flight; f.landed = false; f.gearDown = false; f.pos.set(x, y, z); f.prevPos.copy(f.pos); f.quat.set(0, 0, 0, 1); f.vel.set(0, 0, -140); f.speed = 140; f.sync(); return { g, f, I: g.player.input }; };
test('bombs go to the spot you choose, not to whatever is near', () => {
  const out = []; for (const [dx, h] of [[0, 300], [180, 300], [-320, 450], [150, 700]]) { const R = world.places.targets.find((t) => t.kind === 'raft'), { g, f, I } = bomberAt(R.x + 200, h, R.z + 3600), p = { x: R.x + 200 + dx, z: R.z + 150 }; g.war.pick = p; let hit = null; run(g, 45, () => { Object.assign(I, { x: 0, y: 0, throttle: 0.65, missile: !hit && g.war.bombs.length === 0 }); for (const e of g.events) if (e.type === 'impact' && !hit) hit = e.pos.clone(); g.events.length = 0; }); assert.ok(hit, 'it dropped'); out.push(flat(hit, p)); } console.log('metres from the chosen spot:', out.map((d) => d.toFixed(1)).join(', ')); assert.ok(Math.max(...out) < 9);
});
test('holding the button far away waits, and a chosen ship is hit while it sails', () => {
  const R = planTraffic(world)[0]; let hits = 0; for (let n = 0; n < 4; n++) { const { g, f, I } = bomberAt(0, 380, 0), t = g.war.targets.filter((q) => q.kind === 'ship')[n]; let top = 0; for (let z = -1500; z <= 4000; z += 40) top = Math.max(top, world.surface(t.x + 60, t.z + z)); f.pos.set(t.x + 60, Math.max(380, top + 150), t.z + 4000); f.prevPos.copy(f.pos); g.war.pick = { x: t.x, z: t.z, name: t.name, t }; run(g, 5, () => Object.assign(I, { x: 0, y: 0, throttle: 0.6, missile: true })); assert.equal(g.war.bombs.length, 0, 'too far, so it waits'); assert.equal(g.player.missiles, 16); run(g, 40, () => { g.war.keep(g.war.pick); I.missile = t.alive; I.x = 0; }); if (!t.alive) hits++; } assert.equal(hits, 4);
});
test('any time of day: ships can be hit in every kind of wind, if you use the wind of the moment', () => {
  let hits = 0, all = 0; for (let k = 0; k < 6; k++) { START = 1798185600000 + k * 7177e3; for (let n = 0; n < 4; n++) { const { r, t } = meet('ship', n, 55, 0.94, 0.16, 0.7); all++; if (r.hit === t.name) hits++; } } START = 0; console.log(`${hits} of ${all} ships hit in 6 different winds`); assert.ok(hits >= all - 2, `${hits} of ${all}`);
});
