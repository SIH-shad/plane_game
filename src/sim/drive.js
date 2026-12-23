// Cars, jeeps, speedboats and the ship.
import { Vector3, Quaternion, Matrix4 } from 'three';
import { clamp, ease } from './noise.js';

export const KINDS = {
  car:  { label: 'CAR', land: true, road: 52, dirt: 21, power: 15, turn: 1.9, radius: 1.5, tank: 420, fuel: 'car', reach: 4.2, seats: [[-0.42, 0.42, 0.1], [0.42, 0.42, 0.1], [-0.42, 0.42, 0.95], [0.42, 0.42, 0.95]] },
  jeep: { label: 'JEEP', land: true, road: 38, dirt: 31, power: 17, turn: 2.0, radius: 1.5, tank: 520, fuel: 'car', reach: 4.2, seats: [[-0.4, 0.95, 0.35], [0.4, 0.95, 0.35], [-0.4, 0.95, 1.35], [0.4, 0.95, 1.35]] },
  boat: { label: 'SPEEDBOAT', sea: true, top: 32, power: 11, turn: 1.25, radius: 2, draft: 0.9, nose: 3.4, tank: 520, fuel: 'boat', reach: 7, seats: [[0, 0.75, 0.35], [-0.45, 0.95, 1.0], [0.45, 0.95, 1.0], [0, 0.72, 2.0]] },
  ship: { label: 'SHIP', sea: true, top: 15, power: 1.7, turn: 0.2, radius: 5.5, draft: 3.6, nose: 34, tank: 1800, fuel: 'boat', reach: 16, seats: [] },
};
const _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), _m = new Matrix4(), _q = new Quaternion();

export class Craft {
  constructor(kind, x, y, z, heading) {
    this.kind = kind; this.spec = KINDS[kind]; this.pos = new Vector3(x, y, z); this.prevPos = this.pos.clone(); this.quat = new Quaternion(); this.prevQuat = new Quaternion(); this.vel = new Vector3();
    this.home = { x, y, z, heading }; this.fuel = 1; this.hp = 100; this.alive = true; this.paint = 0; this.reset();
  }
  reset() { const h = this.home; this.pos.set(h.x, h.y, h.z); this.heading = h.heading; this.speed = 0; this.vel.set(0, 0, 0); this.steer = 0; this.gas = 0; this.air = false; this.flooded = false; this.idle = 0; this.fuel = 1; this.hp = 100; this.alive = true; this.quat.setFromAxisAngle(_y.set(0, 1, 0), -h.heading); this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat); this.bump = 0; this.lean = 0; this.time = Math.random() * 9;
    if (this.kind === 'ship') { this.hull = this.hull || [{ hx: 6, hz: 33, y0: -4, y1: 4.6, type: 'ship' }, { hx: 4.4, hz: 6.5, y0: 3, y1: 13.5, type: 'ship', back: 13 }, ...[[-2.4, -13], [2.4, -13], [-2.4, -6.5], [2.4, -6.5]].map(([side, back]) => ({ hx: 1.8, hz: 2.9, y0: 4, y1: 7.1, type: 'ship', side, back }))]; this.#hull(); } }
  #hull() { const s = Math.sin(this.heading), c = Math.cos(this.heading); for (const b of this.hull || []) { const k = b.back || 0, q = b.side || 0; b.x = this.pos.x - s * k + c * q; b.z = this.pos.z + c * k + s * q; b.c = c; b.s = s; } }

  // Set by hand, for things driven on someone else's computer
  sync(dt) {
    const x = 2 * (this.quat.x * this.quat.z + this.quat.w * this.quat.y), z = 1 - 2 * (this.quat.x ** 2 + this.quat.y ** 2); this.heading = Math.atan2(-x, z); const s = Math.sin(this.heading), c = Math.cos(this.heading);
    this.speed = this.vel.x * s - this.vel.z * c; this.slide = Math.abs(this.vel.x * c + this.vel.z * s); this.time += dt; if (this.hull) this.#hull();
  }

  // inp: x steer, y gas or brake, brake = handbrake, boost
  step(dt, inp, solids) {
    this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat); this.bump = Math.max(0, this.bump - dt * 3); this.time += dt;
    this.steer += (inp.x - this.steer) * ease(this.spec.land ? 7 : 4, dt); this.gas += (inp.y - this.gas) * ease(8, dt);
    this.spec.land ? this.#roll(dt, inp, solids) : this.#sail(dt, inp, solids);
  }

  #roll(dt, inp, solids) {
    const S = this.spec, w = solids.world, p = this.pos, v = this.vel, road = w.roadGap(p.x, p.z) < 6.2 || p.y > w.ground(p.x, p.z) + 1.5, dead = this.fuel <= 0 || this.flooded;
    const top = (road ? S.road : S.dirt) * (inp.boost ? 1.15 : 1), g = dead ? 0 : this.gas; this.onRoad = road;
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    if (!this.air) {
      const slope = (w.ground(p.x + s * 2.5, p.z - c * 2.5) - w.ground(p.x - s * 2.5, p.z + c * 2.5)) / 5;
      if (g > 0) this.speed += (this.speed < 0 ? 26 : S.power * (inp.boost ? 1.25 : 1) * Math.max(0, 1 - this.speed / top)) * g * dt; else if (g < 0) this.speed += (this.speed > 0.5 ? 30 : S.power * 0.6 * Math.max(0, 1 + this.speed / 11)) * g * dt;
      this.speed *= Math.exp(-(0.12 + (this.speed > top ? 1.1 : 0) + (inp.brake ? 1.1 : 0) + (Math.abs(g) < 0.05 ? 0.35 : 0)) * dt); if (p.y < w.height(p.x, p.z) + 2) this.speed -= clamp(slope, -0.8, 0.8) * 7.5 * dt * (Math.abs(this.speed) < 0.6 && !g ? 0 : 1);
      const grip = Math.min(1, Math.abs(this.speed) / 7) * Math.sign(this.speed);
      this.heading += this.steer * S.turn * grip / (1 + Math.abs(this.speed) / 24) * (inp.brake ? 1.55 : 1) * dt;
      // Tyres pull your path round to where the car points. Less grip means a slide.
      const hold = ease(inp.brake ? 1.5 : road ? 7.5 : 4.2, dt); v.x += (Math.sin(this.heading) * this.speed - v.x) * hold; v.z += (-Math.cos(this.heading) * this.speed - v.z) * hold;
    }
    this.slide = Math.abs(v.x * c + v.z * s);
    p.x += v.x * dt; p.z += v.z * dt; const was = Math.hypot(v.x, v.z), hit = Math.max(solids.push(p, S.radius, 1.6, 0.6), this.air ? 0 : solids.rail(p, 1.5));
    if (hit > 0.002) { const ax = (p.x - this.prevPos.x) / dt, az = (p.z - this.prevPos.z) / dt, now = Math.min(was, Math.hypot(ax, az)); v.x = ax * now / (Math.hypot(ax, az) || 1); v.z = az * now / (Math.hypot(ax, az) || 1); if (was - now > 6) this.bump = Math.min(1, (was - now) / 26); this.speed = clamp((v.x * Math.sin(this.heading) - v.z * Math.cos(this.heading)) * 0.9, -20, 60); }
    const deep = -w.height(p.x, p.z), high = p.y > 1.5; if (deep > 0.5 && !high) { this.speed *= Math.exp(-Math.min(5, deep * 2.4) * dt); if (deep > 1.7) this.flooded = true; } else if (deep < 0 && this.flooded) this.flooded = false;
    const f = solids.floor(p.x, this.prevPos.y, p.z, 1.1, true), rise = (f - this.prevPos.y) / dt;
    v.y -= 21 * dt; const y = p.y + v.y * dt;
    if (y <= f || (!this.air && y - f < 0.12 + Math.abs(this.speed) * 0.012)) { if (this.air && v.y < -9) this.bump = Math.min(1, -v.y / 30); p.y = f; v.y = clamp(rise, -12, 11); this.air = false; } else { p.y = y; this.air = true; }
    // Sit flat on the slope
    const sn = Math.sin(this.heading), cn = Math.cos(this.heading), G = (a, b) => solids.floor(p.x + sn * a + cn * b, p.y, p.z - cn * a + sn * b, 1.1, true);
    if (!this.air) { _z.set(-sn * 2.6, G(-1.3, 0) - G(1.3, 0), cn * 2.6).normalize(); _x.set(cn * 1.8, G(0, 0.9) - G(0, -0.9), sn * 1.8).normalize(); } else { _z.set(-sn, -clamp(v.y / 40, -0.35, 0.35), cn).normalize(); _x.set(cn, 0, sn); }
    _y.crossVectors(_z, _x).normalize(); _x.crossVectors(_y, _z).normalize(); this.quat.slerp(_q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)), ease(this.air ? 2.5 : 14, dt));
  }

  #sail(dt, inp, solids) {
    const S = this.spec, w = solids.world, p = this.pos, v = this.vel, g = this.fuel <= 0 ? 0 : this.gas, top = S.top * (inp.boost ? 1.25 : 1);
    this.speed += (g >= 0 ? S.power * g * Math.max(0, 1 - this.speed / top) : S.power * 0.8 * g * Math.max(0, 1 + this.speed / (top * 0.3))) * dt; this.speed *= Math.exp(-(this.kind === 'ship' ? 0.03 : 0.16) * (Math.abs(g) < 0.05 || inp.brake ? 2.2 : 0.4) * dt);
    this.heading += this.steer * S.turn * clamp(this.speed / (S.top * 0.28), -0.6, 1) * dt;
    const s = Math.sin(this.heading), c = Math.cos(this.heading), hold = ease(this.kind === 'ship' ? 0.9 : 2.2, dt); v.x += (s * this.speed - v.x) * hold; v.z += (-c * this.speed - v.z) * hold;
    p.x += v.x * dt; p.z += v.z * dt; let stuck = false;
    for (const k of this.kind === 'ship' ? [-1, -0.5, 0, 0.5, 1] : [-0.6, 0, 1]) {
      const x = p.x + s * S.nose * k, z = p.z - c * S.nose * k;
      if (w.height(x, z) > -S.draft) { // slide back to deeper water
        const gx = w.height(x + 5, z) - w.height(x - 5, z), gz = w.height(x, z + 5) - w.height(x, z - 5), L = Math.hypot(gx, gz) || 1, m = Math.min(4, 0.6 + Math.abs(this.speed)) * dt * 1.6; p.x -= gx / L * m; p.z -= gz / L * m; stuck = true; }
      _x.set(x, 0, z); const own = this.hull ? this.hull[0] : null; const others = solids.moving; if (this.hull) solids.moving = others.filter((b) => !this.hull.includes(b)); if (solids.push(_x, this.kind === 'ship' ? 5.5 : 1.3, 2, 0.1, own, false) > 0) { p.x += _x.x - x; p.z += _x.z - z; this.speed *= Math.exp(-3 * dt); } solids.moving = others;
    }
    if (stuck) { if (Math.abs(this.speed) > 9) this.bump = 0.4; this.speed *= Math.exp(-4 * dt); }
    this.aground = stuck;
    const big = this.kind === 'ship', t = this.time, plane = big ? 0 : clamp(this.speed / 20, 0, 1); p.y = big ? Math.sin(t * 0.5) * 0.12 : Math.sin(t * 1.7) * 0.10 + plane * 0.28;
    this.lean += (-this.steer * clamp(this.speed / 16, 0, 1) * (big ? 0.03 : 0.38) - this.lean) * ease(4, dt);
    _q.setFromAxisAngle(_y.set(0, 1, 0), -this.heading); this.quat.copy(_q).multiply(_q.setFromAxisAngle(_x.set(1, 0, 0), big ? Math.sin(t * 0.4) * 0.008 : plane * 0.10 + Math.sin(t * 2.3) * 0.022 * (1 + plane))).multiply(_q.setFromAxisAngle(_z.set(0, 0, 1), this.lean + Math.sin(t * 1.3) * (big ? 0.008 : 0.03)));
    this.#hull();
  }
}
