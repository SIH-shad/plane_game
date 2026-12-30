// Draws the game: owns the 3D scene, the models and the cameras.
import * as THREE from 'three';
import { Landscape } from './landscape.js';
import { JetModel } from './jet.js';
import { PersonModel, VehicleModel, Blob } from './models.js';
import { Town } from './town.js';
import { gap } from '../sim/places.js';
import { inside } from '../sim/forts.js';
import { COLORS } from '../config.js';
import { HeliModel, BomberModel, Bunker, Front, Load, Scars, setGround } from './war.js';
import { Ribbons, Trail, Puffs } from './effects.js';
import { Post, LEVELS, noiseTexture } from './post.js';
import { SubModel, SubRooms } from './sub.js';
import { Deep } from './deep.js';
import { HULL, FLOOR, STATIONS, blocked } from '../sim/boat.js';
import { SUN } from '../sim/world.js';
import { SpaceView, HIGH } from './space.js';
import { len } from '../sim/orbit.js';

export const VIEWS = ['chase', 'cockpit', 'top'];
const ease = (r, dt) => 1 - Math.exp(-r * dt), clamp = THREE.MathUtils.clamp;
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _t = new THREE.Vector3();
// How each thing is filmed: camera distance, height it looks at, first-person eye, height from above
const SHOT = { foot: { far: 5, up: 1.55, eye: [0, 1.68, -0.12], top: 42 }, car: { far: 8.5, up: 1.7, eye: [0, 1.3, -0.95], top: 85 }, jeep: { far: 8.5, up: 1.9, eye: [-0.3, 1.5, -0.66], top: 85 }, boat: { far: 13, up: 2.0, eye: [0, 1.95, 0.6], top: 110 }, ship: { far: 98, up: 15, eye: [0, 12.2, 5.2], top: 230 }, sub: { far: 90, up: 8, eye: [0, 12, -14], top: 230 } };

const SPEC_TANK = 359;
export class View {
  constructor(canvas, world) {
    this.world = world;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; // the shaders already write screen colours
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.6, 12000);
    this.shared = { uTime: { value: 0 }, uPx: { value: 0.004 }, uCut: { value: 0.5 }, uShadowOn: { value: 1 }, uDeep: { value: 0 }, uRed: { value: 0 }, uNoise: { value: noiseTexture() }, uShadow: { value: null }, uSM: { value: new THREE.Matrix4() } }; this.post = new Post(this.gl, this.shared); this.sun = new THREE.Vector3();
    this.outside = new THREE.Group(); this.scene.add(this.outside); this.land = new Landscape(this.outside, world, this.shared);
    this.town = new Town(this.outside, world, this.shared); this.front = new Front(this.scene, this.shared); this.scars = new Scars(this.outside, this.shared, world); setGround((x, z) => world.surface(x, z)); this.follow = null; this.under = null; this.gaze = null; this.gazeTurn = { x: 0, y: 0 }; this.held = false;
    this.cosmos = new SpaceView(this.shared); this.watch = null; /* the rocket or satellite you are watching */ this.globe = false; /* the whole Earth, for the control room */ this.home = false; /* watch the booster instead of the rocket */ this.atPad = false; this.shift = [0, 0]; this.dist = 34; this.rumble = { loud: 0, shake: 0 };
    this.ribbons = new Ribbons(this.scene, this.shared);
    this.puffs = new Puffs(this.scene, this.shared);
    this.person = new PersonModel(this.shared); this.scene.add(this.person); this.blob = new Blob(this.shared); this.scene.add(this.blob);
    this.friends = new Map(); this.jets = new Map(); this.rides = new Map(); this.mode = 'chase'; this.shake = 0; this.fov = 62;
    this.camQ = new THREE.Quaternion(); this.at = new THREE.Vector3(); this.atQ = new THREE.Quaternion(); this.eye = { yaw: 0, pitch: -0.12 }; this.pull = 5; this.fresh = true;
  }

  setJacket(i) { this.scene.remove(this.person); this.person.dispose(); this.person = new PersonModel(this.shared, COLORS[i]); this.scene.add(this.person); }
  setChart(chart) { this.bunker = new Bunker(this.scene, this.shared, chart); this.rooms = new SubRooms(this.scene, this.shared, chart); this.deep = new Deep(this.scene, this.shared); this.scope = false; /* looking through the periscope */ this.zoom = 1; }
  // Height of whatever is below you: the ground, or the floor of the room you are in
  #ground(x, z) { return this.under ? this.under.floor : this.world.ground(x, z); }
  // w, h: the size everything on top is laid out in. rw, rh: how many real pixels the 3D picture gets.
  resize(w, h, rw = w, rh = h, level = LEVELS[0]) { this.w = w; this.h = h; this.rw = rw; this.rh = rh; this.gl.setSize(rw, rh, false); this.camera.aspect = w / h; this.post.resize(rw, rh, level); }
  setMode(m) { this.mode = m; this.fresh = true; }
  paint = () => {}; // draws the screens on the submarine's desks

  #jet(p) {
    let j = this.jets.get(p.id);
    if (!j) { j = { model: new JetModel('enemy', this.shared), trails: [new Trail(), new Trail()], pos: new THREE.Vector3(), quat: new THREE.Quaternion(), smoke: 0 }; this.jets.set(p.id, j); this.scene.add(j.model); }
    return j;
  }
  #ride(v) {
    let j = this.rides.get(v.id);
    if (!j) {
      if (v.kind === 'sub') { j = { model: new SubModel(this.shared), pos: new THREE.Vector3(), quat: new THREE.Quaternion(), smoke: 0, puff: 0, trails: [new Trail(9, { c: [0.98, 0.95, 0.94], w: 1.4, grow: 0.5, gap: 0.16, flat: true }), new Trail(9, { c: [0.98, 0.95, 0.94], w: 1.4, grow: 0.5, gap: 0.16, flat: true })], blob: null }; this.rides.set(v.id, j); this.scene.add(j.model); return j; } const jet = v.kind === 'jet', heli = v.kind === 'heli', sea = v.spec.sea; j = { model: v.kind === 'bomber' ? new BomberModel(this.shared) : heli ? new HeliModel(this.shared) : jet ? new JetModel('you', this.shared) : new VehicleModel(v, this.shared), pos: new THREE.Vector3(), quat: new THREE.Quaternion(), smoke: 0, puff: 0, trails: [], blob: v.spec.land || v.spec.plane ? new Blob(this.shared) : null };
      if (heli) j.trails = []; else if (v.spec.plane) j.trails = [new Trail(), new Trail()]; else if (sea) j.trails = [0, 1].map(() => new Trail(v.kind === 'ship' ? 14 : 3.6, { c: [0.90, 0.96, 0.96], w: v.kind === 'ship' ? 0.9 : 0.22, grow: v.kind === 'ship' ? 0.7 : 0.75, gap: v.kind === 'ship' ? 0.4 : 0.09, flat: true })); else j.trails = [0, 1].map(() => new Trail(7, { c: [0.22, 0.18, 0.28], w: 0.13, gap: 0.05, flat: true }));
      this.rides.set(v.id, j); this.scene.add(j.model); if (j.blob) this.scene.add(j.blob);
    }
    return j;
  }

  events(list) {
    for (const e of list) {
      if (e.type === 'impact' && e.deep) { this.deep.burst(e.pos, 1.4); const d = this.camera.position.distanceTo(e.pos); this.shake = Math.max(this.shake, 1.3 * Math.max(0, 1 - d / 700)); continue; }
      if (e.type === 'torpedo') { this.deep.bubble(e.pos, 1, 0.4, 90, 4); continue; } if (e.type === 'aboard' || e.type === 'ashore') { this.fresh = true; continue; }
      if (e.type === 'kill') {
        this.puffs.explode(e.pos, 1.7, e.vel); if (e.how === 'splash') this.puffs.splash(e.pos, 5);
        if (!e.pilot.bot) this.shake = 1.4; else { const d = this.camera.position.distanceTo(e.pos); this.shake = Math.max(this.shake, 0.6 * Math.max(0, 1 - d / 900)); }
      }
      else if (e.type === 'launch') { const d = this.camera.position.distanceTo(e.pos); this.shake = Math.max(this.shake, 1.2 * Math.max(0, 1 - d / 500)); for (let i = 0; i < 26; i++) { const a = i * 0.7; this.puffs.add(0, _v.copy(e.pos).add(_w.set(Math.sin(a) * 2, 1, Math.cos(a) * 2)), _w.set(Math.sin(a) * (8 + i % 5 * 4), 3 + i % 3 * 2, Math.cos(a) * (8 + i % 5 * 4)), 2.5, 5, 3.5, 0.1); } }
      else if (e.type === 'impact' && (e.bomb || e.high)) { const d = this.camera.position.distanceTo(e.pos); this.shake = Math.max(this.shake, 0.8 * Math.max(0, 1 - d / 700)); this.puffs.explode(e.pos, e.high ? 2.6 : 1.5); if (!e.high) { if (e.wet) { this.puffs.splash(e.pos, 5); this.puffs.splash(e.pos, 3); } else { for (let i = 0; i < 6; i++) this.puffs.add(0, _v.copy(e.pos).setY(e.pos.y + i * 2.5), _w.set(Math.random() * 5 - 2.5, 5, Math.random() * 5 - 2.5), 3, 4, 4, 0.7); this.scars.add(e.pos, 13); } } }
      else if (e.type === 'impact') { if (!e.wet) this.scars.add(e.pos, 24); const d = this.camera.position.distanceTo(e.pos); this.shake = Math.max(this.shake, 1.3 * Math.max(0, 1 - d / 1500)); this.puffs.explode(e.pos, 2.3); if (e.wet) for (let i = 0; i < 4; i++) this.puffs.splash(_v.copy(e.pos).add(_w.set(Math.random() * 16 - 8, 0, Math.random() * 16 - 8)), 6); else for (let i = 0; i < 14; i++) this.puffs.add(0, _v.copy(e.pos).setY(e.pos.y + i * 3), _w.set(Math.random() * 6 - 3, 6, Math.random() * 6 - 3), 5, 5, 4 + i * 0.2, 0.7); }
      else if (e.type === 'razed') { this.puffs.explode(e.pos, 2.6); }
      else if (e.type === 'lift') this.fresh = true;
      else if (e.type === 'boom') this.puffs.explode(e.pos, e.size);
      else if (e.type === 'plop') this.puffs.splash(e.pos, 0.4);
      else if (e.type === 'dust') this.puffs.add(0, e.pos, null, 2, 6, 0.7, 0.35);
      else if (e.type === 'touchdown') { this.shake = Math.max(this.shake, 0.35 * e.pilot.flight.touch); if (e.wet) this.puffs.splash(e.pos, 1.5); else for (let i = 0; i < 6; i++) this.puffs.add(0, _v.copy(e.pos).setY(e.pos.y - 1.4), _w.set((Math.random() - 0.5) * 6, 1, (Math.random() - 0.5) * 6), 0.7, 2.4, 0.9, 0.2); }
      else if (e.type === 'bump') { this.shake = Math.max(this.shake, e.hard * 0.8); for (let i = 0; i < 8; i++) this.puffs.add(2, _v.copy(e.pos).setY(e.pos.y + 0.7), _w.set((Math.random() - 0.5) * 16, 5 + Math.random() * 5, (Math.random() - 0.5) * 16), 0.09, 0, 0.5); }
      else if (e.type === 'hit') { for (let i = 0; i < 4; i++) this.puffs.add(2, e.pos, _v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(60).add(e.pilot.flight.vel), 0.6, 0, 0.35); if (!e.pilot.bot) this.shake = Math.max(this.shake, 0.45); }
      else if (e.type === 'respawn' || e.type === 'enter' || e.type === 'leave' || e.type === 'bail') { this.fresh = e.type === 'respawn' || (e.type === 'enter' && e.ride.spec.plane); if (e.type === 'respawn') for (const j of this.rides.values()) for (const t of j.trails) t.points.length = 0; }
    }
  }

  // eye: where you look on foot and in cars. back: look behind (planes).
  draw(game, dt, eye = this.eye, back = null) {
    this.shared.uTime.value += dt; this.eye = eye; const cam_ = this.camera, [fx, fy] = this.shift; if (fx || fy) cam_.setViewOffset(this.w, this.h, fx * this.w, fy * this.h, this.w, this.h); else if (cam_.view?.enabled) cam_.clearViewOffset();
    const q = this.watch && game.space.find(this.watch); if (this.watch && !q) this.watch = null; const side = q && (this.home || q.u === 'trial') ? game.space.lookBooster(q) : null; this.seenNow = side || (q ? game.space.look(q) : null); if (this.globe || (q && this.seenNow && !this.seenNow.wait && this.seenNow.h > HIGH)) return this.#space(game, q, this.seenNow, dt, eye);
    const me = game.player, k = game.blend ?? 1, seen = new Set(), ride = game.ride, inside = this.mode === 'cockpit';
    // ---- everything is drawn between the last two physics steps, so motion is perfectly smooth ----
    const body = game.body; this.at.lerpVectors(body.prevPos, body.pos, k); const boat = game.boat; if (!boat || !me.alive || this.follow || this.watch) this.scope = false; this.indoors = boat && me.alive && !this.scope && !this.lookOut && !this.follow && !this.watch && !this.atPad && (!ride || inside) ? boat : null; if (boat) this.#feet(game, boat, k); if (ride) this.atQ.slerpQuaternions(ride.prevQuat, ride.quat, k);
    for (const p of game.pilots) { if (!p.bot) continue; const j = this.#jet(p), f = p.flight; seen.add(p.id); j.pos.lerpVectors(f.prevPos, f.pos, k); j.quat.slerpQuaternions(f.prevQuat, f.quat, k); j.model.visible = p.alive; }
    for (const [id, j] of this.jets) if (!seen.has(id)) { this.scene.remove(j.model); this.jets.delete(id); }
    if (this.follow && (!me.alive || this.follow.gone > 3.6)) this.follow = null; this.under = !this.follow && !ride && !game.cabin ? game.war.cave(this.at) : null; this.outside.visible = !this.under && !this.indoors;
    this.#camera(game, dt, back); const deep = !this.under && !this.indoors && this.camera.position.y < 0;
    const cam = this.camera.position, px = this.shared.uPx.value;

    this.ribbons.begin(this.camera, px);
    for (const p of game.pilots) if (p.bot) this.#plane(this.jets.get(p.id), p.flight, p.alive, p.hp, false, dt);
    seen.clear();
    for (const v of game.vehicles) {
      const d = Math.hypot(v.pos.x - cam.x, v.pos.z - cam.z), mine = v === ride; if (!v.alive || (!mine && d > (v.kind === 'ship' ? 5500 : v.kind === 'sub' ? (deep ? 700 : v.pos.y < -9 && !v.S.scope ? 0 : 3000) : v.by ? 6000 : 1600))) continue;
      const j = this.#ride(v); seen.add(v.id); j.pos.lerpVectors(v.prevPos, v.pos, k); j.quat.slerpQuaternions(v.prevQuat, v.quat, k);
      if (v.spec.plane) { this.#plane(j, v.flight, true, mine ? me.hp : v.hp, mine, dt); if (v.kind === 'mini' || v.kind === 'heli') j.model.pose(v, dt); else if (v.kind === 'bomber') j.model.pose(v, dt, mine ? game.war.bay > 0 && !v.flight.landed : !!(v.by?.flags & 16384)); }
      else { j.model.position.copy(j.pos); j.model.quaternion.copy(j.quat); j.model.visible = !(mine && inside && v.kind === 'ship') && !(this.indoors === v); j.model.pose(v, dt); v.spec.sub ? this.#wash(j, v, dt, deep) : this.#tracks(j, v, dt); }
      if (j.blob) this.#shade(j.blob, j.pos, v.heading, v.spec.plane ? { jet: [9, 16], mini: [8, 7], heli: [8, 11], bomber: [24, 15] }[v.kind] : [2.3, 4.9], v.kind === 'heli' ? false : v.spec.plane ? !v.flight.landed : v.air, v.kind === 'heli' ? 60 : 3.2);
    }
    for (const [id, j] of this.rides) if (!seen.has(id)) { this.scene.remove(j.model); if (j.blob) this.scene.remove(j.blob); this.rides.delete(id); }
    this.#you(game, dt, inside); this.#others(game, dt);

    for (const b of game.bullets) {
      _v.copy(b.pos).addScaledVector(b.vel, -0.012);
      b.by === me ? this.ribbons.piece(_v, b.pos, 0.2, 0.28, 1, 0.96, 0.72, 1, 1) : this.ribbons.piece(_v, b.pos, 0.2, 0.28, 1, 0.45, 0.25, 1, 1);
    }
    for (const r of game.rockets) { const L = r.vel.length(); _v.copy(r.pos).addScaledVector(r.vel, -1.8 / L); this.ribbons.piece(_v, r.pos, 0.16, 0.1, 0.95, 0.92, 0.95, 1, 1); _w.copy(_v).addScaledVector(r.vel, -dt); this.puffs.add(1, _w, r.vel, 0.55, 0, 0.05); r.puff = (r.puff || 0) + dt * L; let n = 0; while (r.puff > 6 && n++ < 5) { r.puff -= 6; _w.copy(r.pos).addScaledVector(r.vel, -(3 + r.puff) / L); this.puffs.add(0, _w, null, 0.6, 1.5, 0.9); } }
    this.front.update(game.war, cam, dt, this.puffs, this.ribbons, this.shared.uTime.value); if (!this.under) { const R = this.rumble = this.cosmos.ground(game, this.outside, cam, dt, this.puffs, !!this.watch); if (dt) this.shake = Math.max(this.shake, R.shake); } else this.rumble = { loud: 0, shake: 0 };
    for (const m of game.missiles) {
      _w.set(0, 0, 3).applyQuaternion(m.quat); _v.copy(m.pos).add(_w);
      this.ribbons.piece(_v, _w.copy(m.pos).sub(_w), 0.22, 0.14, 1, 1, 1, 1, 1);
      m.puff = (m.puff || 0) + dt * m.speed; let n = 0;
      while (m.puff > 7 && n++ < 6) { m.puff -= 7; _w.set(0, 0, 4 + m.puff).applyQuaternion(m.quat).add(m.pos); this.puffs.add(0, _w, null, 0.9 + Math.random() * 0.4, 1.7, 1.7 + Math.random() * 0.6); }
      this.puffs.add(1, _v, null, 0.9, 0, 0.05);
    }
    this.ribbons.end(); this.puffs.update(dt);
    const high = Math.max(0, cam.y - this.world.surface(cam.x, cam.z)), reach = clamp(48 + high * 1.5, 64, 620); if (!this.under && !this.indoors) { this.land.update(this.camera, high, reach * 1.5, deep); this.town.update(this.camera, this.post.level.far); } this.scars.update(dt); this.bunker?.update(game.war, this.under, cam);
    this.deep.update(game, cam, dt, deep, !!this.indoors); this.rooms.update(game, this.indoors, this.feet, k, dt, this.paint); this.#picture(reach, deep || !!this.indoors);
  }

  // High above the island world: the real Earth, and what flies round it
  #space(game, q, s, dt, eye) {
    const c = this.camera, P = this.post, gl = this.gl, C = this.cosmos; c.up.copy(Y); c.fov = c.aspect < 1.3 ? 62 : 48; this.shared.uPx.value = 2 * Math.tan(c.fov * Math.PI / 360) / this.rh; this.shared.uShadowOn.value = 0; if (this.globe) C.globe(game.space, game.space.time(), c, eye, this.dist, this.pick); else if (s.booster) C.chaseHome(q, s, c, eye, dt); else C.chase(q, s, c, eye, dt);
    if (!this.globe && s.th > 0) { const t = this.shared.uTime.value; c.quaternion.multiply(_q.setFromAxisAngle(X, Math.sin(t * 43) * 0.0012)); c.updateMatrixWorld(); }
    this.rumble = { loud: !this.globe && s.th > 0 ? 0.35 : 0, shake: 0 }; gl.setRenderTarget(P.main); gl.render(C.back, c); const was = gl.autoClear; gl.autoClear = false; gl.render(C.scene, c); gl.autoClear = was; P.finish(C.sun(c, this.sun)); this.fresh = true; c.near = 0.6; c.far = 12000; this.puffs.update(dt);
  }

  // Shadows first, then the scene, then glow and sun rays on top
  #picture(reach, dim) {
    const c = this.camera, P = this.post, gl = this.gl, S = this.sun; this.shared.uShadowOn.value = this.under || dim ? 0 : 1;
    if (!this.under && !dim) { c.getWorldDirection(_v); _v.y = 0; if (_v.lengthSq() > 1e-4) _v.normalize(); else _v.set(0, 0, 0); _w.copy(c.position).addScaledVector(_v, reach * 0.62); _w.y = this.world.surface(_w.x, _w.z) * 0.6 + Math.min(this.at.y, c.position.y) * 0.4; P.shadows(this.scene, _w, reach, this.land.leafy, c.position); }
    _v.set(...SUN); const front = c.getWorldDirection(_w).dot(_v); _v.multiplyScalar(1000).add(c.position).project(c); S.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, 0); const off = Math.max(0, Math.abs(_v.x) - 1, Math.abs(_v.y) - 1); S.z = this.under || dim || front < 0.05 ? 0 : clamp(1 - off * 1.6, 0, 1) * clamp((front - 0.05) * 4, 0, 1);
    gl.setRenderTarget(P.main); gl.render(this.scene, c); P.finish(S);
  }

  #shade(blob, pos, heading, size, high, reach = 3.2) {
    const g = this.#ground(pos.x, pos.z), sn = Math.sin(heading), c = Math.cos(heading), H = (a, b) => this.#ground(pos.x + sn * a + c * b, pos.z - c * a + sn * b), up = pos.y - g;
    blob.visible = !high && up < reach && up > -0.6 && (pos.y > 0.15 || !!this.under); if (!blob.visible) return; blob.position.set(pos.x, Math.max(g, Math.min(pos.y, g + 3)) + 0.07, pos.z); if (up > 2) blob.position.y = g + 0.07; blob.scale.set(size[0], 1, size[1]);
    _v.set(-sn * 2, H(-1, 0) - H(1, 0), c * 2).normalize(); _w.set(c * 2, H(0, 1) - H(0, -1), sn * 2).normalize(); _t.crossVectors(_v, _w).normalize(); _w.crossVectors(_t, _v); blob.quaternion.setFromRotationMatrix(M.makeBasis(_w, _t, _v));
  }

  #plane(j, f, alive, hp, mine, dt) {
    const d = this.camera.position.distanceTo(j.pos), m = j.model, jet = f.spec.lift > 40, out = !(mine && this.mode === 'cockpit'); m.visible = alive && out && !(mine && this.mode === 'top' && f.spec.bomber && !f.landed);
    // Far enemies are drawn a bit larger, so there is something to aim at.
    m.position.copy(j.pos); m.quaternion.copy(j.quat); m.scale.setScalar(mine || f.landed ? 1 : clamp(1 + (d - 250) / 900, 1, 3)); if (m.dropShadow) { m.pose(f); if (mine || d < 1500) m.dropShadow(this.world, f); }
    if (f.landed) { if (f.speed > 12 && this.world.height(j.pos.x, j.pos.z) < -0.3) { j.smoke += dt; if (j.smoke > 0.05) { j.smoke = 0; this.puffs.add(3, _v.copy(j.pos).setY(0.3), _w.set((Math.random() - 0.5) * 7, 4, (Math.random() - 0.5) * 7), 0.6, 1.5, 0.6); } } for (const t of j.trails) t.points.length = 0; return; }
    const pull = Math.min(1, 0.28 + Math.abs(f.g - 1) * 0.12 + f.boost * 0.4) * (jet ? 1 : 0.5);
    for (let i = 0; i < j.trails.length; i++) { _v.set((i ? 1 : -1) * (f.spec.bomber ? 15.4 : jet ? 6.9 : 5.4), f.spec.bomber || jet ? -0.02 : 1.15, f.spec.bomber ? 7.4 : jet ? 4 : 0).applyQuaternion(j.quat).add(j.pos); if (!alive) continue; j.trails[i].update(dt, _v, pull); if (out) j.trails[i].draw(this.ribbons, _v); }
    if (alive && hp < 45) { j.smoke += dt; if (j.smoke > 0.04) { j.smoke = 0; this.puffs.add(0, _v.set(0, 0, 7).applyQuaternion(j.quat).add(j.pos), _w.copy(f.vel).multiplyScalar(0.3), 1.4, 5, 1.6, 0.8); if (hp < 22) this.puffs.add(1, _v, _w, 1.3, 1, 0.3); } }
  }

  // Where your feet are in the boat, so that rooms, people and camera all agree
  #feet(game, v, k) { const i = game.in || STATIONS[0], f = this.feet ||= new THREE.Vector3(), o = this.hull0 ||= new THREE.Vector3(), l = this.loc ||= { x: 0, y: 0, z: 0 }, m = (a, b) => (a === undefined ? b : a + (b - a) * k); l.x = m(i.px, i.x); l.y = game.in ? m(i.py, i.y) : FLOOR[0]; l.z = m(i.pz, i.z); o.lerpVectors(v.prevPos, v.pos, k); const s = Math.sin(v.heading), c = Math.cos(v.heading); f.set(o.x + c * l.x - s * l.z, o.y + l.y, o.z + s * l.x + c * l.z); }
  // Foam round a submarine at the surface, bubbles below it
  #wash(j, v, dt, deep) {
    const s = Math.sin(v.heading), c = Math.cos(v.heading), sp = Math.abs(v.speed), up = v.pos.y > -5.5, spot = (a, b, y) => _t.set(j.pos.x + s * a + c * b, y, j.pos.z - c * a + s * b); j.puff += dt; const show = !this.indoors;
    for (let i = 0; i < 2; i++) { spot(up ? -30 : 13.4, (i ? 1 : -1) * (up ? 3.4 : 0.2), 0.09); j.trails[i].update(dt, _t, up ? clamp(sp / 6, 0, 0.9) : !deep && v.S.scope > 0.6 && v.keel < 21.5 ? clamp(sp / 5, 0, 0.7) : 0); if (!deep && show) j.trails[i].draw(this.ribbons, _t.clone()); }
    if (up && sp > 2 && j.puff > 0.05 && !deep && show) { j.puff = 0; for (const q of [-1, 1]) this.puffs.add(3, spot(41 - Math.random() * 4, q * 2.6, 0.2), _w.set(c * q * 4 + v.vel.x * 0.3, 2 + sp * 0.35, s * q * 4 + v.vel.z * 0.3), 0.6, 2, 0.6); }
    if (!deep || !show) return; const B = this.deep, S = v.S, n = (rate) => { const x = rate * dt; return Math.floor(x) + (Math.random() < x % 1 ? 1 : 0); }; if (S.vent && v.water(0) < SPEC_TANK) for (const z of [30, -30]) B.bubble(spot(z, 0, j.pos.y + 5.2), 2, 0.35, n(26), 3.4); if (S.blow || S.emer) for (const z of [28, -28]) for (const q of [-1, 1]) B.bubble(spot(z, q * 3.4, j.pos.y - 3.8), 1.6, 0.4, n(S.emer ? 50 : 18), 2.4); if (sp > 5 + v.keel * 0.035) B.bubble(spot(-49, 0, j.pos.y), 0.4, 0.16, n(sp * 9), 3.6);
  }

  // Dust and skid marks behind cars, wakes and spray behind boats
  #tracks(j, v, dt) {
    const s = Math.sin(v.heading), c = Math.cos(v.heading), sp = Math.abs(v.speed); j.puff += dt;
    const spot = (a, b, y) => _t.set(j.pos.x + s * a + c * b, y, j.pos.z - c * a + s * b);
    if (v.spec.land) {
      const skid = !v.air && v.onRoad && v.slide > 3.2; for (let i = 0; i < 2; i++) { spot(-1.3, i ? 0.8 : -0.8, j.pos.y + 0.05); j.trails[i].update(dt, _t, skid ? 0.75 : 0); j.trails[i].draw(this.ribbons, null); }
      if (!v.air && sp > 7 && (!v.onRoad || skid) && j.puff > 0.05 && j.pos.y > 0.3) { j.puff = 0; spot(-2, Math.random() * 1.6 - 0.8, j.pos.y + 0.3); this.puffs.add(0, _t, _w.set((Math.random() - 0.5) * 2, 1.2, (Math.random() - 0.5) * 2), 0.35, 1.5, 0.9, skid ? 0 : 0.22); }
      if (this.world.height(j.pos.x, j.pos.z) < -0.2 && sp > 1 && j.pos.y < 0.5 && j.puff > 0.05) { j.puff = 0; this.puffs.splash(spot(1, 0, 0.2), 0.12); }
      if (v.hp < 45 && j.puff > 0.05) { j.puff = 0; this.puffs.add(0, spot(1.6, 0, j.pos.y + 1), null, 0.3, 1.1, 1.1, 0.8); }
    } else {
      const big = v.kind === 'ship'; for (let i = 0; i < 2; i++) { spot(big ? -31 : -2.6, (i ? 1 : -1) * (big ? 4 : 0.85), 0.09); j.trails[i].update(dt, _t, clamp(sp / (big ? 8 : 12), 0, 0.9)); j.trails[i].draw(this.ribbons, _t.clone()); }
      if (sp > (big ? 3 : 9) && j.puff > 0.045) { j.puff = 0; for (const q of [-1, 1]) this.puffs.add(3, spot(big ? 31 : 1.8, q * (big ? 2.2 : 0.9), 0.35), _w.set(c * q * (big ? 5 : 3.5) + v.vel.x * 0.35, 2.6 + sp * 0.07, s * q * (big ? 5 : 3.5) + v.vel.z * 0.35), big ? 0.7 : 0.22, big ? 2.2 : 1.1, 0.55); }
    }
  }

  // The missile part in someone's arms
  #carry(m, n) { if (!m.load) { if (!n) return; m.load = new Load(this.shared); m.load.position.set(0, 1.22, -0.55); m.load.rotation.y = Math.PI / 2; m.add(m.load); } m.load.show(n); if (n) for (const a of m.arms) { a.u.rotation.x = 0.95; a.l.rotation.x = 0.75; } }

  // Sit a figure in a car, jeep or boat. Pilots are hidden behind their canopy.
  #seat(m, p, v, pos, quat, seat, dt) { const at = v.spec.seats?.[seat]; m.visible = !!at; if (!at) return; const tiny = v.kind === 'car'; m.position.set(at[0], at[1] - (tiny ? 0.35 : 0.82), at[2]).applyQuaternion(quat).add(pos); m.quaternion.copy(quat); m.scale.setScalar(tiny ? 0.62 : 0.88); m.pose(p, dt, true); }

  // Your friends
  #others(game, dt) {
    const cam = this.camera.position; for (const [id, f] of this.friends) if (!game.others.has(id)) { this.scene.remove(f.m, f.blob); f.m.dispose(); this.friends.delete(id); }
    for (const o of game.others.values()) {
      let f = this.friends.get(o.id); if (!f) { f = { m: new PersonModel(this.shared, COLORS[o.color] || COLORS[0]), blob: new Blob(this.shared) }; this.friends.set(o.id, f); this.scene.add(f.m, f.blob); }
      f.blob.visible = false; f.m.visible = false; const in_ = o.on?.spec.sub && (o.flags & 32768) ? o.on : null; if (in_ !== (this.indoors && !o.ride ? this.indoors : null) && !(o.ride?.spec.sub && this.indoors === o.ride)) { if (in_ || this.indoors) continue; } if (o.ride?.spec.sub) { if (this.indoors !== o.ride) continue; const h = STATIONS[0], v = o.ride, S = Math.sin(v.heading), C = Math.cos(v.heading); f.m.visible = true; f.m.scale.setScalar(1); f.m.position.set(this.hull0.x + C * h.x - S * (h.z - 0.1), this.hull0.y + 0.08, this.hull0.z + S * h.x + C * (h.z - 0.1)); f.m.quaternion.setFromAxisAngle(Y, -v.heading); f.m.pose(o, dt, true); continue; } if (!o.seen || (!o.ride && !o.track.length) || o.at.distanceToSquared(cam) > 700 * 700) continue;
      if (o.ride) { const j = this.rides.get(o.ride.id); if (j && !(o.ride === game.ride && this.mode === 'cockpit' && o.seat < 2)) this.#seat(f.m, o, o.ride, j.pos, j.quat, o.seat, dt); continue; }
      f.m.visible = true; f.m.scale.setScalar(1); f.m.position.copy(o.at); if (in_) f.m.position.sub(in_.pos).add(this.hull0); f.m.quaternion.setFromAxisAngle(Y, -o.heading); f.m.pose(o, dt); this.#carry(f.m, o.carry || 0); if (!o.on) this.#shade(f.blob, o.at, 0, [0.85, 0.85], o.state === 'chute' || o.state === 'swim');
      if (o.state === 'swim' && o.speed > 1 && Math.random() < dt * 8) this.puffs.add(3, _v.copy(o.at).setY(0.1), _w.set(0, 1.6, 0), 0.09, 0.3, 0.45);
    }
  }

  #you(game, dt, inside) {
    const p = game.person, r = game.ride, m = this.person, me = game.player;
    m.visible = me.alive && !inside && !this.scope && !r?.spec.sub && !(game.cabin && !this.indoors); this.blob.visible = false; if (!m.visible) return; if (game.cabin && !r) { m.scale.setScalar(1); m.position.copy(this.feet); m.quaternion.setFromAxisAngle(Y, -p.heading); m.pose(p, dt); return; } if (r) return this.#seat(m, p, r, this.at, this.atQ, game.seat, dt);
    m.scale.setScalar(1); m.position.copy(this.at); m.quaternion.setFromAxisAngle(Y, -p.heading); m.pose(p, dt); this.#carry(m, p.carry || 0); this.#shade(this.blob, this.at, 0, [0.85, 0.85], p.state === 'chute' || p.state === 'swim');
    this.step = (this.step || 0) + dt; if (p.state === 'swim' && p.speed > 1 && this.step > 0.12) { this.step = 0; this.puffs.add(3, _v.copy(this.at).setY(0.1), _w.set((Math.random() - 0.5) * 1.5, 1.6, (Math.random() - 0.5) * 1.5), 0.09, 0.3, 0.45); } if (p.state === 'run' && this.step > 0.2) { this.step = 0; this.puffs.add(0, _v.copy(this.at).setY(this.at.y + 0.08), _w.set(0, 0.5, 0), 0.1, 0.5, 0.5, 0.2); }
  }

  #camera(game, dt, back) {
    const boat = game.boat, cam = this.camera, me = game.player, ride = game.ride, f = game.flying ? ride.flight : null, body = game.body;
    if (!(this.mode === 'top' && f?.spec.bomber && !f.landed)) this.sighting = false; this.shake = Math.max(0, this.shake - dt * 1.8); let wantFov = 62, nearBy = false;
    if (this.watch || this.atPad) { // standing back from the launch pad, or beside a rocket on its way up
      const s = this.watch && this.seenNow, pad = game.centre.pad, up = s && !s.wait, p = up ? (s.booster ? this.cosmos.spot(game, s, this.at) : this.cosmos.place(game, s, this.at)) : { x: this.at.x + gap(pad.x - this.at.x), y: pad.y, z: this.at.z + gap(pad.z - this.at.z) }, tall = s?.booster ? 0 : this.cosmos.models.get(up || s ? this.watch : 'pad')?.long || 50, far = (s?.booster ? 62 + Math.min(40, Math.max(0, s.x[2]) * 0.1) : tall * (up && s.h > 400 ? 1.5 : 1.9) + 12) * (cam.aspect < 1 ? 1.45 : 1); wantFov = 48; _q.setFromAxisAngle(Y, -this.eye.yaw).multiply(_q2.setFromAxisAngle(X, Math.min(this.eye.pitch, 0.5))); _t.set(p.x, p.y + tall * (up && s.h > 60 ? 0.35 : 0.47), p.z); _w.set(0, 0, 1).applyQuaternion(_q); cam.position.copy(_t).addScaledVector(_w, far); cam.position.y = Math.max(cam.position.y, this.world.surface(cam.position.x, cam.position.z) + 2.2); cam.up.copy(Y); cam.lookAt(_t); this.fresh = true; this.fov = wantFov;
    } else if (this.scope || this.indoors || (boat && (this.lookOut || (ride && this.mode !== 'top')) && me.alive)) { const o = this.#boatCamera(game, dt); wantFov = o; nearBy = true; if (this.scope) this.fov = o;
    } else if (this.follow) { // ride along behind a flying missile, then look at where it came down
      const s = this.follow, p = s.pos, v = s.vel, L = Math.hypot(v.x, v.y, v.z) || 1; nearBy = false; wantFov = 60; if (s.done) s.gone = (s.gone || 0) + dt;
      if (s.done) { const a = s.gone * 0.25 + Math.atan2(-v.x, -v.z); _v.set(p.x + Math.sin(a) * 190, p.y + 75, p.z + Math.cos(a) * 190); } else if (s.t < 1.6) _v.set(s.from.x - 11, s.from.y + 3, s.from.z + 15); else { const H = Math.hypot(v.x, v.z) || 1; _v.set(p.x - v.x / L * 30 - v.z / H * 15, p.y - v.y / L * 30 + 9, p.z - v.z / L * 30 + v.x / H * 15); }
      _v.y = Math.max(_v.y, this.world.surface(_v.x, _v.z) + 5); if (s.t < 0.1 || (s.done && s.gone <= dt)) cam.position.copy(_v); else if (s.done || s.t < 2.6) cam.position.lerp(_v, ease(s.done ? 3 : 4, dt)); else cam.position.copy(_v); cam.up.copy(Y); _t.set(p.x + (s.done || s.t < 1.6 ? 0 : v.x / L * 40), p.y + (s.done || s.t < 1.6 ? 4 : v.y / L * 40), p.z + (s.done || s.t < 1.6 ? 0 : v.z / L * 40)); cam.lookAt(_t); this.fresh = true; this.shaken = true;
    } else if (!me.alive) {
      // Circle slowly around the place it happened.
      this.orbit = (this.orbit || 0) + dt * 0.35;
      _v.copy(this.at).add(_w.set(Math.sin(this.orbit) * 110, 48, Math.cos(this.orbit) * 110)); _v.y = Math.max(_v.y, this.world.surface(_v.x, _v.z) + 25);
      cam.position.lerp(_v, ease(2, dt)); cam.up.copy(Y); cam.lookAt(this.at); wantFov = 55;
    } else if (this.mode === 'top' && f?.spec.bomber && !f.landed) { // the bombsight: stays on one spot of the ground until you move it
      _v.copy(this.at).y -= 3; cam.position.copy(_v); const pick = game.war.pick, T = this.gazeTurn, H = { x: Math.sin(f.heading), z: -Math.cos(f.heading) }, look = (x, z) => ({ x: this.at.x + gap(x - this.at.x), z: this.at.z + gap(z - this.at.z), y: this.world.surface(x, z) });
      if (this.sighting !== true) { this.sighting = true; this.fresh = true; this.gaze = null; this.locked = null; }
      if (pick && this.locked !== pick) { this.locked = pick; this.gaze = look(pick.x, pick.z); this.held = true; } if (!pick) this.locked = null; if (T.x || T.y) this.held = false; if (pick && this.held) this.gaze = look(pick.x, pick.z);
      const lost = !this.gaze || (!this.held && (this.gaze.x - this.at.x) * H.x + (this.gaze.z - this.at.z) * H.z < -250); if (lost) { const L = Math.min(2600, Math.max(700, (this.at.y - this.world.surface(this.at.x, this.at.z)) * 3.6)); this.gaze = look(this.at.x + H.x * L, this.at.z + H.z * L); }
      if (T.x || T.y) { const dx = this.gaze.x - cam.position.x, dy = this.gaze.y - cam.position.y, dz = this.gaze.z - cam.position.z, yaw = Math.atan2(dx, -dz) + T.x * 0.55, pitch = Math.min(-0.03, Math.max(-1.5, Math.atan2(dy, Math.hypot(dx, dz)) + T.y * 0.55)); _v.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); const hit = this.#cast(cam.position, _v); if (hit) this.gaze = hit; }
      _t.set(this.gaze.x, this.gaze.y, this.gaze.z); cam.up.copy(Y); cam.lookAt(_t); if (!this.fresh) { _q2.copy(cam.quaternion); cam.quaternion.copy(this.camQ).slerp(_q2, ease(22, dt)); } this.camQ.copy(cam.quaternion); wantFov = 32; this.shaken = true;
    } else if (this.mode === 'top' && !this.under) {
      const S = f ? { top: (f.spec.lift > 40 ? 170 : 110) + (f.spec.heli ? 20 : 0) + (f.spec.bomber ? 40 : 0) } : SHOT[body.kind], sp = Math.abs(body.speed); _v.set(this.at.x + body.vel.x * 0.28, this.at.y + S.top + sp * (f ? 0.3 : 1.1), this.at.z + body.vel.z * 0.28);
      if (this.fresh) cam.position.copy(_v); else { cam.position.x += (_v.x - cam.position.x) * ease(8, dt); cam.position.z += (_v.z - cam.position.z) * ease(8, dt); cam.position.y += (_v.y - cam.position.y) * ease(3, dt); }
      cam.quaternion.setFromAxisAngle(X, -Math.PI / 2); wantFov = 52;
    } else if (f) {
      const heli = !!f.spec.heli, jet = f.spec.lift > 40; if (heli) { // steady camera: turns with the nose and follows the gun, but does not tilt
        wantFov = 62 + f.boost * 7; _q.setFromAxisAngle(Y, -Math.atan2(Math.sin(f.heading), Math.cos(f.heading))).multiply(_q2.setFromAxisAngle(X, f.aim * 0.6)); if (this.fresh) this.camQ.copy(_q); else this.camQ.slerp(_q, ease(7, dt)); _q2.copy(this.camQ); if (back) _q2.multiply(_q.setFromAxisAngle(Y, -back.x));
        if (this.mode === 'cockpit') { _v.set(0, 1.25, -3.4).applyQuaternion(this.atQ); cam.position.copy(_v).add(this.at); nearBy = true; wantFov = 70; cam.quaternion.copy(_q2).multiply(_q.setFromAxisAngle(X, -0.04)).multiply(_q.setFromAxisAngle(Z, -f.lean * 0.4)); }
        else { _v.set(0, 6.4, 21 + f.boost * 3).applyQuaternion(_q2).add(this.at); _v.y = Math.max(_v.y, this.world.surface(_v.x, _v.z) + 1.6); cam.position.copy(_v); cam.quaternion.copy(_q2).multiply(_q.setFromAxisAngle(X, -0.12)); }
      } else { wantFov = 62 + f.boost * 13 * (jet ? 1 : 0.5) + Math.max(0, f.speed - 200) * 0.03 - f.brake * 4;
      if (this.mode === 'cockpit') {
        cam.position.set(0, f.spec.bomber ? 1.6 : jet ? 1.35 : 1.0, f.spec.bomber ? -8 : jet ? -5.4 : -0.9).applyQuaternion(this.atQ).add(this.at); cam.quaternion.copy(this.atQ); nearBy = true;
        if (back) cam.quaternion.multiply(_q.setFromAxisAngle(Y, -back.x)).multiply(_q2.setFromAxisAngle(X, back.y)); wantFov = 68 + f.boost * 9;
      } else {
        // Chase: the camera turns after the plane with a small delay, and leans about half as much.
        _q.copy(this.atQ); if (f.easy) _q.multiply(_q2.setFromAxisAngle(Z, f.bank * 0.48));
        if (this.fresh) this.camQ.copy(_q); else this.camQ.slerp(_q, ease(5.2, dt));
        _q2.copy(this.camQ); if (back) _q2.multiply(_q.setFromAxisAngle(Y, -back.x)).multiply(_q.setFromAxisAngle(X, back.y));
        const big = !!f.spec.bomber, far = (big ? 38 : jet ? 27 : 17) + f.boost * 4 - f.brake * (f.landed ? 0 : 5); _v.set(0, big ? 19 : jet ? 7.6 : 4.8, far).applyQuaternion(_q2).add(this.at); _v.y = Math.max(_v.y, this.world.surface(_v.x, _v.z) + 1.6);
        cam.position.copy(_v); cam.quaternion.copy(_q2).multiply(_q.setFromAxisAngle(X, -0.10));
      } }
    } else {
      const S = SHOT[body.kind], e = this.eye; nearBy = true; _q.setFromAxisAngle(Y, -e.yaw).multiply(_q2.setFromAxisAngle(X, e.pitch));
      const top = this.under && this.under.floor + (inHall(this.under, this.at) ? 6.6 : 3.1);
      if (this.mode === 'cockpit') { _v.set(...S.eye); ride ? _v.applyQuaternion(this.atQ) : _v.applyAxisAngle(Y, -e.yaw); cam.position.copy(_v).add(this.at); if (body.state === 'swim') cam.position.y = Math.max(cam.position.y, 0.35); cam.quaternion.copy(_q); wantFov = 70; }
      else {
        const sp = Math.abs(body.speed); wantFov = 62 + (ride ? Math.min(14, sp * 0.26) : body.state === 'run' ? 4 : 0); _t.copy(this.at); _t.y += S.up + (body.state === 'swim' ? 0.6 : 0); if (!ride) { _w.set(0.42, 0, 0).applyAxisAngle(Y, -e.yaw); _t.add(_w); }
        const want = S.far * (body.state === 'chute' ? 2.4 : 1) + (ride ? sp * 0.05 : 0); _w.set(0, 0.12, 1).applyQuaternion(_q); let far = want;
        // Come closer when a hill or a wall is in the way
        for (let i = 1; i <= 8; i++) { const d = want * i / 8; _v.copy(_t).addScaledVector(_w, d); if (_v.y < this.#ground(_v.x, _v.z) + 0.35) { far = Math.min(far, d); _w.y = Math.max(_w.y, (this.#ground(_v.x, _v.z) + 0.4 - _t.y) / d); } const y0 = _v.x, z0 = _v.z; if (body.kind !== 'ship' && game.solids.push(_v, 0.25, 0.3, 0, game.ride?.hull?.[0] || game.deck?.v.hull[0], false) > 0) { far = Math.max(0.8, want * (i - 1) / 8); break; } _v.x = y0; _v.z = z0; }
        this.pull = this.fresh ? far : this.pull + (far - this.pull) * ease(far < this.pull ? 18 : 4, dt); cam.position.copy(_t).addScaledVector(_w, this.pull); cam.position.y = Math.max(cam.position.y, this.#ground(cam.position.x, cam.position.z) + 0.35); if (top) cam.position.y = Math.min(cam.position.y, top); cam.quaternion.copy(_q);
      }
    }
    if (!this.follow && !this.watch && !this.atPad) this.fresh = false;
    const rumble = this.shake + (f ? f.boost * 0.05 : 0) * (me.alive ? 1 : 0);
    if (rumble > 0.001) { const t = this.shared.uTime.value; cam.quaternion.multiply(_q.setFromAxisAngle(X, Math.sin(t * 47) * 0.02 * rumble)).multiply(_q.setFromAxisAngle(Z, Math.sin(t * 39 + 1) * 0.026 * rumble)); }
    this.fov += (wantFov - this.fov) * ease(3.5, dt); if (cam.far !== 12000) cam.far = 12000;
    // Narrow phone screens need a wider lens.
    cam.fov = cam.aspect < 1.3 ? Math.min(85, this.fov * 1.2) : this.fov; cam.near = this.indoors ? 0.06 : nearBy ? 0.18 : this.watch || this.atPad ? 4 : 0.6; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.shared.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / this.rh;
  }

  // In the submarine: your own eyes in its rooms, the periscope, or swimming along outside
  #boatCamera(game, dt) {
    const cam = this.camera, v = game.boat, e = this.eye, F = this.feet, L = this.loc, s = Math.sin(v.heading), c = Math.cos(v.heading); _q.setFromAxisAngle(Y, -e.yaw).multiply(_q2.setFromAxisAngle(X, e.pitch)); cam.up.copy(Y);
    if (this.scope) { const z = HULL.sail.z + 0.6, y = v.pos.y + 11 + v.S.scope * 5.6, up = Math.max(y + 0.4, Math.min(y, 0) + 0.4), roll = v.keel < 12 ? 0.25 : 1; cam.position.set(this.hull0.x - s * z, up, this.hull0.z + c * z); cam.quaternion.copy(_q).multiply(_q2.setFromAxisAngle(Z, -v.roll * 0.5 * roll)); return this.zoom > 1 ? 9 : 38; }
    if (this.indoors) {
      if (game.ride) { cam.position.set(F.x, F.y + 1.28, F.z); cam.quaternion.copy(_q); return 72; } const eye = 1.62; if (this.mode === 'cockpit') { cam.position.set(F.x, F.y + eye + Math.abs(Math.sin(game.person.stride)) * 0.025, F.z); cam.quaternion.copy(_q); return 74; }
      _w.set(0.3, 0, 0).applyAxisAngle(Y, -e.yaw); _t.set(F.x + _w.x, F.y + 1.6, F.z + _w.z); _w.set(0, 0.06, 1).applyQuaternion(_q); let far = 1.9; const d = game.in.d, top = FLOOR[d] + 2.42 - L.y; for (let i = 1; i <= 10; i++) { const q = 1.9 * i / 10, x = _t.x + _w.x * q - F.x, z = _t.z + _w.z * q - F.z; if (blocked(L.x + c * x + s * z, L.z - s * x + c * z, d, 0.12)) { far = Math.max(0.35, q - 0.25); break; } }
      this.pull = this.fresh ? far : this.pull + (far - this.pull) * ease(far < this.pull ? 18 : 4, dt); cam.position.copy(_t).addScaledVector(_w, this.pull); cam.position.y = Math.max(F.y + 0.25, Math.min(F.y + top, cam.position.y)); cam.quaternion.copy(_q); return 70;
    }
    // Outside: behind the tower, above or below the waves but never half way
    if (this.lookOut && !game.ride) _q.setFromAxisAngle(Y, -(v.heading + 0.5)).multiply(_q2.setFromAxisAngle(X, -0.10)); const at = this.hull0, far = 74 + Math.abs(v.u) * 0.8; _w.set(0, 0.10, 1).applyQuaternion(_q); _t.set(at.x, at.y + 5, at.z); cam.position.copy(_t).addScaledVector(_w, far); const under = v.pos.y < -10.5, y = cam.position.y; if (under) cam.position.y = Math.min(y, -1.3); else if (v.pos.y > -7.5) cam.position.y = Math.max(y, 1.4); else if (Math.abs(y) < 1.3) cam.position.y = this.camera.wet ? -1.3 : 1.3; cam.wet = cam.position.y < 0; const g = this.world.height(cam.position.x, cam.position.z) + 2.5; if (cam.position.y < g) cam.position.y = Math.min(g, cam.wet ? -1.3 : 1e9); cam.lookAt(_t.x - _w.x * 8, _t.y + 1, _t.z - _w.z * 8); return 58;
  }

  // Where something in the world lands on the screen, in layout units.
  // The spot on the ground under a point of the screen (0 to 1), or null for sky
  spot(u, v) { const c = this.camera; c.updateMatrixWorld(); _v.set(u * 2 - 1, 1 - v * 2, 0.5).unproject(c).sub(c.position).normalize(); return this.#cast(c.position, _v); }
  #cast(o, d) { let t = 0, h = 15; for (let i = 0; i < 700 && t < 9000; i++) { t += h; const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y <= this.world.surface(x, z)) { if (h < 1) return { x, y, z, d: t }; t -= h; h /= 5; } else if (h >= 15) h = Math.min(60, 15 + t * 0.01); } return null; }
  project(v) {
    _v.copy(v).project(this.camera);
    const x = (_v.x * 0.5 + 0.5) * this.w, y = (0.5 - _v.y * 0.5) * this.h, behind = _v.z > 1;
    return { x, y, behind, on: !behind && x > 4 && y > 4 && x < this.w - 4 && y < this.h - 4 };
  }
}
const M = new THREE.Matrix4(), inHall = (f, p) => { const q = inside(f, p.x, p.z); return q.z > -8 && q.z < 12; };
