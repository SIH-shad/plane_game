// Everything about the picture as a whole: sharp edges, real shadows, glow, sun rays.
import * as THREE from 'three';
import { LIGHT } from '../sim/world.js';

// Noise that repeats without a seam. Four different kinds in one picture.
export function noiseTexture(S = 512) {
  const d = new Uint8Array(S * S * 4), lattice = (P, seed) => { const t = new Float32Array(P * P); let s = seed; for (let i = 0; i < P * P; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; t[i] = s / 4294967296; } return (u, v) => { const x = u * P, y = v * P, i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = i % P, b = (i + 1) % P, c = (j % P) * P, e = ((j + 1) % P) * P; return (t[c + a] * (1 - f) + t[c + b] * f) * (1 - g) + (t[e + a] * (1 - f) + t[e + b] * f) * g; }; };
  const F = (P, n, seed) => { const L = Array.from({ length: n }, (_, i) => lattice(P << i, seed + i * 77)); let k = 0; for (let i = 0; i < n; i++) k += 0.55 ** i; return (u, v) => { let s = 0, a = 1; for (const l of L) { s += l(u, v) * a; a *= 0.55; } return s / k; }; };
  const f1 = F(6, 6, 11), f2 = F(16, 5, 909), fine = F(90, 2, 5), C = 22, px = lattice(C, 31), py = lattice(C, 57), pt = Array.from({ length: C * C }, (_, i) => [px((i % C + 0.001) / C, ((i / C | 0) + 0.001) / C), py((i % C + 0.001) / C, ((i / C | 0) + 0.001) / C)]), c1 = (v, k) => Math.max(0, Math.min(255, ((v - 0.5) * k + 0.5) * 255));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = i / S, v = j / S, k = (j * S + i) * 4, x = u * C, y = v * C, xi = Math.floor(x), yi = Math.floor(y); let b = 9; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const o = pt[((yi + q + C) % C) * C + (xi + p + C) % C], dx = xi + p + o[0] - x, dy = yi + q + o[1] - y; b = Math.min(b, dx * dx + dy * dy); } d[k] = c1(f1(u, v), 2.1); d[k + 1] = c1(f2(u, v), 2.0); d[k + 2] = Math.min(255, Math.sqrt(b) * 235); d[k + 3] = c1(fine(u, v), 1.7); }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const V = 'varying vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
// How hard the computer has to work: picture size, edge smoothing, shadows, glow
// scale: share of the full number of pixels along each side. ms: samples for smooth edges. far: how far small things are drawn
export const LEVELS = [{ name: 'BEST', scale: 1, ms: 4, shadow: 2048, rays: true, far: 1.3 }, { name: 'HIGH', scale: 0.87, ms: 2, shadow: 2048, rays: true, far: 1 }, { name: 'MEDIUM', scale: 0.74, ms: 2, shadow: 2048, rays: true, far: 1 }, { name: 'LOW', scale: 0.6, ms: 2, shadow: 1024, rays: true, far: 0.8 }, { name: 'LOWEST', scale: 0.46, ms: 0, shadow: 1024, rays: false, far: 0.6 }, { name: 'FASTEST', scale: 0.36, ms: 0, shadow: 1024, rays: false, far: 0.5 }];

// The layer of things that cast a shadow but never move
export const STILL = 3;

export class Post {
  constructor(gl, shared) {
    this.gl = gl; this.shared = shared; const T = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType; this.type = T;
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); this.tri.frustumCulled = false; this.cam = new THREE.OrthographicCamera(); this.scene = new THREE.Scene(); this.scene.add(this.tri);
    const M = (f, u) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: V, fragmentShader: `precision highp float; varying vec2 u; ${f}` });
    // What glows: anything brighter than white. The open sky near the sun feeds the rays. The sky leaves a 0 in the picture's
    // fourth channel, so no depth has to be copied for this.
    this.bright = M(`uniform sampler2D t; uniform vec2 px; uniform vec3 sun; uniform float asp;
      void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*px; c+=min(texture2D(t,u+o).rgb,vec3(6.)); } c*=.25; float l=max(c.r,max(c.g,c.b)); vec3 b=c*smoothstep(.92,1.5,l);
        float sky=clamp(1.-texture2D(t,u).a,0.,1.); vec2 d=(u-sun.xy)*vec2(asp,1.); float s=sky*sun.z*exp(-dot(d,d)*7.)*clamp(l,0.,1.4); gl_FragColor=vec4(b,s); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector3() }, asp: { value: 1 } });
    this.blur = M(`uniform sampler2D t; uniform vec2 d; void main(){ vec4 c=texture2D(t,u)*.227; c+=(texture2D(t,u+d*1.385)+texture2D(t,u-d*1.385))*.316; c+=(texture2D(t,u+d*3.231)+texture2D(t,u-d*3.231))*.0703; gl_FragColor=c; }`, { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.rays = M(`uniform sampler2D t; uniform vec3 sun; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 d=(sun.xy-u)/22.*.92; vec2 p=u+d*h(gl_FragCoord.xy); float s=0.,w=1.,k=0.; for(int i=0;i<22;i++){ s+=texture2D(t,p).a*w; k+=w; w*=.955; p+=d; } gl_FragColor=vec4(s/k*sun.z); }`, { t: { value: null }, sun: { value: new THREE.Vector3() } });
    this.mix = M(`uniform sampler2D t,a,b,r; uniform float on; uniform float time; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec3 c=min(texture2D(t,u).rgb,vec3(8.)); c+=texture2D(a,u).rgb*.30+texture2D(b,u).rgb*.42; if(on>.5) c+=vec3(1.,.66,.36)*texture2D(r,u).r*.42;
        c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.02); c=mix(c,c*c*(3.-2.*c),.16*step(max(c.r,max(c.g,c.b)),1.)); vec3 o=max(c-.72,0.); c=min(c,.72)+.28*(1.-exp(-o/.34));
        vec2 q=u-.5; c*=1.-dot(q,q)*.26; gl_FragColor=vec4(c+(h(gl_FragCoord.xy+time)-.5)/255.,1.); }`, { t: { value: null }, a: { value: null }, b: { value: null }, r: { value: null }, on: { value: 1 }, time: { value: 0 } });
    // Smooths the last jagged edges
    this.fxaa = M(`uniform sampler2D t; uniform vec2 px; float L(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
      void main(){ vec3 m=texture2D(t,u).rgb; float M0=L(m),a=L(texture2D(t,u+vec2(-1.,-1.)*px).rgb),b=L(texture2D(t,u+vec2(1.,-1.)*px).rgb),c=L(texture2D(t,u+vec2(-1.,1.)*px).rgb),d=L(texture2D(t,u+vec2(1.,1.)*px).rgb); float lo=min(M0,min(min(a,b),min(c,d))),hi=max(M0,max(max(a,b),max(c,d))); if(hi-lo<max(.035,hi*.10)){ gl_FragColor=vec4(m,1.); return; }
        vec2 D=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float k=max((a+b+c+d)*.03,.008); D=clamp(D/(min(abs(D.x),abs(D.y))+k),-6.,6.)*px; vec3 A=.5*(texture2D(t,u+D*(1./3.-.5)).rgb+texture2D(t,u+D*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(t,u-D*.5).rgb+texture2D(t,u+D*.5).rgb); float l=L(B); gl_FragColor=vec4(l<lo||l>hi?A:B,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    // Shadows
    this.sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000); this.depth = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }', side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2.2, polygonOffsetUnits: 6 }); this.level = LEVELS[0]; this.shadowSize = 0;
  }
  resize(w, h, level) {
    this.level = level; this.w = w; this.h = h; for (const k of ['main', 'half', 'half2', 'low', 'low2', 'ray', 'out']) this[k]?.dispose(); const rt = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: this.type, depthBuffer: false, ...o });
    this.main = rt(w, h, { samples: level.ms, depthBuffer: true, resolveDepthBuffer: false }); this.half = rt(w / 4, h / 4); this.half2 = rt(w / 4, h / 4); this.low = rt(w / 14, h / 14); this.low2 = rt(w / 14, h / 14); this.ray = rt(w / 4, h / 4); this.out = rt(w, h, { type: THREE.UnsignedByteType });
    if (this.shadowSize !== level.shadow) { this.shadowSize = level.shadow; this.sm?.dispose(); this.still?.dispose(); const map = () => { const z = new THREE.DepthTexture(level.shadow, level.shadow, THREE.UnsignedIntType); z.compareFunction = THREE.LessEqualCompare; z.magFilter = z.minFilter = THREE.LinearFilter; return new THREE.WebGLRenderTarget(level.shadow, level.shadow, { depthTexture: z }); }; this.sm = map(); this.still = map(); this.shared.uShadow.value = this.sm.depthTexture; this.lit = null; }
    this.shared.uCut.value = level.ms ? 0.04 : 0.5;
  }
  #pass(m, to) { this.tri.material = m; this.gl.setRenderTarget(to); this.gl.render(this.scene, this.cam); }

  // Everything that casts a shadow, seen from the sun. Houses and trees do not move, so their shadows are drawn once over a
  // slightly larger area and kept until you have moved on. Each frame only adds what does move: people, cars, planes.
  // `leafy` things bring their own simple material. eye: where you look from, because trees change with distance.
  shadows(scene, at, R, leafy, eye = at) {
    const c = this.sunCam, gl = this.gl, S = this.shadowSize, was = gl.autoClear, k = this.lit, turn = scene.matrixWorldAutoUpdate; scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; gl.autoClear = false;
    const old = !k || k.at.distanceTo(at) > k.R * 0.13 || k.eye.distanceTo(eye) > k.R * 0.13 || R > k.R * 0.9 || R < k.R * 0.6; this.redrawn = old;
    if (old) {
      R *= 1.2; const F = 1000, L = new THREE.Vector3(...LIGHT); this.lit = { at: at.clone(), eye: eye.clone(), R }; c.up.set(0, 1, 0); c.position.set(0, 0, 0); c.lookAt(L.clone().negate()); c.updateMatrixWorld(); // stop the shadow edges from crawling: move in whole texels
      const q = at.clone().applyMatrix4(c.matrixWorldInverse.copy(c.matrixWorld).invert()), t = 2 * R / S; q.x = Math.round(q.x / t) * t; q.y = Math.round(q.y / t) * t; q.applyMatrix4(c.matrixWorld); c.position.copy(q).addScaledVector(L, F); c.left = c.bottom = -R; c.right = c.top = R; c.near = 10; c.far = F * 2; c.updateProjectionMatrix(); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); this.shared.uSM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      gl.setRenderTarget(this.still); gl.clear(); c.layers.set(STILL); scene.overrideMaterial = this.depth; gl.render(scene, c); scene.overrideMaterial = null;
      const keep = leafy.map((o) => o.material); leafy.forEach((o) => { o.material = o.depthMat; }); c.layers.set(2); gl.render(scene, c); leafy.forEach((o, i) => { o.material = keep[i]; });
    }
    this.#copy(this.still, this.sm, S); c.layers.set(1); scene.overrideMaterial = this.depth; gl.render(scene, c); scene.overrideMaterial = null; gl.autoClear = was; scene.matrixWorldAutoUpdate = turn;
  }
  #copy(from, to, S) {
    const gl = this.gl, x = gl.getContext(), fb = (t) => gl.properties.get(t).__webglFramebuffer; if (!fb(to)) gl.setRenderTarget(to), gl.clear(); gl.setRenderTarget(null);
    gl.state.bindFramebuffer(x.READ_FRAMEBUFFER, fb(from)); gl.state.bindFramebuffer(x.DRAW_FRAMEBUFFER, fb(to)); x.disable(x.SCISSOR_TEST); x.blitFramebuffer(0, 0, S, S, 0, 0, S, S, x.DEPTH_BUFFER_BIT, x.NEAREST); gl.state.bindFramebuffer(x.READ_FRAMEBUFFER, null); gl.state.bindFramebuffer(x.DRAW_FRAMEBUFFER, null); gl.setRenderTarget(to);
  }

  // sun: where the sun is on screen (0 to 1) and how strongly its rays show
  finish(sun) {
    const B = this.bright.uniforms, U = this.blur.uniforms, blur = (a, b, k) => { for (let i = 0; i < k; i++) { U.t.value = a.texture; U.d.value.set((1 + i) / a.width, 0); this.#pass(this.blur, b); U.t.value = b.texture; U.d.value.set(0, (1 + i) / a.height); this.#pass(this.blur, a); } };
    B.t.value = this.main.texture; B.px.value.set(1 / this.w, 1 / this.h); B.sun.value.copy(sun); B.asp.value = this.w / this.h; this.#pass(this.bright, this.half);
    const on = this.level.rays && sun.z > 0.01; if (on) { this.rays.uniforms.t.value = this.half.texture; this.rays.uniforms.sun.value.copy(sun); this.#pass(this.rays, this.ray); U.t.value = this.ray.texture; }
    blur(this.half, this.half2, 1); U.t.value = this.half.texture; U.d.value.set(1.5 / this.half.width, 0); this.#pass(this.blur, this.low); blur(this.low, this.low2, 2);
    const X = this.mix.uniforms; X.t.value = this.main.texture; X.a.value = this.half.texture; X.b.value = this.low.texture; X.r.value = this.ray.texture; X.on.value = on ? 1 : 0; X.time.value = this.shared.uTime.value % 10; const soft = this.level.ms < 4; this.#pass(this.mix, soft ? this.out : null); if (!soft) return;
    this.fxaa.uniforms.t.value = this.out.texture; this.fxaa.uniforms.px.value.set(1 / this.w, 1 / this.h); this.#pass(this.fxaa, null);
  }
}
