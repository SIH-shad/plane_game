// How a jet flies. Pure maths: state in, input in, new state out.
// The player, the enemy pilots and (later) a multiplayer server all use this.
import { Vector3, Quaternion } from 'three';

export const JET = {
  minSpeed: 95, cruise: 210, maxSpeed: 270, boostSpeed: 390, brakeSpeed: 80, // m/s
  bankMax: 1.28,        // radians of lean at full stick in easy mode
  turnRate: 0.62,       // radians/s at full lean
  pitchRate: 0.92,      // radians/s nose up or down
  climbLimit: 1.25,     // easy mode will not go steeper than this
  proRoll: 3.4, proPitch: 1.35, proYaw: 0.45,
};

export const emptyInput = () => ({ x: 0, y: 0, yaw: 0, throttle: 0.6, boost: false, brake: false, gun: false, missile: false });

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt); // same feel at any frame rate
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _f = new Vector3(), _u = new Vector3(), _r = new Vector3(), _q = new Quaternion(), _w = new Vector3();

export class Flight {
  constructor(x, y, z, heading = 0) {
    this.pos = new Vector3(x, y, z);
    this.quat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -heading);
    this.vel = new Vector3(Math.sin(heading), 0, -Math.cos(heading)).multiplyScalar(JET.cruise);
    this.speed = JET.cruise;
    this.rates = { p: 0, q: 0, r: 0 };   // roll, pitch, yaw speed
    this.stick = { x: 0, y: 0, yaw: 0 }; // smoothed input, also moves the tail fins
    this.g = 1; this.boost = 0; this.brake = 0; this.throttle = 0.6;
    this.easy = true;
    this.prevPos = this.pos.clone(); this.prevQuat = this.quat.clone();
    this.#readAngles();
  }

  #readAngles() {
    _f.set(0, 0, -1).applyQuaternion(this.quat);
    _r.set(1, 0, 0).applyQuaternion(this.quat);
    _u.set(0, 1, 0).applyQuaternion(this.quat);
    this.pitch = Math.asin(clamp(_f.y, -1, 1));
    this.heading = Math.atan2(_f.x, -_f.z);
    this.bank = Math.atan2(-_r.y, _u.y);
  }

  forward(out) { return out.set(0, 0, -1).applyQuaternion(this.quat); }

  // world is optional. With it, easy mode gently pulls you up before you hit the ground.
  step(dt, input, world) {
    this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
    const s = this.stick, k = ease(9, dt);
    s.x += (clamp(input.x, -1, 1) - s.x) * k;
    s.y += (clamp(input.y, -1, 1) - s.y) * k;
    s.yaw += (clamp(input.yaw, -1, 1) - s.yaw) * k;
    this.boost += ((input.boost ? 1 : 0) - this.boost) * ease(4, dt);
    this.brake += ((input.brake ? 1 : 0) - this.brake) * ease(5, dt);
    this.throttle = clamp(input.throttle, 0, 1);

    let p, q, r;
    // Slower jets turn tighter, so braking into a turn is worth it.
    const agile = clamp(1.25 - (this.speed - 120) / 520, 0.72, 1.25);
    if (this.easy) {
      const { bank, pitch } = this;
      let y = s.y;
      if (world) {
        const low = this.#groundAhead(world);
        if (low > 0) y = Math.max(y, low);
      }
      const bankTo = s.x * JET.bankMax;
      const dBank = clamp(wrapPi(bankTo - bank) * 4.6, -3.6, 3.6);
      const dHead = Math.sin(bank) * JET.turnRate * agile + s.yaw * 0.28;
      let dPitch = y * JET.pitchRate * agile;
      const room = dPitch > 0 ? JET.climbLimit - pitch : JET.climbLimit + pitch;
      dPitch *= clamp(room * 2.2, -1, 1);
      const cb = Math.cos(bank), sb = Math.sin(bank), cp = Math.cos(pitch), sp = Math.sin(pitch);
      p = dBank - dHead * sp;
      q = dPitch * cb + dHead * cp * sb;
      r = -dPitch * sb + dHead * cp * cb;
    } else {
      p = s.x * JET.proRoll;
      q = s.y * JET.proPitch * agile;
      r = s.yaw * JET.proYaw + Math.sin(this.bank) * Math.cos(this.pitch) * 0.07;
    }
    const a = ease(this.easy ? 13 : 9, dt), R = this.rates;
    R.p += (p - R.p) * a; R.q += (q - R.q) * a; R.r += (r - R.r) * a;

    _w.set(R.q, -R.r, -R.p);
    const ang = _w.length() * dt;
    if (ang > 1e-9) this.quat.multiply(_q.setFromAxisAngle(_w.normalize(), ang)).normalize();
    this.#readAngles();

    // Speed chases a target. Climbing costs speed and diving gives it back.
    let want = JET.minSpeed + (JET.maxSpeed - JET.minSpeed) * this.throttle;
    want += (JET.boostSpeed - want) * this.boost;
    want += (JET.brakeSpeed - want) * this.brake * 0.85;
    want -= Math.sin(this.pitch) * 62;
    this.speed += (want - this.speed) * ease(input.boost ? 0.95 : input.brake ? 1.1 : 0.6, dt);

    // The jet's path follows its nose with a small delay. That is the "weight" you feel.
    this.forward(_f).multiplyScalar(this.speed);
    this.vel.lerp(_f, ease(4.2, dt));
    this.pos.addScaledVector(this.vel, dt);
    if (this.easy && world) { // a cushion of air just above the ground
      const gap = this.pos.y - world.surface(this.pos.x, this.pos.z);
      if (gap < 12 && gap > -12) this.pos.y += (12 - gap) * ease(7, dt);
    }
    const g = 1 + (R.q * this.speed) / 26;
    this.g += (g - this.g) * ease(6, dt);
  }

  // Looks along the flight path and finds the shallowest climb that clears the hills.
  // Returns how hard to pull: 0 when the way is clear.
  #groundAhead(world) {
    let floor = -2, x = this.pos.x, z = this.pos.z, t = 0;
    const turn = Math.sin(this.bank) * JET.turnRate * 0.9, level = this.speed;
    for (const step of [0.25, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]) {
      const h0 = this.heading + turn * (t + step / 2); t += step;
      x += Math.sin(h0) * level * step; z -= Math.cos(h0) * level * step;
      const rise = world.surface(x, z) + 12 + Math.min(t, 2) * 8 - this.pos.y;
      floor = Math.max(floor, Math.atan2(rise, level * t));
    }
    return clamp((floor - this.pitch) * 5, 0, 1);
  }
}
