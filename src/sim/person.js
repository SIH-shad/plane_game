// You, on foot: walk, run, jump, swim, climb the hills, and float down on a parachute.
import { Vector3 } from 'three';
import { clamp, ease, wrapPi } from './noise.js';

export const FOOT = { walk: 3.6, run: 9.5, swim: 3.4, swimFast: 6, jump: 8.2, gravity: 22, chute: 5.5 };

export class Person {
  constructor(x, y, z, heading = 0) { this.kind = 'foot'; this.pos = new Vector3(x, y, z); this.prevPos = this.pos.clone(); this.vel = new Vector3(); this.heading = heading; this.stride = 0; this.state = 'stand'; this.air = 0; this.speed = 0; this.carry = 0; }
  place(x, y, z, heading) { this.pos.set(x, y, z); this.prevPos.copy(this.pos); this.vel.set(0, 0, 0); if (heading !== undefined) this.heading = heading; this.air = 0; this.state = 'stand'; }

  // inp: x right, y forward, run, jump, yaw = where the camera looks
  step(dt, inp, solids) {
    const p = this.pos, v = this.vel, w = solids.world; this.prevPos.copy(p);
    const wet = w.height(p.x, p.z) < -1.15 && p.y < 0.35, chute = this.state === 'chute';
    const run = inp.run && !this.carry, len = Math.min(1, Math.hypot(inp.x, inp.y)), a = Math.atan2(inp.x, inp.y) + inp.yaw;
    let top = wet ? (inp.run ? FOOT.swimFast : FOOT.swim) : run ? FOOT.run : FOOT.walk; if (chute) top = 10;
    if (!wet && !chute && this.air < 0.1) { // hills slow you down, a little
      const up = (w.ground(p.x + Math.sin(a) * 2, p.z - Math.cos(a) * 2) - w.ground(p.x, p.z)) / 2; top *= clamp(1.05 - up * 0.45, 0.42, 1.15); }
    const k = ease(wet ? 3 : chute ? 1.2 : this.air > 0.1 ? 1.6 : 11, dt), sx = Math.sin(a) * len * top, sz = -Math.cos(a) * len * top;
    v.x += (sx - v.x) * k; v.z += (sz - v.z) * k;
    if (len > 0.05) this.heading += wrapPi(a - this.heading) * ease(chute ? 3 : 12, dt);
    p.x += v.x * dt; p.z += v.z * dt; solids.push(p, 0.38, 1.8); if (!this.air) solids.rail(p, 0.7);
    if (wet) { const rest = -1.05; v.y += ((rest - p.y) * 9 - v.y) * ease(7, dt); if (inp.jump) v.y = Math.min(v.y + 20 * dt, 3); p.y += v.y * dt; this.state = 'swim'; this.air = 0; if (inp.jump || len > 0.6) this.#edge(p, solids); }
    else {
      v.y -= FOOT.gravity * dt; if (chute) v.y = Math.max(v.y, -FOOT.chute); p.y += v.y * dt;
      const f = solids.floor(p.x, this.prevPos.y, p.z), held = this.air === 0 && v.y <= 0 && p.y - f < 0.45;
      if (p.y <= f || held) { p.y = f; v.y = 0; this.air = 0; if (chute || this.state === 'fall') this.state = 'stand'; if (inp.jump) { v.y = FOOT.jump; this.air = 0.12; p.y += 0.03; } }
      else { this.air += dt; if (!chute) this.state = v.y < -15 && p.y - f > 9 ? 'chute' : 'fall'; }
    }
    this.speed = Math.hypot(v.x, v.z); this.stride += this.speed * dt * (wet ? 1.5 : this.speed > 6 ? 1.15 : 1.75);
    if (!this.air && !wet) this.state = this.speed > 0.4 ? (this.speed > 5.5 ? 'run' : 'walk') : 'stand';
  }
  // Climb out of the water on to docks and boats' edges
  #edge(p, solids) { const f = solids.floor(p.x + Math.sin(this.heading) * 0.9, 2.8, p.z - Math.cos(this.heading) * 0.9, 0); if (f > 0.4 && f < 2.9) { p.x += Math.sin(this.heading) * 0.9; p.z -= Math.cos(this.heading) * 0.9; p.y = f; this.vel.y = 0; } }
}
