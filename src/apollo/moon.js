// The Moon as you see it: its real seas and bright craters, lit by the real Sun. Units: thousands of kilometres.
import * as THREE from 'three';
import { COMMON } from '../render/glsl.js';
// longitude, latitude, half width, half height (degrees), depth of colour
const SEAS = [[-16, 33, 21, 19, 1], [17.5, 28, 11.5, 11, 1], [31, 8.5, 13.5, 10.5, 1], [59, 17, 8, 6.5, 1], [51, -7, 9, 14, .8], [34, -15, 6, 6, .9], [-17, -21, 11, 10, .85], [-39, -24, 7, 7, 1], [-57, 18, 17, 30, .9], [-40, 5, 20, 12, .75], [-23, -9, 9, 7, .7], [1, 56, 36, 5, .75], [3, 13, 7, 5, .7], [-31, 7.5, 9, 7, .7], [-1, 2, 7, 4, .7], [90, -2, 6, 9, .5], [87, 13, 8, 9, .4], [-93, -19, 6, 6, .7], [148, 27, 6, 6, .7], [-10, -5, 8, 8, .4]];
const RAYS = [[-11.4, -43.3, .055, 1.5], [-20, 9.6, .04, .75], [-38, 8.1, .022, .6], [-47.5, 23.7, .02, .8], [16.8, -41, .02, .3], [61, -8.9, .03, .4], [46.8, 16.1, .015, .45], [39, -29.7, .02, .3]];
const P = ([l, b]) => { const a = l * Math.PI / 180, c = b * Math.PI / 180; return [Math.cos(c) * Math.cos(a), Math.cos(c) * Math.sin(a), Math.sin(c)]; }, v = (a) => `vec3(${a.map((x) => x.toFixed(4)).join()})`;
export class Moon extends THREE.Mesh {
  constructor(shared) {
    const u = { ...shared, uAt: { value: new THREE.Vector3(0, 0, -384) }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uTurn: { value: new THREE.Matrix3() }, uRot: { value: new THREE.Matrix3() }, uTan: { value: new THREE.Vector2(1, 1) }, uOff: { value: new THREE.Vector2() }, uBig: { value: 1 } };
    super(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u=position.xy; gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: COMMON + /* glsl */`
      varying vec2 u; uniform vec3 uAt,uSun; uniform mat3 uTurn,uRot; uniform vec2 uTan,uOff; uniform float uBig; const float R=1.7374; float gp;
      vec4 t3(vec3 p, vec3 n, float f){ vec3 w=n*n; float l=max(0.,log2(gp*f*512.)); return textureLod(uNoise,p.yz*f,l)*w.x+textureLod(uNoise,p.zx*f+.37,l)*w.y+textureLod(uNoise,p.xy*f+.71,l)*w.z; }
      float sea(vec3 p, vec3 c, vec2 s, vec3 w){ vec3 e=normalize(vec3(-c.y,c.x,0.)), n=cross(c,e), q=p-c+w; return dot(p,c)<.3?9.:length(vec2(dot(q,e)/s.x,dot(q,n)/s.y)); }
      float pits(vec3 p, float f, inout vec3 g, float k){ vec3 q=p*f, i=floor(q); float a=0.; for(int x=0;x<=1;x++)for(int y=0;y<=1;y++)for(int z=0;z<=1;z++){ vec3 c=i+vec3(x,y,z)-.0; vec3 h=vec3(hash(ivec2(c.xy)+int(c.z)*71),hash(ivec2(c.yz)+int(c.x)*37),hash(ivec2(c.zx)+int(c.y)*53)); vec3 o=normalize(c+h-.5)*f; float r=.16+.30*h.x*h.x; vec3 d=q-o; float l=length(d)/r; if(l<1.5&&h.y>.25){ float rim=exp(-pow((l-.92)*7.,2.)), bowl=smoothstep(1.,.2,l); g+=d/r*(l<.92?1.:-1.1)*smoothstep(1.5,.95,l)*k*(.4+l*.8)/max(l,.25)*.9; a+=rim*.10-bowl*.05; } } return a; }
      void main(){ vec2 q=(u+uOff)*uTan; vec3 d=normalize(uRot*vec3(q,-1.)); float b=dot(d,uAt), D2=dot(uAt,uAt), far=sqrt(D2), px=uPx*far/R; vec3 off=d*b-uAt; float h2=dot(off,off), edge=(R-sqrt(h2))/(far*uPx); if(b<0.||edge<-1.) discard; float t=b-sqrt(max(R*R-h2,0.)); vec3 n=normalize(d*t-uAt), p=normalize(uTurn*n); gp=max(t*uPx/R,1e-6);
        vec4 a0=t3(p,p,1.1), a1=t3(p,p,3.7), a2=t3(p,p,13.), a3=t3(p,p,47.), a4=t3(p,p,190.); vec3 w=(vec3(a0.g,a1.g,a1.r)-.5)*.10+(vec3(a2.g,a2.r,a1.r)-.5)*.035; float m=0.;
        ${SEAS.map((s) => `m=max(m,smoothstep(1.12,.86,sea(p,${v(P(s))},vec2(${(s[2] / 57.3).toFixed(4)},${(s[3] / 57.3).toFixed(4)}),w))*${s[4].toFixed(2)});`).join('\n        ')}
        float al=mix(.60,.30,m)*(.86+.22*a1.r+.16*(a2.g-.5)); vec3 g=vec3(0.); float k1=1.-smoothstep(.02,.10,gp*1.), rough=1.-m*.75;
        ${RAYS.map((r) => `{ vec3 c=${v(P(r))}; float l=acos(clamp(dot(p,c),-1.,1.)), z=atan(dot(cross(c,vec3(0.,0.,1.)),p),dot(cross(cross(c,vec3(0.,0.,1.)),c),p)); float ray=pow(max(tn(vec2(z*.9,.13)).r*.6+tn(vec2(z*3.,.4)).g*.4-.36,0.)*2.4,1.5); al+=${r[3].toFixed(2)}*(.30*exp(-l/${(r[2] * 1.5).toFixed(4)})+.16*ray*exp(-l/${(r[2] * 7).toFixed(4)})); }`).join('\n        ')}
        if(gp<.012) al+=pits(p,9.,g,.55*rough+.1)*rough; if(gp<.006) al+=pits(p+.13,22.,g,.5*rough+.12); if(gp<.0022) al+=pits(p+.31,61.,g,.5*rough+.2); if(gp<.0008) al+=pits(p+.57,170.,g,.5); if(gp<.0003) al+=pits(p+.77,480.,g,.5); al*=.92+.16*a3.g*k1; if(gp<.004) al*=.94+.12*a4.g;
        vec3 N=normalize(p-g*(1.-smoothstep(.0,.02,gp))*.9); vec3 s=normalize(uTurn*uSun); float c=dot(N,s), c0=dot(p,s), l=max(c,0.)*smoothstep(-.03,.03,c0); l=pow(l,.75); vec3 col=vec3(1.62,1.52,1.38)*al*l+vec3(.010,.013,.019)*al+vec3(.125,.165,.24)*al*max(N.x,0.); /* light of the Earth */ gl_FragColor=vec4(col,clamp(edge+1.,0.,1.)); }` }));
    this.frustumCulled = false; this.renderOrder = -4; this.u = u;
  }
  // at: the Moon as seen from the camera. X, Y, Z: its own axes (X to the Earth, Z north), all in the camera's world
  set(camera, at, X, Y, Z, sun) { const u = this.u; u.uAt.value.copy(at); u.uSun.value.copy(sun); u.uTurn.value.set(X.x, X.y, X.z, Y.x, Y.y, Y.z, Z.x, Z.y, Z.z); u.uRot.value.setFromMatrix4(_m.makeRotationFromQuaternion(camera.quaternion)); const t = Math.tan(camera.fov * Math.PI / 360); u.uTan.value.set(t * camera.aspect, t); const o = camera.view; u.uOff.value.set(o?.enabled ? 2 * o.offsetX / o.fullWidth : 0, o?.enabled ? -2 * o.offsetY / o.fullHeight : 0); }
}
const _m = new THREE.Matrix4();
