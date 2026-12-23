// Things that come and go: wing trails, bullets, smoke, fire, sparks.
import * as THREE from 'three';
import { COMMON } from './glsl.js';

// Thin ribbons that always face the camera. Rebuilt every frame.
export class Ribbons {
  constructor(scene, shared, max = 5000) {
    this.max = max; this.pos = new Float32Array(max * 12); this.col = new Float32Array(max * 16);
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: shared, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 tint; varying vec4 vC; void main(){ vC=tint; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: COMMON + `varying vec4 vC; void main(){ if(vC.a<bayer()) discard; gl_FragColor=vec4(vC.rgb,1.); }` }));
    m.frustumCulled = false; scene.add(m);
    this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  begin(camera, px) { this.n = 0; this.cam = camera.position; this.px = px; }
  // One piece from p to q. Never thinner than about one pixel, so it does not flicker.
  piece(p, q, wp, wq, r, g, b, ap, aq) {
    if (this.n >= this.max) return;
    const { a, s, cam, px, pos, col } = this, i = this.n++;
    a.copy(q).sub(p); s.copy(p).sub(cam); const d = s.length(); s.cross(a).normalize();
    const w1 = Math.max(wp, d * px * 0.55), w2 = Math.max(wq, this.b.copy(q).sub(cam).length() * px * 0.55);
    pos.set([p.x + s.x * w1, p.y + s.y * w1, p.z + s.z * w1, p.x - s.x * w1, p.y - s.y * w1, p.z - s.z * w1,
      q.x + s.x * w2, q.y + s.y * w2, q.z + s.z * w2, q.x - s.x * w2, q.y - s.y * w2, q.z - s.z * w2], i * 12);
    col.set([r, g, b, ap, r, g, b, ap, r, g, b, aq, r, g, b, aq], i * 16);
  }
  // Lies flat, for wakes on the water and skid marks on the ground
  flat(p, q, w1, w2, r, g, b, ap, aq) {
    if (this.n >= this.max) return; const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz); if (L < 1e-4 || L > 60) return; const sx = -dz / L, sz = dx / L, i = this.n++;
    this.pos.set([p.x + sx * w1, p.y, p.z + sz * w1, p.x - sx * w1, p.y, p.z - sz * w1, q.x + sx * w2, q.y, q.z + sz * w2, q.x - sx * w2, q.y, q.z - sz * w2], i * 12); this.col.set([r, g, b, ap, r, g, b, ap, r, g, b, aq, r, g, b, aq], i * 16);
  }
  end() {
    this.geo.setDrawRange(0, this.n * 6);
    for (const k of ['position', 'tint']) { const at = this.geo.getAttribute(k); at.clearUpdateRanges(); at.addUpdateRange(0, this.n * 4 * at.itemSize); at.needsUpdate = true; }
  }
}

// A wing-tip trail: a list of points that fade with age.
export class Trail {
  // look: colour, start width, how fast it widens, seconds between points
  constructor(life = 2.6, look = {}) { this.points = []; this.life = life; this.t = 0; this.look = { c: [1, 0.97, 0.97], w: 0.1, grow: 0, gap: 0.045, ...look }; }
  update(dt, at, strength) {
    this.t += dt;
    const last = this.points.at(-1);
    if (!last || this.t - last.t > this.look.gap) this.points.push({ p: at.clone(), t: this.t, a: strength });
    while (this.points.length && this.t - this.points[0].t > this.life) this.points.shift();
  }
  draw(rib, at) {
    const P = this.points;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[i + 1], fa = a.a * (1 - (this.t - a.t) / this.life);
      const fb = b ? b.a * (1 - (this.t - b.t) / this.life) : a.a;
      const L = this.look, end = b ? b.p : at; if ((fa > 0.03 || fb > 0.03) && end) (L.flat ? rib.flat : rib.piece).call(rib, a.p, end, L.w + L.grow * (this.t - a.t), L.w + (b ? L.grow * (this.t - b.t) : 0), ...L.c, fa, fb);
    }
  }
}

// Puffs: 0 smoke, 1 fire, 2 spark, 3 water spray.
export class Puffs {
  constructor(scene, shared, max = 1400) {
    this.max = max; this.list = [];
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new Float32Array(max * 4); this.B = new Float32Array(max * 4);
    g.setAttribute('at', new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('info', new THREE.InstancedBufferAttribute(this.B, 4).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: shared, vertexShader: COMMON + /* glsl */`
      attribute vec4 at,info; varying vec2 vP; varying vec4 vI; varying vec3 vR,vU,vB;
      void main(){ vI=info; vP=position.xy; vB=normalize(cameraPosition-at.xyz); vR=normalize(cross(vec3(0,1,0),vB)); vU=cross(vB,vR);
        float s=max(at.w,distance(at.xyz,cameraPosition)*uPx*.8);
        gl_Position=projectionMatrix*viewMatrix*vec4(at.xyz+(vR*position.x+vU*position.y)*s,1.); }`,
      fragmentShader: COMMON + /* glsl */`
      varying vec2 vP; varying vec4 vI; varying vec3 vR,vU,vB;  // kind, age 0..1, seed, darkness
      void main(){ float k=vI.x,a=vI.y; vec3 c;
        if(k>1.5&&k<2.5){ if(a>bayer()+.3) discard; gl_FragColor=vec4(a<.5?vec3(1.,1.,.8):vec3(1.,.7,.25),1.); return; }
        float n=vnoise(vP*2.6+vI.z), f=vnoise(vP*6.+vI.z*3.); float r=length(vP)+(n-.5)*.6+(f-.5)*.2; if(r>.9) discard;
        vec3 N=normalize(vR*vP.x+vU*vP.y+vB*.6); float t=floor(clamp(dot(N,LIGHT)*.5+.5+(f-.5)*.2,0.,.99)*4.)/3.;
        if(k<.5){ if(1.-a<bayer()) discard; c=mix(mix(vec3(.62,.52,.74),vec3(1.,.95,.92),t),mix(vec3(.17,.12,.23),vec3(.45,.35,.44),t),vI.w); }
        else if(k<1.5){ float h=a*1.25+r*.55+(f-.5)*.4; if(h>1.28) discard; c=h<.35?vec3(1.,1.,.86):h<.58?vec3(1.,.87,.40):h<.82?vec3(.98,.55,.16):h<1.02?vec3(.70,.21,.17):vec3(.28,.14,.24); }
        else { if(1.-a<bayer()) discard; c=mix(vec3(.62,.80,.88),vec3(1.),t); }
        gl_FragColor=vec4(finish(c),1.); }` }));
    m.frustumCulled = false; scene.add(m);
  }
  add(kind, pos, vel, size, grow, life, dark = 0) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ kind, x: pos.x, y: pos.y, z: pos.z, vx: vel?.x || 0, vy: vel?.y || 0, vz: vel?.z || 0, size, grow, life, t: 0, seed: Math.random() * 60, dark });
  }
  explode(pos, size = 1, vel) {
    const v = new THREE.Vector3(), r = () => Math.random() * 2 - 1;
    for (let i = 0; i < 16; i++) { v.set(r(), r(), r()).multiplyScalar(58 * size); if (vel) v.addScaledVector(vel, 0.25); this.add(1, pos, v, (3 + Math.random() * 6) * size, 8 * size, 0.6 + Math.random() * 0.6); }
    for (let i = 0; i < 14; i++) { v.set(r(), r() + 0.5, r()).multiplyScalar(44 * size); if (vel) v.addScaledVector(vel, 0.18); this.add(0, pos, v, (4 + Math.random() * 5) * size, 6 * size, 2 + Math.random() * 2, 0.55 + Math.random() * 0.4); }
    for (let i = 0; i < 22; i++) { v.set(r(), r(), r()).multiplyScalar(95 * size); if (vel) v.addScaledVector(vel, 0.3); this.add(2, pos, v, 0.7, 0, 0.5 + Math.random() * 0.7); }
  }
  splash(pos, size = 1) {
    const v = new THREE.Vector3();
    for (let i = 0; i < 8 * size + 2; i++) { v.set((Math.random() - 0.5) * 14, 16 + Math.random() * 22 * Math.sqrt(size), (Math.random() - 0.5) * 14); this.add(3, pos, v, 1.6 + 2 * size * Math.random(), 4 * size, 0.6 + Math.random() * 0.5); }
  }
  update(dt) {
    const L = this.list; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt; if (p.t >= p.life) continue;
      const drag = Math.exp(-(p.kind === 2 ? 1.2 : 2.2) * dt);
      p.vx *= drag; p.vy = p.vy * drag - (p.kind === 3 ? 34 : p.kind === 2 ? 26 : -3) * dt; p.vz *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt;
      this.A.set([p.x, p.y, p.z, p.size], n * 4); this.B.set([p.kind, p.t / p.life, p.seed, p.dark], n * 4); L[n++] = p;
    }
    L.length = n; this.geo.instanceCount = n;
    for (const k of ['at', 'info']) this.geo.getAttribute(k).needsUpdate = true;
  }
}
