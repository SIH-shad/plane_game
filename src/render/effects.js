// Things that come and go: wing trails, bullets, smoke, fire, sparks.
import * as THREE from 'three';
import { COMMON, VERT } from './glsl.js';

// Thin ribbons that always face the camera. Rebuilt every frame.
export class Ribbons {
  constructor(scene, shared, max = 5000) {
    this.max = max; this.pos = new Float32Array(max * 12); this.col = new Float32Array(max * 16);
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setAttribute('side', new THREE.BufferAttribute(Float32Array.from({ length: max * 4 }, (_, i) => (i & 1 ? -1 : 1)), 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: shared, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 tint; attribute float side; varying float vS; varying vec4 vC; varying vec3 vW; void main(){ vW=position; vC=tint; vS=side; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: COMMON + `varying float vS; varying vec4 vC; varying vec3 vW; void main(){ float e=1.-abs(vS); if(vC.a>.985){ gl_FragColor=vec4(vC.rgb*2.2,smoothstep(0.,.5,e)); return; } vec3 l=vC.rgb*(vec3(.62,.56,.66)+SUNLIGHT*.30); gl_FragColor=vec4(l,clamp(vC.a,0.,1.)*smoothstep(0.,.75,e)*mix(.55,1.25,smoothstep(.75,.2,tn(vW.xz/4.7).b))*.85); }` }));
    m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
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
      const L = this.look, end = b ? b.p : at; if ((fa > 0.03 || fb > 0.03) && end) (L.flat ? rib.flat : rib.piece).call(rib, a.p, end, L.w + L.grow * (this.t - a.t), L.w + (b ? L.grow * (this.t - b.t) : 0), ...L.c, Math.min(0.92, fa), Math.min(0.92, fb));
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
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: shared, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: VERT + /* glsl */`
      attribute vec4 at,info; varying vec3 vV; varying vec2 vP; varying vec4 vI; varying vec3 vR,vU,vB;
      void main(){ vI=info; vP=position.xy; vB=normalize(cameraPosition-at.xyz); vR=normalize(cross(vec3(0,1,0),vB)); vU=cross(vB,vR);
        float s=max(at.w,distance(at.xyz,cameraPosition)*uPx*.8);
        vec3 w=at.xyz+(vR*position.x+vU*position.y)*s*1.25; vV=w-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: COMMON + /* glsl */`
      varying vec2 vP; varying vec4 vI; varying vec3 vR,vU,vB,vV;  // kind, age 0..1, seed, darkness
      void main(){ float k=vI.x,a=vI.y,d=length(vV); vec3 V=vV/d; vec2 p=vP*1.25; float close=smoothstep(.3,2.5,d);
        if(k>1.5&&k<2.5){ float r=dot(p,p), g=exp(-r*7.)*(1.-a*a); gl_FragColor=vec4(mix(vec3(1.,.42,.10),vec3(1.,.86,.55),g)*g*3.4,0.); return; }
        vec2 o=vec2(vI.z*.137,vI.z*.311); float n=tn(p*.09+o+a*.03).r, f=tn(p*.27+o*1.7-a*.05).g; float r=length(p)+(n-.5)*.75+(f-.5)*.38;
        vec2 q=p*.95-(vec2(n,f)-.5)*1.1; vec3 N=normalize(vR*q.x+vU*q.y+vB*sqrt(max(.10,1.-dot(q,q)))); float s=max(dot(V,SUN),0.);
        if(k<.5){ float A=smoothstep(1.02,.25,r)*pow(1.-a,1.15)*mix(.62,.86,vI.w)*close; vec3 al=mix(vec3(.82,.79,.80),vec3(.115,.10,.11),vI.w); vec3 c=al*(skylight(N)*.95+SUNLIGHT*(max(dot(N,LIGHT),0.)*.62+.10)); c+=al*SUNLIGHT*pow(s,6.)*(1.-A)*.9; gl_FragColor=vec4(fog(c,V,d)*A,A); }
        else if(k<1.5){ float h=a*1.15+r*.62+(f-.5)*.5; float A=smoothstep(1.05,.55,r)*smoothstep(1.,.75,a); vec3 c=mix(vec3(3.4,2.5,1.3),vec3(2.6,1.05,.22),smoothstep(.15,.55,h)); c=mix(c,vec3(1.1,.24,.06),smoothstep(.55,.85,h)); c=mix(c,vec3(.10,.07,.07),smoothstep(.85,1.2,h)); gl_FragColor=vec4(c*A,A*smoothstep(.35,1.,h)*.9); }
        else { float A=smoothstep(1.02,.2,r)*(1.-a)*.8*close*smoothstep(.25,.6,f+(1.-a)*.35); vec3 c=vec3(.93,.95,.97)*(skylight(N)+SUNLIGHT*(max(dot(N,LIGHT),0.)*.55+.12))+SUNLIGHT*pow(s,5.)*.5; gl_FragColor=vec4(fog(c,V,d)*A,A); }
      }` }));
    m.renderOrder = 7;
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
