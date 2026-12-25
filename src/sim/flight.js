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
  lift: 62, push: 24, wheels: 1.75, landSpeed: 88, tank: 600,   // take-off speed, engine push, height on its wheels, landing speed, seconds of fuel
};
// The mini plane: slow, tight turning, and it has floats, so rivers are runways too.
export const MINI = {
  minSpeed: 34, cruise: 62, maxSpeed: 78, boostSpeed: 98, brakeSpeed: 30,
  bankMax: 1.0, turnRate: 0.78, pitchRate: 0.85, climbLimit: 0.8, proRoll: 2.6, proPitch: 1.2, proYaw: 0.6,
  lift: 25, push: 11, wheels: 1.65, landSpeed: 31, tank: 900, floats: true,
};

// The bomber: a big flying wing. Slow to turn, carries bombs, hides from radar while its doors are shut.
export const BOMBER = {
  bomber: true, minSpeed: 74, cruise: 140, maxSpeed: 172, boostSpeed: 215, brakeSpeed: 66,
  bankMax: 0.82, turnRate: 0.44, pitchRate: 0.62, climbLimit: 0.85, proRoll: 1.5, proPitch: 0.8, proYaw: 0.3,
  lift: 46, push: 15, wheels: 2.5, landSpeed: 62, tank: 1100,
};

export const emptyInput = () => ({ x: 0, y: 0, yaw: 0, throttle: 0.6, boost: false, brake: false, gun: false, missile: false });

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt); // same feel at any frame rate
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _f = new Vector3(), _u = new Vector3(), _r = new Vector3(), _q = new Quaternion(), _q2 = new Quaternion(), _w = new Vector3();

export class Flight {
  constructor(x, y, z, heading = 0, spec = JET, landed = false) {
    this.spec = spec; this.landed = landed; this.gear = landed ? 1 : 0; this.gearDown = landed; this.crash = null; this.dead = false; this.touch = 0;
    this.pos = new Vector3(x, y, z);
    this.quat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -heading);
    this.vel = new Vector3(Math.sin(heading), 0, -Math.cos(heading)).multiplyScalar(landed ? 0 : spec.cruise);
    this.speed = landed ? 0 : spec.cruise;
    this.rates = { p: 0, q: 0, r: 0 };   // roll, pitch, yaw speed
    this.stick = { x: 0, y: 0, yaw: 0 }; // smoothed input, also moves the tail fins
    this.g = 1; this.boost = 0; this.brake = 0; this.throttle = landed ? 0 : 0.6;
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

  // Call after setting the rotation by hand, for planes flown on someone else's computer.
  sync() { this.#readAngles(); }

  forward(out) { return out.set(0, 0, -1).applyQuaternion(this.quat); }

  // world is optional. With it, easy mode gently pulls you up before you hit the ground.
  // solids (also optional) are the buildings, docks and bridges.
  step(dt, input, world, solids) {
    const S = this.spec, size = S.maxSpeed / 270;
    this.gear += ((this.gearDown ? 1 : 0) - this.gear) * ease(3, dt);
    if (this.landed) return this.#taxi(dt, input, world, solids);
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
    const agile = clamp(1.25 - (this.speed / size - 120) / 520, 0.72, 1.25);
    if (this.easy) {
      const { bank, pitch } = this;
      let y = s.y;
      if (world) {
        if (this.gearDown) y = this.#flare(world, solids, y, input.boost); else { const low = this.#groundAhead(world); if (low > 0) y = Math.max(y, low); }
      }
      if (this.dead) y = Math.min(y, clamp((-0.10 - pitch) * 3, -1, 1)); // no engine: glide down
      const bankTo = s.x * S.bankMax * (this.gearDown ? 0.6 : 1);
      const dBank = clamp(wrapPi(bankTo - bank) * 4.6, -3.6, 3.6);
      const dHead = Math.sin(bank) * S.turnRate * agile + s.yaw * 0.28;
      let dPitch = y * S.pitchRate * agile;
      const room = dPitch > 0 ? S.climbLimit - pitch : S.climbLimit + pitch;
      dPitch *= clamp(room * 2.2, -1, 1);
      const cb = Math.cos(bank), sb = Math.sin(bank), cp = Math.cos(pitch), sp = Math.sin(pitch);
      p = dBank - dHead * sp;
      q = dPitch * cb + dHead * cp * sb;
      r = -dPitch * sb + dHead * cp * cb;
    } else {
      p = s.x * S.proRoll;
      q = s.y * S.proPitch * agile;
      r = s.yaw * S.proYaw + Math.sin(this.bank) * Math.cos(this.pitch) * 0.07;
    }
    const a = ease(this.easy ? 13 : 9, dt), R = this.rates;
    R.p += (p - R.p) * a; R.q += (q - R.q) * a; R.r += (r - R.r) * a;

    _w.set(R.q, -R.r, -R.p);
    const ang = _w.length() * dt;
    if (ang > 1e-9) this.quat.multiply(_q.setFromAxisAngle(_w.normalize(), ang)).normalize();
    this.#readAngles();

    // Speed chases a target. Climbing costs speed and diving gives it back.
    let want = S.minSpeed + (S.maxSpeed - S.minSpeed) * this.throttle;
    want += (S.boostSpeed - want) * this.boost;
    want += (S.brakeSpeed - want) * this.brake * 0.85;
    if (this.gearDown) want = Math.min(want, S.landSpeed + (input.boost ? S.landSpeed * 0.5 : 0));
    want -= Math.sin(this.pitch) * 62 * size;
    if (this.dead) want = S.minSpeed * 0.95 - Math.sin(this.pitch) * 120 * size;
    this.speed += (want - this.speed) * ease(input.boost ? 0.95 : input.brake || this.gearDown ? 1.1 : 0.6, dt);

    // The jet's path follows its nose with a small delay. That is the "weight" you feel.
    this.forward(_f).multiplyScalar(this.speed);
    this.vel.lerp(_f, ease(4.2, dt));
    this.pos.addScaledVector(this.vel, dt);
    if (this.easy && world && !this.gearDown && !this.dead) { // a cushion of air just above the ground
      const gap = this.pos.y - world.surface(this.pos.x, this.pos.z);
      if (gap < 12 && gap > -12) this.pos.y += (12 - gap) * ease(7, dt);
    }
    if (world) this.#contact(world, solids);
    const g = 1 + (R.q * this.speed) / 26;
    this.g += (g - this.g) * ease(6, dt);
  }

  // Looks along the flight path and finds the shallowest climb that clears the hills.
  // Returns how hard to pull: 0 when the way is clear.
  // Wheels meet the ground: a landing if you are gentle on flat ground, otherwise a crash.
  #contact(world, solids) {
    const p = this.pos, S = this.spec, sea = world.height(p.x, p.z) < -0.4, floor = solids ? solids.floor(p.x, p.y - S.wheels, p.z, 2) : world.surface(p.x, p.z);
    const down = this.gearDown || (S.floats && sea);
    if (p.y > floor + (down ? S.wheels : 1.5)) return;
    const water = sea && floor < 0.5, ok = down && this.vel.y > -15 && Math.abs(this.bank) < 0.75 && this.pitch > -0.42 && (water ? S.floats : world.steep(p.x, p.z) < 0.34 && !(world.forestAt(p.x, p.z) > 0.55));
    if (!ok) { this.crash = water ? 'splash' : 'crash'; return; }
    this.landed = true; this.gearDown = true; this.touch = Math.min(1, 0.3 - this.vel.y / 14); p.y = floor + S.wheels; this.tilt = this.pitch;
  }

  // On its wheels (or floats): hold up or boost to speed up, down or brake to stop.
  #taxi(dt, input, world, solids) {
    this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat); const S = this.spec, s = this.stick, k = ease(8, dt), p = this.pos;
    s.x += (input.x - s.x) * k; s.y += (input.y - s.y) * k; const go = this.dead ? 0 : Math.max(input.boost ? 1 : 0, clamp(input.y, 0, 1)), stop = Math.max(input.brake ? 1 : 0, clamp(-input.y, 0, 1));
    this.boost += ((input.boost && !this.dead ? 1 : 0) - this.boost) * ease(4, dt); this.brake += (stop * (this.speed > 3 ? 1 : 0) - this.brake) * ease(5, dt); this.throttle = go * 0.8; this.touch = Math.max(0, this.touch - dt * 1.5);
    this.speed += (S.push * go - (stop * S.push * 1.15 + (go ? 0 : S.push * 0.22)) * Math.min(1, this.speed)) * dt; this.speed = clamp(this.speed, 0, S.maxSpeed);
    this.heading += s.x * 0.95 * Math.min(1, this.speed / 5) / (1 + this.speed / (S.lift * 0.45)) * dt;
    const f = Math.sin(this.heading), c = Math.cos(this.heading); p.x += f * this.speed * dt; p.z -= c * this.speed * dt;
    if (solids) { const y = p.y; p.y -= S.wheels; const hit = solids.push(p, S.bomber ? 7 : S === JET ? 4 : 3, 3, 0.7, null, true); p.y = y; if (hit > 0.02) { if (this.speed > 24) { this.crash = 'crash'; return; } this.speed *= 0.6; } }
    const sea = world.height(p.x, p.z) < -0.4, floor = solids ? solids.floor(p.x, p.y - S.wheels, p.z, 1.5) : world.surface(p.x, p.z);
    if (sea && floor < 0.5 && !S.floats) { this.crash = 'splash'; return; }
    const drop = p.y - floor - S.wheels; if (drop > 3) { this.landed = false; this.#readAngles(); return; } p.y += (floor + S.wheels - p.y) * ease(16, dt);
    const nose = this.speed > S.lift * 0.75 ? Math.max(0, s.y) * 0.16 : 0; this.tilt = (this.tilt || 0) + (nose - (this.tilt || 0)) * ease(3, dt); const g = (a, b) => Math.max(0, world.ground(p.x + f * a + c * b, p.z - c * a + f * b));
    const rise = Math.atan2(g(3, 0) - g(-3, 0), 6), roll = Math.atan2(g(0, 2.4) - g(0, -2.4), 4.8), flat = floor > world.surface(p.x, p.z) + 0.5 ? 0 : 1;
    _q.setFromAxisAngle(_u.set(0, 1, 0), -this.heading); this.quat.slerp(_q.multiply(_q2.setFromAxisAngle(_u.set(1, 0, 0), rise * flat + this.tilt)).multiply(_q2.setFromAxisAngle(_u.set(0, 0, 1), roll * flat)), ease(12, dt)).normalize();
    const h = this.heading; this.#readAngles(); this.heading = h; this.vel.set(f * this.speed, 0, -c * this.speed); this.g = 1; this.rates.p = this.rates.q = this.rates.r = 0;
    if (this.speed > S.lift && (s.y > 0.12 || (input.boost && this.speed > S.lift * 1.12)) && !this.dead) { this.landed = false; this.vel.y = 4 + S.lift * 0.05; this.pos.y += 0.5; this.rates.q = 0.35; }
  }

  // Easy landings: near the ground, never let the jet sink faster than its wheels can take.
  #flare(world, solids, y, going) {
    const p = this.pos, floor = solids ? solids.floor(p.x, p.y, p.z, 0) : world.surface(p.x, p.z), high = p.y - floor - this.spec.wheels; if (high > 90) return y;
    let hill = -9; for (const t of [1.5, 2.6, 4]) { const h = world.surface(p.x + this.vel.x * t, p.z + this.vel.z * t); if (h > p.y - this.spec.wheels + 1.5) hill = Math.max(hill, Math.atan2(h + 14 - p.y, this.speed * t)); }
    const least = Math.max(hill, -Math.asin(clamp((2.2 + high * 0.26) / this.speed, 0, 0.5))), up = clamp((least - this.pitch) * 7, -1, 1);
    // Hands off low over the ground: it settles down by itself. Pull up or boost to go round again.
    return high < 32 && y < (this.spec.bomber && this.vel.y < -1 ? 0.45 : 0.25) && !going ? up : Math.max(y, up);
  }

  #groundAhead(world) {
    let floor = -2, x = this.pos.x, z = this.pos.z, t = 0;
    const turn = Math.sin(this.bank) * this.spec.turnRate * 0.9, level = this.speed;
    for (const step of [0.25, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]) {
      const h0 = this.heading + turn * (t + step / 2); t += step;
      x += Math.sin(h0) * level * step; z -= Math.cos(h0) * level * step;
      const rise = world.surface(x, z) + 12 + Math.min(t, 2) * 8 - this.pos.y;
      floor = Math.max(floor, Math.atan2(rise, level * t));
    }
    return clamp((floor - this.pitch) * 5, 0, 1);
  }
}
