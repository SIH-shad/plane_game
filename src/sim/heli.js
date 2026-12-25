// The fighter helicopter. It hangs in the air when you let go, so you can stop and aim.
import { Vector3, Quaternion } from 'three';
import { Flight } from './flight.js';
import { clamp, ease } from './noise.js';

export const HELI = { heli: true, wheels: 1.55, tank: 700, maxSpeed: 86, minSpeed: 0, lift: 0, cruise: 0, landSpeed: 0, fast: 62, back: 24, side: 24, climb: 15, sink: 11, turn: 1.3 };
const _q = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), _p = new Vector3();

export class Heli extends Flight {
  constructor(x, y, z, heading = 0, spec = HELI, landed = true) { super(x, y, z, heading, spec, landed); this.vel.set(0, 0, 0); this.speed = 0; this.aim = 0; this.spinRate = 0; this.lean = 0; this.tip = 0; this.stick.lift = 0; this.gearDown = true; this.gear = 1; }

  // The gun and rockets follow your aim, not the tilt of the body.
  forward(out) { const c = Math.cos(this.aim); return out.set(Math.sin(this.heading) * c, Math.sin(this.aim), -Math.cos(this.heading) * c); }

  // input: x turn, y forward or back, yaw sideways, lift up or down, aim gun up or down
  step(dt, input, world, solids) {
    this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat); const S = this.spec, s = this.stick, p = this.pos, v = this.vel, k = ease(8, dt);
    s.x += (clamp(input.x || 0, -1, 1) - s.x) * k; s.y += (clamp(input.y || 0, -1, 1) - s.y) * k; s.yaw += (clamp(input.yaw || 0, -1, 1) - s.yaw) * k; s.lift += (clamp(input.lift || 0, -1, 1) - s.lift) * k;
    this.boost += ((input.boost && !this.dead ? 1 : 0) - this.boost) * ease(3, dt); this.touch = Math.max(0, this.touch - dt * 1.5); this.brake = 0;
    this.aim += (clamp((input.aim || 0) * 0.62 - 0.03, -0.65, 0.4) - this.aim) * ease(9, dt);

    if (this.landed) {
      this.throttle += ((this.dead ? 0 : s.lift > 0.1 ? 1 : 0.22) - this.throttle) * ease(1.7, dt); v.set(0, 0, 0); this.speed = 0; this.turning = 0;
      const h = this.heading, f = Math.sin(h), c = Math.cos(h), g = (a, b) => world.ground(p.x + f * a + c * b, p.z - c * a + f * b), flat = solids && solids.floor(p.x, p.y, p.z, 1) > world.ground(p.x, p.z) + 0.4;
      this.#pose(flat ? 0 : Math.atan2(g(2, 0) - g(-2, 0), 4), flat ? 0 : Math.atan2(g(0, 1.4) - g(0, -1.4), 2.8), ease(8, dt));
      if (s.lift > 0.2 && this.throttle > 0.72) { this.landed = false; v.y = 1.5; p.y += 0.12; }
      return;
    }
    this.throttle += ((this.dead ? 0 : 0.55 + Math.abs(s.lift) * 0.2 + Math.abs(s.y) * 0.2) - this.throttle) * ease(2, dt);
    this.turning = (this.turning || 0) + (s.x * S.turn * (this.dead ? 0.5 : 1) - (this.turning || 0)) * ease(5, dt); this.heading += this.turning * dt;
    const under = solids ? solids.floor(p.x, p.y - S.wheels, p.z, 2) : world.surface(p.x, p.z), gapY = Math.max(0, p.y - S.wheels - under), down = s.lift < -0.25 && !this.dead, slow = down ? clamp((gapY - 1) / 45, 0, 1) : 1; // going down also slows you down, so you always arrive gently
    const f = Math.sin(this.heading), c = Math.cos(this.heading), top = S.fast + this.boost * (S.maxSpeed - S.fast), go = (s.y > 0 ? s.y * top : s.y * S.back) * (this.dead ? 0.35 : slow), side = s.yaw * S.side * (this.dead ? 0.3 : slow);
    const m = ease(down ? 1.25 + (1 - slow) * 1.6 : Math.abs(s.y) + Math.abs(s.yaw) > 0.08 ? 0.95 : 1.25, dt); v.x += (f * go + c * side - v.x) * m; v.z += (-c * go + f * side - v.z) * m;
    let up = this.dead ? -9.5 : s.lift > 0 ? s.lift * S.climb : s.lift * S.sink; const flat = Math.hypot(v.x, v.z), sea = world.height(p.x, p.z) < -0.4;
    // Easy flying: skim over hills and waves instead of into them. Slow down to land.
    if (this.easy && !this.dead) for (const t of [0.5, 1.2, 2.2, 3.4]) { const h = world.surface(p.x + v.x * t, p.z + v.z * t), room = down ? (flat > 7 ? 1 + flat * 0.12 : sea ? 3 : -9) : flat > 13 ? 7 + flat * 0.05 : sea ? 3 : -9; const need = (h + room + S.wheels - p.y) / t; if (need > up) up = Math.min(24, need * 1.15); }
    if (!this.dead) up = Math.max(up, -(1.1 + gapY * 0.6)); // soft landing on whatever is below: ground, roof or deck
    const steep = under < world.ground(p.x, p.z) + 0.4 && world.steep(p.x, p.z) > (this.easy ? 0.85 : 0.65); this.noLand = steep && down && gapY < 9; if (this.noLand && this.easy) up = Math.max(up, (1.5 - gapY) * 1.5);
    v.y += (up - v.y) * ease(this.dead ? 1.4 : gapY < 6 && v.y < up ? 7 : 2.8, dt); p.addScaledVector(v, dt); if (p.y > 1800) p.y = 1800;
    if (solids) { _p.copy(p); _p.y -= 1; if (solids.push(_p, 2.6, 2.4, 0.2, null, false) > 0) { if (flat > 20) { this.crash = 'crash'; return; } p.x = _p.x; p.z = _p.z; v.x *= 0.4; v.z *= 0.4; } }

    const along = v.x * f - v.z * c, across = v.x * c + v.z * f; this.speed = v.length();
    this.#pose(clamp(-along / S.fast * 0.17 - (go - along) / S.fast * 0.3, -0.42, 0.34), -clamp(this.turning * along / S.fast * 0.5 + across / S.side * 0.10 + (side - across) / S.side * 0.24, -0.5, 0.5), ease(4.5, dt)); this.g = 1;

    const floor = solids ? solids.floor(p.x, p.y - S.wheels, p.z, 2) : world.surface(p.x, p.z); if (p.y > floor + S.wheels) return;
    if (sea && floor < 0.5) { if (this.easy && !this.dead) { p.y = floor + S.wheels + 0.1; v.y = Math.max(0, v.y); } else this.crash = 'splash'; return; }
    if (v.y < (this.dead ? -13 : -10) || flat > 17 || (steep && !this.easy)) { this.crash = 'crash'; return; }
    if (steep && !this.dead) { p.y = floor + S.wheels + 0.05; v.y = Math.max(0, v.y); return; }
    this.landed = true; this.touch = Math.min(1, 0.25 - v.y / 14); p.y = floor + S.wheels; v.set(0, 0, 0);
  }
  #pose(pitch, right, k) { this.tip += (pitch - this.tip) * k; this.lean += (right - this.lean) * k; const h = this.heading; this.quat.setFromAxisAngle(Y, -h).multiply(_q.setFromAxisAngle(X, this.tip)).multiply(_q.setFromAxisAngle(Z, this.lean)); this.sync(); this.heading = h; }
}
