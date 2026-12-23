// Rules of the game: who is flying, bullets, missiles, damage, score, enemy pilots.
// Still no graphics. It reports what happened through `events`, and the renderer
// and the sound code react to those.
import { Vector3, Quaternion } from 'three';
import { Flight, emptyInput } from './flight.js';

export const RULES = {
  gunRate: 18, bulletSpeed: 950, bulletLife: 1.5, bulletDamage: 8, bulletRadius: 9,
  missileMax: 4, missileReload: 7, missileSpeed: 560, missileTurn: 1.7, missileLife: 9,
  lockRange: 3200, lockCone: 0.30, lockTime: 1.1,
  enemies: 3, respawn: 3.2,
};
const STEP = 1 / 120;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _f = new Vector3();
const _q = new Quaternion(), _m = new Quaternion();
let nextId = 1;

export class Pilot {
  constructor(name, team, flight, bot) {
    this.id = nextId++; this.name = name; this.team = team; this.flight = flight;
    this.bot = bot; this.input = emptyInput();
    this.hp = 100; this.alive = true; this.deadFor = 0; this.sinceHit = 99; this.shield = bot ? 0 : 4; // seconds you cannot be hurt after take-off
    this.gunHeat = 0; this.gunSide = 1; this.missiles = RULES.missileMax; this.reload = 0;
    this.target = null; this.lock = 0; this.kills = 0; this.deaths = 0; this.missileHeld = false;
    this.mind = { t: 0, mode: 'patrol', heading: Math.random() * 6.28, alt: 320, skill: 0.5 + Math.random() * 0.5, jink: 0 };
  }
}

const NAMES = ['VIPER', 'RAVEN', 'COBRA', 'GHOST', 'TALON', 'EMBER', 'ONYX', 'HAVOC', 'MIRAGE', 'JACKAL'];

export class Game {
  constructor(world) {
    this.world = world;
    this.pilots = []; this.bullets = []; this.missiles = []; this.events = [];
    this.time = 0; this.left = 0;
    const s = world.spawn;
    this.player = new Pilot('YOU', 0, new Flight(s.x, 130, s.z, s.heading), false);
    this.pilots.push(this.player);
    this.fighting = false; // enemies only appear once you take off
  }

  startFight() {
    this.fighting = true;
    for (let i = 0; i < RULES.enemies; i++) this.#spawnEnemy(2200 + i * 900);
  }

  #spawnEnemy(dist) {
    const p = this.player.flight;
    const a = p.heading + (Math.random() - 0.5) * 2.2;
    const x = p.pos.x + Math.sin(a) * dist, z = p.pos.z - Math.cos(a) * dist;
    const y = Math.max(260, this.world.surface(x, z) + 200) + Math.random() * 180;
    const used = this.pilots.map((o) => o.name);
    const free = NAMES.filter((n) => !used.includes(n));
    const e = new Pilot(free[Math.floor(Math.random() * free.length)] || 'BANDIT', 1, new Flight(x, y, z, a + Math.PI + (Math.random() - 0.5)), true);
    this.pilots.push(e);
  }

  // Call once per drawn frame. Flight always advances in equal small steps, which
  // keeps the controls identical on a 60 Hz laptop and a 144 Hz monitor.
  update(dt) {
    this.left = Math.min(this.left + dt, 0.1);
    while (this.left >= STEP) { this.#tick(STEP); this.left -= STEP; }
    this.blend = this.left / STEP;
  }

  #tick(dt) {
    this.time += dt;
    for (const p of this.pilots) {
      if (!p.alive) { p.deadFor += dt; continue; }
      if (p.bot) this.#think(p, dt);
      p.flight.step(dt, p.input, this.world);
      p.sinceHit += dt; p.shield = Math.max(0, p.shield - dt);
      if (p.sinceHit > 6 && p.hp < 100) p.hp = Math.min(100, p.hp + 9 * dt);
      const f = p.flight, ground = this.world.surface(f.pos.x, f.pos.z);
      if (f.pos.y < ground + 1.5) { this.#kill(p, null, ground < 0.5 ? 'splash' : 'crash'); continue; }
      if (f.pos.y > 3000) f.pos.y = 3000;
      this.#weapons(p, dt);
    }
    this.#flyBullets(dt);
    this.#flyMissiles(dt);

    const me = this.player;
    if (!me.alive && me.deadFor > RULES.respawn) this.#respawn(me);
    for (let i = this.pilots.length - 1; i > 0; i--) if (!this.pilots[i].alive && this.pilots[i].deadFor > 2) {
      this.pilots.splice(i, 1);
      if (this.fighting) this.#spawnEnemy(2600 + Math.random() * 1200);
    }
  }

  #respawn(p) {
    const f = p.flight, x = f.pos.x, z = f.pos.z;
    const y = this.world.surface(x, z) + 380;
    const easy = f.easy;
    p.flight = new Flight(x, y, z, f.heading); p.flight.easy = easy;
    p.hp = 100; p.alive = true; p.deadFor = 0; p.missiles = RULES.missileMax; p.lock = 0; p.sinceHit = 99; p.shield = 4;
    this.events.push({ type: 'respawn', pilot: p });
  }

  #weapons(p, dt) {
    p.gunHeat -= dt;
    const f = p.flight; f.forward(_f);
    if (p.input.gun && p.gunHeat <= 0) {
      p.gunHeat = (p.bot ? 2 : 1) / RULES.gunRate; p.gunSide *= -1;
      const from = new Vector3(p.gunSide * 1.7, 0.1, -5).applyQuaternion(f.quat).add(f.pos);
      const dir = _f.clone();
      // A little help: shots bend toward a target you are nearly on.
      const t = p.target;
      if (t && t.alive) {
        this.aimPoint(p, t, _a); _a.sub(from).normalize();
        if (!p.bot && Math.acos(clamp(_a.dot(_f), -1, 1)) < 0.055) dir.lerp(_a, 0.8).normalize();
      }
      const spread = p.bot ? 0.03 * (1.4 - p.mind.skill) : 0.0022;
      dir.x += (Math.random() - 0.5) * spread; dir.y += (Math.random() - 0.5) * spread; dir.z += (Math.random() - 0.5) * spread;
      this.bullets.push({ pos: from, prev: from.clone(), vel: dir.multiplyScalar(RULES.bulletSpeed).add(f.vel), life: RULES.bulletLife, by: p });
      this.events.push({ type: 'gun', pilot: p });
    }

    // Pick whoever is closest to the middle of your view, then build up a missile lock.
    let best = null, bestScore = 1e9;
    for (const o of this.pilots) {
      if (o.team === p.team || !o.alive) continue;
      _a.copy(o.flight.pos).sub(f.pos); const d = _a.length(); if (d > 6000) continue;
      const off = Math.acos(clamp(_a.dot(_f) / d, -1, 1));
      const score = off + d / 9000 - (o === p.target ? 0.12 : 0);
      if (off < 1.1 && score < bestScore) { bestScore = score; best = o; }
    }
    if (best !== p.target) { p.target = best; p.lock = 0; }
    if (!p.bot) {
      let ok = false;
      if (best) {
        _a.copy(best.flight.pos).sub(f.pos); const d = _a.length();
        ok = d < RULES.lockRange && Math.acos(clamp(_a.dot(_f) / d, -1, 1)) < RULES.lockCone;
      }
      const was = p.lock;
      p.lock = clamp(p.lock + (ok ? dt / RULES.lockTime : -dt * 2), 0, 1);
      if (was < 1 && p.lock === 1) this.events.push({ type: 'locked', pilot: p });
      if (p.missiles < RULES.missileMax) { p.reload += dt; if (p.reload > RULES.missileReload) { p.reload = 0; p.missiles++; } }
      if (p.input.missile && !p.missileHeld && p.missiles > 0) {
        p.missiles--; const side = p.missiles % 2 ? 1 : -1;
        this.missiles.push({
          pos: new Vector3(side * 4, -1.2, 0).applyQuaternion(f.quat).add(f.pos), quat: f.quat.clone(),
          speed: f.speed + 60, target: p.lock === 1 ? best : null, life: RULES.missileLife, by: p, age: 0,
        });
        this.events.push({ type: 'missile', pilot: p });
      }
      p.missileHeld = p.input.missile;
    }
  }

  // Where to shoot so the bullet and the target arrive together.
  aimPoint(p, t, out) {
    const d = out.copy(t.flight.pos).distanceTo(p.flight.pos);
    const time = d / RULES.bulletSpeed;
    _c.copy(t.flight.vel).sub(p.flight.vel);
    return out.addScaledVector(_c, time);
  }

  #flyBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.prev.copy(b.pos); b.pos.addScaledVector(b.vel, dt); b.life -= dt;
      let gone = b.life <= 0;
      if (!gone && b.pos.y < 320) {
        const g = this.world.surface(b.pos.x, b.pos.z);
        if (b.pos.y < g) { gone = true; this.events.push({ type: g < 0.5 ? 'plop' : 'dust', pos: b.pos.clone().setY(g + 1) }); }
      }
      if (!gone) for (const p of this.pilots) {
        if (!p.alive || p.team === b.by.team) continue;
        if (b.pos.distanceToSquared(p.flight.pos) < RULES.bulletRadius ** 2) {
          gone = true; this.#hurt(p, RULES.bulletDamage * (b.by.bot ? 0.7 : 1), b.by, b.pos); break;
        }
      }
      if (gone) this.bullets.splice(i, 1);
    }
  }

  #flyMissiles(dt) {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.age += dt; m.life -= dt; m.speed += (RULES.missileSpeed - m.speed) * (1 - Math.exp(-1.6 * dt));
      if (m.target?.alive && m.age > 0.25) {
        _a.copy(m.target.flight.pos); const d = _a.distanceTo(m.pos);
        _a.addScaledVector(m.target.flight.vel, Math.min(1.5, d / m.speed)).sub(m.pos).normalize();
        _b.set(0, 0, -1).applyQuaternion(m.quat);
        const off = Math.acos(clamp(_a.dot(_b), -1, 1));
        if (off > 1.5) m.target = null; // out-turned: the missile gives up
        else if (off > 1e-4) { _q.setFromUnitVectors(_b, _a); m.quat.premultiply(_m.identity().slerp(_q, Math.min(1, RULES.missileTurn * dt / off))); }
        if (d < 14) { this.#hurt(m.target, 100, m.by, m.pos); this.missiles.splice(i, 1); continue; }
      }
      m.pos.addScaledVector(_b.set(0, 0, -1).applyQuaternion(m.quat), m.speed * dt);
      const g = this.world.surface(m.pos.x, m.pos.z);
      if (m.life <= 0 || m.pos.y < g) { this.events.push({ type: 'boom', pos: m.pos.clone(), size: 0.6 }); this.missiles.splice(i, 1); }
    }
  }

  #hurt(p, amount, by, at) {
    if (p.shield > 0) return;
    p.hp -= amount; p.sinceHit = 0;
    this.events.push({ type: 'hit', pilot: p, by, pos: at.clone() });
    if (p.bot && p.mind.mode !== 'evade' && Math.random() < 0.35) { p.mind.mode = 'evade'; p.mind.t = 2.5 + Math.random() * 2; }
    if (p.hp <= 0) this.#kill(p, by, 'shot');
  }

  #kill(p, by, how) {
    if (!p.alive) return;
    p.alive = false; p.deadFor = 0; p.hp = 0; p.deaths++;
    if (by) by.kills++;
    this.events.push({ type: 'kill', pilot: p, by, how, pos: p.flight.pos.clone() });
  }

  // Enemy pilots fly with the same stick you have. They only choose where to point it.
  #think(p, dt) {
    const m = p.mind, f = p.flight, inp = p.input, me = this.player, w = this.world;
    m.t -= dt;
    _a.copy(me.flight.pos).sub(f.pos); const d = _a.length();
    const bearing = Math.atan2(_a.x, -_a.z), front = Math.abs(wrapPi(bearing - f.heading));
    if (m.t <= 0) {
      m.t = 2 + Math.random() * 3; m.jink = Math.random() * 2 - 1;
      if (me.alive && d < 3800 && Math.random() < 0.35 + m.skill * 0.45) m.mode = 'chase';
      else { m.mode = 'patrol'; m.heading = d > 4500 ? bearing : f.heading + (Math.random() - 0.5) * 1.8; m.alt = 220 + Math.random() * 420; }
    }
    if (m.mode === 'chase' && d < 260 && front > 1) { m.mode = 'evade'; m.t = 2.5; }
    let wantH = m.heading, wantP = 0;
    inp.boost = false; inp.brake = false; inp.gun = false; inp.throttle = 0.55;
    if (m.mode === 'chase' && me.alive) {
      this.aimPoint(p, me, _b).sub(f.pos);
      // Human-like wobble: the worse the pilot, the wider they swing around you.
      const miss = d * 0.032 * (1.35 - m.skill);
      _b.x += Math.sin(this.time * 0.9 + p.id * 3) * miss; _b.y += Math.sin(this.time * 1.3 + p.id) * miss * 0.6;
      wantH = Math.atan2(_b.x, -_b.z); wantP = Math.atan2(_b.y, Math.hypot(_b.x, _b.z));
      inp.throttle = d > 900 ? 0.95 : 0.6; inp.brake = d < 320 && front < 0.6;
      const off = Math.acos(clamp(_b.normalize().dot(f.forward(_f)), -1, 1));
      // Only one enemy attacks at a time; the others position themselves.
      if (!this.attacker?.alive || this.attacker.mind.mode !== 'chase' || this.time > this.attackEnds) {
        if (d < 1200 && front < 0.5 && p !== this.attacker) { this.attacker = p; this.attackEnds = this.time + 5; }
      }
      inp.gun = this.attacker === p && d < 800 && off < 0.09 && Math.sin(this.time * 2.4 + p.id) > 0;
      if (f.pos.y > 1300) wantP = Math.min(wantP, 0);
    } else if (m.mode === 'evade') {
      wantH = f.heading + (m.jink > 0 ? 1.6 : -1.6); wantP = m.jink * 0.5; inp.boost = true;
    } else {
      wantP = clamp((m.alt + w.surface(f.pos.x, f.pos.z) - f.pos.y) / 500, -0.35, 0.35);
    }
    // Stay out of the hills.
    let need = -1;
    for (const t of [1, 2, 3.2]) {
      const g = w.surface(f.pos.x + f.vel.x * t, f.pos.z + f.vel.z * t) + 55;
      need = Math.max(need, Math.atan2(g - f.pos.y, f.speed * t));
    }
    wantP = Math.max(wantP, need);
    const lag = 1.6 + m.skill;
    inp.x = clamp(wrapPi(wantH - f.heading) * lag, -1, 1);
    inp.y = clamp((wantP - f.pitch) * 2.6, -1, 1);
  }
}
