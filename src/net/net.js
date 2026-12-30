// The link between your game and the shared world. No graphics here, so the tests can run
// twenty of these at once.
import { Vector3, Quaternion } from 'three';
import { BYTES, PROTOCOL, FLAG, write, read, near } from './wire.js';
import { Pilot, FIGHTERS, HITTABLE } from '../sim/game.js';
import { Flight } from '../sim/flight.js';
import { Fish } from '../sim/sub.js';

const DELAY = 180, _q = new Quaternion(), _v = new Vector3(), _u = new Vector3();
const shortest = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Net {
  constructor(game, on = {}) { this.game = game; this.on = on; this.id = 0; this.state = 'off'; this.now = on.now || (() => performance.now()); this.last = 0; this.tries = 0; this.race = null; this.ping = 0; this.loose = new Set(); this.pack = new DataView(new ArrayBuffer(BYTES + 2)); this.asked = 0; }

  // Resolves once you are in the world, or gives the reason why not.
  connect(url, me) {
    this.url = url; this.me = me; this.quit = false; this.state = 'joining';
    return new Promise((done) => {
      const ws = this.ws = new WebSocket(url); ws.binaryType = 'arraybuffer'; let settled = false; const end = (r) => { if (!settled) { settled = true; done(r); } };
      ws.onopen = () => ws.send(JSON.stringify({ k: 'hello', v: PROTOCOL, ...me }));
      ws.onmessage = (e) => { if (ws !== this.ws) return; if (typeof e.data !== 'string') return this.#moves(new DataView(e.data)); const m = JSON.parse(e.data); if (m.k === 'sorry') { this.quit = true; end(m.why); return; } this.#text(m); if (m.k === 'welcome') end('ok'); };
      ws.onerror = () => {}; ws.onclose = () => { if (ws !== this.ws) return; const was = this.state; this.state = 'off'; end('down'); if (was === 'on') this.#lostLink(); };
    });
  }
  // Lost the server: forget the others for now and keep trying, a little slower each time.
  #lostLink() {
    this.state = 'again'; for (const id of [...this.game.others.keys()]) this.#gone(id); this.on.link?.('again'); const wait = Math.min(8000, 700 * 1.7 ** this.tries++);
    setTimeout(async () => { if (this.quit) return; const r = await this.connect(this.url, this.me); if (r !== 'ok') { if (this.quit) this.on.link?.('off', r); else this.#lostLink(); } }, wait);
  }
  // The server's clock, so drones are in the same place for everyone. The quickest answer is the most exact.
  wall() { return Date.now() + (this.skew || 0); }
  #clock(wall, trip) { if (this.quick === undefined || trip <= this.quick + 4) { this.quick = Math.min(trip, this.quick ?? 1e9); this.skew = wall + trip / 2 - Date.now(); } }
  close() { this.quit = true; this.state = 'off'; this.ws?.close(); }
  say(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }

  // ---------- things you do ----------
  sit(v) { const t = this.now(); if (t - this.asked < 700) return; this.asked = t; this.want = v.id; this.say({ k: 'sit', id: v.id }); }
  stand(v, seat) { this.want = 0; if (!seat && v.alive) { v.owner = this.id; this.loose.add(v); } this.say({ k: 'stand', fuel: v.fuel, hp: v.hp }); }
  lost(v, by, how) { this.loose.delete(v); this.say({ k: 'wreck', id: v.id, by: by?.netId || 0, how }); }
  hit(p, dmg) { this.say({ k: 'hit', to: p.netId, dmg }); }
  strike(t, dmg) { this.owed ||= new Map(); this.owed.set(t.id, (this.owed.get(t.id) || 0) + dmg); }
  missile(p) { this.say({ k: 'missile', to: p?.netId || 0 }); }
  chat(s) { this.say({ k: 'chat', s }); }

  // ---------- news from the server ----------
  #text(m) {
    const g = this.game, v = g.vehicles.find((c) => c.id === m.id);
    switch (m.k) {
      case 'welcome': { if (m.wall && this.quick === undefined) this.skew = m.wall + 60 - Date.now();
        const again = this.id !== 0; this.id = m.id; this.max = m.max; this.name = m.name; this.state = 'on'; this.tries = 0; for (const p of m.people) if (p.id !== m.id) this.#meet(p); this.card = m.people.find((p) => p.id === m.id);
        const mine = again ? g.ride : null; for (const c of m.cars) this.#place(c, mine); this.race = m.race; this.raceAt = this.now() + (m.race?.left || 0); this.loose.clear(); if (mine) { this.want = mine.id; this.say({ k: 'sit', id: mine.id }); this.regain = mine; } this.sent = null; m.forts?.forEach((n, i) => { if (g.war.forts[i]) g.war.forts[i].parts = n; }); for (const t of m.targets || []) { const q = g.war.targets[t.t - 1]; q.alive = true; delete t.by; g.war.told(q, t); } for (const [id, st] of m.subs || []) g.vehicles.find((c) => c.id === id)?.unpack(st, mine?.id === id || g.cabin?.id === id); g.space.load(m.space); this.on.space?.('hello', !!m.space?.fresh); this.on.link?.('on', again); break; }
      case 'join': this.#meet(m.p); this.on.note?.(`${m.p.name} joined`); break;
      case 'left': { const o = g.others.get(m.id); if (o) this.on.note?.(`${o.name} left`); this.#gone(m.id); break; }
      case 'v': this.#place(m.v); break;
      case 'seat': if (v) this.#seats(v, m); break;
      case 'no': this.asked = this.want = 0; if (this.regain) { this.regain = null; g.ride = null; g.seat = 0; g.rescue(); } this.on.note?.({ gone: 'Someone was faster', full: 'No free seat', far: 'Too far away', race: 'A race is already on', launch: 'The missile is not ready', norace: 'Get in something first' }[m.why] || 'Not possible', true); break;
      case 'hit': { const o = g.others.get(m.by); if (o) g.struck(o.pilot, m.dmg); break; }
      case 'missile': { const o = g.others.get(m.by), t = m.to === this.id ? g.player : g.others.get(m.to)?.pilot || null; if (FIGHTERS.has(o?.ride?.kind)) g.ghostMissile(o.pilot, t); if (m.to === this.id) this.on.warn?.(); break; }
      case 'rocket': { const o = g.others.get(m.by); if (o?.ride?.kind === 'heli') g.ghostRocket(o.pilot); break; }
      case 'bomb': g.war.bombOf(m, g.others.get(m.by)?.pilot); break;
      case 'burst': g.war.burstOf(m.by, m); break;
      case 'blast': { const o = g.others.get(m.by); if (o) g.blasted(o.pilot, m.dmg); break; }
      case 'fort': { const F = g.war.forts[m.f]; F.parts = m.parts; if (m.by && m.by !== this.id) this.on.war?.({ what: 'part', F, by: this.nameOf(m.by) }); break; }
      case 'launch': { const F = g.war.forts[m.f]; F.parts = 0; const shot = g.war.fire(m, m.by === this.id, m.by); this.on.war?.({ what: 'launch', F, shot, by: this.nameOf(m.by), mine: m.by === this.id }); break; }
      case 'target': { const t = g.war.targets[m.t - 1], was = t.alive; g.war.told(t, m); if (was && !t.alive && m.by) this.on.war?.({ what: 'razed', t, by: this.nameOf(m.by), mine: m.by === this.id }); break; }
      case 'space': g.space.take(m.m); this.on.space?.(m.m, m.id === this.id, this.nameOf(m.id)); break;
      case 'nospace': this.on.space?.('no', m.why); break;
      case 'sub': { if (!v?.spec.sub) break; const o = g.others.get(m.by), b = g.body.pos, V = (x, y, z) => new Vector3(near(x, b.x), y, near(z, b.z));
        if (m.o) { v.order({ ...m.o, by: m.by }); v.urgent = true; if (m.o.a === 'ping') { g.events.push({ type: 'ping', pos: v.pos.clone() }); this.say({ k: 'sub', id: v.id, ping: 1 }); } if (m.o.a === 'fire') v.gunner = m.by; }
        if (m.st && v.owner !== this.id) v.unpack(m.st); if (m.hit && v.owner === this.id) { v.hurt(m.hit); v.urgent = true; } if (m.ping) { g.events.push({ type: 'ping', pos: v.pos.clone(), who: o?.name }); if (g.cabin === v) g.sonar.ping(); }
        if (m.f) for (const [id, x, y, z, h, s] of m.f) { let f = g.fish.find((q) => q.id === id); const at = V(x, y, z); if (!f) { f = new Fish({ id, x: at.x, y, z: at.z, heading: h, head: h, dep: -y, arm: 1e9, mine: false, from: v }); g.fish.push(f); g.events.push({ type: 'torpedo', pos: f.pos.clone(), f }); } else f.pos.lerp(at, 0.5); f.heading = f.head = h; f.dep = -y; f.v = s; f.until = f.t + 2.5; }
        if (m.boom) { const [id, x, y, z] = m.boom, i = g.fish.findIndex((q) => q.id === id); if (i >= 0) g.fish.splice(i, 1); g.events.push({ type: 'impact', pos: V(x, y < -26 ? y : 0, z), wet: true, deep: y < -26, torpedo: true }); } break; }
      case 'wreck': this.#wreck(v, m); break;
      case 'chat': { const o = m.by === this.id ? { name: this.name, color: this.me.color } : g.others.get(m.by); if (o) { if (m.by !== this.id) { o.said = m.s; o.saidAt = this.now(); } this.on.chat?.(o.name, o.color, m.s); } break; }
      case 'race': { const was = this.race; this.race = m.r; this.raceAt = this.now() + (m.r?.left || 0); if (m.r?.phase === 'go') this.raceAt = this.now(); this.on.race?.(m.r, was); break; }
      case 'score': this.#card(m.p); break;
      case 'pong': this.ping = Math.round(this.now() - m.t); if (m.wall) this.#clock(m.wall, this.ping); break;
    }
  }
  #card(c) { if (c.id === this.id) { this.card = c; this.game.player.kills = c.kills; } const o = this.game.others.get(c.id); if (o) Object.assign(o, { kills: c.kills, deaths: c.deaths, wins: c.wins }); }
  nameOf(id) { return id === this.id ? this.name : this.game.others.get(id)?.name || 'SOMEONE'; }

  #meet(c) {
    const p = new Pilot(c.name, 2, new Flight(0, 0, 0, 0), false); p.remote = true; p.alive = false; p.netId = c.id;
    this.game.others.set(c.id, { ...c, pilot: p, at: new Vector3(0, -999, 0), quat: new Quaternion(), heading: 0, speed: 0, stride: 0, state: 'stand', track: [], ride: null, seat: 0, on: null, seen: false, shift: null, flags: 0 }); this.game.pilots.push(p);
  }
  #gone(id) { const g = this.game, o = g.others.get(id); if (!o) return; g.others.delete(id); g.pilots = g.pilots.filter((p) => p !== o.pilot); if (g.player.target === o.pilot) g.player.target = null; for (const v of g.vehicles) if (v.by === o) v.by = null; }

  // A parked vehicle, exactly where the server says it is
  #place(c, keep) {
    const g = this.game, v = g.vehicles.find((q) => q.id === c[0]); if (!v || v === keep) return; const [, x, y, z, a, b, d, w, fuel, hp, alive, owner, seats] = c, at = g.body.pos;
    if (v === g.ride && !seats.includes(this.id)) return; if (v.spec.sub) { if (!c[13]) v.reset(); if (v === g.cabin && owner === this.id) { v.owner = owner; v.seats = seats; this.loose.add(v); return; } } v.owner = owner; v.seats = seats; if (owner !== this.id) this.loose.delete(v);
    if (owner !== this.id || !alive) { v.pos.set(near(x, at.x), y, near(z, at.z)); v.prevPos.copy(v.pos); v.quat.set(a, b, d, w); v.prevQuat.copy(v.quat); v.vel.set(0, 0, 0); if (v.spec.plane) { const f = v.flight; f.speed = 0; f.landed = f.gearDown = true; f.gear = 1; f.crash = null; f.dead = false; f.throttle = f.boost = f.brake = 0; f.stick.x = f.stick.y = 0; f.sync(); } else { v.speed = 0; v.steer = v.gas = 0; v.air = false; v.flooded = false; v.bump = 0; v.sync(0); } v.track = null; }
    v.fuel = fuel; v.hp = hp; v.alive = !!alive; v.idle = 1; this.#drivers(v);
  }
  #seats(v, m) {
    const g = this.game, was = v.by; v.seats = m.seats; v.owner = m.owner; if (m.owner !== this.id) this.loose.delete(v); const mine = m.seats.indexOf(this.id); this.#drivers(v);
    if (mine >= 0 && g.ride !== v) { if (this.want !== v.id) return; this.want = this.asked = 0; if (g.player.alive && !g.ride) g.enter(v, mine); else this.say({ k: 'stand' }); }
    else if (mine >= 0) { this.regain = null; if (g.seat && !mine) { g.seat = 0; g.enter(v, 0); this.on.note?.('You are at the wheel now'); } else g.seat = mine; }
    else if (g.ride === v && !this.regain) g.dropped(v); // the server says this seat is not yours
    if (v.spec.sub && m.owner === this.id && g.ride !== v) this.loose.add(v); // an order made you the one who keeps it going
    if (was && !v.by) v.track = null;
  }
  // Work out who moves this vehicle: nobody, you, or a friend's computer
  #drivers(v) {
    const g = this.game; v.by = v.owner && v.owner !== this.id ? g.others.get(v.owner) || null : null;
    for (const o of g.others.values()) { const s = v.seats.indexOf(o.id); if (s >= 0) { if (o.ride !== v) o.track = []; o.ride = v; o.seat = s; } else if (o.ride === v) { o.ride = null; o.seat = 0; o.track = []; } }
  }
  #wreck(v, m) {
    if (!v) return; const g = this.game; for (const c of m.cards) this.#card(c); const mine = m.riders.includes(this.id), at = new Vector3(near(m.at[0], g.body.pos.x), m.at[1], near(m.at[2], g.body.pos.z));
    if (v.by) at.copy(v.pos); v.alive = false; v.owner = 0; v.by = null; v.seats = v.seats?.map(() => 0) || []; v.track = null; this.loose.delete(v); for (const o of g.others.values()) if (o.ride === v) { o.ride = null; o.seat = 0; o.track = []; o.down = this.now() + 3300; }
    if ((mine && g.ride === v) || g.cabin === v) { g.cabin = v; g.lostRide(at); } else if (!mine) g.events.push({ type: 'boom', pos: at, size: 1.7 }); if (m.riders.length) this.on.wreck?.(m, v);
  }

  // ---------- movement ----------
  #moves(d) {
    if (d.getUint8(0) !== 2) return; const t = this.now(); for (let o = 1; o + BYTES < d.byteLength; o += BYTES + 1) { const id = d.getUint8(o), s = read(d, o + 1);
      if (id > 100) { const v = this.game.vehicles.find((c) => c.id === id - 100); if (v && v.owner && v.owner !== this.id && !v.seats?.[0]) this.#keep(v.track ||= [], v, s, t); }
      else { const p = this.game.others.get(id); if (!p || s.ride !== (p.ride?.id || 0)) continue; p.seen = true; p.fuel = s.fuel; this.#keep(p.track, p, s, t); } }
  }
  // Each packet carries the sender's own clock. Learning how far apart the clocks are smooths out uneven internet.
  #keep(track, who, s, t) {
    const last = track.at(-1); let sent = s.t; if (last) { sent = last.raw + (((s.t - last.t) << 16) >> 16); if (sent <= last.raw) return; } s.raw = sent; const off = t - sent; if (!last || Math.abs(off - who.shift) > 1500) { who.shift = off; if (last) track.length = 0; } else who.shift = off < who.shift ? off : who.shift + (off - who.shift) * 0.02;
    track.push(s); if (track.length > 12) track.shift();
  }
  // Where was this friend DELAY ms ago? Curves between two packets, and guesses ahead for a moment if one is late.
  #sample(track, who, ref, pos, quat, vel) {
    if (!track?.length) return null; const n = this.now(), step = (n - (who.tick || n)) * 0.1, off = who.shift - who.show; who.tick = n; who.show = Math.abs(off) < 400 ? who.show + Math.max(-step, Math.min(step, off)) : who.shift; const t = n - who.show - DELAY; /* clock corrections are spread out, so nothing hops */ let i = track.length - 1; while (i > 0 && track[i].raw > t) i--; const a = track[i], b = track[i + 1], X = (s) => (s.on ? s.x : near(s.x, ref.x)), Z = (s) => (s.on ? s.z : near(s.z, ref.z));
    if (b && a.on === b.on && b.raw > a.raw) {
      const h = (b.raw - a.raw) / 1000, u = Math.min(1, Math.max(0, (t - a.raw) / 1000 / h)), u2 = u * u, u3 = u2 * u, ax = X(a), az = Z(a), bx = ax + (a.on ? b.x - a.x : near(b.x, ax) - ax), bz = az + (a.on ? b.z - a.z : near(b.z, az) - az), H = (p, m, q, n) => (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * m * h + (3 * u2 - 2 * u3) * q + (u3 - u2) * n * h; const jump = Math.hypot(bx - ax, bz - az) > 60 + 500 * h;
      if (jump) pos.set(bx, b.y, bz); else pos.set(H(ax, a.v[0], bx, b.v[0]), H(a.y, a.v[1], b.y, b.v[1]), H(az, a.v[2], bz, b.v[2])); quat.set(...a.q).slerp(_q.set(...b.q), u); vel.set(a.v[0] + (b.v[0] - a.v[0]) * u, a.v[1] + (b.v[1] - a.v[1]) * u, a.v[2] + (b.v[2] - a.v[2]) * u); return u > 0.5 ? b : a;
    }
    const ahead = Math.min(0.45, Math.max(0, (t - a.raw) / 1000)); pos.set(X(a) + a.v[0] * ahead, a.y + a.v[1] * ahead, Z(a) + a.v[2] * ahead); quat.set(...a.q); vel.set(...a.v); return a;
  }
  #steer(v, s, dt) {
    v.prevPos.copy(v.pos); v.prevQuat.copy(v.quat); v.fuel = v.owner && !this.loose.has(v) ? s.fuel : v.fuel; const F = s.flags;
    if (v.spec.plane) { const f = v.flight; f.speed = f.vel.length(); f.throttle = s.thr; f.stick.x = s.sx; f.stick.y = s.sy; f.boost = F & FLAG.boost ? 1 : 0; f.brake = F & FLAG.brake ? 1 : 0; f.gearDown = !!(F & FLAG.gear); f.gear += ((f.gearDown ? 1 : 0) - f.gear) * Math.min(1, dt * 3); f.landed = !!(F & FLAG.landed); f.dead = !!(F & FLAG.dead); f.sync(); if (f.spec.heli) { f.aim = s.sy * 0.65; f.gear = 1; } }
    else { v.steer = s.sx; v.gas = s.sy; v.air = !!(F & FLAG.air); v.sync(dt); v.onRoad = this.game.world.roadGap(v.pos.x, v.pos.z) < 6.2; }
  }

  // Call once per frame, before the game moves on
  frame(dt) {
    const g = this.game, ref = g.body.pos; if (this.state !== 'on') return;
    for (const v of g.vehicles) if (v.by && !v.seats?.[0] && v.alive) { const s = this.#sample(v.track, v.by, v === g.ride ? v.pos : ref, v.pos, v.quat, v.vel); if (s) this.#steer(v, s, dt); }
    for (const o of g.others.values()) { // drivers first: they carry the rest
      if (o.ride && !o.seat && o.ride.by === o) { const v = o.ride, s = this.#sample(o.track, o, v === g.ride ? v.pos : ref, v.pos, v.quat, v.vel); if (s) { this.#steer(v, s, dt); o.flags = s.flags; o.hp = s.hp; } }
    }
    for (const o of g.others.values()) {
      const P = o.pilot; if (o.ride) { o.at.copy(o.ride.pos); o.quat.copy(o.ride.quat); o.heading = o.ride.heading; o.speed = o.ride.speed; o.on = null; }
      else { const s = this.#sample(o.track, o, ref, o.at, o.quat, _v); if (s) { o.flags = s.flags; o.carry = (s.flags >> 11) & 7; o.state = s.state; o.on = s.on ? g.vehicles.find((v) => v.id === s.on) : null; _u.set(0, 0, -1).applyQuaternion(o.quat); o.heading = Math.atan2(_u.x, -_u.z); if (o.on) { const h = o.on.heading, S = Math.sin(h), C = Math.cos(h), x = o.at.x, z = o.at.z; o.at.x = o.on.pos.x + C * x - S * z; o.at.z = o.on.pos.z + S * x + C * z; o.heading += h; if (s.flags & FLAG.cabin) o.at.y += o.on.pos.y; } o.speed = Math.hypot(_v.x, _v.z); o.stride += o.speed * dt * (o.state === 'swim' ? 1.5 : o.speed > 6 ? 1.15 : 1.75); } }
      const jet = HITTABLE.has(o.ride?.kind) && !o.seat; if (jet) P.flight = o.ride.flight; P.alive = !!(jet && o.ride.alive && !P.flight.landed); P.hp = o.hp ?? 100;
      if (P.alive && o.flags & FLAG.gun) { o.gunHeat = (o.gunHeat || 0) - dt; if (o.gunHeat <= 0) { o.gunHeat = P.flight.spec.heli ? 1 / 11 : 1 / 14; g.ghostShot(P); } }
    }
  }

  // Call after the game has moved on: tell the server where you are, ten times a second at most
  send(away = false) {
    if (this.state !== 'on') return; const t = this.now(); if (t - this.last < 98) return; this.last = t; const g = this.game;
    if (!this.pinged || t - this.pinged > 5000) { this.pinged = t; this.say({ k: 'ping', t }); }
    if (this.owed?.size) { for (const [id, dmg] of this.owed) this.say({ k: 'strike', t: id, dmg: +dmg.toFixed(1) }); this.owed.clear(); }
    for (const v of g.vehicles) if (v.spec.sub && v.owner === this.id && v.alive && (t - (v.told || 0) > 1000 || (v.urgent && t - (v.told || 0) > 150))) { v.told = t; v.urgent = false; this.say({ k: 'sub', id: v.id, st: v.pack() }); }
    const mine = g.fish.filter((f) => f.mine); if (mine.length && t - (this.fishAt || 0) > 240) { this.fishAt = t; this.say({ k: 'sub', id: mine[0].from.id, f: mine.slice(0, 12).map((f) => [f.id, +f.pos.x.toFixed(1), +f.pos.y.toFixed(1), +f.pos.z.toFixed(1), +f.heading.toFixed(3), +f.v.toFixed(1)]) }); }
    if (g.player.alive) this.#state(0, g.ride, g, t, away);
    for (const v of this.loose) { if (!v.alive || v.owner !== this.id) { this.loose.delete(v); continue; } const f = v.flight, rest = v.spec.sub ? v.calm && v !== g.boat && ![...g.others.values()].some((o) => o.on === v || o.ride === v) : f ? f.landed && f.speed < 0.06 : Math.abs(v.speed) < 0.12 && !v.air; if (rest) { this.loose.delete(v); v.owner = 0; if (!f) v.speed = 0; const p = v.pos, q = v.quat; this.say({ k: 'rest', id: v.id, s: [p.x, p.y, p.z, q.x, q.y, q.z, q.w, v.fuel, v.hp].map((n) => +n.toFixed(4)) }); } else this.#state(v.id, v, null, t, false); }
  }
  #state(who, v, g, t, away) {
    const f = v?.flight, p = g && !v ? g.person : null, w = p ? p.vel : v.vel, s = { ride: v && g ? v.id : 0, on: 0, t: Math.round(t), v: [w.x, w.y, w.z], sx: 0, sy: 0, thr: 0, flags: away ? FLAG.away : 0, state: 'stand', fuel: v?.fuel ?? 1, hp: g?.ride?.spec.plane && !g.seat ? g.player.hp : v?.hp ?? 100 };
    if (p) { const d = g.deck; s.state = p.state; s.flags |= (p.carry || 0) << 11; let h = p.heading; if (d) { s.on = d.v.id; const S = Math.sin(d.v.heading), C = Math.cos(d.v.heading), x = p.pos.x - d.v.pos.x, z = p.pos.z - d.v.pos.z; s.x = x * C + z * S; s.z = -x * S + z * C; h -= d.v.heading; const a = w.x, b = w.z; s.v = [a * C + b * S, w.y, -a * S + b * C]; } else { s.x = p.pos.x; s.z = p.pos.z; } s.y = p.pos.y; if (d?.cabin) { s.y -= d.v.pos.y; s.flags |= FLAG.cabin; s.v = [g.in.vx || 0, 0, g.in.vz || 0]; } s.q = [0, -Math.sin(h / 2), 0, Math.cos(h / 2)]; }
    else { s.x = v.pos.x; s.y = v.pos.y; s.z = v.pos.z; s.q = [v.quat.x, v.quat.y, v.quat.z, v.quat.w]; if (f) { s.sx = f.stick.x; s.sy = f.spec.heli ? f.aim / 0.65 : f.stick.y; s.thr = f.throttle; s.flags |= (f.boost > 0.4 ? FLAG.boost : 0) | (f.brake > 0.4 ? FLAG.brake : 0) | (f.gearDown ? FLAG.gear : 0) | (f.landed ? FLAG.landed : 0) | (f.dead ? FLAG.dead : 0) | (g && v.kind === 'bomber' && g.war.bay > 0 ? 16384 : 0) | (g && g.armed && g.player.input.gun && !f.landed ? FLAG.gun : 0); } else { s.sx = v.steer; s.sy = v.gas; if (v.air) s.flags |= FLAG.air; } }
    // Nothing changed? Once a second is enough.
    const still = Math.abs(s.v[0]) + Math.abs(s.v[1]) + Math.abs(s.v[2]) < 0.05 && Math.abs(s.sx) < 0.02, key = `${who}`; this.quiet ||= {}; const q = this.quiet[key], sig = still ? `${s.x.toFixed(2)},${s.y.toFixed(1)},${s.z.toFixed(2)},${s.q[1].toFixed(2)},${s.state},${s.flags},${s.ride}` : ''; if (still && q && q.sig === sig && t - q.t < 1000) return; this.quiet[key] = { sig, t };
    this.pack.setUint8(0, 1); this.pack.setUint8(1, who); write(this.pack, 2, s); if (this.ws.readyState === 1) this.ws.send(this.pack.buffer.slice(0));
  }
}
