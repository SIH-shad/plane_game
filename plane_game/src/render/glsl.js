// Shared shader code: noise, colours and the pixel-art finish.
import { SUN, LIGHT, SIZE, CELL, N, TREE } from '../sim/world.js';
import { RN, RUNWAY } from '../sim/places.js';
const v3 = (a) => `vec3(${a.map((x) => x.toFixed(5)).join(',')})`;

export const COMMON = /* glsl */`
precision highp float; precision highp int;
const vec3 SUN = ${v3(SUN)};
const vec3 LIGHT = ${v3(LIGHT)};
uniform float uTime, uPx;           // uPx: how many metres one pixel covers, per metre of distance

float hash(ivec2 c){ uvec2 q=uvec2(c)*uvec2(1597334677u,3812015801u); uint n=(q.x^q.y)*1597334677u; n^=n>>15; n*=2246822519u; return float(n>>8)/16777216.; }
vec2 hash2(ivec2 c){ return vec2(hash(c), hash(c+ivec2(911,357))); }
float vnoise(vec2 p){ vec2 f=floor(p); ivec2 i=ivec2(f); f=p-f; f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+ivec2(1,0)),f.x),mix(hash(i+ivec2(0,1)),hash(i+ivec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vnoise(p)*.53+vnoise(p*2.03+17.)*.27+vnoise(p*4.1+5.)*.13+vnoise(p*8.3)*.07; }

float bayerAt(vec2 xy){ ivec2 p=ivec2(xy)&3;
  int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[p.y*4+p.x])+.5)/16.; }
// Limit the palette and dither between steps, like old pixel art.
vec3 finishAt(vec3 c, float b){ c=max(c,0.); return floor(c*26.+b)/26.; }
// Macros, because only fragment shaders know which pixel they are on.
#define bayer() bayerAt(gl_FragCoord.xy)
#define finish(c) finishAt(c,bayer())

vec3 skyBase(vec3 d){
  float e=max(d.y,0.), s=max(dot(normalize(d.xz+1e-5),normalize(SUN.xz)),0.);
  vec3 low=mix(vec3(.80,.60,.76),vec3(1.,.80,.52),pow(s,2.5));
  vec3 mid=mix(vec3(.60,.47,.72),vec3(.96,.66,.55),pow(s,3.));
  vec3 top=mix(vec3(.34,.29,.58),vec3(.47,.37,.62),s);
  vec3 c=mix(low,mid,smoothstep(.02,.24,e)); c=mix(c,top,smoothstep(.16,.62,e));
  float g=max(dot(d,SUN),0.);
  return c+vec3(.9,.55,.22)*pow(g,26.)*.42+vec3(1.,.8,.45)*pow(g,220.)*.4;
}
vec3 haze(vec3 d){ return mix(skyBase(vec3(d.x,.05,d.z)),vec3(.60,.50,.74),.42); }
vec3 fog(vec3 c, vec3 d, float dist){ float f=1.-exp(-pow(dist/5600.,1.7)); return mix(c,haze(d),clamp(f,0.,1.)); }
`;

export const LAND = /* glsl */`
uniform sampler2D uHM;   // r height, g forest, b light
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
  if(family<.5){ a=vec3(.20,.22,.30); b=vec3(.33,.40,.25); c=vec3(.52,.57,.26); d=vec3(.78,.74,.33); }
  else if(family<1.5){ a=vec3(.42,.24,.26); b=vec3(.74,.47,.16); c=vec3(.95,.70,.20); d=vec3(1.,.89,.48); }
  else if(family<2.5){ a=vec3(.36,.15,.25); b=vec3(.70,.28,.13); c=vec3(.92,.47,.13); d=vec3(1.,.72,.31); }
  else { a=vec3(.28,.09,.23); b=vec3(.56,.11,.19); c=vec3(.80,.19,.17); d=vec3(.96,.43,.26); }
  return tone<1.?a:tone<2.?b:tone<3.?c:d;
}
float family(vec2 xz, float id){ return clamp(floor(zone(xz)+(id-.5)*1.7+.5),0.,3.); }
`;
export { SIZE, CELL, N };
