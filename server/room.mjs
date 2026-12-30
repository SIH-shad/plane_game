// One shared world. The server is the referee: it knows where all 124 vehicles are, who sits
// where, what is wrecked, and who won. Each player's own computer moves their own body and
// whatever they are driving, so controls never feel laggy, and tells the server the result.
import { Space } from '../src/sim/space.js';
import { BYTES, PROTOCOL, WORLD, FLAG, read } from '../src/net/wire.js';

export const LIMITS = { players: 20, wreckBack: 150e3, leftBehind: 8 * 60e3, tick: 100, lobby: 12e3, count: 4e3, raceMax: 10 * 60e3, targetBack: 180e3 };
const SEATS = { car: 4, jeep: 4, boat: 4, mini: 2, jet: 1, ship: 1, heli: 2, bomber: 2, sub: 1 }, CLASS = { car: 'land', jeep: 'land', boat: 'sea', ship: 'sea', mini: 'air', jet: 'air', heli: 'heli', bomber: 'air' }, FLIES = new Set(['mini', 'jet', 'heli', 'bomber']), FIGHTS = new Set(['jet', 'heli']), HITTABLE = new Set(['jet', 'heli', 'bomber']);
const gap = (d) => d - WORLD * Math.round(d / WORLD), dist = (a, b) => Math.hypot(gap(a.x - b.x), gap(a.z - b.z));
const num = (v, a, b) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : a), clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n);

export class Room {
  constructor(name, homes, sites, clock = Date.now) {
    this.forts = sites.forts.map((f, id) => ({ ...f, id, parts: 0 })); this.targets = sites.targets.map((t, i) => ({ ...t, id: i + 1, hp: 100, alive: true, back: 0 }));
    this.name = name; this.clock = clock; this.space = new Space(clock); this.born = clock(); this.people = new Map(); this.race = null; this.ticks = 0; this.sent = 0;
    this.cars = homes.map((h, i) => ({ id: i + 1, kind: h.kind, home: h })); for (const v of this.cars) this.#home(v);
  }
  #home(v) { const h = v.home; Object.assign(v, { x: h.x, y: h.y, z: h.z, q: h.q.slice(), fuel: 1, hp: 100, alive: true, owner: 0, seats: new Array(SEATS[v.kind]).fill(0), idle: this.clock(), back: 0, flying: false, moved: false, st: null }); }
  #pack(v) { return [v.id, +v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2), ...v.q.map((n) => +n.toFixed(4)), +v.fuel.toFixed(3), Math.round(v.hp), v.alive ? 1 : 0, v.owner, v.seats, v.st ? 1 : 0]; }
  #card(p) { return { id: p.id, name: p.name, color: p.color, kills: p.kills, deaths: p.deaths, wins: p.wins }; }

  send(p, m) { const s = JSON.stringify(m); this.sent += s.length; if (p.ws.readyState === 1) p.ws.send(s); }
  all(m, but) { const s = JSON.stringify(m); for (const p of this.people.values()) if (p !== but && p.ws.readyState === 1) { this.sent += s.length; p.ws.send(s); } }
  #mark(t) { return { t: t.id, hp: Math.round(t.hp), alive: t.alive, left: t.alive ? 0 : Math.max(0, t.back - this.clock()) }; }
  #show(v) { this.all({ k: 'v', v: this.#pack(v) }); }

  join(ws, m) {
    if (m.v !== PROTOCOL) return void ws.send(JSON.stringify({ k: 'sorry', why: 'old' }));
    if (this.people.size >= LIMITS.players) return void ws.send(JSON.stringify({ k: 'sorry', why: 'full' }));
    let id = 1; while (this.people.has(id)) id++; let name = clean(m.name, 14) || 'PILOT', n = 2; const base = name.slice(0, 12), used = new Set([...this.people.values()].map((p) => p.name.toLowerCase())); while (used.has(name.toLowerCase())) name = `${base} ${n++}`;
    const p = { id, ws, name, color: Math.floor(num(m.color, 0, 7)), kills: 0, deaths: 0, wins: 0, buf: null, x: 0, z: 0, ride: 0, seat: 0, heard: this.clock(), news: 0, shown: new Map(), loose: new Map(), talk: 0, hits: 0 };
    this.people.set(id, p);
    this.send(p, { k: 'welcome', id, name, cars: this.cars.map((v) => this.#pack(v)), people: [...this.people.values()].map((o) => this.#card(o)), race: this.#raceCard(), max: LIMITS.players, wall: this.clock(), forts: this.forts.map((f) => f.parts), targets: this.targets.map((t) => this.#mark(t)), subs: this.cars.filter((v) => v.st).map((v) => [v.id, v.st]), space: { ...this.space.pack(), fresh: !this.space.settled } }); this.all({ k: 'join', p: this.#card(p) }, p); return p;
  }

  leave(p) {
    if (this.people.get(p.id) !== p) return; const v = p.ride && this.cars[p.ride - 1]; if (v) this.#stand(p, v);
    this.people.delete(p.id); for (const o of this.people.values()) o.shown.delete(p.id);
    for (const c of this.cars) if (c.owner === p.id) { c.owner = 0; const crew = c.kind === 'sub' && [...this.people.values()].find((o) => o.ride === c.id || o.state?.on === c.id); if (crew) { c.owner = crew.id; this.#show(c); this.#seats(c); } else if (c.flying) this.#wreck(c); else this.#show(c); }
    if (this.race) this.#drop(p.id); this.all({ k: 'left', id: p.id });
  }

  // ---------- moving ----------
  onBinary(p, b) {
    if (b.length !== BYTES + 2 || b[0] !== 1) return; const now = this.clock(); p.heard = now; const s = read(new DataView(b.buffer, b.byteOffset, b.length), 2), body = b.subarray(2);
    if (b[1] === 0) { // the player
      if (s.ride !== p.ride) return; p.buf = Buffer.from(body); p.news++; const on = s.on && this.cars[s.on - 1]; if (on) { p.x = on.x; p.z = on.z; } else { p.x = s.x; p.z = s.z; } p.state = s;
      const v = p.ride && this.cars[p.ride - 1]; if (v && p.seat === 0) this.#moved(v, s, now);
    } else { // something they jumped out of that is still rolling
      const v = this.cars[b[1] - 1]; if (!v || v.owner !== p.id || v.seats[0] || !v.alive) return; this.#moved(v, s, now); v.buf = Buffer.from(body); v.news = (v.news || 0) + 1;
    }
  }
  #moved(v, s, now) { v.x = s.x; v.y = s.y; v.z = s.z; v.q = s.q; v.fuel = Math.min(1, s.fuel); v.hp = s.hp; v.idle = now; v.moved = true; v.flying = FLIES.has(v.kind) && !(s.flags & FLAG.landed); }

  // Called ten times a second. Close friends get every update, far ones fewer, still ones hardly any.
  tick() {
    this.ticks++; const now = this.clock(), P = [...this.people.values()];
    for (const p of P) if (now - p.heard > 45e3) { p.ws.close?.(4000, 'silent'); this.leave(p); }
    for (const p of P) {
      if (p.ws.readyState !== 1 || p.ws.bufferedAmount > 65536) continue; const out = [];
      const consider = (key, id, o, buf, news) => { const d = dist(p, o), every = d < 500 ? 1 : d < 2200 ? 3 : 10, was = p.shown.get(key); if (!buf || (was && was.news === news && this.ticks - was.at < 10)) return; if (was && this.ticks - was.at < every) return; p.shown.set(key, { news, at: this.ticks }); out.push([id, buf]); };
      for (const o of P) if (o !== p) consider(o.id, o.id, o, o.buf, o.news); for (const v of this.cars) if (v.owner && v.owner !== p.id && !v.seats[0]) consider(100 + v.id, 100 + v.id, v, v.buf, v.news);
      if (!out.length) continue; const b = Buffer.allocUnsafe(1 + out.length * (BYTES + 1)); b[0] = 2; out.forEach(([id, buf], i) => { b[1 + i * (BYTES + 1)] = id; buf.copy(b, 2 + i * (BYTES + 1)); }); this.sent += b.length; p.ws.send(b);
    }
    this.space.warm(); if (!this.space.settled && now - this.born > 20 * 60e3 && this.space.list.length) this.space.settled = true;
    if (this.ticks % 10 === 0) this.#tidy(now, P); if (this.race) this.#raceTick(now);
  }
  // Nothing is ever lost: wrecks and forgotten vehicles go back to where they belong.
  #tidy(now, P) {
    for (const t of this.targets) if (!t.alive && now > t.back) { t.alive = true; t.hp = 100; this.all({ k: 'target', ...this.#mark(t) }); }
    for (const v of this.cars) {
      if (!v.alive) { if (now > v.back) { this.#home(v); this.#show(v); } continue; }
      if (v.owner || v.seats.some(Boolean) || !v.moved) continue; if (now - v.idle > LIMITS.leftBehind && !P.some((p) => dist(p, v) < 400)) { this.#home(v); this.#show(v); }
    }
  }

  // ---------- everything that is not movement ----------
  onText(p, m) {
    p.heard = this.clock(); const v = this.cars[(m.id | 0) - 1], now = this.clock();
    switch (m.k) {
      case 'sit': { if (!v || !v.alive || p.ride) return this.send(p, { k: 'no', why: 'gone' }); if (p.state && dist(p, v) > (v.kind === 'ship' || v.kind === 'sub' ? 70 : 45)) return this.send(p, { k: 'no', why: 'far' });
        const seat = v.seats.indexOf(0); if (seat < 0) return this.send(p, { k: 'no', why: 'full' }); v.seats[seat] = p.id; if (!seat) v.owner = p.id; v.idle = now; p.ride = v.id; p.seat = seat; p.buf = null; return this.#seats(v); }
      case 'stand': { const c = p.ride && this.cars[p.ride - 1]; if (!c) return; if (p.seat === 0) { c.fuel = num(m.fuel, 0, 1); c.hp = num(m.hp, 1, 100); } return this.#stand(p, c); }
      case 'rest': if (v && v.owner === p.id && !v.seats[0] && Array.isArray(m.s) && m.s.length === 9) { const s = m.s.map((n) => num(n, -20000, 20000)); Object.assign(v, { x: s[0], y: s[1], z: s[2], q: s.slice(3, 7), fuel: num(s[7], 0, 1), hp: num(s[8], 1, 100), owner: 0, flying: false, idle: now, moved: true }); this.#show(v); } return;
      case 'wreck': if (v && v.alive && v.owner === p.id) this.#wreck(v, p, m); return;
      case 'hit': { const o = this.people.get(m.to | 0), c = p.ride && this.cars[p.ride - 1], w = o?.ride && this.cars[o.ride - 1]; if (!o || !FIGHTS.has(c?.kind) || !HITTABLE.has(w?.kind) || o.seat || dist(p, o) > 5000) return; if (now - (p.window || 0) > 1000) { p.window = now; p.hits = 0; } const dmg = num(m.dmg, 0, 100); if ((p.hits += dmg) > 260) return; return this.send(o, { k: 'hit', by: p.id, dmg }); }
      case 'missile': { const o = this.people.get(m.to | 0); return this.all({ k: 'missile', by: p.id, to: o ? o.id : 0 }, p); }
      case 'rocket': return p.ride && this.cars[p.ride - 1].kind === 'heli' && !p.seat ? this.all({ k: 'rocket', by: p.id }, p) : undefined;
      // ---- missile bases: friends build one missile together ----
      case 'part': { const f = this.forts[m.f | 0]; if (!f || dist(p, f) > 80) return; if (f.parts < 4 && m.n === f.parts) { f.parts++; this.all({ k: 'fort', f: f.id, parts: f.parts, by: p.id }); } else this.send(p, { k: 'fort', f: f.id, parts: f.parts }); return; }
      case 'launch': { const f = this.forts[m.f | 0], dish = f && this.targets.find((t) => t.fort === f.id); if (!f || f.parts < 4 || !dish?.alive || dist(p, f) > 80) return this.send(p, { k: 'no', why: 'launch' }); f.parts = 0; p.gunner = now + 130e3; return this.all({ k: 'launch', f: f.id, by: p.id, az: num(m.az, 0, 360), el: num(m.el, 15, 80), v: num(m.v, 60, 400), wx: num(m.wx, -12, 12), wz: num(m.wz, -12, 12) }); }
      case 'strike': { const t = this.targets[(m.t | 0) - 1], c = p.ride && this.cars[p.ride - 1]; if (!t?.alive || !(now < (p.gunner || 0) || now < (p.bomber || 0) || now < (p.diver || 0) || (FIGHTS.has(c?.kind) && (t.mover || dist(p, t) < 3000)))) return; if (now - (p.window2 || 0) > 1000) { p.window2 = now; p.strikes = 0; } const d = num(m.dmg, 0, 100); if ((p.strikes += d) > 420) return; const was = Math.ceil(t.hp / 10); t.hp = Math.max(0, t.hp - d); if (!t.hp) { t.alive = false; t.back = now + LIMITS.targetBack; } if (!t.alive || Math.ceil(t.hp / 10) !== was) this.all({ k: 'target', ...this.#mark(t), by: p.id }); return; }
      case 'bomb': { const c = p.ride && this.cars[p.ride - 1], ok = (a, n) => Array.isArray(a) && a.length === 3 && a.every((q) => Number.isFinite(q) && Math.abs(q) < n); if (c?.kind !== 'bomber' || p.seat || !ok(m.p, 1e6) || !ok(m.v, 600)) return; p.bomber = now + 60e3; return this.all({ k: 'bomb', by: p.id, p: m.p, v: m.v }, p); }
      case 'burst': return now < (p.gunner || 0) ? this.all({ k: 'burst', by: p.id, x: num(m.x, -1e6, 1e6), y: num(m.y, -100, 2e4), z: num(m.z, -1e6, 1e6) }, p) : undefined;
      // Something moving was caught in a blast. Cars, people and parked things are safe.
      case 'blast': { const o = this.people.get(m.to | 0), w = o?.ride && this.cars[o.ride - 1]; if (!o || o === p || o.seat || !w || CLASS[w.kind] === 'land' || !(now < (p.gunner || 0) || now < (p.bomber || 0) || now < (p.diver || 0))) return; if (now - (p.window || 0) > 1000) { p.window = now; p.hits = 0; } const dmg = num(m.dmg, 0, 100); if ((p.hits += dmg) > 420) return; return this.send(o, { k: 'blast', by: p.id, dmg }); }
      // ---- submarine: orders go to whoever moves the boat, its state comes back to everyone on board ----
      case 'sub': {
        if (v?.kind !== 'sub' || !v.alive) return; if (now - (p.dived || 0) > 1000) { p.dived = now; p.orders = 0; } if (++p.orders > 40) return; const aboard = p.ride === v.id || p.state?.on === v.id;
        if (m.o && typeof m.o === 'object' && aboard) { if (!v.owner) { v.owner = p.id; v.idle = now; this.#show(v); this.#seats(v); } const o = this.people.get(v.owner); if (m.o.a === 'fire') { o.diver = now + 9 * 60e3; } return this.send(o, { k: 'sub', id: v.id, by: p.id, o: m.o }); }
        if (m.st && typeof m.st === 'object' && v.owner === p.id) { v.st = m.st; v.hp = num(m.st.hp, 0, 100); return this.all({ k: 'sub', id: v.id, by: p.id, st: m.st }, p); }
        if (m.ping && v.owner === p.id) return this.all({ k: 'sub', id: v.id, by: p.id, ping: 1 }, p); if (m.fish && v.owner === p.id) { p.diver = now + 9 * 60e3; return; }
        if (now > Math.max(p.diver || 0, m.hit ? Math.max(p.gunner || 0, p.bomber || 0) : 0)) return; const three = (a, n) => Array.isArray(a) && a.length === n && a.every((q) => Number.isFinite(q) && Math.abs(q) < 1e6);
        if (three(m.boom, 4)) return this.all({ k: 'sub', id: v.id, by: p.id, boom: m.boom }, p); if (Array.isArray(m.f)) return this.all({ k: 'sub', id: v.id, by: p.id, f: m.f.filter((a) => three(a, 6)).slice(0, 12) }, p);
        if (m.hit) { const d = num(m.hit, 0, 60), o = this.people.get(v.owner); if ((p.sunk ||= new Map()).get(v.id) > now - 700) return; p.sunk.set(v.id, now); if (o) return this.send(o, { k: 'sub', id: v.id, by: p.id, hit: d }); v.hp -= d; if (v.hp <= 0) this.#wreck(v, p, { how: 'sunk' }); } return; }
      // ---- space centre: one rocket on the pad, one clock, one list of satellites for everybody ----
      case 'space': { if (now - (p.spoke || 0) > 1000) { p.spoke = now; p.said = 0; } if (++p.said > 40) return; const o = this.space.apply(m.op, p.name); if (!o) return; if (o.bad) return this.send(p, { k: 'nospace', why: o.bad }); if (!o.quiet && o.o !== 'pad') this.space.settled = true; this.space.take(o); return this.all({ k: 'space', m: o, id: p.id }); }
      case 'chat': { const s = clean(m.s, 140); if (!s || now - p.talk < 400) return; p.talk = now; return this.all({ k: 'chat', by: p.id, s }); }
      case 'race': return this.#raceStart(p, m, now);
      case 'racejoin': { const r = this.race; if (r?.phase === 'lobby' && this.#cls(p) === r.cls && !r.in.has(p.id)) { r.in.add(p.id); this.#raceShow(); } return; }
      case 'finish': { const r = this.race; if (r?.phase === 'go' && r.in.has(p.id) && !r.done.some((d) => d.id === p.id) && dist(p, r) < 130) { r.done.push({ id: p.id, ms: Math.max(0, now - r.at) }); if (r.done.length === 1) p.wins++; this.#raceShow(); this.all({ k: 'score', p: this.#card(p) }); } return; }
      case 'ping': return this.send(p, { k: 'pong', t: num(m.t, 0, 1e15), wall: now });
    }
  }
  #seats(v) { this.all({ k: 'seat', id: v.id, seats: v.seats, owner: v.owner }); }
  #stand(p, v) {
    v.seats[p.seat] = 0; const was = p.seat; p.ride = 0; p.seat = 0; p.buf = null; v.idle = this.clock(); if (this.race) this.#drop(p.id);
    if (was === 0) { const next = v.seats.findIndex(Boolean); if (next > 0) { const o = this.people.get(v.seats[next]); v.seats[next] = 0; v.seats[0] = o.id; v.owner = o.id; o.seat = 0; } } // a passenger takes the wheel
    this.#seats(v);
  }
  #wreck(v, p, m = {}) {
    const riders = v.seats.filter(Boolean); v.alive = false; v.owner = 0; v.back = this.clock() + LIMITS.wreckBack; v.flying = false; v.seats.fill(0);
    const by = this.people.get(m.by | 0), killer = by && by !== p && riders.includes(p?.id) ? by : null; if (killer) killer.kills++;
    for (const id of riders) { const o = this.people.get(id); if (!o) continue; o.ride = 0; o.seat = 0; o.buf = null; o.deaths++; if (this.race) this.#drop(id); }
    this.all({ k: 'wreck', id: v.id, riders, by: killer ? killer.id : 0, how: ['shot', 'sunk', 'splash', 'crash', 'wreck'].includes(m.how) ? m.how : 'crash', at: [v.x, v.y, v.z].map((n) => +n.toFixed(1)), back: LIMITS.wreckBack, cards: [...riders, killer?.id].map((id) => this.people.get(id)).filter(Boolean).map((o) => this.#card(o)) });
  }

  // ---------- races ----------
  #cls(p) { const v = p.ride && p.seat === 0 && this.cars[p.ride - 1]; return v ? CLASS[v.kind] : ''; }
  #raceCard() { const r = this.race; return r && { host: r.host, cls: r.cls, x: r.x, z: r.z, label: r.label, phase: r.phase, in: [...r.in], done: r.done, left: Math.max(0, r.at - this.clock()) }; }
  #raceShow() { this.all({ k: 'race', r: this.#raceCard() }); }
  #raceStart(p, m, now) { const cls = this.#cls(p); if (this.race || !cls) return this.send(p, { k: 'no', why: this.race ? 'race' : 'norace' }); this.race = { host: p.id, cls, x: num(m.x, -40000, 40000), z: num(m.z, -40000, 40000), label: clean(m.label, 24) || 'THE MARKER', phase: 'lobby', at: now + LIMITS.lobby, in: new Set([p.id]), done: [] }; this.#raceShow(); }
  #drop(id) { const r = this.race; if (r.in.has(id) && !r.done.some((d) => d.id === id)) { r.in.delete(id); this.#raceShow(); } }
  #raceTick(now) {
    const r = this.race; if (!r.in.size) { this.race = null; return this.#raceShow(); }
    if (r.phase === 'lobby' && now >= r.at) { r.phase = 'count'; r.at = now + LIMITS.count; this.#raceShow(); } else if (r.phase === 'count' && now >= r.at) { r.phase = 'go'; r.at = now; this.#raceShow(); }
    else if (r.phase === 'go' && (r.done.length >= r.in.size || now - r.at > LIMITS.raceMax)) { r.phase = 'over'; r.at = now + 9e3; this.#raceShow(); } else if (r.phase === 'over' && now >= r.at) { this.race = null; this.#raceShow(); }
  }
}
