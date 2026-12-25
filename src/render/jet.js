// The jet, built from code: no model files to download.
import * as THREE from 'three';
import { COMMON } from './glsl.js';
import { LIGHT } from '../sim/world.js';

export const PAINT = {
  you:   { top: 0xd3cedb, side: 0xa8a2bd, belly: 0x77708f, dark: 0x3b3554, accent: 0xd8323a, mark: 0x2f9e6b, glass: 0x2b3f6e, metal: 0x5a5170 },
  enemy: { top: 0x5c5672, side: 0x474160, belly: 0x322c49, dark: 0x1f1a30, accent: 0xf2b632, mark: 0xf2b632, glass: 0xb5532e, metal: 0x3d3650 },
};

export const rgb = (h, k = 1) => ({ r: (h >> 16) / 255 * k, g: ((h >> 8) & 255) / 255 * k, b: (h & 255) / 255 * k });
export class Builder {
  constructor() { this.p = []; this.c = []; this.at = null; }
  // Everything after this is placed at x, y, z and turned to a heading.
  move(x, y, z, heading = 0) { this.at = { x, y, z, c: Math.cos(heading), s: Math.sin(heading) }; return this; }
  tri(a, b, c, col) { const m = this.at; for (const v of [a, b, c]) { m ? this.p.push(m.x + v[0] * m.c - v[2] * m.s, m.y + v[1], m.z + v[0] * m.s + v[2] * m.c) : this.p.push(...v); this.c.push(col.r, col.g, col.b); } }
  // A box from its centre and half sizes. `cap` is the colour of the top.
  box(x, y, z, w, h, d, col, cap = col, taper = 1) {
    const B = [[-w, -d], [w, -d], [w, d], [-w, d]], lo = B.map(([i, j]) => [x + i, y - h, z + j]), hi = B.map(([i, j]) => [x + i * taper, y + h, z + j * taper]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(lo[j], lo[i], hi[i], hi[j], col); } this.quad(hi[3], hi[2], hi[1], hi[0], cap); this.quad(lo[0], lo[1], lo[2], lo[3], col);
  }
  // Upright cylinder or cone
  post(x, y0, y1, z, r0, r1, col, sides = 8, cap = col) {
    const P = (k, r, y) => { const a = k / sides * Math.PI * 2; return [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; };
    for (let k = 0; k < sides; k++) { this.quad(P(k, r0, y0), P(k + 1, r0, y0), P(k + 1, r1, y1), P(k, r1, y1), col); if (r1 > 0.02) this.tri([x, y1, z], P(k, r1, y1), P(k + 1, r1, y1), cap); }
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  // Skin stretched over a row of rounded cross-sections, nose to tail.
  loft(rings, sides, colour, cx = 0) {
    const pt = (r, k) => {
      const a = (k + 0.5) / sides * Math.PI * 2, n = 2 / (r.n || 2), co = Math.cos(a), si = Math.sin(a);
      return [cx + (r.x || 0) + Math.sign(co) * Math.abs(co) ** n * r.w, r.y + Math.sign(si) * Math.abs(si) ** n * r.h, r.z];
    };
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
      const a = pt(rings[i], k), b = pt(rings[i], k + 1), c = pt(rings[i + 1], k + 1), d = pt(rings[i + 1], k);
      this.quad(a, b, c, d, colour((k + 1) / sides * Math.PI * 2, i, k));
    }
    for (const [r, flip] of [[rings[0], 1], [rings.at(-1), 0]]) for (let k = 0; k < sides; k++) {
      const m = [cx + (r.x || 0), r.y, r.z], a = pt(r, k), b = pt(r, k + 1);
      flip ? this.tri(m, b, a, colour(0, -1, k)) : this.tri(m, a, b, colour(0, -2, k));
    }
  }
  // A thin plate, such as a wing. pts go around the edge, each [x, y, z, half thickness].
  plate(pts, up, topCol, botCol) {
    const T = pts.map((p) => [p[0] + up[0] * p[3], p[1] + up[1] * p[3], p[2]]);
    const B = pts.map((p) => [p[0] - up[0] * p[3], p[1] - up[1] * p[3], p[2]]);
    const area = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      return (u[1] * v[2] - u[2] * v[1]) * up[0] + (u[2] * v[0] - u[0] * v[2]) * up[1]; };
    const ccw = area(T[0], T[1], T[2]) > 0, n = pts.length;
    for (let i = 1; i < n - 1; i++) {
      ccw ? this.tri(T[0], T[i], T[i + 1], topCol) : this.tri(T[0], T[i + 1], T[i], topCol);
      ccw ? this.tri(B[0], B[i + 1], B[i], botCol) : this.tri(B[0], B[i], B[i + 1], botCol);
    }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n;
      ccw ? this.quad(T[i], B[i], B[j], T[j], topCol) : this.quad(T[j], B[j], B[i], T[i], topCol); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    // Second set of normals, averaged at shared corners, used to draw a clean outline.
    const N = g.getAttribute('normal').array, sum = new Map(), key = (i) => `${this.p[i].toFixed(2)},${this.p[i + 1].toFixed(2)},${this.p[i + 2].toFixed(2)}`;
    for (let i = 0; i < this.p.length; i += 3) { const s = sum.get(key(i)) || [0, 0, 0]; s[0] += N[i]; s[1] += N[i + 1]; s[2] += N[i + 2]; sum.set(key(i), s); }
    const out = []; for (let i = 0; i < this.p.length; i += 3) { const s = sum.get(key(i)), l = Math.hypot(...s) || 1; out.push(s[0] / l, s[1] / l, s[2] / l); }
    g.setAttribute('soft', new THREE.Float32BufferAttribute(out, 3));
    return g;
  }
}

function parts(paint) {
  const C = {}; for (const k in paint) { C[k] = { r: (paint[k] >> 16) / 255, g: ((paint[k] >> 8) & 255) / 255, b: (paint[k] & 255) / 255 }; }
  const shade = (a) => { const s = Math.sin(a - 0.2); return s > 0.45 ? C.top : s > -0.45 ? C.side : C.belly; };
  const b = new Builder();
  // body
  b.loft([
    { z: -10.4, y: -0.12, w: 0.04, h: 0.04 }, { z: -9.4, y: -0.08, w: 0.36, h: 0.32 }, { z: -8.0, y: 0, w: 0.62, h: 0.56 },
    { z: -6.2, y: 0.1, w: 0.80, h: 0.80 }, { z: -3.6, y: 0.18, w: 0.95, h: 0.92 }, { z: 0, y: 0.15, w: 1.3, h: 0.78, n: 2.6 },
    { z: 4, y: 0.08, w: 1.3, h: 0.6, n: 2.6 }, { z: 6.6, y: 0.05, w: 0.7, h: 0.35 }, { z: 8.0, y: 0.05, w: 0.2, h: 0.15 },
  ], 12, (a, i) => (i <= 0 ? C.dark : shade(a)));
  // glass canopy
  b.loft([{ z: -7.0, y: 0.55, w: 0.1, h: 0.05 }, { z: -6.1, y: 0.78, w: 0.45, h: 0.45 }, { z: -4.9, y: 0.92, w: 0.55, h: 0.62 }, { z: -3.4, y: 0.95, w: 0.5, h: 0.5 }, { z: -1.6, y: 0.9, w: 0.15, h: 0.1 }], 8,
    (a, i) => (i === 1 ? { r: C.glass.r + 0.25, g: C.glass.g + 0.28, b: C.glass.b + 0.25 } : i === 3 ? C.side : C.glass));
  // engines
  for (const s of [-1, 1]) {
    b.loft([
      { z: -3.4, y: -0.30, w: 0.62, h: 0.66, n: 5 }, { z: -2.0, y: -0.30, w: 0.76, h: 0.74, n: 4 }, { z: 1.5, y: -0.25, w: 0.86, h: 0.78, n: 3 },
      { z: 5.4, y: -0.15, w: 0.84, h: 0.78 }, { z: 6.9, y: -0.12, w: 0.80, h: 0.76 }, { z: 8.3, y: -0.12, w: 0.60, h: 0.58 },
    ], 10, (a, i) => (i === -1 ? C.dark : i === -2 ? C.dark : i === 4 ? C.metal : i === 3 ? C.side : shade(a)), s * 1.32);
    // wing root, wing, coloured tip
    b.plate([[s * 0.9, 0.12, -5.0, 0.05], [s * 1.9, 0.06, -2.0, 0.1], [s * 2.0, 0.05, 3.4, 0.1], [s * 0.9, 0.12, 3.4, 0.1]], [0, 1], C.side, C.belly);
    b.plate([[s * 1.9, 0.05, -2.1, 0.17], [s * 5.9, 0, 2.1, 0.07], [s * 5.9, 0, 3.7, 0.05], [s * 1.9, 0.05, 4.3, 0.13]], [0, 1], C.top, C.belly);
    b.plate([[s * 5.9, 0, 2.1, 0.08], [s * 6.9, -0.02, 3.2, 0.05], [s * 6.9, -0.02, 4.0, 0.05], [s * 5.9, 0, 3.7, 0.06]], [0, 1], C.accent, C.accent);
    b.plate([[s * 3.1, 0.19, -0.2, 0.02], [s * 3.9, 0.17, 0.6, 0.02], [s * 3.9, 0.17, 3.2, 0.02], [s * 3.1, 0.19, 3.2, 0.02]], [0, 1], s < 0 ? C.mark : C.side, C.side);
    // tail fins lean outward
    const lean = (h) => s * (2.05 + h * 0.2), up = [s * 0.98, -0.2];
    b.plate([[lean(0), 0.3, 3.9, 0.1], [lean(2.3), 2.6, 6.0, 0.07], [lean(2.3), 2.6, 7.7, 0.05], [lean(0), 0.3, 7.9, 0.09]], up, C.top, C.side);
    b.plate([[lean(2.3), 2.6, 6.0, 0.09], [lean(3.5), 3.8, 7.1, 0.06], [lean(3.5), 3.8, 8.3, 0.05], [lean(2.3), 2.6, 7.7, 0.07]], up, C.accent, C.accent);
    // missiles under the wings
    for (const x of [3.4, 4.7]) b.loft([{ z: -1.6 + x * 0.5, y: -0.55, w: 0.02, h: 0.02 }, { z: -1.1 + x * 0.5, y: -0.55, w: 0.14, h: 0.14 }, { z: 1.7 + x * 0.5, y: -0.55, w: 0.14, h: 0.14 }], 6, (a, i) => (i === 0 ? C.accent : C.top), s * x);
  }
  const body = b.geometry();
  const fin = (s) => { const t = new Builder(); t.plate([[0, 0, -1.3, 0.09], [s * 2.9, 0, 1.0, 0.05], [s * 2.9, 0, 2.1, 0.04], [0, 0, 1.6, 0.08]], [0, 1], C.top, C.belly); return t.geometry(); };
  const flap = (s) => { const t = new Builder(); t.plate([[0, 0, 0, 0.09], [s * 2.2, 0, -0.33, 0.06], [s * 2.2, 0, 0.45, 0.03], [0, 0, 0.75, 0.03]], [0, 1], C.side, C.belly); return t.geometry(); };
  return { body, fins: [fin(-1), fin(1)], flaps: [flap(-1), flap(1)] };
}

// A mesh in the game's paint style with a one-pixel outline.
export function paintMesh(geo, shared, plain = true, outline = true) {
  const m = materials(shared), o = new THREE.Mesh(geo, plain ? m.plain : m.skin); if (outline) { const e = new THREE.Mesh(geo, m.edge); o.add(e); o.edge = e; } return o;
}

const cache = new Map();
let mats;
export function materials(shared) {
  if (mats) return mats;
  const vary = 'varying vec3 vN,vC,vV,vO;';
  const skin = (plain) => new THREE.ShaderMaterial({ uniforms: shared, defines: plain ? { PLAIN: 1 } : {}, vertexShader: COMMON + vary + /* glsl */`
      attribute vec3 color;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vN=mat3(modelMatrix)*normal; vC=color; vO=position; vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: COMMON + vary + /* glsl */`
      void main(){ vec3 n=normalize(vN),V=normalize(vV); float d=length(vV);
        float l=dot(n,LIGHT)*.55+.52; l=floor(clamp(l,0.,.999)*5.+(bayer()-.5)*.35)/4.;
        vec3 c=vC*mix(vec3(.46,.38,.66),vec3(1.10,1.02,.93),clamp(l,0.,1.));
        #ifdef PLAIN
        c*=.96+.07*step(.55,vnoise(vO.xz*.8+vO.y*1.3))+.03*step(.6,vnoise(vO.zy*5.+vO.x*4.));
        #else
        c*=.93+.12*vnoise(vO.xz*1.7);                                                      // worn paint
        #endif
        #ifndef PLAIN
        vec3 R=reflect(V,n); c+=vec3(1.,.72,.42)*step(.93,dot(R,SUN))*.55;               // sun flash on metal
        #endif
        c+=vec3(.50,.28,.20)*pow(1.-max(dot(n,-V),0.),3.)*max(dot(V,SUN),0.);            // warm rim against the sunset
        #ifndef PLAIN
        c*=1.-.16*step(.93,fract(vO.z*.42+.1))*step(d,140.);                               // panel lines
        #endif
        gl_FragColor=vec4(finish(mix(c,haze(V),clamp(d/9000.,0.,.6))),1.); }` });
  mats = {
    skin: skin(false), plain: skin(true),
    // Lamp light for rooms underground: no sun, no haze
    room: new THREE.ShaderMaterial({ uniforms: shared, vertexShader: COMMON + vary + /* glsl */`
      attribute vec3 color; void main(){ vec4 w=modelMatrix*vec4(position,1.); vN=mat3(modelMatrix)*normal; vC=color; vO=position; vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: COMMON + vary + /* glsl */`
      void main(){ vec3 n=normalize(vN); float l=.58+.32*n.y+.10*n.x-.08*n.z-.012*length(vV); l=floor(clamp(l,0.,.999)*6.+(bayer()-.5)*.8)/5.; vec3 c=vC*mix(vec3(.42,.38,.62),vec3(1.16,1.05,.90),clamp(l,0.,1.)); c*=.95+.07*step(.55,vnoise(vO.xz*.9+vO.y*1.1)); gl_FragColor=vec4(c,1.); }` }),
    glow: new THREE.ShaderMaterial({ uniforms: shared, vertexShader: 'attribute vec3 color; varying vec3 vC; void main(){ vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }' }),
    edge: new THREE.ShaderMaterial({ uniforms: shared, side: THREE.BackSide, vertexShader: COMMON + /* glsl */`
      attribute vec3 soft; void main(){ vec4 w=modelMatrix*vec4(position,1.); float d=distance(w.xyz,cameraPosition);
        w.xyz+=normalize(mat3(modelMatrix)*soft)*d*uPx*.95; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `void main(){ gl_FragColor=vec4(.13,.09,.22,1.); }` }),
    // The jet's own shape, squashed flat on the ground below it.
    shadow: new THREE.ShaderMaterial({ uniforms: { ...shared, uGround: { value: 0 } }, vertexShader: COMMON + /* glsl */`
      uniform float uGround; void main(){ vec4 w=modelMatrix*vec4(position,1.); float t=max(0.,w.y-uGround);
        w.xz-=LIGHT.xz/LIGHT.y*t; w.y=uGround; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: COMMON + `void main(){ if(bayer()>.7) discard; gl_FragColor=vec4(.12,.09,.26,1.); }` }),
    flame: new THREE.ShaderMaterial({ uniforms: { ...shared, uBurn: { value: 0 }, uSeed: { value: 0 } }, transparent: false, side: THREE.DoubleSide, vertexShader: COMMON + /* glsl */`
      varying float vL; varying vec3 vP; uniform float uBurn,uSeed;
      void main(){ vL=position.z; vP=position; float len=mix(1.1,5.6,uBurn)*(1.+.16*sin(uTime*71.+uSeed)+.10*sin(uTime*113.));
        float w=mix(.75,1.08,uBurn); vec3 p=vec3(position.xy*w,position.z*len); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: COMMON + /* glsl */`
      varying float vL; varying vec3 vP; uniform float uBurn;
      void main(){ float n=vnoise(vec2(vP.x*5.+vP.y*4.,vL*6.-uTime*30.)); float t=vL+(n-.5)*.34; if(t>.92) discard;
        vec3 c=t<.24?vec3(1.,1.,.90):t<.46?vec3(1.,.90,.45):t<.70?vec3(1.,.62,.18):vec3(.88,.30,.14); gl_FragColor=vec4(c,1.); }` }),
  };
  return mats;
}

const flameShape = (() => {
  const g = new THREE.LatheGeometry([[0.5, 0], [0.56, 0.12], [0.46, 0.4], [0.24, 0.75], [0.0, 1]].map((v) => new THREE.Vector2(...v)), 8);
  g.rotateX(Math.PI / 2); return g;
})();

export class JetModel extends THREE.Group {
  constructor(kind, shared) {
    super();
    if (!cache.has(kind)) cache.set(kind, parts(PAINT[kind]));
    const g = cache.get(kind), m = materials(shared);
    const add = (geo, parent) => { const o = new THREE.Mesh(geo, m.skin); o.add(new THREE.Mesh(geo, m.edge)); o.frustumCulled = o.children[0].frustumCulled = false; parent.add(o); return o; };
    add(g.body, this);
    this.fins = g.fins.map((geo, i) => { const o = add(geo, this); o.position.set(i ? 2.1 : -2.1, -0.1, 6.9); return o; });
    this.flaps = g.flaps.map((geo, i) => { const o = add(geo, this); o.position.set(i ? 2.7 : -2.7, 0.04, 4.2); return o; });
    const w = new Builder(), tyre = rgb(0x2a2438), leg = rgb(0xb9b3cc);
    for (const [x, z] of [[0, -5.4], [-1.9, 1.6], [1.9, 1.6]]) { w.box(x, -1.05, z, 0.09, 0.5, 0.09, leg); w.box(x, -1.45, z, 0.16, 0.3, 0.32, tyre); }
    this.gear = add(w.geometry(), this); this.gear.visible = false;
    this.flames = [-1, 1].map((s) => {
      const mat = m.flame.clone(); mat.uniforms.uTime = shared.uTime; mat.uniforms.uPx = shared.uPx; mat.uniforms.uSeed.value = s * 2;
      const o = new THREE.Mesh(flameShape, mat); o.position.set(s * 1.32, -0.12, 8.2); o.frustumCulled = false; this.add(o); return o;
    });
  }
  // Where the shadow falls: slide down the light until it meets the land.
  dropShadow(world, flight) {
    if (!this.shade) { const mat = mats.shadow.clone(); mat.uniforms.uTime = this.flames[0].material.uniforms.uTime; mat.uniforms.uPx = this.flames[0].material.uniforms.uPx; this.shade = new THREE.Mesh(this.children[0].geometry, mat); this.shade.frustumCulled = false; this.add(this.shade); }
    const p = this.position; let g = world.surface(p.x, p.z);
    for (let i = 0; i < 4; i++) { const t = Math.max(0, p.y - g) / LIGHT[1], x = p.x - LIGHT[0] * t, z = p.z - LIGHT[2] * t; g = world.surface(x, z) + (world.forestAt(x, z) > 0.45 ? 24 : 1.2); }
    this.shade.material.uniforms.uGround.value = g; this.shade.visible = p.y - g < 700 && (!flight || !flight.landed);
  }
  pose(flight) {
    const { x, y } = flight.stick;
    this.fins[0].rotation.x = y * 0.4 + x * 0.22; this.fins[1].rotation.x = y * 0.4 - x * 0.22;
    this.flaps[0].rotation.x = x * 0.45 + flight.brake * 0.6; this.flaps[1].rotation.x = -x * 0.45 + flight.brake * 0.6;
    this.gear.visible = flight.gear > 0.05; this.gear.position.y = (1 - flight.gear) * 1.3;
    const lit = !flight.dead && !(flight.landed && flight.throttle < 0.05 && flight.boost < 0.05);
    for (const f of this.flames) { f.material.uniforms.uBurn.value = Math.min(1, flight.throttle * 0.42 + flight.boost); f.visible = lit && flight.brake < 0.7; }
  }
}
