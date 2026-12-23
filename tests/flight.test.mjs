import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight, emptyInput } from '../src/sim/flight.js';
import { World, SIZE } from '../src/sim/world.js';
import { rng } from '../src/sim/noise.js';
import { Game } from '../src/sim/game.js';

const fly = (f, input, sec, dt = 1 / 120, w) => { for (let t = 0; t < sec; t += dt) f.step(dt, { ...emptyInput(), ...input }, w); };

test('hands off, the jet flies straight and level', () => {
  const f = new Flight(0, 500, 0, 0); fly(f, {}, 10);
  assert.ok(Math.abs(f.pos.y - 500) < 1); assert.ok(Math.abs(f.pos.x) < 1); assert.ok(f.pos.z < -1500);
});
test('stick right turns right, stick up climbs', () => {
  const f = new Flight(0, 500, 0, 0); fly(f, { x: 1 }, 2);
  assert.ok(f.heading > 0.5 && f.bank > 1, `heading ${f.heading} bank ${f.bank}`);
  assert.ok(Math.abs(f.pitch) < 0.12, `turn stays level, pitch ${f.pitch}`);
  const c = new Flight(0, 500, 0, 0); fly(c, { y: 1 }, 1); assert.ok(c.pitch > 0.4 && c.pos.y > 520);
});
test('letting go levels the wings without wobble', () => {
  const f = new Flight(0, 500, 0, 0); fly(f, { x: 1 }, 2);
  let lowest = 9; for (let i = 0; i < 360; i++) { f.step(1 / 120, emptyInput()); lowest = Math.min(lowest, f.bank); }
  assert.ok(Math.abs(f.bank) < 0.02); assert.ok(lowest > -0.09, `overshoot ${lowest}`);
});
test('pro mode can loop all the way round', () => {
  const f = new Flight(0, 900, 0, 0); f.easy = false;
  let upsideDown = false; for (let i = 0; i < 120 * 8; i++) { f.step(1 / 120, { ...emptyInput(), y: 1 }); if (Math.abs(f.bank) > 3) upsideDown = true; }
  assert.ok(upsideDown);
});
const world = new World(7);
test('the world is the same for everyone and repeats at its edge', () => {
  const b = new World(7);
  for (let i = 0; i < 200; i++) { const x = i * 777.7, z = i * 313.1; assert.equal(world.height(x, z), b.height(x, z)); assert.ok(Math.abs(world.height(x, z) - world.height(x + SIZE, z - SIZE)) < 1e-3); }
});
test('easy mode saves a careless pilot from the ground', () => {
  let saved = 0;
  for (let n = 0; n < 40; n++) { let low = 1e9; const f = new Flight(n * 1237, 900, n * 2311, n); for (let i = 0; i < 120 * 40; i++) { f.step(1 / 120, { ...emptyInput(), y: -0.6, x: Math.sin(i / 200 + n) }, world); low = Math.min(low, f.pos.y - world.surface(f.pos.x, f.pos.z)); } if (low > 1.5) saved++; }
  assert.ok(saved >= 38, `saved ${saved} of 40 pilots diving blindly into mountains`);
});
test('ten minutes of dogfighting stays sane', () => {
  const real = Math.random; Math.random = rng(4); const g = new Game(world); g.dogfight(); g.player.input.throttle = 0.6; let kills = 0, crashes = 0, hits = 0;
  for (let i = 0; i < 60 * 600; i++) {
    const p = g.player, t = p.target, f = p.flight; if (g.ride) g.ride.fuel = 1;
    if (t) { const v = t.flight.pos.clone().sub(f.pos); const h = Math.atan2(v.x, -v.z) - f.heading; p.input.x = Math.max(-1, Math.min(1, Math.atan2(Math.sin(h), Math.cos(h)) * 2)); p.input.y = Math.max(-1, Math.min(1, (Math.atan2(v.y, Math.hypot(v.x, v.z)) - f.pitch) * 2)); p.input.missile = p.lock === 1 && i % 90 === 0; p.input.gun = v.length() < 900; } else { p.input.x = 0.7; p.input.gun = p.input.missile = false; }
    g.update(1 / 60);
    for (const e of g.events) { if (e.type === 'kill') { if (e.pilot.bot && !e.by) crashes++; else if (e.pilot.bot) kills++; } if (e.type === 'hit' && !e.pilot.bot) hits++; }
    g.events.length = 0; assert.ok(Number.isFinite(f.pos.x + f.pos.y + f.speed));
  }
  Math.random = real; console.log({ kills, enemyCrashes: crashes, hitsOnYou: hits, yourDeaths: g.player.deaths });
  assert.ok(kills > 3); assert.ok(crashes <= kills * 0.2);
});
