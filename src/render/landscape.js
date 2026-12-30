// Sky, land, sea, trees, grass and clouds.
import * as THREE from 'three';
import { COMMON, LAND, VERT } from './glsl.js';
import { CELL, N, SIZE, TREE } from '../sim/world.js';
import { RN, local, gap } from '../sim/places.js';

export function heightTexture(world) {
  const half = THREE.DataUtils.toHalfFloat, d = new Uint16Array(N * N * 4), town = new Float32Array(N * N), m = N - 1, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  for (const t of world.places.towns) for (let j = -20; j <= 20; j++) for (let i = -20; i <= 20; i++) { const x = Math.round(t.x / CELL + i), z = Math.round(t.z / CELL + j), { u, v } = local(t, x * CELL, z * CELL), k = (z & m) * N + (x & m); town[k] = Math.max(town[k], 1 - sm(0, 40, Math.hypot(Math.max(0, Math.abs(u) - 135), Math.max(0, Math.abs(v) - 108)))); }
  // Bare, trampled ground round the things of a missile base
  for (const t of world.places.things) if (['pad', 'silo', 'bunker', 'launchpad', 'landpad', 'hall', 'mission'].includes(t.type)) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const x = Math.round(t.x / CELL + i), z = Math.round(t.z / CELL + j), k = (z & m) * N + (x & m); town[k] = Math.min(town[k], sm(9, 26, Math.hypot(x * CELL - t.x, z * CELL - t.z)) - 1); }
  for (let k = 0; k < N * N; k++) { d[k * 4] = half(world.h[k]); d[k * 4 + 1] = half(world.forest[k]); d[k * 4 + 2] = half(world.lit[k]); d[k * 4 + 3] = half(town[k]); }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const SNAP = CELL * 8;

// One grid that follows the camera: fine squares nearby, larger ones far away.
function landGrid() {
  const pos = [], stitch = [], parts = [];
  const HALF = 64, Q = 32;
  for (let lod = 0; lod < 4; lod++) {
    const s = CELL << lod, base = pos.length / 3, W = HALF * 2 + 1;
    for (let j = -HALF; j <= HALF; j++) for (let i = -HALF; i <= HALF; i++) {
      pos.push(i * s, 0, j * s);
      // Points on the outer edge sit exactly on the coarser ring's edge, so no cracks show.
      const ex = Math.abs(i) === HALF && (j & 1), ez = Math.abs(j) === HALF && (i & 1);
      stitch.push(ez ? s : 0, ex ? s : 0);
    }
    // Cut into pieces, so that the ones behind you are not drawn
    for (let v = -HALF; v < HALF; v += Q) for (let u = -HALF; u < HALF; u += Q) {
      if (lod && u >= -HALF / 2 && u < HALF / 2 && v >= -HALF / 2 && v < HALF / 2) continue;
      const index = []; for (let j = v; j < v + Q; j++) for (let i = u; i < u + Q; i++) { const a = base + (j + HALF) * W + i + HALF; index.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
      parts.push({ index, s, x: (u + Q / 2) * s, z: (v + Q / 2) * s });
    }
  }
  const P = new THREE.Float32BufferAttribute(pos, 3), T = new THREE.Float32BufferAttribute(stitch, 2);
  return parts.map(({ index, s, x, z }) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('stitch', T); g.setIndex(index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, 170, z), Math.hypot(Q / 2 * s * Math.SQRT2, 560)); return g; });
}

// A sprig of leaves, painted once. Every tree is made of these.
function sprig() {
  const S = 256, k = document.createElement('canvas'); k.width = k.height = S; const c = k.getContext('2d'); c.clearRect(0, 0, S, S); let s = 5; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  c.lineCap = 'round'; for (let i = 0; i < 13; i++) { const a = r() * 6.283, q = 50 + r() * 50; c.strokeStyle = 'rgb(60,60,60)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(128, 128); c.quadraticCurveTo(128 + Math.cos(a) * q * 0.6, 128 + Math.sin(a) * q * 0.4, 128 + Math.cos(a) * q, 128 + Math.sin(a) * q); c.stroke(); }
  for (let i = 0; i < 520; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * 112, x = 128 + Math.cos(a) * q, y = 128 + Math.sin(a) * q, L = 5.5 + r() * 5.5, g = 95 + r() * 150 | 0; c.save(); c.translate(x, y); c.rotate(a + (r() - 0.5) * 2.2); c.fillStyle = `rgb(${g},${g},${g})`; c.beginPath(); c.moveTo(-L, 0); c.quadraticCurveTo(0, -L * 0.62, L, 0); c.quadraticCurveTo(0, L * 0.62, -L, 0); c.fill(); c.strokeStyle = `rgba(${g * 0.6 | 0},${g * 0.6 | 0},${g * 0.6 | 0},.8)`; c.lineWidth = 1; c.beginPath(); c.moveTo(-L, 0); c.lineTo(L, 0); c.stroke(); c.restore(); }
  const t = new THREE.CanvasTexture(k); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
// One tree: trunk, boughs and a crown of sprigs. Sizes are in shares of the tree's own size.
function treeShape() {
  const p = [], n = [], u = [], k = [], ix = []; let s = 77; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const tube = (a, b, ra, rb, sides, bough) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, x = Math.abs(d[1]) / L > 0.99 ? [1, 0, 0] : [d[2] / L, 0, -d[0] / L], l = Math.hypot(...x) || 1, X = x.map((q) => q / l), Z = [d[1] * X[2] - d[2] * X[1], d[2] * X[0] - d[0] * X[2], d[0] * X[1] - d[1] * X[0]].map((q) => q / L), o = p.length / 3; for (let i = 0; i <= sides; i++) for (const [e, R, v] of [[a, ra, 0], [b, rb, 1]]) { const q = i / sides * 6.2832, N0 = X.map((_, j) => X[j] * Math.cos(q) + Z[j] * Math.sin(q)); p.push(e[0] + N0[0] * R, e[1] + N0[1] * R, e[2] + N0[2] * R); n.push(...N0); u.push(i / sides, v); k.push(bough); } for (let i = 0; i < sides; i++) { const q = o + i * 2; ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } };
  // kind 0: trunk (y runs 0 to 1 from root to crown). kind 1: bough, kind 2: leaves, both measured from the middle of the crown
  tube([0, 0, 0], [0, 0.14, 0], 1.9, 1.12, 9, 0); tube([0, 0.14, 0], [0, 0.62, 0], 1.12, 0.86, 9, 0); tube([0, 0.62, 0], [0, 1, 0], 0.86, 0.5, 9, 0);
  const blobs = [[0, 0.30, 0, 0.66]]; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + r() * 0.5, q = 0.42 + r() * 0.16; blobs.push([Math.cos(a) * q, -0.10 + r() * 0.32, Math.sin(a) * q, 0.42 + r() * 0.12]); } for (const b of blobs.slice(1)) tube([0, -0.55, 0], [b[0] * 0.9, b[1] * 0.8, b[2] * 0.9], 0.045, 0.012, 5, 1);
  for (const [i, b] of blobs.entries()) for (let j = 0, m = i ? 11 : 17; j < m; j++) { const y = 1 - 2 * (j + 0.5) / m, a = j * 2.39996 + i, q = Math.sqrt(1 - y * y), N0 = [Math.cos(a) * q, y, Math.sin(a) * q], C = [b[0] + N0[0] * b[3] * 0.74, b[1] + N0[1] * b[3] * 0.66, b[2] + N0[2] * b[3] * 0.74]; const T = [r() - 0.5, r() - 0.5, r() - 0.5], F = N0.map((v, e) => v * 0.7 + T[e] * 1.5), fl = Math.hypot(...F), W = F.map((v) => v / fl); let X = [W[2], 0, -W[0]]; const xl = Math.hypot(...X) || 1; X = X.map((v) => v / xl); const Y = [W[1] * X[2] - W[2] * X[1], W[2] * X[0] - W[0] * X[2], W[0] * X[1] - W[1] * X[0]], h = b[3] * (0.62 + r() * 0.24), o = p.length / 3;
    for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const P = C.map((v, w) => v + (X[w] * e + Y[w] * f) * h); p.push(...P); const c0 = [P[0], P[1] + 0.25, P[2]], cl = Math.hypot(...c0) || 1; n.push(...c0.map((v, w) => v / cl * 0.6 + N0[w] * 0.6)); u.push(e * 0.5 + 0.5, f * 0.5 + 0.5); k.push(2); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('kind', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(ix); return g;
}

const NEAR = 10; // cells: real trees this close, painted ones further away
export class Landscape {
  constructor(scene, world, shared) {
    const uHM = { value: heightTexture(world) };
    const P = world.places, road = new THREE.DataTexture(P.pic, RN, RN, THREE.RedFormat, THREE.UnsignedByteType);
    road.wrapS = road.wrapT = THREE.RepeatWrapping; road.magFilter = THREE.LinearFilter; road.minFilter = THREE.LinearMipmapLinearFilter; road.generateMipmaps = true; road.anisotropy = 4; road.needsUpdate = true;
    const uniforms = { ...shared, uHM, uSnap: { value: new THREE.Vector2() }, uRoad: { value: road }, uEye: { value: new THREE.Vector3() }, uReach: { value: 100 }, uSprig: { value: sprig() }, uTown: { value: P.towns.map((b) => new THREE.Vector4(b.x, b.z, Math.sin(b.heading), Math.cos(b.heading))) }, uBase: { value: P.bases.map((b) => new THREE.Vector4(b.x, b.z, Math.sin(b.heading), Math.cos(b.heading))) } }, defines = { NB: P.bases.length, NT: P.towns.length };
    const calm = { ...uniforms, uTime: { value: 0 } }; // tree shadows are kept between frames, so there the wind stands still
    this.uSnap = uniforms.uSnap; this.uEye = uniforms.uEye; this.uReach = uniforms.uReach;

    // ---------- sky ----------
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 24, 16), new THREE.ShaderMaterial({
      uniforms: shared, side: THREE.BackSide, depthWrite: false,
      vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.9999999; }`,
      fragmentShader: COMMON + /* glsl */`
      varying vec3 vD;
      float peaks(vec2 d, float k, float seed){ vec2 p=d*k+seed; return vnoise(p)*.6+vnoise(p*2.3)*.28+vnoise(p*5.1)*.12+vnoise(p*13.)*.05+vnoise(p*31.)*.02; }
      void main(){
        vec3 d=normalize(vD); if(uDeep>.5){ gl_FragColor=vec4(waterBack(d),1.); return; } vec3 c=skyBase(d); float s=max(dot(normalize(d.xz),normalize(SUN.xz)),0.), g=dot(d,SUN), ang=acos(clamp(g,-1.,1.));
        float sun=smoothstep(.030,.026,ang); c+=vec3(1.,.70,.38)*exp(-ang*9.)*.35;
        if(d.y>-.02){
          vec2 q=d.xz/(d.y+.10);
          // thin ice clouds, combed by the wind
          vec2 w=vec2(dot(q,vec2(.80,.60)),dot(q,vec2(-.60,.80))); float bend=tn(w*.03).r*1.6; vec2 a=vec2(w.x*.022+uTime*.0004,(w.y+bend)*.16);
          float st=tn(a*vec2(1.,.55)).r*.66+tn(a*vec2(2.3,1.3)+.3).g*.34; float up=smoothstep(.02,.16,d.y);
          float m=smoothstep(.50,.92,st)*up; vec3 lit=mix(vec3(.86,.66,.76),vec3(1.22,.86,.60),s); c=mix(c,lit,m*.55);
          // soft heaped clouds far off, bright on the sun's side
          vec2 b=vec2(w.x,w.y*1.3)*.052+vec2(uTime*.0006,.3); vec2 sd=normalize(SUN.xz)*mat2(.80,-.60,.60,.80)*.020; float k0=tn(b).r*.70+tn(b*3.1).g*.30, k1=tn(b+sd).r*.70+tn(b*3.1+sd*2.).g*.30;
          float bm=smoothstep(.56,.76,k0)*smoothstep(.04,.18,d.y)*(1.-smoothstep(.45,.8,d.y)*.6); float li=clamp((k0-k1)*3.4+.45,0.,1.); vec3 cl=mix(mix(vec3(.42,.36,.56),vec3(.62,.42,.50),s),mix(vec3(.92,.72,.76),vec3(1.30,.88,.60),s),li); c=mix(c,cl,bm*.85);
          sun*=1.-bm*.8;
        }
        c=mix(c,vec3(3.2,2.5,1.6),sun);
        // two ranges of far mountains, drowned in haze
        vec2 az=normalize(d.xz); float p1=.010+.100*pow(peaks(az,7.,40.),1.8), p2=.002+.068*pow(peaks(az,11.,90.),1.7); vec3 hz=haze(d);
        float r1=smoothstep(p1+.0012,p1-.0004,d.y), r2=smoothstep(p2+.0012,p2-.0004,d.y); float rel=vnoise(vec2(atan(az.x,az.y)*60.,d.y*170.));
        c=mix(c,mix(hz,vec3(.50,.42,.64)+.06*rel,.42),r1); c=mix(c,mix(hz,vec3(.42,.34,.54)+.07*rel,.55),r2); c=mix(c,hz,smoothstep(.02,-.01,d.y));
        gl_FragColor=vec4(c,0.);
      }`,
    }));
    this.sky.renderOrder = 2; /* after everything solid, so hidden sky costs nothing */ this.sky.frustumCulled = false; scene.add(this.sky);

    // ---------- land and sea ----------
    const ground = new THREE.ShaderMaterial({
      uniforms, defines,
      vertexShader: VERT + LAND + /* glsl */`
      attribute vec2 stitch; uniform vec2 uSnap; varying vec3 vW;
      void main(){ vec2 p=position.xz+uSnap;
        float lo=uDeep>.5?-999.:0., h=(max(land(p+stitch).r,lo)+max(land(p-stitch).r,lo))*.5; // from below you see the real sea bed
        vW=vec3(p.x,h,p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      fragmentShader: COMMON + LAND + /* glsl */`
      varying vec3 vW;
      // Tree tops seen from far away. Same grid as the real trees, so they line up.
      void canopy(vec2 xz, float cell, out vec2 off, out float id, out vec2 at){
        vec2 g=xz/cell; ivec2 c=ivec2(floor(g)); float best=99.;
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ ivec2 k=c+ivec2(i,j);
          vec2 o=vec2(k)+.5+(hash2(k)-.5)*.7; float r=.55+.35*hash(k+77); vec2 d=(g-o)/r; float q=dot(d,d);
          if(q<best){ best=q; off=d; id=hash(k+13); at=o*cell; } } }
      // Wind waves: many small sharp-crested waves from slightly different sides. Returns the height (0 to 1) and the slope.
      float waves(vec2 p, float px, out vec2 g){ g=vec2(0.); float len=46.,am=1.,sum=0.,wt=0.,a=.7; for(int i=0;i<14;i++){ float show=1.-smoothstep(len*.16,len*.45,px); if(show<=0.) break; vec2 d=vec2(cos(a),sin(a)); float k=6.2832/len, x=dot(d,p)*k+uTime*sqrt(9.8*k)*.8, y=exp(sin(x)-1.), dy=y*cos(x); g+=d*dy*k*am*show*1.05; p-=d*dy*am*.35; sum+=y*am; wt+=am; am*=.785; len*=.70; a+=2.4*(i%2==0?1.:-1.)*(.35+.09*float(i)); } return wt>0.?sum/wt:.45; }
      // The streets of a town, exactly: distance to the nearest one, and how close to a crossing
      uniform vec4 uTown[NT]; float seg(vec2 p, vec2 a, vec2 b){ return length(p-clamp(p,min(a,b),max(a,b))); }
      vec2 street(vec2 xz){ vec2 o=vec2(9e4); for(int i=0;i<NT;i++){ vec2 d=xz-uTown[i].xy; d-=SIZE*floor(d/SIZE+.5); vec2 q=vec2(d.x*uTown[i].z-d.y*uTown[i].w,d.x*uTown[i].w+d.y*uTown[i].z); if(dot(q,q)<dot(o,o)) o=q; }
        float U=min(seg(o,vec2(-135.,0.),vec2(175.,0.)),min(seg(o,vec2(-130.,-84.),vec2(130.,-84.)),seg(o,vec2(-130.,84.),vec2(130.,84.)))), V=min(seg(o,vec2(0.,-105.),vec2(0.,105.)),min(seg(o,vec2(-92.,-84.),vec2(-92.,84.)),seg(o,vec2(92.,-84.),vec2(92.,84.)))); return vec2(min(U,V),max(U,V)); }
      float bar(float x, float a, float aa){ return 1.-smoothstep(a-aa,a+aa,abs(x)); }
      void main(){
        vec2 xz=vW.xz; vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; float px=dist*uPx, aa=px*.7+.015;
        vec4 t=land(xz); float n1=vnoise(xz/26.), n2=tn(xz/54.).g, n3=tn(xz/7.3).g, fine=mix(.5,tn(xz/1.9).a,1.-smoothstep(.1,.6,px)); vec4 w1=tn(xz/190.); vec3 c;
        float h=t.r+((n1-.5)*2.4+(n2-.5)*1.1)*(1.-smoothstep(4.,14.,abs(t.r)));
        if(uDeep>.5&&t.r<1.5){
          // ---- sea bed ----
          float e=max(px*.8,9.); vec3 n=normalize(vec3(land(xz-vec2(e,0)).r-land(xz+vec2(e,0)).r,2.*e,land(xz-vec2(0,e)).r-land(xz+vec2(0,e)).r)); float bk=1.-smoothstep(.1,1.2,px), rk=smoothstep(.16,.36,1.-n.y+(n1-.5)*.14+(n3-.5)*.10); float b0=tn(xz/4.1).g+tn(xz/1.7).a*.3, bx=tn((xz+vec2(.3,0.))/4.1).g+tn((xz+vec2(.3,0.))/1.7).a*.3, bz=tn((xz+vec2(0.,.3))/4.1).g+tn((xz+vec2(0.,.3))/1.7).a*.3; n=normalize(n-vec3(bx-b0,0.,bz-b0)*bk*mix(1.1,3.2,rk));
          float wv=sin(dot(xz,vec2(.9,.42))*2.6+tn(xz/19.).r*9.)*.5+.5; vec3 sand=vec3(.86,.74,.56)*(.72+.2*n3+.14*wv*bk+.12*n2); vec3 rock=vec3(.42,.40,.42)*(.7+.5*tn(xz/9.).b+.2*(fine-.5)); c=mix(sand,rock,rk); float weed=smoothstep(.56,.72,tn(xz/47.).r+n3*.16)*(1.-rk); c=mix(c,vec3(.20,.32,.16)*(.7+.7*n3),weed*.8*smoothstep(-70.,-34.,t.r));
          c*=vec3(.55,.56,.60)+vec3(.62,.56,.44)*max(dot(n,normalize(vec3(LIGHT.x*.4,1.,LIGHT.z*.4))),0.); c+=c*ripple(xz)*exp(t.r*.05)*1.3*bk;
        } else if(h<0.){
          // ---- sea ----
          float dp=-h, near=1.-smoothstep(.15,1.6,px); vec2 gr=vec2(0.); float s0=waves(xz+(w1.rg-.5)*9.,px,gr);
          float e=max(2.,px*1.5), r0=tn(xz/61.+uTime*.012).r; gr+=vec2(tn((xz+vec2(e,0.))/61.+uTime*.012).r-r0,tn((xz+vec2(0.,e))/61.+uTime*.012).r-r0)/e*2.2;
          float amp=.34+.66*smoothstep(0.,7.,dp); vec3 n=normalize(vec3(-gr.x*amp,1.,-gr.y*amp));
          float sh=t.b*shadowAt(vec3(xz.x,.2,xz.y),vec3(0.,1.,0.)); vec3 clear=mix(vec3(.18,.52,.54),vec3(.045,.19,.29),1.-exp(-(dp+(w1.r-.5)*6.)*.13)); clear=mix(vec3(.62,.50,.36),clear,smoothstep(0.,4.5,dp+n3*.8));
          c=clear*(vec3(.60,.52,.66)+SUNLIGHT*.34*sh); c+=clear*vec3(.25,.55,.42)*smoothstep(.45,1.,s0)*near;
          float fr=.025+.90*pow(1.-max(dot(n,-V),0.),5.); fr*=mix(1.,.72,smoothstep(1.,9.,px)); vec3 R=reflect(V,n); R.y=abs(R.y)+.015; R=normalize(R); c=mix(c,skyBase(R)*vec3(.90,.88,.96),fr);
          // the sun's path on the water
          float rs=max(dot(R,SUN),0.); c+=vec3(1.5,.98,.55)*(pow(rs,mix(520.,150.,smoothstep(.2,5.,px)))*2.2+pow(rs,42.)*.16)*sh;
          float al=max(dot(normalize(V.xz),normalize(SUN.xz)),0.), gz=1.-smoothstep(.02,.38,-V.y); c+=vec3(1.4,.86,.46)*pow(al,60.)*gz*smoothstep(300.,1500.,dist)*(.18+.75*smoothstep(.52,.86,tn(xz/vec2(37.,21.)+uTime*.03).a+tn(xz/83.-uTime*.02).g*.25))*sh;
          // foam rolling in to the beach, and white crests out at sea
          float wave=fract(dp*.17+n1*.9+uTime*.085), lace=tn(xz/5.3+uTime*.012).b; float foam=smoothstep(.30,.0,wave)*(1.-smoothstep(1.6,5.6,dp))*smoothstep(.62,.18,lace)+smoothstep(.75,.05,dp)*(.55+.45*smoothstep(.7,.2,lace)); foam+=smoothstep(.74,.98,s0+(r0-.5)*.5)*smoothstep(.55,.15,lace)*smoothstep(5.,12.,dp)*(1.-smoothstep(1.2,5.,px))*.6; c=mix(c,vec3(.96,.92,.92)*(vec3(.58,.54,.64)+SUNLIGHT*.42*sh),clamp(foam,0.,1.)*.86);
        } else {
          // ---- land ----
          float e=max(px*.8,9.); vec3 n=normalize(vec3(land(xz-vec2(e,0)).r-land(xz+vec2(e,0)).r,2.*e,land(xz-vec2(0,e)).r-land(xz+vec2(0,e)).r));
          float slope=1.-n.y, z=zone(xz), town=t.a; float rk=smoothstep(.13,.27,slope+(n1-.5)*.10+(n3-.5)*.08+smoothstep(150.,300.,h)*.16);
          // small bumps
          float bk=(1.-smoothstep(.1,1.2,px)); if(bk>0.){ float be=.22; float b0=tn(xz/4.1).g*.5+tn(xz/17.).r, bx=tn((xz+vec2(be,0.))/4.1).g*.5+tn((xz+vec2(be,0.))/17.).r, bz=tn((xz+vec2(0.,be))/4.1).g*.5+tn((xz+vec2(0.,be))/17.).r; n=normalize(n-vec3(bx-b0,0.,bz-b0)*bk*mix(.55,2.6,rk)); }
          vec3 grass=mix(vec3(.36,.42,.17),vec3(.66,.52,.22),smoothstep(.4,2.3,z+n1+(w1.g-.5)*1.4)); grass*=.70+.36*n2+.26*n3; grass=mix(grass,vec3(.52,.40,.24),smoothstep(.62,.86,w1.r+n3*.18)*.55); grass*=.84+.32*fine;
          float strat=tn(vec2((xz.x+xz.y)/420.,h*.021+n1*.05)).r; vec3 rock=mix(vec3(.36,.31,.37),vec3(.66,.56,.54),strat*.75+.25*n3); rock*=.80+.40*tn(xz/23.).b*.6+.18*(fine-.5); c=mix(grass,rock,rk);
          float sand=1.-smoothstep(2.2,5.4,h+(n2-.5)*2.6); vec3 beach=vec3(.84,.68,.48)*(.88+.14*n3+.14*fine); beach*=mix(.62,1.,smoothstep(.3,1.5,h)); c=mix(c,beach,sand*(1.-rk*.7));
          float wet=(1.-smoothstep(.2,1.3,h)); float rough=1.,f0=.0; if(wet>0.){ rough=mix(1.,.25,wet); f0=.05*wet; }
          if(t.a<-.02) c=mix(c,vec3(.50,.40,.29)*(.80+.28*n3+.12*fine),smoothstep(.05,.6,-t.a+(n2-.5)*.4)*.85);
          // ---- towns: pavements by the road, gardens and yards behind ----
          float rd=roadGap(xz), cross_=99.; if(town>.02){ vec2 st=street(xz); if(st.x<16.&&st.x<rd+2.6){ rd=st.x; cross_=st.y; } vec3 yard=mix(vec3(.40,.44,.20)*(.78+.40*n3),vec3(.60,.52,.44)*(.86+.2*n3),smoothstep(.50,.62,w1.g*.5+n2*.5)); yard*=.90+.2*fine; c=mix(c,yard,town*(1.-sand));
            float pv=(1.-smoothstep(10.2-aa,10.2+aa,rd))*step(.4,town); vec2 sl=abs(fract(xz/1.25)-.5); float gr=1.-smoothstep(.03,.14,px); vec3 slab=vec3(.60,.55,.56)*(.92+.08*n3+.10*hash(ivec2(floor(xz/1.25)))*gr); slab*=1.-.28*gr*smoothstep(.475,.495,max(sl.x,sl.y)); slab*=1.-.30*bar(rd-5.75,.13,aa); c=mix(c,slab,pv); }
          // ---- roads ----
          float out_=1.-smoothstep(5.9,7.6+(n3-.5)*1.6,rd); c=mix(c,vec3(.52,.42,.35)*(.85+.3*n3),out_*(1.-step(.4,town))); float as_=1.-smoothstep(5.3-aa,5.3+aa,rd);
          if(as_>0.){ vec3 tar=vec3(.20,.19,.215)*(.94+.08*n3+.16*(mix(.5,tn(xz/.83).a,1.-smoothstep(.02,.16,px))-.5)+.14*(tn(xz/31.).g-.5)); tar*=1.-.25*smoothstep(.60,.64,tn(xz/43.).r)*smoothstep(.70,.66,tn(xz/43.).r); tar*=1.-.16*bar(rd-2.7,.9,.7); float keep=step(7.2,cross_), m1=bar(rd,.10,aa*.6)*min(1.,.2/aa)*keep, m2=keep*bar(rd-4.75,.09,aa*.6)*min(1.,.18/aa); tar=mix(tar,vec3(.92,.66,.22),m1*.85); tar=mix(tar,vec3(.82,.79,.78),m2*.8); if(cross_<12.&&cross_>8.4){ vec2 st2=vec2(rd,cross_); tar=mix(tar,vec3(.80,.77,.76),bar(fract(rd/1.3+.5)-.5,.24,aa/1.3)*step(rd,4.5)*bar(cross_-10.,1.3,aa)*.85); } c=mix(c,tar,as_); rough=mix(rough,.72,as_); f0=mix(f0,.035,as_); }
          // ---- airports ----
          vec2 q=field(xz); if(abs(q.x)<620.&&abs(q.y)<240.){
            float a=abs(q.x), rv=abs(q.y-RV), fd=1.-smoothstep(545.,575.,max(a,(abs(q.y-10.)+375.))); c=mix(c,vec3(.44,.47,.20)*(.80+.30*n3+.2*(fine-.5))*(.95+.08*smoothstep(-.1,.1,sin(q.x*.262))),fd*.8*step(7.,rd));
            float ap=bar(a,232.,aa)*step(-45.,q.y)*step(q.y,100.); vec3 con=vec3(.56,.53,.55)*(.94+.04*n3+.14*(tn(xz/40.).r-.5)+.05*(mix(.5,tn(xz/.9).a,1.-smoothstep(.02,.2,px))-.5)); vec2 g=abs(fract(q/14.)-.5); con*=1.-.30*smoothstep(.5-.006-px*.06,.5,max(g.x,g.y))*min(1.,.25/aa); con*=1.-.22*smoothstep(.60,.80,tn(xz/26.).g); con=mix(con,vec3(.92,.66,.22),bar(q.y-14.,.22,aa)*min(1.,.4/aa)); c=mix(c,con,ap); f0=max(f0,.03*ap); rough=mix(rough,.8,ap);
            vec3 tar=vec3(.215,.205,.235)*(.88+.16*n3+.20*(fine-.5)); vec3 pale=vec3(.88,.85,.84)*(.86+.18*n3);
            float tx=bar(a-210.,9.,aa)*step(RV,q.y)*step(q.y,-40.); vec3 tc=mix(tar,vec3(.92,.66,.22),bar(a-210.,.18,aa)*min(1.,.35/aa)); c=mix(c,tc,tx);
            float rw=(1.-smoothstep(RL-aa,RL+aa,a))*(1.-smoothstep(RW-aa,RW+aa,rv)); if(rw>0.){ vec3 r=tar*(1.-.42*bar(rv-3.4,2.2,1.6)*smoothstep(RL,RL-90.,a)*smoothstep(RL-330.,RL-130.,a)); float m=bar(rv-(RW-1.3),.45,aa); m=max(m,bar(rv,.45,aa)*step(a,RL-70.)*bar(fract(q.x/48.)-.3,.3,aa/48.)); m=max(m,bar(a-(RL-28.),16.,aa)*bar(rv-8.5,6.5,aa)*bar(fract((rv-2.)/3.3)-.3,.3,aa/3.3)); m=max(m,bar(a-(RL-140.),25.,aa)*bar(rv-7.,2.4,aa)); r=mix(r,pale,m*.9); c=mix(c,r,rw); f0=max(f0,.035*rw); rough=mix(rough,.7,rw); } }
          // ---- light ----
          float sh=t.b*shadowAt(vW,n); vec3 lit=c*lightOn(n,sh); if(f0>.004) lit+=shine(n,V,rough,f0,sh)*(1.-smoothstep(2.,8.,px));
          // ---- forest ----
          float f=smoothstep(.41,.49,t.g+(n1-.5)*.35);
          if(f>0.){
            float under=1.-smoothstep(.45,1.5,px); vec2 off,at; float id; canopy(xz,TREE,off,id,at); float fam=family(at,id);
            vec3 fl=mix(vec3(.24,.16,.12),vec3(.42,.27,.15),n3); float lh=tn(xz/1.15).a, l2=tn(xz/.62+.4).b; fl=mix(fl,leaf(fam,1.3+lh*1.7)*.78,smoothstep(.40,.62,lh)*(1.-smoothstep(.15,.7,px)*.6)); fl*=.78+.34*l2; vec3 floor_=fl*lightOn(n,sh*.9);
            float r2=dot(off,off); vec3 cn=normalize(vec3(off.x,1.05,off.y)+vec3(n3-.5,0.,fine-.5)*.7); vec3 top=leaf(fam,clamp(1.55+(n3-.5)*2.2+(id-.5)*.9-smoothstep(.55,1.2,r2)*1.3,0.,3.9))*lightOn(normalize(cn+n*.6),t.b)*mix(1.,.45,smoothstep(.6,1.3,r2));
            float fr=smoothstep(4.,13.,px); if(fr>0.){ vec2 o2,a2; float i2; canopy(xz,TREE*3.,o2,i2,a2); vec3 c2=leaf(family(a2,i2),clamp(1.5+(w1.g-.5)*1.5+(n2-.5)*1.6,0.,3.9))*lightOn(normalize(vec3(o2.x*.8,1.2,o2.y*.8)+n*1.2),t.b)*.88; top=mix(top,c2,fr); }
            top+=leaf(fam,2.2)*vec3(.9,.5,.2)*pow(max(dot(V,SUN),0.),5.)*.35*t.b; lit=mix(lit,mix(top,floor_,under),f);
          }
          c=lit;
        }
        gl_FragColor=vec4(fog(c,V,dist),1.);
      }`,
    });
    this.land = new THREE.Group(); for (const g of landGrid()) { const o = new THREE.Mesh(g, ground); o.renderOrder = 1; /* after houses and trees */ this.land.add(o); } scene.add(this.land);

    // ---------- trees ----------
    const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    const ringOf = (R, from = 0) => { const L = []; for (let j = -R; j < R; j++) for (let i = -R; i < R; i++) { const d = Math.hypot(i, j); if (d < R && d >= from) L.push([i, j]); } return L.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); }, many = (g, L, n = 2) => { const o = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); o.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(L.flat()), n)); return o; };
    // Where a tree stands and how big it is: the same sums as in world.js
    const PLACE = /* glsl */`
      uniform vec3 uEye; uniform float uReach; ivec2 cellAt(vec2 c){ return ivec2(floor(uEye.xz/TREE))+ivec2(c); }
      bool plant(ivec2 k, out vec2 at, out vec4 t){ at=(vec2(k)+.5+(hash2(k)-.5)*.7)*TREE; t=land(at); return t.g+(vnoise(at/26.)-.5)*.35>=.45; }
      float bulk(ivec2 k){ return (.55+.35*hash(k+77))*TREE*.62; } float tall(ivec2 k){ return 6.2+4.6*hash(k+31); }`;
    const FADE = `${((NEAR - 2.4) * TREE).toFixed(1)},${((NEAR - 1.2) * TREE).toFixed(1)}`;
    // Each kind is drawn twice: for the forest (one per square of the grid) and for the trees planted in towns
    const treeVert = (town) => VERT + LAND + PLACE + /* glsl */`
      ${town ? 'attribute vec4 spot;' : ''} attribute vec2 cell; attribute float kind; varying vec2 vUv; varying vec3 vN,vV,vP; varying float vK,vFam,vId,vSun,vA,vIn;
      void main(){ ${town ? 'ivec2 k=ivec2(int(spot.w*9973.),int(spot.w*377.)); vec2 at=spot.xz; vec4 t=land(at); t.r=spot.y; bool ok=true;' : 'ivec2 k=cellAt(cell); vec2 at; vec4 t; bool ok=plant(k,at,t);'} float d=distance(at,uEye.xz), gone=smoothstep(${FADE},d); if(!ok||gone>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        float id=hash(k+13), S=bulk(k), H=tall(k)+S*.42; ${town ? 'S=3.1*fract(spot.w)*2.; H=S*1.2+1.6;' : ''} float w=${town ? '.10+.045*S' : '.34+.20*hash(k+77)'}, yaw=id*43.; mat2 M=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw)); vec3 p=position, n=normal; p.xz=M*p.xz; n.xz=M*n.xz;
        vec3 W; if(kind<.5){ W=vec3(p.x*w,p.y*H,p.z*w); W.xz+=vec2(sin(yaw),cos(yaw))*p.y*p.y*.8; W.y-=.4*(1.-p.y); } else { W=vec3(p.x*S,H+p.y*S*(.84+.22*hash(k+5)),p.z*S); W.xz+=vec2(sin(yaw),cos(yaw))*.8; float sw=sin(uTime*1.25+at.x*.09+p.y*2.)+.5*sin(uTime*2.7+at.y*.13+p.x*5.); W.xz+=vec2(.06,.04)*sw*(kind>1.5?1.6:.5); if(kind>1.5) W.y+=.035*sin(uTime*3.1+p.x*17.+p.z*11.); }
        vec3 q=vec3(at.x,t.r,at.y)+W; vUv=uv; vN=n; vP=p; vK=kind; vId=id; vFam=family(at,id); vSun=t.b; vV=q-uEye; vA=1.-gone; vIn=kind>1.5?smoothstep(.10,.92,length(p-vec3(0.,-.18,0.))):.7; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`;
    const SHAPE = /* glsl */`uniform sampler2D uSprig; float leaves(vec2 uv){ return texture2D(uSprig,uv,-.6).a; }`;
    this.trees = new THREE.Mesh(many(treeShape(), ringOf(NEAR)), new THREE.ShaderMaterial({ uniforms, defines, side: THREE.DoubleSide, alphaToCoverage: true, vertexShader: treeVert(), fragmentShader: COMMON + LAND + SHAPE + /* glsl */`
      varying vec2 vUv; varying vec3 vN,vV,vP; varying float vK,vFam,vId,vSun,vA,vIn;
      void main(){ float d=length(vV); vec3 V=vV/d, w=vV+cameraPosition, n=normalize(vN); float a=1.; vec3 c;
        if(vK>1.5){ vec4 s=texture2D(uSprig,vUv,-.6); a=clamp((s.a-.42)/max(fwidth(s.a),.001)+.5,0.,1.); a*=smoothstep(1.2,4.5,d); if(a*vA<uCut) discard; float sh=vSun*shadowAt(w,vec3(0.)); vec3 alb=leaf(vFam,clamp(1.25+s.g*1.7+(vId-.5)*.8,0.,3.9)); c=alb*lightOn(n,sh)*mix(.42,1.08,vIn); c+=alb*SUNLIGHT*(.16+.85*pow(max(dot(V,SUN),0.),3.))*sh*vIn*.62; }
        else { a=smoothstep(.6,1.6,d); float bark=tn(vec2(vUv.x*.5+vId,vP.y*(vK<.5?.55:.2))).a, moss=tn(vec2(vUv.x*.3,vP.y*.2+vId)).r; vec3 alb=mix(vec3(.19,.135,.115),vec3(.46,.36,.29),bark); alb=mix(alb,vec3(.30,.32,.16),smoothstep(.55,.8,moss)*.5); c=alb*lightOn(n,vSun*shadowAt(w,n))*mix(1.,.72,vP.y); }
        a*=vA; if(a<uCut) discard; gl_FragColor=vec4(fog(c,V,d),a); }` }));
    this.trees.depthMat = new THREE.ShaderMaterial({ uniforms: calm, defines, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 6, vertexShader: treeVert(), fragmentShader: COMMON + SHAPE + 'varying vec2 vUv; varying float vK; void main(){ if(vK>1.5&&leaves(vUv)<.45) discard; gl_FragColor=vec4(1.); }' });
    this.trees.layers.enable(2); this.trees.frustumCulled = false; scene.add(this.trees);

    // Further away a tree is a single card, shaded like a ball of leaves
    const R = 84, farVert = (depth, town) => VERT + LAND + PLACE + /* glsl */`
      ${town ? 'attribute vec4 spot;' : ''} attribute vec2 cell; varying vec2 vP; varying float vId,vFam,vSun,vA; varying vec3 vV,vR,vU,vB;
      void main(){ ${town ? 'ivec2 k=ivec2(int(spot.w*9973.),int(spot.w*377.)); vec2 at=spot.xz; vec4 t=land(at); t.r=spot.y; bool ok=true;' : 'ivec2 k=cellAt(cell); vec2 at; vec4 t; bool ok=plant(k,at,t);'} float d=distance(at,uEye.xz), grow=1.-smoothstep(${((R - 18) * TREE).toFixed(1)},${((R - 2) * TREE).toFixed(1)},d), come=smoothstep(${FADE},d);
        if(!ok||grow<=0.||come<=0.${depth ? '||d>uReach' : ''}){ gl_Position=vec4(2.,2.,2.,1.); return; } float S=bulk(k)*(.5+.5*grow), H=(tall(k)+S*.42)*(.35+.65*grow); ${town ? 'S=3.1*fract(spot.w)*2.; H=S*1.2+1.6;' : ''} vec3 c=vec3(at.x,t.r+H+S*.06,at.y);
        vB=${depth ? 'LIGHT' : 'normalize(uEye-c)'}; vR=normalize(cross(vec3(0,1,0),vB)); vU=cross(vB,vR); vec3 w=c+(vR*position.x*1.12+vU*position.y*1.02)*S*1.12; vP=position.xy*1.12; vId=hash(k+13); vFam=family(at,vId); vSun=t.b; vA=come; vV=w-uEye; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
    this.far = new THREE.Mesh(many(quad, ringOf(R, NEAR - 4)), new THREE.ShaderMaterial({ uniforms, defines, alphaToCoverage: true, vertexShader: farVert(false), fragmentShader: COMMON + LAND + /* glsl */`
      varying vec2 vP; varying float vId,vFam,vSun,vA; varying vec3 vV,vR,vU,vB;
      void main(){ float d=length(vV); vec3 V=vV/d; vec2 o=vec2(vId*7.,vId*3.); float lump=tn(vP*.13+o).g, fine=tn(vP*.55+o).a, r=length(vP)+(lump-.5)*.52+(fine-.5)*.22; float a=1.-smoothstep(.88-.02,.88+.02+fwidth(r),r); a*=vA; if(a<uCut) discard;
        // the crown is a few round clumps of leaves
        vec2 b=vec2(tn(vP*.13+o+vec2(.012,0.)).g-tn(vP*.13+o-vec2(.012,0.)).g,tn(vP*.13+o+vec2(0.,.012)).g-tn(vP*.13+o-vec2(0.,.012)).g); vec2 q=vP*.80-b*2.6; vec3 n=normalize(vR*q.x+vU*q.y+vB*sqrt(max(.06,1.-dot(q,q)))+(fine-.5)*.7);
        float sh=vSun*shadowAt(vV+cameraPosition,vec3(0.)); vec3 alb=leaf(vFam,clamp(1.45+(fine-.5)*2.1+(vId-.5)*.9,0.,3.9)); float in_=mix(.50,1.06,smoothstep(-.9,.65,vP.y+(lump-.5)*1.2)); vec3 c=alb*lightOn(n,sh)*in_; c+=alb*SUNLIGHT*pow(max(dot(V,SUN),0.),3.)*sh*(.18+.62*smoothstep(.45,.9,r)); gl_FragColor=vec4(fog(c,V,d),a); }` }));
    this.far.depthMat = new THREE.ShaderMaterial({ uniforms: calm, defines, side: THREE.DoubleSide, colorWrite: false, vertexShader: farVert(true), fragmentShader: COMMON + 'varying vec2 vP; varying float vId; void main(){ if(length(vP)+(tn(vP*.13+vec2(vId*7.,vId*3.)).g-.5)*.6>.86) discard; gl_FragColor=vec4(1.); }' });
    this.far.layers.enable(2); this.far.frustumCulled = false; scene.add(this.far);

    // The same trees again, where the towns planted them
    this.planted = P.things.filter((t) => t.type === 'tree'); const near = P.things.length && many(treeShape(), [[0, 0]]), card = many(quad, [[0, 0]]); this.spots = [near, card].map((g) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.planted.length * 4), 4).setUsage(THREE.DynamicDrawUsage); g.deleteAttribute('cell'); g.setAttribute('spot', a); g.instanceCount = 0; return { g, a }; });
    const twin = (o, g, v, dv) => { const m = o.material.clone(); m.uniforms = o.material.uniforms; m.vertexShader = v; const q = new THREE.Mesh(g, m); q.depthMat = o.depthMat.clone(); q.depthMat.uniforms = o.depthMat.uniforms; q.depthMat.vertexShader = dv; q.layers.enable(2); q.frustumCulled = false; scene.add(q); return q; }; this.town = twin(this.trees, near, treeVert(true), treeVert(true)); this.townFar = twin(this.far, card, farVert(false, true), farVert(true, true)); this.leafy = [this.trees, this.far, this.town, this.townFar];

    // ---------- grass and flowers near your feet ----------
    this.grass = new THREE.Mesh(many(quad, ringOf(46)), new THREE.ShaderMaterial({ uniforms, defines, side: THREE.DoubleSide, alphaToCoverage: true, vertexShader: VERT + LAND + /* glsl */`
      attribute vec2 cell; const float G=1.15; uniform vec3 uEye; varying vec2 vP; varying float vId,vSun; varying vec3 vC,vV;
      void main(){ ivec2 k=ivec2(floor(uEye.xz/G))+ivec2(cell); vec2 at=(vec2(k)+hash2(k+5))*G; vec4 t=land(at); float id=hash(k+3), d=distance(at,uEye.xz); vec2 q=field(at); float n1=vnoise(at/26.), rd=roadGap(at);
        float keep=step(id,.86)*step(-.25,t.a)*step(4.9+n1*2.,t.r)*step(t.a>.4?10.6:7.9,rd); if(t.a>.4) keep*=step(.42,1.-smoothstep(.50,.62,tn(at/190.).g*.5+tn(at/54.).g*.5)); if(abs(q.x)<570.&&abs(q.y-10.)<190.) keep=0.; vec3 s=vec3(land(at+vec2(4.,0.)).r-land(at-vec2(4.,0.)).r,0.,land(at+vec2(0.,4.)).r-land(at-vec2(0.,4.)).r); if(dot(s,s)>30.) keep=0.;
        float grow=1.-smoothstep(34.,51.,d); if(keep*grow<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        float wood=step(.45,t.g+(n1-.5)*.35); if(wood>.5&&id>.42){ gl_Position=vec4(2.,2.,2.,1.); return; } vId=id; vSun=t.b; float z=zone(at); vC=wood>.5?mix(leaf(family(at,hash(k+9)),1.6),vec3(.34,.38,.16),.55):mix(vec3(.40,.47,.18),vec3(.74,.58,.25),smoothstep(.4,2.3,z+n1+(tn(at/190.).g-.5)*1.4)); vC*=.80+.4*hash(k+21);
        float hgt=(.20+.40*hash(k+8))*mix(1.,1.3,wood)*(t.a>.4?.5:1.)*grow; float yaw=hash(k+15)*3.14; vec3 R=vec3(cos(yaw),0.,sin(yaw)); float up=position.y*.5+.5, sway=(sin(uTime*1.6+at.x*.35+at.y*.2)+.4*sin(uTime*3.9+at.x))*.16*up*up;
        vec3 p=vec3(at.x,t.r-.05,at.y)+R*position.x*.62+vec3(sway*hgt,up*hgt*1.45,sway*hgt*.6); vP=position.xy; vV=p-uEye; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: COMMON + `varying vec2 vP; varying float vId,vSun; varying vec3 vC,vV;
      void main(){ float d=length(vV); float y=vP.y*.5+.5, a=0.; vec3 c=vC; for(int i=0;i<2;i++){ float k=i==0?9.:7., s=vP.x*.5+.5+float(i)*.07, col=floor(s*k), h=hash(ivec2(int(col)+i*31,int(vId*900.))), lean=(h-.5)*1.1*y*y; float x=fract(s*k+lean), H=.40+h*.60; float w=.40*(1.-pow(y/H,1.6)); float b=y<H?clamp((w-abs(x-.5))/max(fwidth(s*k),.02)+.5,0.,1.):0.; if(b>a){ a=b; c=vC*(.50+.75*y+.25*(h-.5)); if(vId<.05&&y>H-.16) c=vId<.018?vec3(1.,.90,.72):vId<.034?vec3(.90,.36,.44):vec3(.62,.46,.86); } }
        a*=smoothstep(.3,.9,d); if(a<uCut) discard; vec3 V=vV/d; float sh=vSun*shadowAt(vV+cameraPosition,vec3(0.,1.,0.)); c=c*(lightOn(vec3(0.,1.,0.),sh)+SUNLIGHT*sh*y*pow(max(dot(V,SUN),0.),3.)*.7); gl_FragColor=vec4(fog(c,V,d),a); }` }));
    this.grass.frustumCulled = false; scene.add(this.grass);

    // ---------- clouds you can fly through ----------
    const list = [], C = 5, PUFFS = 18; for (let j = -C; j <= C; j++) for (let i = -C; i <= C; i++) for (let k = 0; k < PUFFS; k++) list.push([i, j, k]); list.sort((a, b) => Math.hypot(b[0], b[1]) - Math.hypot(a[0], a[1]));
    this.clouds = new THREE.Mesh(many(quad, list, 3), new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, vertexShader: VERT + /* glsl */`
      attribute vec3 cell; uniform vec3 uEye; const float S=1500.; varying vec2 vP; varying float vSeed,vH,vDist,vFade; varying vec3 vV,vR,vU,vB;
      void main(){ vec2 drift=vec2(uTime*5.,uTime*2.); ivec2 k=ivec2(floor((uEye.xz-drift)/S))+ivec2(cell.xy); float a=hash(k+101); int n=int(cell.z); ivec2 pk=k*17+ivec2(n*3,n*7); if(a>.52){ gl_Position=vec4(2.,2.,2.,1.); return; }
        vec2 at=(vec2(k)+.2+hash2(k)*.6)*S+drift; float big=.65+hash(k+7)*.9, base=470.+hash(k+55)*520.; float u=hash(pk)*6.283, rr=sqrt(hash(pk+1)), up=pow(hash(pk+2),1.5)*(1.15-rr); vec3 c=vec3(at.x+cos(u)*rr*330.*big,base+up*300.*big,at.y+sin(u)*rr*210.*big);
        float size=(105.+95.*hash(pk+3))*big*(1.15-.45*rr); vB=normalize(uEye-c); vR=normalize(cross(vec3(0,1,0),vB)); vU=cross(vB,vR); vec3 w=c+(vR*position.x+vU*position.y*.78)*size*1.2; vP=position.xy; vSeed=hash(pk+9)*50.; vH=clamp((c.y-base)/(240.*big),0.,1.); vV=w-uEye; vDist=length(vV); vFade=1.-smoothstep(5200.,7000.,distance(at,uEye.xz)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: COMMON + /* glsl */`varying vec2 vP; varying float vSeed,vH,vDist,vFade; varying vec3 vV,vR,vU,vB;
      void main(){ vec2 o=vec2(vSeed*.37,vSeed*.71)+uTime*.0011; float big=tn(vP*.11+o).r, mid=tn(vP*.30+o).g, r=length(vP); float den=(1.-smoothstep(.15,1.,r))*1.25+(big-.5)*1.15+(mid-.5)*.55-.22; float a=smoothstep(.0,.55,den)*vFade*smoothstep(25.,420.,vDist)*(1.-smoothstep(.86,1.,r)); if(a<.004) discard;
        vec2 q=vP*.9-(vec2(big,mid)-.5)*.9; vec3 n=normalize(vR*q.x+vU*(q.y+.15)+vB*sqrt(max(.08,1.-dot(q,q)))); vec3 V=vV/vDist; float s=max(dot(V,SUN),0.), l=clamp(dot(n,LIGHT)*.55+.42+vH*.25+(mid-.5)*.35,0.,1.); vec3 c=mix(mix(vec3(.47,.40,.60),vec3(.62,.42,.48),s*s),mix(vec3(1.02,.84,.82),vec3(1.32,.94,.66),s*s),smoothstep(.15,.95,l)); c+=vec3(1.3,.78,.40)*pow(s,8.)*(1.-smoothstep(.1,.7,den))*.8;
        float f=1.-exp(-pow(vDist/7600.,2.)); gl_FragColor=vec4(mix(c,haze(V),f*.85),a*.82); }` }));
    this.clouds.frustumCulled = false; this.clouds.renderOrder = 5; scene.add(this.clouds);
  }

  update(camera, high, reach, deep = false) {
    this.clouds.visible = !deep; this.grass.visible = !deep && high < 40; this.trees.visible = !deep && high < 330; this.far.visible = !deep && high < 2600; this.uReach.value = reach; this.uEye.value.copy(camera.position); this.sky.position.copy(camera.position);
    const c = camera.position, n = [0, 0], F = (NEAR - 1.2) * TREE, B = (NEAR - 2.4) * TREE; for (const t of this.planted) { const dx = gap(t.x - c.x), dz = gap(t.z - c.z), d = Math.hypot(dx, dz); if (d > 1650) continue; for (const i of [0, 1]) if (i ? d > B : d < F) this.spots[i].a.array.set([c.x + dx, t.y, c.z + dz, Math.floor(t.seed * 60) + t.size / 2], n[i]++ * 4); } this.spots.forEach(({ g, a }, i) => { g.instanceCount = n[i]; a.needsUpdate = true; }); this.town.visible = !deep && n[0] > 0; this.townFar.visible = !deep && n[1] > 0;
    this.uSnap.value.set(Math.round(camera.position.x / SNAP) * SNAP, Math.round(camera.position.z / SNAP) * SNAP); this.land.position.set(this.uSnap.value.x, 0, this.uSnap.value.y); /* only so that three.js knows where the pieces are */
  }
}
