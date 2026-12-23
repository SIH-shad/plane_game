import test from 'node:test';
import assert from 'node:assert/strict';
import { World, SIZE } from '../src/sim/world.js';
import { Game } from '../src/sim/game.js';
import { spot, local, gap, RUNWAY } from '../src/sim/places.js';
import { KINDS } from '../src/sim/drive.js';

const world = new World(7), P = world.places, fresh = () => { const g = new Game(world); g.explore(); return g; };
const run = (g, sec, fn) => { for (let i = 0; i < sec * 60; i++) { fn?.(g, i / 60); g.update(1 / 60); } };
const turnTo = (g, x, z) => { const p = g.body.pos, a = Math.atan2(gap(x - p.x), -gap(z - p.z)); return Math.atan2(Math.sin(a - g.body.heading), Math.cos(a - g.body.heading)); };
const walkTo = (g, x, z, sec = 30) => run(g, sec, () => { const p = g.person.pos, d = Math.hypot(x - p.x, z - p.z); g.input.yaw = Math.atan2(x - p.x, -(z - p.z)); g.input.y = d > 1.5 ? 1 : 0; g.input.x = 0; g.input.run = d > 6; });

test('airports are flat and have a clear runway', () => {
  assert.ok(P.bases.length >= 4);
  for (const b of P.bases) for (let u = -RUNWAY.half; u <= RUNWAY.half; u += 20) for (const v of [-RUNWAY.wide, 0, RUNWAY.wide]) { const p = spot(b, u, RUNWAY.v + v); assert.ok(Math.abs(world.ground(p.x, p.z) - b.y) < 0.5, `${b.name} at ${u}: ${world.ground(p.x, p.z)} vs ${b.y}`); assert.ok(world.forestAt(p.x, p.z) < 0.3); }
});
test('every town has a road, houses and fuel, and most have a port', () => {
  assert.ok(P.towns.length >= 5 && P.ports.length >= 4 && P.stations.length >= P.towns.length);
  for (const t of P.towns) assert.ok(world.roadGap(t.x, t.z) < 3);
  for (const v of new Game(world).vehicles) if (v.spec.sea) assert.ok(world.height(v.pos.x, v.pos.z) < -v.spec.draft, `${v.kind} floats`);
});
test('walk to a jeep, get in, drive, get out', () => {
  const g = fresh(), j = g.vehicles.find((v) => v.kind === 'jeep'); walkTo(g, j.pos.x, j.pos.z, 12); assert.equal(g.nearRide(), j);
  g.enter(j); const from = j.pos.clone(); g.input.y = 1; g.input.x = 0; run(g, 3); assert.ok(j.pos.distanceTo(from) > 15, `moved ${j.pos.distanceTo(from)}`); g.input.y = 0; g.input.brake = true; run(g, 5); g.input.brake = false; assert.ok(g.leave()); run(g, 1); assert.equal(g.ride, null); assert.ok(Math.abs(g.person.pos.y - world.ground(g.person.pos.x, g.person.pos.z)) < 0.6);
});
test('a car can follow every road to the end, bridges included', () => {
  let km = 0; const stuck = [];
  for (const [n, r] of P.roads.entries()) { if (r.pts.length < 60) continue; const g = fresh(), c = g.vehicles.find((v) => v.kind === 'car'), a = r.pts[1], b = r.pts[4];
    g.enter(c); c.pos.set(a.x, a.y + 0.5, a.z); c.prevPos.copy(c.pos); c.heading = Math.atan2(b.x - a.x, -(b.z - a.z)); let i = 4, t = 0, wait = 0;
    while (i < r.pts.length - 3 && t < 900 && wait < 12) { const q = r.pts[i]; if (Math.hypot(q.x - c.pos.x, q.z - c.pos.z) < 16) { i++; wait = 0; continue; } const e = turnTo(g, q.x, q.z); g.input.x = Math.max(-1, Math.min(1, e * 2.2)); g.input.y = c.speed < 26 - Math.abs(e) * 24 ? 1 : -0.4; c.fuel = 1; g.update(1 / 60); t += 1 / 60; wait += 1 / 60; if (!g.player.alive) break; }
    if (i < r.pts.length - 3) stuck.push(`road ${n} at ${i}/${r.pts.length} pos ${c.pos.toArray().map((v) => v | 0)} road y ${r.pts[i].y | 0} bridge ${r.pts[i].bridge} hp ${c.hp | 0}`); km += i / 100; }
  console.log(`drove ${km.toFixed(0)} km`, stuck); assert.equal(stuck.length, 0);
});
test('jet: take off, fly, come back, land and refuel', () => {
  const g = fresh(), b = P.bases[0], v = g.vehicles.find((q) => q.kind === 'jet'), f = v.flight, me = g.player; g.enter(v);
  const s = spot(b, -420, RUNWAY.v); f.pos.set(s.x, b.y + 1.75, s.z); f.heading = b.heading; f.quat.setFromAxisAngle({ x: 0, y: 1, z: 0 }, -b.heading); me.input.y = 1; let up = 0; run(g, 14, (_, t) => { if (!f.landed && !up) up = t; if (up) { me.input.y = f.pos.y > b.y + 120 ? -f.pitch : 0.3; me.input.throttle = 0.6; } });
  assert.ok(up > 2 && up < 6, `took off after ${up} s`); assert.ok(f.pos.y > b.y + 40); assert.ok(v.fuel < 1);
  const e = spot(b, -2600, RUNWAY.v); f.pos.set(e.x, b.y + 260, e.z); f.quat.setFromAxisAngle({ x: 0, y: 1, z: 0 }, -b.heading); f.gearDown = true; v.fuel = 0.3; me.input.throttle = 0; let down = null;
  run(g, 60, () => { const { u, v: q } = local(b, f.pos.x, f.pos.z); if (f.landed) { down ??= u; me.input.x = 0; me.input.y = -1; return; } const slope = Math.atan2(b.y + 6 - f.pos.y, Math.max(150, -380 - u)), aim = b.heading - Math.max(-0.4, Math.min(0.4, (q - RUNWAY.v) / 260)); me.input.x = Math.max(-1, Math.min(1, Math.atan2(Math.sin(aim - f.heading), Math.cos(aim - f.heading)) * 2.5)); me.input.y = Math.max(-1, Math.min(1, (slope - f.pitch) * 3)); });
  assert.ok(me.alive, 'survived'); assert.ok(f.landed && f.speed < 1, `stopped, speed ${f.speed}`); const at = local(b, f.pos.x, f.pos.z); assert.ok(Math.abs(at.v - RUNWAY.v) < 22, `on the runway ${at.v}`);
  const a = spot(b, 0, 20); f.pos.x = a.x; f.pos.z = a.z; run(g, 9); assert.equal(v.fuel, 1); assert.ok(g.leave());
});
test('wheels up or on a mountain is a crash, and you wake up at an airport', () => {
  const g = fresh(), v = g.vehicles.find((q) => q.kind === 'jet'); g.enter(v); v.flight.landed = false; v.flight.gearDown = false; v.flight.easy = false; v.flight.pos.y += 30; v.flight.speed = 150; g.player.input.y = -1; run(g, 3); assert.equal(g.player.alive, false); run(g, 4); assert.ok(g.player.alive && !g.ride); assert.ok(g.placeAt(g.person.pos).kind === 'base');
});
test('mini plane takes off from water and lands on it', () => {
  const g = fresh(), v = g.vehicles.find((q) => q.kind === 'mini' && world.height(q.pos.x, q.pos.z) < -1), f = v.flight, me = g.player; g.person.place(v.pos.x, 2, v.pos.z); g.enter(v); f.heading = Math.PI + v.home.heading; const port = P.ports.find((p) => Math.hypot(gap(p.x - v.pos.x), gap(p.z - v.pos.z)) < 100), o = spot(port, 260, 0); f.pos.x = o.x; f.pos.z = o.z; f.heading = port.heading; f.quat.setFromAxisAngle({ x: 0, y: 1, z: 0 }, -port.heading);
  me.input.y = 1; run(g, 6); assert.ok(!f.landed, `airborne, speed ${f.speed}`); f.pos.x = o.x; f.pos.z = o.z; f.pos.y = 25; f.gearDown = true; f.heading = port.heading; f.quat.setFromAxisAngle({ x: 0, y: 1, z: 0 }, -port.heading); me.input.y = 0; me.input.throttle = 0; run(g, 14); assert.ok(me.alive); assert.ok(f.landed); 
});
test('swim, climb on a dock, sail a speedboat and the ship', () => {
  const p = P.ports[0], g = fresh(), at = spot(p, 60, 12); g.person.place(at.x, 0, at.z); run(g, 2); assert.equal(g.person.state, 'swim');
  const e = spot(p, 60, 0); g.input.yaw = Math.atan2(e.x - at.x, -(e.z - at.z)); g.input.y = 1; run(g, 9, () => { g.input.jump = true; const q = local(p, g.person.pos.x, g.person.pos.z); if (Math.abs(q.v) < 2.5) g.input.y = 0; }); assert.ok(g.person.pos.y > 2, `on the dock, height ${g.person.pos.y}`);
  g.input.jump = false; for (const kind of ['boat', 'ship']) { const v = g.vehicles.find((q) => q.kind === kind && Math.hypot(gap(q.pos.x - p.x), gap(q.pos.z - p.z)) < 250), s = v.pos.clone(); g.enter(v); g.input.x = 0; g.input.y = 1; run(g, kind === 'ship' ? 25 : 8); assert.ok(v.pos.distanceTo(s) > (kind === 'ship' ? 90 : 60), `${kind} moved ${v.pos.distanceTo(s)}`); g.input.y = -1; run(g, 20, () => { if (v.speed < 1) g.input.y = 0; }); assert.ok(g.leave(), `left ${kind} at ${v.speed}`); run(g, 1); if (kind === 'ship') assert.ok(g.person.pos.y > 4, `standing on deck ${g.person.pos.y}`); }
});
test('jump out of a plane and land by parachute', () => {
  const g = fresh(), v = g.vehicles.find((q) => q.kind === 'mini'); g.enter(v); v.flight.landed = false; v.flight.pos.y += 200; v.flight.speed = 60; g.leave(); assert.equal(g.person.state, 'chute'); run(g, 60); assert.notEqual(g.person.state, 'chute'); assert.ok(g.player.alive);
});
test('empty tank stops a car; a station fills it', () => {
  const g = fresh(), c = g.vehicles.find((v) => v.kind === 'car'), s = P.stations[0]; g.enter(c); c.fuel = 0; c.pos.set(s.x, s.y + 0.2, s.z); g.input.y = 1; run(g, 0.3); assert.ok(c.speed < 2); g.input.y = 0; run(g, 9); assert.equal(c.fuel, 1);
});
test('dogfight: shot down means back in the air in a new jet', () => {
  const g = new Game(world); g.dogfight(); assert.ok(g.armed && g.airborne && g.pilots.length === 4); g.player.shield = 0; g.ride.flight.easy = false; g.ride.flight.pos.y = -5; run(g, 1); assert.equal(g.player.alive, false); run(g, 4); assert.ok(g.player.alive && g.airborne); assert.equal(g.vehicles.filter((v) => v.temp).length, 1);
});
test('explore: enemies come only when switched on, and leave when you land', () => {
  const g = fresh(), v = g.vehicles.find((q) => q.kind === 'jet'); g.enter(v); v.flight.landed = false; v.flight.pos.y += 400; v.flight.speed = 200; g.player.input.throttle = 0.6; run(g, 10); assert.equal(g.pilots.length, 1); g.hunted = true; run(g, 1); assert.equal(g.pilots.length, 4); g.hunted = false; run(g, 1); assert.equal(g.pilots.length, 1);
});
test('fly right round the world and everything is still parked there', () => {
  const g = fresh(), v = g.vehicles.find((q) => q.kind === 'mini'); g.enter(v); v.flight.landed = false; v.flight.pos.y = 900; v.flight.pos.x += SIZE * 3; v.flight.prevPos.copy(v.flight.pos); run(g, 1.2); const b = P.bases[0]; assert.ok(g.vehicles.filter((q) => q !== v && Math.hypot(q.pos.x - v.pos.x, q.pos.z - v.pos.z) < 700).length >= 5);
});
