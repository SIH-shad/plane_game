// Shared shader code: noise, the sky and the light.
import { SUN, LIGHT, SIZE, CELL, N, TREE } from '../sim/world.js';
import { RN, RUNWAY } from '../sim/places.js';
const v3 = (a) => `vec3(${a.map((x) => x.toFixed(5)).join(',')})`;

export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2DShadow;
const vec3 SUN = ${v3(SUN)};       // the sun you see
const vec3 LIGHT = ${v3(LIGHT)};   // where its light comes from: a little higher, so shadows are not endless
const vec3 SUNLIGHT = vec3(1.30,.80,.44);
uniform float uTime, uPx, uCut, uShadowOn, uDeep;   // uPx: metres per pixel, per metre of distance
uniform sampler2D uNoise; uniform sampler2DShadow uShadow; uniform mat4 uSM;

float hash(ivec2 c){ uvec2 q=uvec2(c)*uvec2(1597334677u,3812015801u); uint n=(q.x^q.y)*1597334677u; n^=n>>15; n*=2246822519u; return float(n>>8)/16777216.; }
vec2 hash2(ivec2 c){ return vec2(hash(c), hash(c+ivec2(911,357))); }
float vnoise(vec2 p){ vec2 f=floor(p); ivec2 i=ivec2(f); f=p-f; f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+ivec2(1,0)),f.x),mix(hash(i+ivec2(0,1)),hash(i+ivec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vnoise(p)*.53+vnoise(p*2.03+17.)*.27+vnoise(p*4.1+5.)*.13+vnoise(p*8.3)*.07; }
// Ready-made noise picture. r, g: soft clouds of noise. b: cells. a: fine grain. Cheap, and never flickers far away.
#define tn(p) texture2D(uNoise,p)

// ---- the evening sky ----
vec3 skyBase(vec3 d){
  float e=max(d.y,0.), s=max(dot(normalize(d.xz+1e-5),normalize(SUN.xz)),0.);
  vec3 low=mix(vec3(.80,.58,.70),vec3(1.10,.76,.44),pow(s,2.5));
  vec3 mid=mix(vec3(.56,.46,.70),vec3(.98,.64,.50),pow(s,3.));
  vec3 top=mix(vec3(.24,.26,.52),vec3(.38,.34,.60),s);
  vec3 c=mix(low,mid,smoothstep(.0,.22,e)); c=mix(c,top,smoothstep(.10,.62,e));
  float g=max(dot(d,SUN),0.);
  return c+vec3(.95,.52,.20)*pow(g,14.)*.34+vec3(1.,.74,.40)*pow(g,160.)*.55;
}
vec3 haze(vec3 d){ return mix(skyBase(vec3(d.x,.05,d.z)),vec3(.60,.50,.70),.30); }
// ---- under the sea ---- red light dies first, then green; blue goes deepest
vec3 seaLight(float y){ return vec3(.36,.80,.90)*exp(min(y,0.)*vec3(.062,.0165,.0125))+vec3(.012,.030,.042); }
vec3 waterBack(vec3 d){ vec3 b=vec3(.15,.40,.50); b*=mix(.42,1.55,smoothstep(-.75,.95,d.y)); float s=max(dot(d,normalize(vec3(SUN.x,.95,SUN.z))),0.); return (b+vec3(.55,.50,.34)*pow(s,7.)*.55)*seaLight(cameraPosition.y)*1.15; }
vec3 seaFade(vec3 c, vec3 d, float dist){ vec3 T=exp(-dist*vec3(.020,.0070,.0066)); return c*T+waterBack(d)*(1.-T); }
vec3 seaIn(vec3 c, vec3 d, float dist){ float y=cameraPosition.y+d.y*dist; vec3 lamp=vec3(.50,.60,.58)*exp(-dist*.013)*smoothstep(-6.,60.,-cameraPosition.y); return seaFade(c*(seaLight(y)*1.55+lamp),d,dist); }
float ripple(vec2 p){ float a=tn(p/11.+uTime*.018).b, b=tn(p/8.3-uTime*.023+.4).b; return pow(max(1.-abs(a-b)*3.6,0.),4.); } // light dancing on whatever lies under shallow water
vec3 fog(vec3 c, vec3 d, float dist){ if(uDeep>.5) return seaIn(c,d,dist); float f=1.-exp(-pow(dist/6200.,1.5)); return mix(c,haze(d),clamp(f,0.,1.)); }

// ---- light ----
#ifndef VERTEX
float shadowAt(vec3 w, vec3 n){
  if(uShadowOn<.5) return 1.; float R0=1./length(vec3(uSM[0][0],uSM[1][0],uSM[2][0])); vec4 q=uSM*vec4(w+n*(.05+R0*.0022),1.); vec3 p=q.xyz*.5+.5; vec2 e=abs(p.xy-.5)*2.; float edge=max(e.x,e.y); if(edge>=1.||p.z>=1.) return 1.;
  float s=0.; vec2 t=vec2(1.25/2048.); float r=hash(ivec2(gl_FragCoord.xy))*6.283; mat2 R=mat2(cos(r),sin(r),-sin(r),cos(r));
  s+=texture(uShadow,vec3(p.xy+R*vec2(-.9,-.4)*t,p.z)); s+=texture(uShadow,vec3(p.xy+R*vec2(.4,-.9)*t,p.z)); s+=texture(uShadow,vec3(p.xy+R*vec2(.9,.4)*t,p.z)); s+=texture(uShadow,vec3(p.xy+R*vec2(-.4,.9)*t,p.z));
  return mix(s*.25,1.,smoothstep(.82,1.,edge)); }
#endif
vec3 skylight(vec3 n){ vec3 a=mix(vec3(.38,.29,.31),vec3(.50,.47,.68),n.y*.5+.5); return a+vec3(.20,.11,.03)*max(dot(n,normalize(vec3(SUN.x,0.,SUN.z))),0.); }
vec3 lightOn(vec3 n, float sun){ float d=dot(n,LIGHT); return skylight(n)+SUNLIGHT*(max(d,0.)+.06*max(d+.4,0.))*sun; }
// Reflection of sky and sun in something shiny. V points away from the camera.
vec3 shine(vec3 n, vec3 V, float rough, float f0, float sun){ if(uDeep>.5) return SUNLIGHT*pow(max(dot(reflect(V,n),vec3(0.,1.,0.)),0.),12.)*(1.-rough)*.35;
  vec3 R=reflect(V,n); float fr=f0+(max(1.-rough,f0)-f0)*pow(1.-max(dot(n,-V),0.),5.); vec3 E=skyBase(normalize(vec3(R.x,max(R.y,.03),R.z))); E=mix(vec3(.30,.24,.24),E,smoothstep(-.25,.08,R.y));
  float s=max(dot(R,LIGHT),0.); return E*fr*(1.-rough*.75)+SUNLIGHT*(pow(s,mix(420.,10.,sqrt(rough)))*mix(2.6,.12,sqrt(rough)))*sun*(.3+f0*2.); }
`;

export const LAND = /* glsl */`
uniform sampler2D uHM;   // r height, g forest, b light
// a: town
vec4 land(vec2 xz){ return texture2D(uHM,(xz/${CELL}.+.5)/${N}.); }
const float TREE=${TREE.toFixed(1)}, SIZE=${SIZE}.;
uniform sampler2D uRoad; uniform vec4 uBase[NB];   // airports: x, z, sin and cos of heading
float roadGap(vec2 xz){ return (1.-texture2D(uRoad,xz/SIZE+.5/${RN}.).r)*16.; }
// Position in the nearest airport's own axes: along the runway, across it
vec2 field(vec2 xz){ vec2 o=vec2(9e4); for(int i=0;i<NB;i++){ vec2 d=xz-uBase[i].xy; d-=SIZE*floor(d/SIZE+.5); vec2 q=vec2(d.x*uBase[i].z-d.y*uBase[i].w,d.x*uBase[i].w+d.y*uBase[i].z); if(dot(q,q)<dot(o,o)) o=q; } return o; }
const float RV=${RUNWAY.v.toFixed(1)}, RL=${RUNWAY.half.toFixed(1)}, RW=${RUNWAY.wide.toFixed(1)};
// Autumn: which colour family grows here. 0 green, 1 gold, 2 orange, 3 crimson.
float zone(vec2 xz){ return fbm(xz/640.)*5.4-1.35; }
vec3 leaf(float family, float tone){
  vec3 a,b,c,d;
  if(family<.5){ a=vec3(.15,.19,.14); b=vec3(.27,.34,.17); c=vec3(.42,.48,.21); d=vec3(.64,.64,.30); }
  else if(family<1.5){ a=vec3(.36,.24,.15); b=vec3(.62,.42,.17); c=vec3(.82,.61,.23); d=vec3(.94,.80,.44); }
  else if(family<2.5){ a=vec3(.31,.15,.12); b=vec3(.56,.27,.13); c=vec3(.78,.42,.16); d=vec3(.92,.64,.31); }
  else { a=vec3(.23,.09,.11); b=vec3(.44,.13,.13); c=vec3(.63,.21,.15); d=vec3(.80,.38,.24); }
  return tone<1.?mix(a*.8,a,tone):tone<2.?mix(a,b,tone-1.):tone<3.?mix(b,c,tone-2.):mix(c,d,tone-3.);
}
float family(vec2 xz, float id){ return clamp(floor(zone(xz)+(id-.5)*1.7+.5),0.,3.); }
`;
export const VERT = '#define VERTEX\n' + COMMON; // the same code for vertex shaders
export { SIZE, CELL, N };
