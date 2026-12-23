// Draws the game: owns the 3D scene and the three cameras.
import * as THREE from 'three';
import { Landscape } from './landscape.js';
import { JetModel } from './jet.js';
import { Ribbons, Trail, Puffs } from './effects.js';

export const VIEWS = ['chase', 'cockpit', 'top'];
const ease = (r, dt) => 1 - Math.exp(-r * dt);
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

export class View {
  constructor(canvas, world) {
    this.world = world;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; // the shaders already write screen colours
    this.gl.info.autoReset = true;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.6, 12000);
    this.shared = { uTime: { value: 0 }, uPx: { value: 0.004 } };
    this.land = new Landscape(this.scene, world, this.shared);
    this.ribbons = new Ribbons(this.scene, this.shared);
    this.puffs = new Puffs(this.scene, this.shared);
    this.jets = new Map(); this.mode = 'chase'; this.shake = 0; this.fov = 62; this.low = 0;
    this.camQ = new THREE.Quaternion(); this.camPos = new THREE.Vector3(); this.fresh = true;
  }

  resize(w, h) { this.w = w; this.h = h; this.gl.setSize(w, h, false); this.camera.aspect = w / h; }
  setMode(m) { this.mode = m; this.fresh = true; }

  #jet(p) {
    let j = this.jets.get(p.id);
    if (!j) {
      j = { model: new JetModel(p.team === 0 ? 'you' : 'enemy', this.shared), trails: [new Trail(), new Trail()], pos: new THREE.Vector3(), quat: new THREE.Quaternion(), smoke: 0 };
      this.jets.set(p.id, j); this.scene.add(j.model);
    }
    return j;
  }

  events(list) {
    for (const e of list) {
      if (e.type === 'kill') {
        this.puffs.explode(e.pos, 1.7, e.pilot.flight.vel); if (e.how === 'splash') this.puffs.splash(e.pos, 5);
        if (!e.pilot.bot) this.shake = 1.4; else { const d = this.camera.position.distanceTo(e.pos); this.shake = Math.max(this.shake, 0.6 * Math.max(0, 1 - d / 900)); }
      }
      else if (e.type === 'boom') this.puffs.explode(e.pos, e.size);
      else if (e.type === 'plop') this.puffs.splash(e.pos, 0.4);
      else if (e.type === 'dust') this.puffs.add(0, e.pos, null, 2, 6, 0.7, 0.35);
      else if (e.type === 'hit') { for (let i = 0; i < 4; i++) this.puffs.add(2, e.pos, _v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(60).add(e.pilot.flight.vel), 0.6, 0, 0.35); if (!e.pilot.bot) this.shake = Math.max(this.shake, 0.45); }
      else if (e.type === 'respawn') { this.fresh = true; const j = this.jets.get(e.pilot.id); if (j) for (const t of j.trails) t.points.length = 0; }
    }
  }

  draw(game, dt, look = null) {
    this.shared.uTime.value += dt;
    const me = game.player, seen = new Set(), k = game.blend ?? 1;
    // ---- jets, drawn between the last two physics steps so motion is perfectly smooth ----
    for (const p of game.pilots) {
      const j = this.#jet(p), f = p.flight; seen.add(p.id);
      j.pos.lerpVectors(f.prevPos, f.pos, k); j.quat.slerpQuaternions(f.prevQuat, f.quat, k);
      j.model.visible = p.alive && !(p === me && this.mode === 'cockpit');
    }
    for (const [id, j] of this.jets) if (!seen.has(id)) { this.scene.remove(j.model); this.jets.delete(id); }
    this.#camera(game, this.jets.get(me.id), dt, look);
    const px = this.shared.uPx.value;

    this.ribbons.begin(this.camera, px);
    for (const p of game.pilots) {
      const j = this.jets.get(p.id), f = p.flight, d = this.camera.position.distanceTo(j.pos);
      // Far enemies are drawn a bit larger, so there is something to aim at.
      const big = p === me ? 1 : THREE.MathUtils.clamp(1 + (d - 250) / 900, 1, 3);
      j.model.position.copy(j.pos); j.model.quaternion.copy(j.quat); j.model.scale.setScalar(big); j.model.pose(f); if (p === me || d < 1500) j.model.dropShadow(this.world);
      const pull = Math.min(1, 0.28 + Math.abs(f.g - 1) * 0.12 + f.boost * 0.4);
      for (let i = 0; i < 2; i++) {
        _v.set(i ? 6.9 : -6.9, -0.02, 4).applyQuaternion(j.quat).add(j.pos);
        if (p.alive) j.trails[i].update(dt, _v, pull);
        if (p.alive && !(p === me && this.mode === 'cockpit')) j.trails[i].draw(this.ribbons, _v);
      }
      if (p.alive && p.hp < 45) { j.smoke += dt; if (j.smoke > 0.04) { j.smoke = 0; this.puffs.add(0, _v.set(0, 0, 7).applyQuaternion(j.quat).add(j.pos), _w.copy(f.vel).multiplyScalar(0.3), 1.4, 5, 1.6, 0.8); if (p.hp < 22) this.puffs.add(1, _v, _w, 1.3, 1, 0.3); } }
    }
    for (const b of game.bullets) {
      _v.copy(b.pos).addScaledVector(b.vel, -0.012);
      b.by === me ? this.ribbons.piece(_v, b.pos, 0.2, 0.28, 1, 0.96, 0.72, 1, 1) : this.ribbons.piece(_v, b.pos, 0.2, 0.28, 1, 0.45, 0.25, 1, 1);
    }
    for (const m of game.missiles) {
      _w.set(0, 0, 3).applyQuaternion(m.quat); _v.copy(m.pos).add(_w);
      this.ribbons.piece(_v, _w.copy(m.pos).sub(_w), 0.22, 0.14, 1, 1, 1, 1, 1);
      m.puff = (m.puff || 0) + dt * m.speed; let n = 0;
      while (m.puff > 7 && n++ < 6) { m.puff -= 7; _w.set(0, 0, 4 + m.puff).applyQuaternion(m.quat).add(m.pos); this.puffs.add(0, _w, null, 0.9 + Math.random() * 0.4, 1.7, 1.7 + Math.random() * 0.6); }
      this.puffs.add(1, _v, null, 0.9, 0, 0.05);
    }
    this.ribbons.end(); this.puffs.update(dt);
    this.land.update(this.camera);
    this.gl.render(this.scene, this.camera);
  }

  #camera(game, j, dt, look) {
    const cam = this.camera, f = game.player.flight, me = game.player;
    this.shake = Math.max(0, this.shake - dt * 1.8);
    let wantFov = 62 + f.boost * 13 + Math.max(0, f.speed - 200) * 0.03 - f.brake * 5;
    if (!me.alive) {
      // Circle slowly around the place it happened.
      this.orbit = (this.orbit || 0) + dt * 0.35;
      _v.copy(f.pos).add(_w.set(Math.sin(this.orbit) * 110, 48, Math.cos(this.orbit) * 110));
      _v.y = Math.max(_v.y, this.world.surface(_v.x, _v.z) + 25);
      cam.position.lerp(_v, ease(2, dt)); cam.up.copy(Y); cam.lookAt(f.pos); wantFov = 55;
    } else if (this.mode === 'cockpit') {
      cam.position.set(0, 1.35, -5.4).applyQuaternion(j.quat).add(j.pos); cam.quaternion.copy(j.quat);
      if (look) cam.quaternion.multiply(_q.setFromAxisAngle(Y, -look.x)).multiply(_q2.setFromAxisAngle(X, look.y));
      wantFov = 68 + f.boost * 9;
    } else if (this.mode === 'top') {
      this.topH = f.pos.y + 170 + f.speed * 0.3;
      _v.set(j.pos.x + f.vel.x * 0.28, this.topH, j.pos.z + f.vel.z * 0.28);
      if (this.fresh) cam.position.copy(_v); else { cam.position.x += (_v.x - cam.position.x) * ease(8, dt); cam.position.z += (_v.z - cam.position.z) * ease(8, dt); cam.position.y += (_v.y - cam.position.y) * ease(3, dt); }
      cam.quaternion.setFromAxisAngle(X, -Math.PI / 2); wantFov = 52;
    } else {
      // Chase: the camera turns after the jet with a small delay, and leans about half as much.
      _q.copy(j.quat);
      if (f.easy) {
        const lean = f.bank * 0.48; // take out part of the bank
        _q.multiply(_q2.setFromAxisAngle(Z, lean));
      }
      if (this.fresh) this.camQ.copy(_q); else this.camQ.slerp(_q, ease(5.2, dt));
      _q2.copy(this.camQ);
      if (look) _q2.multiply(_q.setFromAxisAngle(Y, -look.x)).multiply(_q.setFromAxisAngle(X, look.y));
      const back = 27 + f.boost * 4 - f.brake * 5;
      _v.set(0, 7.6 - this.low * 5, back).applyQuaternion(_q2).add(j.pos);
      _v.y = Math.max(_v.y, this.world.surface(_v.x, _v.z) + 4);
      cam.position.copy(_v); cam.quaternion.copy(_q2).multiply(_q.setFromAxisAngle(X, -0.10));
    }
    this.fresh = false;
    const rumble = this.shake + f.boost * 0.05 * (me.alive ? 1 : 0);
    if (rumble > 0.001) { const t = this.shared.uTime.value; cam.quaternion.multiply(_q.setFromAxisAngle(X, Math.sin(t * 47) * 0.02 * rumble)).multiply(_q.setFromAxisAngle(Z, Math.sin(t * 39 + 1) * 0.026 * rumble)); }
    this.fov += (wantFov - this.fov) * ease(3.5, dt);
    // Narrow phone screens need a wider lens.
    cam.fov = cam.aspect < 1.3 ? Math.min(85, this.fov * 1.2) : this.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.shared.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / this.h;
  }

  // Where something in the world lands on the screen, in game pixels.
  project(v) {
    _v.copy(v).project(this.camera);
    const x = (_v.x * 0.5 + 0.5) * this.w, y = (0.5 - _v.y * 0.5) * this.h, behind = _v.z > 1;
    return { x, y, behind, on: !behind && x > 4 && y > 4 && x < this.w - 4 && y < this.h - 4 };
  }
}
