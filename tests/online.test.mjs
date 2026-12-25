import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/sim/world.js';
import { Game } from '../src/sim/game.js';
import { gap, spot } from '../src/sim/places.js';
import { at } from '../src/sim/forts.js';
import { along, loopLength } from '../src/sim/traffic.js';
import { Net } from '../src/net/net.js';
import { write, read, BYTES, FLAG } from '../src/net/wire.js';
import { parked, sites } from '../src/sim/parked.js';
import { start } from '../server/server.mjs';
import { LIMITS } from '../server/room.mjs';
import { readFile } from 'node:fs/promises';

const world = new World(7), wait = (ms) => new Promise((r) => setTimeout(r, ms));
Object.assign(LIMITS, { wreckBack: 2500, lobby: 700, count: 400 });
const far = (a, b) => Math.hypot(gap(a.x - b.x), a.y - b.y, gap(a.z - b.z));

const open = []; test.afterEach(async () => { for (const x of open.splice(0)) await x(); });
class Bot { // a whole game without a screen
  constructor(name) { this.g = new Game(world); this.notes = []; this.chats = []; this.net = new Net(this.g, { note: (s) => this.notes.push(s), chat: (n, c, s) => this.chats.push(`${n}: ${s}`) }); this.name = name; this.think = null; this.worst = 0; }
  async join(port, room = 'main') { const r = await this.net.connect(`ws://localhost:${port}/world`, { name: this.name, color: 1, room }); if (r === 'ok') this.g.online(this.net, this.net.id - 1); return r; }
  frame(dt) { this.think?.(this.g, this.net); this.clock = performance.now(); this.net.frame(dt); this.g.update(dt); this.seen = this.g.events.splice(0); for (const e of this.seen) this.on?.(e); this.net.send(); }
  to(v) { const p = v.pos; this.g.person.place(p.x + 2.4, p.y + 0.5, p.z); }
  car(id) { return this.g.vehicles.find((v) => v.id === id); }
  other(b) { return this.g.others.get(b.net.id); }
}
async function run(bots, sec, each) { let t = performance.now(); const end = t + sec * 1000; while (t < end) { await wait(12); const n = performance.now(), dt = Math.min(0.1, (n - t) / 1000); t = n; for (const b of bots) b.frame(dt); each?.(); } }
const until = async (bots, fn, sec = 6) => { const end = performance.now() + sec * 1000; while (performance.now() < end) { await run(bots, 0.05); if (fn()) return true; } return false; };
async function party(n, room) { const s = await start(0), bots = []; open.push(async () => { for (const b of bots) b.net.close(); await s.stop().catch(() => {}); }); for (let i = 0; i < n; i++) { const b = new Bot(`P${i}`); assert.equal(await b.join(s.port, room), 'ok'); bots.push(b); } await run(bots, 0.5); return { s, bots, end: async () => {} }; }
const id = (kind, n = 0) => new Game(world).vehicles.filter((v) => v.kind === kind)[n].id;

test('one update fits in 29 bytes and comes back the same', () => {
  const d = new DataView(new ArrayBuffer(BYTES)); for (let i = 0; i < 500; i++) { const q = [0, 0, 0, 0].map(() => Math.random() - 0.5), l = Math.hypot(...q), s = { ride: i % 85, on: 0, t: i * 131, x: Math.random() * 60000 - 30000, y: Math.random() * 3000 - 70, z: Math.random() * 60000 - 30000, q: q.map((v) => v / l), v: [Math.random() * 600 - 300, -20, 5], sx: 0.5, sy: -1, thr: 0.7, flags: FLAG.gun | FLAG.landed, state: 'swim', fuel: 0.5, hp: 60 }; write(d, 0, s); const r = read(d, 0);
    assert.ok(Math.abs(gap(r.x - s.x)) < 0.002 && Math.abs(r.y - s.y) < 0.002 && Math.abs(gap(r.z - s.z)) < 0.002); assert.ok(Math.abs(r.q.reduce((a, v, k) => a + v * s.q[k], 0)) > 0.99999); assert.equal(r.state, 'swim'); assert.equal(r.flags & FLAG.gun, FLAG.gun); assert.ok(Math.abs(r.v[0] - s.v[0]) < 0.02); }
});
test('the server list of vehicles matches the world', async () => {
  const list = JSON.parse(await readFile(new URL('../server/vehicles.json', import.meta.url))); assert.deepEqual(list, parked(new Game(world)), 'run "npm run build" after changing the world'); assert.equal(list.length, 118); assert.deepEqual(JSON.parse(await readFile(new URL('../server/sites.json', import.meta.url))), sites(new Game(world)));
});
test('20 players join, number 21 is told the world is full, and one jeep has exactly 4 seats', async () => {
  const { s, bots, end } = await party(20); assert.equal(new Set(bots.map((b) => b.net.name)).size, 20); assert.equal(await new Bot('LATE').join(s.port), 'full'); assert.equal((await (await fetch(`http://localhost:${s.port}/status`)).json()).players, 20);
  const J = id('jeep'); for (const b of bots) { b.to(b.car(J)); b.net.last = 0; } await run(bots, 0.4); for (const b of bots) b.net.sit(b.car(J)); await run(bots, 0.8);
  const inside = bots.filter((b) => b.g.ride); assert.equal(inside.length, 4); assert.deepEqual(inside.map((b) => b.g.seat).sort(), [0, 1, 2, 3]); for (const b of bots) assert.deepEqual(b.car(J).seats, bots[0].car(J).seats, 'everyone agrees who sits where');
  // Everyone does something different for a while, then everyone must agree on every vehicle.
  bots.forEach((b, i) => { b.think = (g) => { g.input.y = 1; g.input.run = true; g.input.x = Math.sin(performance.now() / 700 + i) * 0.7; g.input.yaw = i; }; }); const before = s.rooms.get('main').sent; await run(bots, 5); const used = (s.rooms.get('main').sent - before) / 5;
  for (const b of bots) { b.think = (g) => { g.input.y = 0; g.input.x = 0; g.input.run = false; g.input.brake = true; }; } assert.ok(await until(bots, () => { inside.forEach((b) => b.g.ride && b.g.leave()); return bots.every((b) => !b.g.ride && !b.car(J).owner); }, 12), 'everyone got out'); await run(bots, 0.5);
  let worst = 0; for (const b of bots) { for (const v of s.rooms.get('main').cars) worst = Math.max(worst, far(b.car(v.id).pos, v)); for (const o of bots) if (o !== b) { const d = far(b.other(o).at, o.g.person.pos); worst = Math.max(worst, d); } }
  console.log(`20 players together use ${(used / 1024).toFixed(0)} KB/s, ${(used * 3600 / 1e9).toFixed(2)} GB per hour. Largest disagreement at rest: ${worst.toFixed(2)} m`); assert.ok(worst < 0.6, `disagree by ${worst}`); assert.ok(used < 200e3); await end();
});
test('friends move smoothly: no jumps, and no more than a blink behind', async () => {
  const { bots: [a, b], end } = await party(2), C = id('car'); a.to(a.car(C)); await run([a, b], 0.4); a.net.sit(a.car(C)); assert.ok(await until([a, b], () => a.g.ride)); a.think = (g) => { g.input.y = 1; g.input.x = 0.25; };
  await run([a, b], 1.5); let last = null, jump = 0, lag = 0, hist = []; await run([a, b], 3, () => { const p = b.car(C).pos, t = b.clock; hist.push([t, a.car(C).pos.clone()]); if (last) { const real = Math.abs(a.g.ride.speed) * (t - last.t) / 1000; jump = Math.max(jump, Math.abs(far(p, last.p) - real)); } last = { p: p.clone(), t }; let best = 1e9, at = t; for (const [ht, hp] of hist) { const d = far(hp, p); if (d < best) { best = d; at = ht; } } lag = Math.max(lag, t - at); });
  console.log(`driving at ${(a.g.ride.speed * 3.6).toFixed(0)} km/h: worst step error ${jump.toFixed(2)} m, seen ${lag.toFixed(0)} ms late`); assert.ok(jump < 0.8, `jumped ${jump}`); assert.ok(lag < 330); await end();
});
test('trip on the ship: passengers stay on deck while it sails, and others see them there', async () => {
  const { bots: [cap, pas, see], end } = await party(3), all = [cap, pas, see], S = id('ship'); cap.to(cap.car(S)); const sh = pas.car(S); pas.g.person.place(sh.pos.x - Math.sin(sh.heading) * -9, 4.7, sh.pos.z - Math.cos(sh.heading) * 9); await run(all, 0.5); cap.net.sit(cap.car(S)); assert.ok(await until(all, () => cap.g.ride)); assert.ok(pas.g.deck, 'standing on deck'); const from = pas.g.person.pos.clone(), l0 = { ...pas.g.deck };
  cap.think = (g) => { g.input.y = 1; g.input.x = 0.6; }; await run(all, 9); assert.ok(pas.g.deck, 'still on deck'); assert.ok(far(pas.g.person.pos, from) > 15, `travelled ${far(pas.g.person.pos, from)}`); assert.ok(Math.hypot(pas.g.deck.x - l0.x, pas.g.deck.z - l0.z) < 0.6, 'did not slide'); const o = see.other(pas), v = see.car(S); assert.equal(o.on, v); assert.ok(Math.abs(Math.hypot(gap(o.at.x - v.pos.x), gap(o.at.z - v.pos.z)) - Math.hypot(l0.x, l0.z)) < 0.3); await end();
});
test('dogfight between two friends: hit, wreck, score, and the jet comes back', async () => {
  const { bots: [a, b], end } = await party(2), all = [a, b], J1 = id('jet', 0), J2 = id('jet', 1); a.to(a.car(J1)); b.to(b.car(J2)); await run(all, 0.4); a.net.sit(a.car(J1)); b.net.sit(b.car(J2)); assert.ok(await until(all, () => a.g.ride && b.g.ride));
  const up = (x, dz) => { const f = x.g.ride.flight; f.landed = false; f.gearDown = false; f.pos.set(8000, 700, 8000 + dz); f.quat.set(0, 0, 0, 1); f.vel.set(0, 0, -200); f.speed = 200; x.g.player.shield = 0; }; up(a, 350); up(b, 0); a.think = (g) => { g.player.input.throttle = 0.6; g.player.input.gun = true; }; b.think = (g) => { g.player.input.throttle = 0.6; };
  assert.ok(await until(all, () => a.g.player.target?.name === 'P1', 3), 'sees the friend as a target'); assert.ok(await until(all, () => !b.g.player.alive, 9), `shot down, hp ${b.g.player.hp}`); await run(all, 0.4); assert.equal(a.g.player.kills, 1); assert.equal(a.car(J2).alive, false); assert.ok(b.g.player.kills === 0); a.think = (g) => { g.player.input.gun = false; g.player.input.throttle = 0.6; };
  assert.ok(await until(all, () => b.g.player.alive && !b.g.ride, 6), 'wakes at an airport'); assert.ok(await until(all, () => a.car(J2).alive && b.car(J2).alive, 5), 'jet is back'); await end();
});
test('driver disconnects: the passenger takes the wheel. Pilot disconnects: the plane is wrecked.', async () => {
  const { s, bots: [a, b, c], end } = await party(3), all = [a, b, c], J = id('jeep'), M = id('mini'); a.to(a.car(J)); b.to(b.car(J)); c.to(c.car(M)); await run(all, 0.4); a.net.sit(a.car(J)); await run(all, 0.2); b.net.sit(b.car(J)); c.net.sit(c.car(M)); assert.ok(await until(all, () => a.g.ride && b.g.ride && c.g.ride)); assert.equal(b.g.seat, 1); a.net.close(); assert.ok(await until([b, c], () => b.g.seat === 0 && !b.car(J).by)); b.think = (g) => { g.input.y = 1; }; const p = b.car(J).pos.clone(); await run([b, c], 1.5); assert.ok(far(b.car(J).pos, p) > 3, 'passenger can drive');
  const f = c.g.ride.flight; f.landed = false; f.pos.y += 200; f.speed = 60; await run([b, c], 0.5); c.net.close(); assert.ok(await until([b], () => !b.car(M).alive)); assert.equal(s.rooms.get('main').people.size, 1); await end();
});
test('two friends in one helicopter: fly, shoot rockets, wreck a raft, and everyone sees it', async () => {
  const { s, bots: [a, b, c], end } = await party(3), all = [a, b, c], H = id('heli', 0); a.to(a.car(H)); b.to(b.car(H)); await run(all, 0.4); a.net.sit(a.car(H)); await run(all, 0.2); b.net.sit(b.car(H)); assert.ok(await until(all, () => a.g.ride && b.g.ride)); assert.equal(b.g.seat, 1);
  const T = a.g.war.targets.find((t) => t.kind === 'raft'), f = a.g.ride.flight; f.landed = false; f.pos.set(T.x, 60, T.z + 330); f.prevPos.copy(f.pos); f.heading = 0; a.think = (g) => { const f = g.ride?.flight; if (f) Object.assign(g.player.input, { x: 0, y: 0, yaw: 0, lift: 0, missile: true, gun: true, aim: (Math.atan2(8 - f.pos.y, Math.hypot(gap(T.x - f.pos.x), gap(T.z - f.pos.z))) + 0.05) / 0.62 }); };
  c.g.person.place(T.x + 60, 1, T.z + 60); let rockets = 0; c.on = (e) => { if (e.type === 'rocket') rockets++; }; assert.ok(await until(all, () => !a.g.war.targets[T.id - 1].alive, 25), `raft hp ${a.g.war.targets[T.id - 1].hp}`); await run(all, 0.4); for (const x of [b, c]) assert.equal(x.g.war.targets[T.id - 1].alive, false); assert.ok(rockets >= 4, `saw ${rockets} rockets`); assert.ok(far(b.car(H).pos, a.car(H).pos) < 12); const late = new Bot('LATE'); assert.equal(await late.join(s.port), 'ok'); assert.equal(late.g.war.targets[T.id - 1].alive, false); late.net.close(); await end();
});
test('friends build one missile together, launch it, and it lands in the same place for everyone', async () => {
  const { bots: [a, b, c], end } = await party(3), all = [a, b, c], F = a.g.war.forts[2], q = at(F.f, -1, 1.5); for (const x of [a, b]) x.g.person.place(q.x, F.f.floor, q.z); await run(all, 0.4);
  const put = async (x, n) => { x.g.person.carry = n + 1; x.g.war.fit(x.g.war.forts[2]); await run(all, 0.25); }; await put(a, 0); await put(b, 1); await put(a, 3); assert.equal(c.g.war.forts[2].parts, 2, 'wrong order is refused'); a.g.person.carry = 3; await run(all, 0.5); assert.equal(b.other(a).carry, 3, 'the friend sees what you carry'); await put(a, 2); await put(b, 3); for (const x of all) assert.equal(x.g.war.forts[2].parts, 4);
  c.g.war.launch(c.g.war.forts[2], { az: 0, el: 45, v: 60 }, null); await run(all, 0.3); assert.equal(a.g.war.flying.length, 0, 'nobody can launch from far away'); const T = a.g.war.targets.find((t) => t.fort === 2), land = {}; for (const x of all) x.on = (e) => { if (e.type === 'impact') land[x.name] = e.pos.clone(); }; assert.ok(a.g.war.launch(a.g.war.forts[2], { az: 33, el: 40, v: 62 }, { x: T.x, z: T.z })); assert.ok(await until(all, () => a.g.war.flying.length === 1 && c.g.war.flying.length === 1)); assert.equal(b.g.war.forts[2].parts, 0); assert.ok(await until(all, () => land.P0 && land.P1 && land.P2, 20)); assert.ok(far(land.P0, land.P1) < 3 && far(land.P0, land.P2) < 3); assert.ok(a.g.war.forts[2].shots.length === 1); await end();
});
test('bomber: hidden from radar until it drops, sinks a friend at sea, and drones are in the same place for everyone', async () => {
  const { bots: [a, b, c], end } = await party(3), all = [a, b, c], B = id('bomber', 0), S = id('ship', 0); a.to(a.car(B)); const sh = b.car(S); b.g.person.place(sh.pos.x + Math.sin(sh.heading) * 9, 4.7, sh.pos.z - Math.cos(sh.heading) * 9); await run(all, 0.5); a.net.sit(a.car(B)); b.net.sit(b.car(S)); assert.ok(await until(all, () => a.g.ride && b.g.ride));
  await run(all, 0.6); for (const t of a.g.war.targets) if (t.mover) for (const x of [b, c]) assert.ok(far(t, x.g.war.targets[t.id - 1]) < 4, `${t.name} ${far(t, x.g.war.targets[t.id - 1])} m apart`);
  // the ship is out at sea, the bomber comes from behind
  const v = b.g.ride, open = (q) => { for (let d = -60; d < 600; d += 10) if (a.g.world.height(q.x + Math.sin(v.heading) * d, q.z - Math.cos(v.heading) * d) > -14) return false; return true; }, D = b.g.war.targets.find((t) => t.kind === 'ship'), r = D.route, q0 = Array.from({ length: 40 }, (_, i) => along(r, i * loopLength(r) / 40, {})).filter(open).sort((x, y) => far({ ...y, y: 0 }, { ...D, y: 0 }) - far({ ...x, y: 0 }, { ...D, y: 0 }))[0]; assert.ok(q0, 'open water on the route'); const T = { x: q0.x, z: q0.z }; v.pos.set(q0.x, v.pos.y, q0.z); v.prevPos.copy(v.pos); v.sync(0); b.think = (g) => { g.input.y = 1; }; const f = a.g.ride.flight; f.landed = false; f.gearDown = false; let top = 0; for (let z = -900; z <= 3300; z += 40) top = Math.max(top, a.g.world.surface(T.x, T.z + z)); f.pos.set(T.x, Math.max(420, top + 130), T.z + 3300); f.prevPos.copy(f.pos); f.quat.set(0, 0, 0, 1); f.vel.set(0, 0, -140); f.speed = 140; f.sync(); let bombs = 0, go = false; c.g.person.place(T.x + 200, 0, T.z + 200); c.on = (e) => { if (e.type === 'bomb') bombs++; };
  a.think = (g) => { const f = g.ride?.flight; if (!f) return; const k = g.war.contacts().find((q) => q.name === 'P1'), s = g.war.sight(f); let fire = false; if (k) { const x = k.x + Math.sin(k.heading) * k.speed * s.t, z = k.z - Math.cos(k.heading) * k.speed * s.t; fire = go && Math.abs(gap(s.z - z)) < 45; const want = Math.atan2(gap(x - s.x), 900); Object.assign(g.player.input, { x: Math.max(-1, Math.min(1, want * 3 - f.heading * 3)), y: -f.pitch * 2, throttle: 0.6 }); } g.player.input.missile = fire; };
  assert.ok(await until(all, () => c.other(a).ride && c.g.war.contacts().some((q) => q.name === 'P1'), 6), 'the ship is on the radar'); assert.ok(!c.g.war.contacts().some((q) => q.name === 'P0'), 'the bomber is hidden'); go = true;
  assert.ok(await until(all, () => bombs > 0, 25), 'c sees bombs fall'); assert.ok(await until(all, () => c.g.war.contacts().some((q) => q.name === 'P0'), 3), 'doors open: now it shows'); assert.ok(await until(all, () => !b.g.player.alive, 14), `ship sunk, hp ${b.g.ride?.hp}`); await run(all, 0.4); assert.equal(a.net.card.kills, 1); assert.equal(c.car(S).alive, false); assert.ok(c.g.player.alive, 'the swimmer is fine'); await end();
});
test('a missile goes off beside a friend in the air, and everyone sees it end there', async () => {
  const { bots: [a, b, c], end } = await party(3), all = [a, b, c], F = a.g.war.forts[1], q = at(F.f, 0, -14), H = id('heli', 6); a.g.person.place(q.x, F.f.floor, q.z); b.to(b.car(H)); await run(all, 0.4); b.net.sit(b.car(H)); assert.ok(await until(all, () => b.g.ride)); for (let n = 0; n < 4; n++) { a.g.person.carry = n + 1; a.g.war.fit(F); await run(all, 0.2); } assert.equal(F.parts, 4);
  const f = b.g.ride.flight, silo = at(F.f, -15, -28); f.landed = false; f.pos.set(silo.x + 45, F.f.y + 260, silo.z); f.prevPos.copy(f.pos); b.think = (g) => Object.assign(g.player.input, { x: 0, y: 0, yaw: 0, lift: 0 }); await run(all, 5.5); const k = a.g.war.contacts().find((x) => x.name === 'P1'); assert.ok(k, 'on the radar'); let seen = null; c.on = (e) => { if (e.type === 'impact' && e.high) seen = e.pos.clone(); };
  assert.ok(a.g.war.launch(F, { az: 90, el: 80, v: 130 }, null, k.key)); assert.ok(await until(all, () => seen, 9), 'burst seen by a third player'); assert.ok(await until(all, () => !b.g.player.alive, 2), `heli hp ${b.g.player.hp}`); assert.equal(c.g.war.flying.length, 0); assert.ok(F.shots[0].near < 110, `passed at ${F.shots[0].near} m`); await run(all, 0.3); assert.equal(a.net.card.kills, 1); await end();
});
test('race: join, count down together, first one there wins', async () => {
  const { bots, end } = await party(3), C = [id('car', 0), id('jeep', 0), id('car', 0)], [a, b, c] = bots; a.to(a.car(C[0])); b.to(b.car(C[1])); await run(bots, 0.4); a.net.sit(a.car(C[0])); b.net.sit(b.car(C[1])); assert.ok(await until(bots, () => a.g.ride && b.g.ride)); const p = a.g.ride.pos; a.net.say({ k: 'race', x: p.x + 5, z: p.z, label: 'HERE' }); assert.ok(await until(bots, () => b.net.race?.phase === 'lobby')); b.net.say({ k: 'racejoin' }); c.net.say({ k: 'racejoin' }); assert.ok(await until(bots, () => c.net.race?.phase === 'go')); assert.deepEqual(c.net.race.in.sort(), [a.net.id, b.net.id].sort(), 'only people in cars'); b.net.say({ k: 'finish' }); await run(bots, 0.2); a.net.say({ k: 'finish' }); assert.ok(await until(bots, () => c.net.race?.phase === 'over')); assert.equal(c.net.race.done[0].id, b.net.id); assert.equal(b.net.card.wins, 1); await end();
});
test('chat works in any language, nonsense is ignored, and a lost connection heals', async () => {
  const { s, bots: [a, b], end } = await party(2); a.net.chat('  চলো ঘুরতে যাই!  '); await run([a, b], 0.3); assert.deepEqual(b.chats, ['P0: চলো ঘুরতে যাই!']); for (const junk of ['{', '[]', '{"k":"sit","id":9999}', '{"k":"rest","id":1,"s":["x"]}', '{"k":"hit","to":-5,"dmg":1e99}', 'null']) a.net.ws.send(junk); a.net.ws.send(new Uint8Array(31)); a.net.ws.send(new Uint8Array(3)); await run([a, b], 0.3); assert.equal(s.rooms.get('main').people.size, 2);
  a.to(a.car(id('car'))); await run([a, b], 0.4); a.net.sit(a.car(id('car'))); await until([a, b], () => a.g.ride); for (const p of s.rooms.get('main').people.values()) if (p.name === 'P0') p.ws.terminate(); assert.ok(await until([a, b], () => a.net.state !== 'on', 2)); assert.ok(await until([a, b], () => a.net.state === 'on' && a.g.others.size === 1, 6), 'back online'); await run([a, b], 0.6); assert.equal(a.g.ride?.id, id('car'), 'still in the same car'); assert.equal(b.car(id('car')).seats[0], a.net.id); await end();
});
test('two worlds do not mix, and private files stay private', async () => {
  const s = await start(0), a = new Bot('A'), b = new Bot('B'); await a.join(s.port, 'red'); await b.join(s.port, 'blue'); await run([a, b], 0.3); assert.equal(a.g.others.size, 0); for (const p of ['/server/server.mjs', '/package.json', '/.git/config', '/src/../package.json', '/src/%2e%2e/package.json']) assert.equal((await fetch(`http://localhost:${s.port}${p}`)).status, 404, p); assert.equal((await fetch(`http://localhost:${s.port}/`)).status, 200); a.net.close(); b.net.close(); await s.stop();
});
