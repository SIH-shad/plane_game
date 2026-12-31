// Space: the real Earth from any height, stars, rockets and satellites on their way.
import * as THREE from 'three';
import { COMMON } from './glsl.js';
import { spaceLight } from './jet.js';
import { LAND } from './earth.js';
import { RocketModel } from './rocket.js';
import { RE, fixed, unit, cross, add, orbit, coast, seen, len } from '../sim/orbit.js';
import { gap } from '../sim/places.js';
import { SUN } from '../sim/world.js';

const MM = 1e-6, clamp = THREE.MathUtils.clamp, Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const SUNF = unit([0.44, 0.80, 0.39]), LOW = new THREE.Vector3(...SUN); // where the sun is, seen from the turning Earth: rockets fly into the light
export const TINT = { NAV: '#8df0a4', COM: '#ffcb52', CAM: '#7fe0e6' }, HIGH = 9000; // above HIGH metres the picture changes from the island world to the whole Earth
// East, up and south at a point: the same axes the island world uses
const axes = (f) => { const U = unit(f), N = unit(add([0, 0, 1], U, -U[2])), E = cross(N, U); return { E, U, S: N.map((v) => -v) }; }, into = (A, d) => new THREE.Vector3(A.E[0] * d[0] + A.E[1] * d[1] + A.E[2] * d[2], A.U[0] * d[0] + A.U[1] * d[1] + A.U[2] * d[2], A.S[0] * d[0] + A.S[1] * d[1] + A.S[2] * d[2]);

export class SpaceView {
  constructor(shared) {
    this.shared = shared; this.scene = new THREE.Scene(); this.back = new THREE.Scene(); const img = new THREE.TextureLoader().load(LAND, (t) => { t.needsUpdate = true; this.img = t.image; }); img.wrapS = THREE.RepeatWrapping; img.minFilter = THREE.LinearMipmapLinearFilter; img.magFilter = THREE.LinearFilter; img.generateMipmaps = true; img.colorSpace = THREE.NoColorSpace; img.flipY = false;
    this.u = { ...shared, ...spaceLight, uLand: { value: img }, uH: { value: 0.2 }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uM: { value: new THREE.Matrix3() }, uRot: { value: new THREE.Matrix3() }, uTan: { value: new THREE.Vector2(1, 1) }, uOff: { value: new THREE.Vector2() } };
    const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u=position.xy; gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: COMMON + /* glsl */`
      varying vec2 u; uniform sampler2D uLand; uniform vec3 uUp,uSunD; uniform mat3 uM,uRot; uniform vec2 uTan,uOff; uniform float uH; const float R=6.378137;   // thousands of kilometres
      float gPx; // size of a pixel on the ground, as a share of the Earth's radius
      vec4 t3(vec3 p, vec3 n, float f){ vec3 w=n*n; float l=max(0.,log2(gPx*f*512.)); return textureLod(uNoise,p.yz*f,l)*w.x+textureLod(uNoise,p.zx*f+.37,l)*w.y+textureLod(uNoise,p.xy*f+.71,l)*w.z; }
      float stars(vec3 d){ float s=0.; for(int k=0;k<2;k++){ float f=k==0?90.:210.; vec3 p=d*f, c=floor(p+.5); vec3 o=c+(vec3(hash(ivec2(c.xy)+int(c.z)*71),hash(ivec2(c.yz)+int(c.x)*37),hash(ivec2(c.zx)+int(c.y)*53))-.5)*.7; float h=hash(ivec2(c.xz)+int(c.y)*131+k*7); vec3 q=normalize(o); float e=acos(clamp(dot(q,d),-1.,1.)); if(h>.90) s+=pow((h-.90)*10.,3.)*exp(-e*e/(uPx*uPx*.9))*(k==0?1.6:.7); } return s; }
      void main(){
        vec2 q=(u+uOff)*uTan; vec3 d=normalize(uRot*vec3(q,-1.)), D=uM*d; float mu=dot(d,uSunD), low=1.-smoothstep(.010,.052,uH), ang=acos(clamp(mu,-1.,1.));
        float b=-dot(d,uUp)*(R+uH), c=uH*(2.*R+uH), disc=b*b-c; gPx=.0005; vec3 col=vec3(.004,.005,.010)+stars(D)*vec3(.95,.97,1.1)*(1.-low); vec3 upF=uM*uUp;
        // the band of our galaxy
        float mw=exp(-pow(dot(D,normalize(vec3(.45,.35,.82)))*5.,2.)); col+=mw*vec3(.030,.030,.045)*(.4+1.2*t3(D,D,1.3).g)*(1.-low);
        if(disc<0.||b<0.){ // past the edge of the Earth: only air, sun and stars
          float a=b>0.?max((c-b*b)/(2.*R),0.):uH; vec3 e=normalize(uUp*(R+uH)+d*max(b,0.)); float day=smoothstep(-.12,.10,dot(e,uSunD)), gold=1.-smoothstep(.0,.30,abs(dot(e,uSunD))); vec3 blue=mix(vec3(.26,.52,1.05),vec3(1.10,.52,.26),gold*exp(-a/.010)*.85); float thick=exp(-a/.0095)*1.0+exp(-a/.028)*.32; if(b<=0.) thick*=.35; col+=blue*thick*day*1.05;
          float disk=smoothstep(.0062,.0054,ang); col+=vec3(9.,8.2,7.)*disk+vec3(1.,.86,.66)*(exp(-ang*30.)*.55+exp(-ang*7.)*.10);
          if(low>0.) col=mix(col,skyBase(d)+vec3(3.,2.4,1.6)*disk,low);
        } else {
          float t=b-sqrt(disc); if(uH<.02) t=c/(b+sqrt(disc)); vec3 n=normalize(uUp*(R+uH)+d*t), P=normalize(uM*n); float px=t*uPx; float lon=atan(P.y,P.x)/6.2831853+.75, lat=asin(clamp(P.z,-1.,1.))/3.14159265; float lod=max(0.,log2(px*2048./40.07)); gPx=px/R; vec4 n0=t3(P,P,2.1), n1=t3(P,P,7.3), n2=t3(P,P,31.), n3=t3(P,P,140.), n4=t3(P,P,900.); float f3=1.-smoothstep(.002,.02,px), f4=1.-smoothstep(.0003,.004,px);
          float land=textureLod(uLand,vec2(lon,.5-lat)+(n2.rg-.5)*.0022*f3,lod).r; land+=((n2.g-.5)*.35+(n3.g-.5)*.25*f3)*(1.-smoothstep(1.,4.,lod)); float near=length(vec2(P.y,P.z))*R; if(P.x>0.) land=max(land,(n4.r*.6+n3.g*.5)*1.15*smoothstep(.055,.012,near)+.02); float L=smoothstep(.46,.54,land);
          float al=abs(lat)*180.; float dry=smoothstep(12.,19.,al)*(1.-smoothstep(29.,37.,al))*smoothstep(.36,.60,n0.r*.65+n1.r*.35+.06), cold=smoothstep(50.,66.,al+(n1.r-.5)*9.), ice=smoothstep(66.,74.,al+(n1.g-.5)*12.+(P.z<0.?6.:0.)); vec3 g=mix(vec3(.045,.13,.035),vec3(.18,.22,.07),n1.r*.6+n2.g*.4); g=mix(g,vec3(.60,.44,.24)*(.75+.5*n2.r),dry); g=mix(g,vec3(.13,.17,.09),cold); g=mix(g,vec3(.32,.26,.19)*(.7+.6*n2.g),smoothstep(.62,.80,n1.g+n0.g*.25)*.75); g*=.72+.35*n3.r*f3+.28*(1.-f3)*.5+.25*n4.g*f4; g=mix(g,vec3(.86,.90,.95),ice); if(P.x>0.) g=mix(g,vec3(.42,.20,.08)*(.6+.8*n4.g),smoothstep(.09,.04,near));
          float shelf=smoothstep(.18,.46,land); vec3 sea=mix(vec3(.008,.030,.085),vec3(.03,.15,.20),shelf*.7); sea*=.85+.3*n1.r; float s=dot(n,uSunD), day=smoothstep(-.10,.22,s); vec3 warm=mix(vec3(1.25,.55,.25),vec3(1.32,1.24,1.12),smoothstep(-.02,.34,s)); vec3 lit=warm*max(s,0.)*1.15+vec3(.10,.14,.22)*smoothstep(-.15,.2,s)*.6+vec3(.045,.060,.105); col=mix(sea,g,L)*lit;
          vec3 Rf=reflect(d,n); float gl=max(dot(Rf,uSunD),0.); col+=(1.-L)*warm*(pow(gl,160.)*.42+pow(gl,24.)*.13)*day*(.8+.4*n3.g);
          float town_=smoothstep(.52,.78,n1.r*.45+n2.g*.55)*(1.-dry*.8)*(1.-cold*.7); col+=L*(1.-ice)*vec3(1.,.68,.34)*smoothstep(.03,-.14,s)*town_*(.10+1.5*pow(max(1.-n3.b*2.2,0.),2.)*f3+.35*(1.-f3));   // towns at night
          vec3 w=P+vec3(n1.r,n1.g,n0.g)*.10; vec4 k1=t3(w,P,3.1), k2=t3(w+n2.r*.009,P,13.3); float cl=k1.r*.52+k1.g*.22+k2.g*.26+(n3.g-.5)*.12*f3+(n4.g-.5)*.08*f4; cl+=.10*exp(-pow((al-52.)/14.,2.))+.06*exp(-pow(al/9.,2.))-.09*exp(-pow((al-25.)/9.,2.)); float cv=smoothstep(.53,.74,cl); vec3 cc=vec3(.94,.95,.98)*(warm*max(s+.06,0.)*1.05+vec3(.10,.14,.22)*day+vec3(.030,.038,.062))*(.72+.42*k2.r); col=mix(col,cc,cv*.93);
          float gr=1.-max(dot(n,-d),0.); vec3 air=mix(vec3(1.05,.50,.28),vec3(.30,.55,1.05),smoothstep(-.02,.30,s)); col=mix(col,air*day*.92,clamp(pow(gr,3.2)*.86+.055,0.,.92)); col+=air*day*pow(gr,9.)*.35; if(low>0.) col=mix(col,haze(d),low*(1.-exp(-t/.0085)));
        }
        gl_FragColor=vec4(col,0.);
      }` })); tri.frustumCulled = false; this.back.add(tri);
    this.models = new Map(); this.lines = new Map(); this.lineM = {}; this.dot = this.#dots(48); this.scene.add(this.dot); this.labels = []; this.bits = [];
    // Satellites pass over our own sky too, like moving stars
    this.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(48 * 3), 3)), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uS: { value: 4 } }, vertexShader: 'uniform float uS; void main(){ gl_PointSize=uS; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.5,1.35,1.2)*exp(-r*r*4.),1.); }' })); this.stars.frustumCulled = false;
  }
  #dots(n) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('big', new THREE.BufferAttribute(new Float32Array(n), 1)); const o = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uS: { value: 8 } }, vertexShader: 'attribute vec3 color; attribute float big; varying vec3 c; uniform float uS; void main(){ c=color; vec3 e=cameraPosition,d=position-e; float t=clamp(-dot(e,d)/dot(d,d),0.,1.); float hid=length(e+d*t)<6.36&&t<.999?1.:0.; gl_PointSize=uS*big; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); if(hid>.5) gl_Position=vec4(2.,2.,2.,1.); }', fragmentShader: 'varying vec3 c; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(mix(c*1.3,vec3(1.6),smoothstep(.5,.1,r)),smoothstep(1.,.75,r)); }' })); o.frustumCulled = false; o.renderOrder = 3; return o; }
  model(key, design) { let m = this.models.get(key); if (m && m.key !== JSON.stringify(m.info.d && design)) { this.drop(key); m = null; } if (!m) { m = new RocketModel(design, this.shared); m.key = JSON.stringify(design); this.models.set(key, m); } return m; }
  drop(key) { const m = this.models.get(key); if (m) { m.parent?.remove(m); m.dispose(); this.models.delete(key); } }

  // Where a rocket is in the island world. `near`: the player, so that it appears on their side of the world's edge.
  place(game, s, near) { const c = game.centre.pad, f = fixed(s.r, s.t), east = Math.atan2(f[1], f[0]) * RE, north = Math.asin(clamp(f[2] / len(f), -1, 1)) * RE; return { x: near.x + gap(c.x - near.x) + east, y: c.y + s.h, z: near.z + gap(c.z - near.z) - north }; }
  aim(s, o) { const A = axes(fixed(s.r, s.t)), n = into(A, fixed(s.n, s.t)); o.quaternion.setFromUnitVectors(Y, n); return A; }

  // A booster on its way home: where it is in the island world, and how it lies
  spot(game, b, near) { const L = game.centre.land; return { x: near.x + gap(L.x - near.x) + b.x[0], y: L.y + b.x[2], z: near.z + gap(L.z - near.z) - b.x[1] }; }
  lay(b, o) { const B = b.B; _x.set(B[0], B[2], -B[1]).normalize(); _y.set(B[6], B[8], -B[7]).normalize(); _z.crossVectors(_x, _y).normalize(); _x.crossVectors(_y, _z); o.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); return o; } // b.x is the balance point; the model starts at the bottom of the engines
  #homes(game, parent, cam, dt, puffs, keep, out, body) {
    const sp = game.space, S = sp.time(), L = sp.list.filter((m) => m.d.back && S > m.jobs[0].at + 60).slice(-3); if (sp.trial) L.push(sp.trial); let stood = null;
    for (const q of L) { if (q !== sp.trial && S > q.jobs[0].at + 1500 && q !== L.filter((m) => m !== sp.trial).at(-1)) continue; const s = sp.lookBooster(q, S); if (!s) continue; const at = this.spot(game, s, body); at.x -= s.B[6] * s.cm; at.y -= s.B[8] * s.cm; at.z += s.B[7] * s.cm; const d = Math.hypot(at.x - cam.x, at.y - cam.y, at.z - cam.z), key = `${q.u}*`;
      if (s.over && !s.booster.stood) { if (!q.boomB && s.T - s.booster.t < 3) { q.boomB = true; puffs.explode(_v.set(at.x, Math.max(at.y + 4, 2), at.z), s.booster.touch ? 5 : 3.5); out.shake = Math.max(out.shake, 1.4); } continue; } if (s.h > 150e3 || (s.over && Math.hypot(at.x - cam.x, at.z - cam.z) > 9000)) continue; if (s.over) { if (stood) continue; stood = q; }
      const m = this.model(key, q.d); keep.add(key); if (m.parent !== parent) parent.add(m); m.paint(false, this.shared); m.home(s, clamp(s.h / 45e3, 0, 1)); const far = Math.min(1, 8500 / d), big = clamp(d / 2600, 1, 5); m.position.set(cam.x + (at.x - cam.x) * far, cam.y + (at.y - cam.y) * far, cam.z + (at.z - cam.z) * far); m.scale.setScalar(far * big); this.lay(s, m);
      if (s.th > 0) { out.loud = Math.max(out.loud, clamp(1.05 - Math.max(0, d - 100) / 5000, 0, 1) * (0.3 + 0.2 * s.lit) * (s.h > 30e3 ? 0.3 : 1)); out.shake = Math.max(out.shake, clamp(0.8 - d / 900, 0, 0.35)); q.puffB = (q.puffB || 0) + dt; const low = s.x[2] - s.cm; if (low < 70 && q.puffB > 0.04) { q.puffB = 0; const a = Math.random() * 6.2832, v = (14 + Math.random() * 22) * (1 - low / 90), P = game.centre.land; puffs.add(0, _v.set(at.x + Math.sin(a) * 4, P.y + 0.6, at.z + Math.cos(a) * 4), _w.set(Math.sin(a) * v, 1 + Math.random() * 3, Math.cos(a) * v), 3, 6, 4 + Math.random() * 3, 0.2); } } }
  }
  // Rockets near the ground, in the ordinary picture. Gives back how loud and how shaky it is here.
  ground(game, parent, cam, dt, puffs, following) {
    const sp = game.space, S = sp.time(), body = game.body.pos, pad = game.centre.pad, P = { x: body.x + gap(pad.x - body.x), y: pad.y, z: body.z + gap(pad.z - body.z) }, busy = sp.busy(S), keep = new Set(), out = { loud: 0, shake: 0 };
    if (!busy && Math.hypot(P.x - cam.x, P.z - cam.z) < 9000) { const m = this.model('pad', sp.pad.d); keep.add('pad'); if (m.parent !== parent) parent.add(m); m.paint(false, this.shared); m.position.set(P.x, P.y, P.z); m.quaternion.identity(); m.show(null); }
    for (const q of sp.list) {
      const t0 = q.jobs[0].at; if (S < t0 - 40 || S > t0 + 900) continue; const s = sp.look(q, S), wait = s?.wait, st = wait ? null : s; if (!st && !wait) continue; if (st?.over || (st && st.h > 150e3)) { if (st?.over && !q.boomed && S - q.f.t < 3) { q.boomed = true; const at = this.place(game, st, body); puffs.explode(_v.set(at.x, Math.max(at.y, 2), at.z), st.h < 60 ? 5 : 3.5); out.shake = 1.6; } continue; }
      const at = st ? this.place(game, st, body) : P, d = Math.hypot(at.x - cam.x, at.y - cam.y, at.z - cam.z), m = this.model(q.u, q.d); keep.add(q.u); if (m.parent !== parent) parent.add(m); m.paint(false, this.shared); m.show(st, st ? clamp(st.h / 45e3, 0, 1) : 0); const far = Math.min(1, 8500 / d), big = clamp(d / 2600, 1, 5); m.position.set(cam.x + (at.x - cam.x) * far, cam.y + (at.y - cam.y) * far, cam.z + (at.z - cam.z) * far); m.scale.setScalar(far * big); if (st) this.aim(st, m); else m.quaternion.identity();
      const fire = st?.th > 0 || st?.lit; if (fire) out.loud = Math.max(out.loud, clamp(1.25 - Math.max(0, d - 120) / 7000, 0, 1) * (st.h > 30e3 ? 0.3 : 1)), out.shake = Math.max(out.shake, clamp(1 - d / 1900, 0, 0.55));
      // white steam before the start, then a storm of smoke round the pad and a long trail
      q.puff = (q.puff || 0) + dt; if (wait && wait < 7 && q.puff > 0.12) { q.puff = 0; for (let i = 0; i < 2; i++) puffs.add(0, _v.set(P.x + Math.random() * 6 - 3, P.y - 3, P.z + Math.random() * 6 - 3), _w.set(Math.random() * 6 - 3, 1.5, Math.random() * 6 - 3), 2, 3, 3.5, 0); }
      if (fire && st.h < 260 && q.puff > 0.035) { q.puff = 0; const a = Math.random() * 6.2832, v = 18 + Math.random() * 30; puffs.add(0, _v.set(P.x + Math.sin(a) * 5, P.y - 3.5, P.z + Math.cos(a) * 5), _w.set(Math.sin(a) * v, 2 + Math.random() * 5, Math.cos(a) * v), 5, 9, 7 + Math.random() * 4, 0.12); }
      if (fire && st.h < 24e3 && d < 9000) { const step = 9 + st.h * 0.006, sp_ = Math.max(1, len(st.v) - 465 + 1); q.trail = Math.min(step * 5, (q.trail || 0) + Math.max(6, (st.h - (q.lastH ?? st.h)))); q.lastH = st.h; while (q.trail > step) { q.trail -= step; _v.set(0, -14 - q.trail, 0).applyQuaternion(m.quaternion).add(_w.set(at.x, at.y, at.z)); if (_v.y > P.y - 4) puffs.add(0, _v, _w.set(Math.random() * 3 - 1.5, -1, Math.random() * 3 - 1.5), 2.6 + st.h * 0.0008, 1.6, 9 + Math.random() * 3, 0.10); } void sp_; }
    }
    this.#homes(game, parent, cam, dt, puffs, keep, out, body); for (const [k, m] of this.models) if (!keep.has(k) && m.parent === parent) this.drop(k);
    // satellites above the horizon
    const L = this.stars.geometry.attributes.position; let n = 0; if (!following) for (const q of sp.list) { if (S < q.jobs[0].at + 300) continue; const s = sp.look(q, S); if (!s || s.over || s.wait) continue; const e = seen(s.r, S); if (e.up < 2 || n >= 48) continue; L.setXYZ(n++, cam.x + e.dir.x * 8000, cam.y + e.dir.y * 8000, cam.z + e.dir.z * 8000); } this.stars.geometry.setDrawRange(0, n); L.needsUpdate = true; if (this.stars.parent !== parent) parent.add(this.stars); this.stars.material.uniforms.uS.value = Math.max(3, 0.006 / this.shared.uPx.value);
    return out;
  }

  // One rocket or satellite high up, with the Earth below. eye: where you turned the camera to.
  chase(q, s, camera, eye, dt) {
    const m = this.model(q.u, q.d); if (m.parent !== this.scene) this.scene.add(m); for (const [k, o] of this.models) if (k !== q.u && o.parent === this.scene) o.visible = false; m.visible = true; m.scale.setScalar(1); m.paint(true, this.shared); m.show(s, clamp(s.h / 45e3, 0, 1)); const A = this.aim(s, m), mid = (m.from + m.to) / 2, L = m.to - m.from; m.position.set(0, -mid, 0).applyQuaternion(m.quaternion);
    // Things that were dropped drift away behind
    const now = [s.stage, s.boosters, s.cone, s.sat].join(); if (this.was?.u === q.u && this.was.now !== now && s.t - this.was.t < 5) this.#shed(q, m, this.was.s, s); this.was = { u: q.u, now, t: s.t, s: { ...s } }; for (const b of this.bits) { b.t += dt; b.v += b.push * dt; b.o.position.addScaledVector(b.dir, -b.v * dt); if (b.side) b.o.position.addScaledVector(b.side, dt * 3.2); b.o.rotateOnAxis(b.spin, dt * b.turn); } this.bits = this.bits.filter((b) => { if (b.t < 24) return true; this.scene.remove(b.o); b.o.dispose(); return false; });
    _q.setFromAxisAngle(Y, -eye.yaw).multiply(_q2.setFromAxisAngle(X, eye.pitch)); camera.position.set(0, 0, (s.sat ? 9 : L * 1.25 + 14) * (camera.aspect < 1 ? 1.5 : 1)).applyQuaternion(_q); camera.quaternion.copy(_q); this.dot.visible = false; for (const l of this.lines.values()) l.visible = false; this.labels = [];
    this.#earth(camera, (RE + s.h - RE) * MM, Y, A); camera.near = 0.5; camera.far = 6000;
  }
  // The same for a booster on its way home
  chaseHome(q, s, camera, eye, dt) {
    const key = `${q.u}*`, m = this.model(key, q.d); if (m.parent !== this.scene) this.scene.add(m); for (const [k, o] of this.models) if (k !== key && o.parent === this.scene) o.visible = false; for (const b of this.bits) { this.scene.remove(b.o); b.o.dispose(); } this.bits = []; this.was = null; m.visible = true; m.scale.setScalar(1); m.paint(true, this.shared); m.home(s, clamp(s.h / 45e3, 0, 1)); this.lay(s, m); const L = m.tall; m.position.set(0, -L / 2, 0).applyQuaternion(m.quaternion); void dt;
    _q.setFromAxisAngle(Y, -eye.yaw).multiply(_q2.setFromAxisAngle(X, eye.pitch)); camera.position.set(0, 0, (L * 1.3 + 14) * (camera.aspect < 1 ? 1.5 : 1)).applyQuaternion(_q); camera.quaternion.copy(_q); this.dot.visible = false; for (const l of this.lines.values()) l.visible = false; this.labels = []; const r = s.r || [RE + s.h, 0, 0]; this.#earth(camera, s.h * MM, Y, axes(s.r ? fixed(r, s.time) : r)); camera.near = 0.5; camera.far = 6000;
  }
  #shed(q, m, a, b) { // copy the part that has just gone
    const o = new RocketModel(q.d, this.shared); o.paint(true, this.shared); o.show({ ...a, th: 0, lit: false }, 1); o.stages.forEach((g, i) => { g.g.visible = b.stage > a.stage && !b.sat && i === a.stage; }); if (b.sat && !a.sat) o.stages.forEach((g, i) => { g.g.visible = i === a.stage; }); o.side.visible = a.boosters > 0 && !b.boosters && b.stage === a.stage; o.nose.visible = a.cone && !b.cone; o.folded.visible = false; o.open.visible = false; o.quaternion.copy(m.quaternion); o.position.copy(m.position); this.scene.add(o);
    const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion), nose = a.cone && !b.cone; this.bits.push({ o, t: 0, v: 1.2, push: b.sat ? 0 : 5, dir, side: nose || o.side.visible ? new THREE.Vector3(1, 0, 0).applyQuaternion(m.quaternion) : null, spin: X, turn: nose ? 0.35 : 0.06 });
  }

  // The whole Earth with everything that goes round it. Units: thousands of kilometres.
  globe(sp, S, camera, eye, dist, pick) {
    for (const o of this.models.values()) if (o.parent === this.scene) o.visible = false; for (const b of this.bits) { this.scene.remove(b.o); b.o.dispose(); } this.bits = []; this.was = null;
    // Here x is east and y is north at our islands, and z points out of the ground there
    const T = (r) => { const f = fixed(r, S); return [f[1] * MM, f[2] * MM, f[0] * MM]; }, A = { E: [0, 1, 0], U: [0, 0, 1], S: [1, 0, 0] }; _q.setFromAxisAngle(Y, -eye.yaw).multiply(_q2.setFromAxisAngle(X, eye.pitch)); camera.quaternion.copy(_q); camera.position.set(0, 0, dist).applyQuaternion(_q); camera.near = 0.05; camera.far = 2000; camera.updateMatrixWorld();
    const p = this.dot.geometry.attributes, keep = new Set(); let n = 0; this.labels = []; const put = (v, col, big) => { if (n >= 48) return; _c.set(col); p.position.setXYZ(n, ...v); p.color.setXYZ(n, _c.r, _c.g, _c.b); p.big.setX(n++, big); };
    put([0, 0, RE * MM], '#ff5a4d', 0.7); this.labels.push({ n: 'HOME', v: [0, 0, RE * MM], c: '#ff8a7a' });
    for (const q of sp.list) { const s = sp.look(q, S); if (!s || s.wait || s.over) continue; const at = T(s.r), col = TINT[q.d.sat]; put(at, col, q.u === pick ? 1.5 : 1); this.labels.push({ n: q.n, v: at, c: col, u: q.u }); keep.add(q.u); this.#line(q, s, T, S, col, q.u === pick); }
    for (const [k, l] of this.lines) { l.visible = keep.has(k); if (!sp.find(k)) { this.scene.remove(l); l.geometry.dispose(); this.lines.delete(k); } } for (const k of ['position', 'color', 'big']) p[k].needsUpdate = true; this.dot.geometry.setDrawRange(0, n); this.dot.visible = true; this.dot.material.uniforms.uS.value = 0.026 / this.shared.uPx.value * 0.5;
    this.#earth(camera, dist - RE * MM, _v.copy(camera.position).normalize(), A);
  }
  #line(q, s, T, S, col, on) {
    const o = orbit(s.r, s.v), N = 160, pts = []; if (o.e < 1 && !(s.f.burning(S) && s.h < 120e3)) for (let i = 0; i <= N; i++) { const g = coast(s.r, s.v, o.period * i / N * 0.99999); if (len(g.r) > RE * 0.999) pts.push(...T(g.r)); else pts.push(NaN, NaN, NaN); } else for (let i = 0; i <= N; i++) { const g = s.f.at(S - (N - i) * (S - q.jobs[0].at) / N); pts.push(...T(g.r)); }
    let l = this.lines.get(q.u); if (!l) { l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3)), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(col) }, a: { value: 1 } }, vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 c; uniform float a; varying vec3 p; void main(){ if(!(p.x==p.x)) discard; vec3 e=cameraPosition,d=p-e; float t=clamp(-dot(e,d)/dot(d,d),0.,1.); if(length(e+d*t)<6.36&&t<.9999) discard; gl_FragColor=vec4(c*1.1,a); }' })); l.frustumCulled = false; this.scene.add(l); this.lines.set(q.u, l); }
    const P = l.geometry.attributes.position; let last = null; for (let i = 0; i <= N; i++) { if (Number.isNaN(pts[i * 3])) { if (last) P.setXYZ(i, ...last); else P.setXYZ(i, 0, 0, 0); } else P.setXYZ(i, ...(last = pts.slice(i * 3, i * 3 + 3))); } P.needsUpdate = true; l.material.uniforms.a.value = on ? 1 : 0.62;
  }
  earth(camera, h, up, A, sun) { this.#earth(camera, h, up, A, sun); }
  #earth(camera, h, up, A, real) {
    const u = this.u; u.uH.value = Math.max(h, 1e-5); u.uUp.value.copy(up); u.uM.value.set(A.E[0], A.U[0], A.S[0], A.E[1], A.U[1], A.S[1], A.E[2], A.U[2], A.S[2]); u.uRot.value.setFromMatrix4(_m.makeRotationFromQuaternion(camera.quaternion)); const t = Math.tan(camera.fov * Math.PI / 360); u.uTan.value.set(t * camera.aspect, t); const v = camera.view; u.uOff.value.set(v?.enabled ? 2 * v.offsetX / v.fullWidth : 0, v?.enabled ? -2 * v.offsetY / v.fullHeight : 0);
    u.uSunD.value.copy(into(A, SUNF)); if (real) u.uSunD.value.copy(real); if (h < 0.12) u.uSunD.value.lerp(LOW, 1 - THREE.MathUtils.smoothstep(h, 0.014, 0.115)).normalize(); /* near the ground it still is the island sunset */ const c = u.uSunD.value.dot(up), dip = Math.acos(clamp(6.378 / (6.378 + h), 0, 1)); u.uDay.value = clamp((Math.asin(clamp(c, -1, 1)) + dip) / 0.03, 0, 1); u.uEarthGlow.value = clamp(c + 0.35, 0.06, 1) * clamp(1.15 - h / 30, 0.1, 1); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); this.up = up.clone(); this.h = h;
  }
  // Is the sun hidden behind the Earth? Strength of its rays, 0 to 1
  sun(camera, out) { const d = this.u.uSunD.value, b = -d.dot(this.up) * (6.378 + this.h), c = this.h * (2 * 6.378 + this.h), front = camera.getWorldDirection(_w).dot(d); _v.copy(d).multiplyScalar(camera.far * 0.5).add(camera.position).project(camera); out.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, (b > 0 && b * b > c) || front < 0.1 ? 0 : 0.55 * clamp(1.5 - Math.max(Math.abs(_v.x), Math.abs(_v.y)), 0, 1)); return out; }
}
const _c = new THREE.Color(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
