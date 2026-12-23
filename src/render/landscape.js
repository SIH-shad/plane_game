// Sky, land, sea, trees and clouds.
import * as THREE from 'three';
import { COMMON, LAND } from './glsl.js';
import { CELL, N, SIZE, TREE } from '../sim/world.js';
import { RN } from '../sim/places.js';

export function heightTexture(world) {
  const half = THREE.DataUtils.toHalfFloat, d = new Uint16Array(N * N * 4);
  const one = half(1);
  for (let k = 0; k < N * N; k++) {
    d[k * 4] = half(world.h[k]); d[k * 4 + 1] = half(world.forest[k]); d[k * 4 + 2] = half(world.lit[k]); d[k * 4 + 3] = one;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const SNAP = CELL * 8;

// One grid that follows the camera: fine squares nearby, larger ones far away.
function landGrid() {
  const pos = [], stitch = [], index = [];
  const HALF = 64;
  for (let lod = 0; lod < 4; lod++) {
    const s = CELL << lod, base = pos.length / 3, W = HALF * 2 + 1;
    for (let j = -HALF; j <= HALF; j++) for (let i = -HALF; i <= HALF; i++) {
      pos.push(i * s, 0, j * s);
      // Points on the outer edge sit exactly on the coarser ring's edge, so no cracks show.
      const ex = Math.abs(i) === HALF && (j & 1), ez = Math.abs(j) === HALF && (i & 1);
      stitch.push(ez ? s : 0, ex ? s : 0);
    }
    for (let j = -HALF; j < HALF; j++) for (let i = -HALF; i < HALF; i++) {
      if (lod && i >= -HALF / 2 && i < HALF / 2 && j >= -HALF / 2 && j < HALF / 2) continue;
      const a = base + (j + HALF) * W + i + HALF;
      index.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('stitch', new THREE.Float32BufferAttribute(stitch, 2));
  g.setIndex(index);
  return g;
}

export class Landscape {
  constructor(scene, world, shared) {
    const uHM = { value: heightTexture(world) };
    const P = world.places, road = new THREE.DataTexture(P.pic, RN, RN, THREE.RedFormat, THREE.UnsignedByteType);
    road.wrapS = road.wrapT = THREE.RepeatWrapping; road.magFilter = THREE.LinearFilter; road.minFilter = THREE.LinearMipmapLinearFilter; road.generateMipmaps = true; road.needsUpdate = true;
    const uniforms = { ...shared, uHM, uSnap: { value: new THREE.Vector2() }, uRoad: { value: road }, uBase: { value: P.bases.map((b) => new THREE.Vector4(b.x, b.z, Math.sin(b.heading), Math.cos(b.heading))) } }, defines = { NB: P.bases.length };
    this.uSnap = uniforms.uSnap;

    // ---------- sky ----------
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 24, 16), new THREE.ShaderMaterial({
      uniforms: shared, side: THREE.BackSide, depthWrite: false, depthTest: false,
      vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: COMMON + /* glsl */`
      varying vec3 vD;
      float peaks(vec2 d, float k, float seed){ vec2 p=d*k+seed; float n=vnoise(p)*.6+vnoise(p*2.3)*.28+vnoise(p*5.1)*.12+vnoise(p*13.)*.05; return n; }
      void main(){
        vec3 d=normalize(vD); vec3 c=skyBase(d);
        float s=max(dot(normalize(d.xz),normalize(SUN.xz)),0.);
        // sun: a big soft disc with rings of light
        float g=dot(d,SUN), ang=acos(clamp(g,-1.,1.));
        c=mix(c,c+vec3(.13,.09,.03),step(ang,.21+.012*vnoise(d.xy*30.))); c=mix(c,c+vec3(.12,.10,.05),step(ang,.135));
        if(d.y>-.02){
          // long wind-combed streaks
          vec2 q=d.xz/(d.y+.11);
          vec2 w=vec2(dot(q,vec2(.80,.60)),dot(q,vec2(-.60,.80)));
          float bend=vnoise(w*.35)*1.6;
          float st=fbm(vec2(w.x*.13+uTime*.004,(w.y+bend)*2.3));
          float fine=vnoise(vec2(w.x*.55,(w.y+bend)*9.));
          float m=st+fine*.17-.09;
          float up=smoothstep(.03,.13,d.y)*(1.-smoothstep(.80,1.,d.y)*.6);
          vec3 lit=mix(vec3(.80,.62,.80),vec3(1.,.82,.66),clamp(s*.75+.12,0.,1.));
          vec3 edge=mix(vec3(.62,.49,.72),vec3(.93,.64,.60),s);
          if(m>.60) c=mix(c,edge,up*.75);
          if(m>.655) c=mix(c,lit,up*.9);
          if(m>.735) c=mix(c,mix(lit,vec3(1.,.95,.86),.7),up);
          // heavy violet cloud banks higher up, lit from underneath
          vec2 b=vec2(w.x*.42,w.y*.95)+vec2(uTime*.006,3.);
          float bk=fbm(b)+.06*vnoise(b*9.), bk2=fbm(b+vec2(.05,.13));
          float bm=smoothstep(.10,.20,d.y)*(1.-smoothstep(.5,.75,d.y)*.5);
          if(bk>.60){ float t=clamp((bk-bk2)*5.+.45+(.72-bk)*1.4,0.,1.); t=floor(t*4.)/3.;
            vec3 cl=mix(vec3(.37,.30,.55),mix(vec3(.66,.51,.72),vec3(.98,.70,.62),s),t); c=mix(c,cl,bm*.92); }
        }
        // the sun disc sits in front of the thin cloud
        if(ang<.083){ c=mix(vec3(1.,.93,.70),vec3(1.,1.,.95),smoothstep(.083,.045,ang)); }
        // two ranges of far mountains
        vec2 az=normalize(d.xz);
        float p1=.012+.105*pow(peaks(az,7.,40.),1.8), p2=.004+.072*pow(peaks(az,11.,90.),1.7);
        vec3 hz=haze(d);
        if(d.y<p1){ float sh=vnoise(vec2(atan(az.x,az.y)*70.,d.y*260.)); c=mix(mix(vec3(.58,.48,.74),hz,.35),mix(vec3(.72,.58,.78),hz,.4),step(.55,sh)); }
        if(d.y<p2){ float sh=vnoise(vec2(atan(az.x,az.y)*90.+9.,d.y*300.)); c=mix(mix(vec3(.47,.38,.63),hz,.25),mix(vec3(.64,.48,.66),hz,.3),step(.58,sh)); }
        if(d.y<.006) c=mix(c,hz,.8);
        gl_FragColor=vec4(finish(c),1.);
      }`,
    }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; scene.add(this.sky);

    // ---------- land and sea ----------
    const land = new THREE.Mesh(landGrid(), new THREE.ShaderMaterial({
      uniforms, defines,
      vertexShader: COMMON + LAND + /* glsl */`
      attribute vec2 stitch; uniform vec2 uSnap; varying vec3 vW;
      void main(){ vec2 p=position.xz+uSnap;
        float h=(max(land(p+stitch).r,0.)+max(land(p-stitch).r,0.))*.5;
        vW=vec3(p.x,h,p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      fragmentShader: COMMON + LAND + /* glsl */`
      varying vec3 vW;
      // Tree tops painted straight on the ground. Same grid as the real trees, so they line up.
      void canopy(vec2 xz, float cell, out vec2 off, out float id, out vec2 at){
        vec2 g=xz/cell; ivec2 c=ivec2(floor(g)); float best=99.;
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ ivec2 k=c+ivec2(i,j);
          vec2 o=vec2(k)+.5+(hash2(k)-.5)*.7; float r=.55+.35*hash(k+77); vec2 d=(g-o)/r; float q=dot(d,d);
          if(q<best){ best=q; off=d; id=hash(k+13); at=o*cell; } } }
      void main(){
        vec2 xz=vW.xz; vec3 V=vW-cameraPosition; float dist=length(V); V/=dist;
        float px=dist*uPx;                                   // metres per pixel here
        vec4 t=land(xz); vec3 c;
        float n1=vnoise(xz/26.), n2=px<7.?vnoise(xz/6.5):.5;
        float f1=px<.5?vnoise(xz/1.35):.5, f2=px<.11?vnoise(xz/.34):.5;   // extra detail once you are on foot
        float h=t.r+((n1-.5)*2.4+(n2-.5)*1.1)*(1.-smoothstep(4.,14.,abs(t.r)));
        if(h<0.){
          // ---- sea ----
          float dp=-h, big=fbm(xz/170.+uTime*.012), chop=vnoise(xz/vec2(30.,17.)+uTime*vec2(.25,.4));
          float q=dp+(big-.5)*13.+(chop-.5)*3.5*smoothstep(1.,6.,dp);
          c=vec3(.10,.17,.40);
          if(q<37.) c=vec3(.10,.21,.46); if(q<27.) c=vec3(.10,.27,.53); if(q<18.) c=vec3(.11,.36,.60);
          if(q<10.) c=vec3(.16,.50,.68); if(q<5.6) c=vec3(.30,.66,.73); if(q<2.7) c=vec3(.50,.80,.77);
          // brush marks and little wave dashes
          float dash=vnoise(xz/vec2(13.,5.)+vec2(uTime*.5,uTime*.22));
          float near=1.-smoothstep(2.,9.,px);
          if(dash>.80) c+=vec3(.06,.10,.12)*near; if(dash<.17) c-=vec3(.02,.04,.05)*near;
          if(px<.30){ float rp=vnoise(xz/vec2(2.4,.8)+vec2(uTime*.7,uTime*.9)); if(rp>.76) c+=vec3(.08,.12,.13); if(rp<.2) c-=vec3(.02,.05,.06); }
          // foam lines rolling in to the beach
          float wave=fract(dp*.21+n1*1.1+uTime*.13);
          if(dp<6.5&&wave<.10+.06*n2) c=mix(c,vec3(.93,.96,.92),.85*(1.-dp/7.5));
          if(dp<.75) c=vec3(.95,.95,.90);
          // whitecaps
          vec2 wq=xz/vec2(34.,15.); ivec2 wc=ivec2(floor(wq)); float wt=uTime*.45+hash(wc)*9., wl=fract(wt); vec2 wf=fract(wq)-.5;
          if(hash(wc+ivec2(int(wt))*7)>.975&&px<5.){ float cr=abs(wf.y+wf.x*wf.x*1.6-.1+(n2-.5)*.2); if(cr<.09*sin(wl*3.14)&&abs(wf.x)<.42*sin(wl*3.14)) c=vec3(.86,.93,.95); }
          // sky mirrored at low angles
          float fr=pow(1.-clamp(-V.y,0.,1.),5.); vec3 R=vec3(V.x,.12,V.z);
          c=mix(c,skyBase(normalize(R))*vec3(.74,.70,.92),fr*.40);
          // the glitter road under the sun
          float al=max(dot(normalize(V.xz),normalize(SUN.xz)),0.);
          float road=pow(al,46.)*smoothstep(.75,.10,-V.y)*(.35+.65*smoothstep(120.,900.,dist));
          float broad=pow(al,9.)*.10*smoothstep(.6,.1,-V.y);
          ivec2 sp=ivec2(gl_FragCoord.xy)/ivec2(2,1);
          float tw=hash(sp+ivec2(int(uTime*7.+hash(sp)*5.))*31);
          float patchy=.45+1.1*vnoise(xz/vec2(150.,60.)+uTime*.1);
          if(tw<(road*.80+broad)*patchy) c=mix(vec3(1.,.93,.80),vec3(1.),step(.4,hash(sp+5)));
          else c+=vec3(.30,.20,.10)*road*.55;
        } else {
          // ---- land ----
          float e=max(px*.8,10.);
          vec3 n=normalize(vec3(land(xz-vec2(e,0)).r-land(xz+vec2(e,0)).r,2.*e,land(xz-vec2(0,e)).r-land(xz+vec2(0,e)).r));
          float slope=1.-n.y, sun=t.b;
          float l=clamp(dot(n,LIGHT),0.,1.)*mix(.35,1.,sun);
          float lb=floor((l+(n2-.5)*.16+(n1-.5)*.12)*5.)/4.;      // painted bands of light
          float z=zone(xz);
          vec3 grass=mix(vec3(.45,.51,.26),vec3(.78,.62,.30),smoothstep(.6,2.2,z+n1)); 
          if(n2>.68) grass*=1.12; if(n1<.3) grass*=.86;
          vec3 rock=mix(vec3(.50,.42,.58),vec3(.72,.60,.66),step(.5,vnoise(vec2(h*.11+n1*2.,(xz.x+xz.y)*.012))));
          float rk=smoothstep(.17,.25,slope+(n1-.5)*.14+smoothstep(150.,300.,h)*.16);
          grass*=.94+.12*step(.56,f1)+.10*step(.70,f2)-.10*step(f2,.22); rock*=.92+.14*step(.5,f1)+.08*step(.68,f2);
          c=mix(grass,rock,step(.5,rk));
          if(h<3.6+n1*2.2) c=n2>.62?vec3(.98,.86,.62):vec3(.93,.78,.56);   // beach
          if(h<3.6+n1*2.2) c*=.97+.06*step(.6,f1)+.05*step(.72,f2);
          if(h<1.1) c=vec3(.72,.56,.50);                                  // wet sand
          // ---- roads ----
          float rd=roadGap(xz), soft=px*.45;
          if(rd<7.+soft+(f1-.5)*1.4){ c=mix(vec3(.70,.58,.50),vec3(.60,.50,.47),step(.5,n2)); c*=.95+.1*step(.6,f2);
            if(rd<5.35+soft){ c=vec3(.40,.37,.47)*(.96+.06*step(.62,f1)+.07*step(.72,f2)-.06*step(f2,.2)); if(rd<.17+px*.22) c=vec3(.95,.73,.28); if(abs(rd-4.75)<.12+px*.16) c=vec3(.86,.83,.84); } }
          // ---- airports ----
          vec2 q=field(xz); if(abs(q.x)<620.&&abs(q.y)<240.){
            float w=max(.45,px*.5), a=abs(q.x), rv=abs(q.y-RV); vec3 tar=vec3(.36,.33,.43)*(.96+.05*step(.55,n2)+.06*step(.70,f2)), pale=vec3(.93,.90,.92);
            if(abs(q.x)<560.&&abs(q.y-10.)<185.&&rd>7.) c=mix(c,vec3(.62,.63,.31)*(.95+.09*step(.5,fract(q.x/24.))),.65);  // mown grass
            if(a<232.&&q.y>-45.&&q.y<100.){ c=vec3(.69,.65,.72)*(.97+.05*step(.5,n2)+.04*step(.7,f2)); vec2 g=abs(fract(q/vec2(14.,14.))-.5); if(max(g.x,g.y)>.5-.012-px*.012) c*=.86; if(abs(q.y-14.)<w*.6) c=vec3(.95,.73,.28); }
            if((abs(a-210.)<9.||abs(a-(RL-14.))<9.&&false)&&q.y>RV&&q.y<-40.){ c=tar; if(abs(a-210.)<w*.5) c=vec3(.95,.73,.28); }
            if(rd<5.35&&q.y>90.) c=vec3(.40,.37,.47);
            if(a<RL&&rv<RW){ c=tar; if(rv>RW-1.6&&rv<RW-1.6+w*1.6) c=pale; if(rv<w*.9&&fract(q.x/48.)<.6&&a<RL-70.) c=pale;
              if(a>RL-44.&&a<RL-12.&&rv>2.&&rv<15.&&fract((rv-2.)/3.3)<.6) c=pale; if(a>RL-165.&&a<RL-115.&&abs(rv-7.)<2.4) c=pale; if(a<RL-60.&&a>RL-240.&&rv<8.&&n2>.55) c*=.86; }
          }
          c*=mix(vec3(.45,.36,.62),vec3(1.10,1.02,.92),clamp(lb,0.,1.));
          float f=t.g+(n1-.5)*.35;
          if(f>.45){
            vec2 off,at; float id; canopy(xz,TREE,off,id,at);
            float r2=dot(off,off), fam=family(at,id);
            float dome=dot(normalize(vec3(off.x,1.05,off.y)),LIGHT);
            float tone=dome*3.0+(n2-.5)*1.5+(l-.5)*2.2-.15; if(r2>1.15) tone=-1.;
            float far=smoothstep(4.,13.,px);                       // far away, single trees melt into clumps
            if(far>0.){ vec2 o2,a2; float i2; canopy(xz,TREE*4.,o2,i2,a2);
              float t2=dot(normalize(vec3(o2.x,1.1,o2.y)),LIGHT)*2.6+(l-.5)*3.+(vnoise(xz/60.)-.5)*1.6+.1;
              tone=mix(tone,t2,far); if(far>.5) fam=family(a2,i2); }
            float under=1.-smoothstep(.22,.8,px);                  // walking height: fallen leaves instead of tree tops
            if(under>bayer()){ float ls=px<.022?.13:px<.06?.27:.5; vec2 lq=xz/ls; lq.x+=vnoise(xz*1.7)*2.; float lh=hash(ivec2(floor(lq))); c=mix(vec3(.40,.24,.27),vec3(.55,.33,.25),step(.5,f1))*(1.+.12*step(.65,f2)); if(lh>.60) c=leaf(fam,1.+lh*2.2)*.92; c*=mix(vec3(.62,.52,.78),vec3(1.05,1.,.92),step(.42,vnoise(xz/3.1)*.6+sun*.32)); }
            else c=leaf(fam,clamp(tone,0.,3.99))*mix(vec3(.60,.50,.78),vec3(1.),smoothstep(.1,.6,sun));
          }
        }
        gl_FragColor=vec4(finish(fog(c,V,dist)),1.);
      }`,
    }));
    land.frustumCulled = false; scene.add(land); this.land = land;

    // ---------- trees ----------
    const R = 82, quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const cells = [];
    for (let j = -R; j < R; j++) for (let i = -R; i < R; i++) if (Math.hypot(i, j) < R) cells.push([i, j]);
    cells.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); // near ones first: hidden pixels are skipped
    quad.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(cells.flat()), 2));
    this.trees = new THREE.Mesh(quad, new THREE.ShaderMaterial({
      uniforms, defines, vertexShader: COMMON + LAND + /* glsl */`
      attribute vec2 cell; varying vec2 vP; varying float vId,vFam,vSun,vDist; varying vec3 vV;
      varying vec3 vR,vU,vB; varying float vSize;
      void main(){
        ivec2 k=ivec2(floor(cameraPosition.xz/TREE))+ivec2(cell);
        vec2 at=(vec2(k)+.5+(hash2(k)-.5)*.7)*TREE; vec4 t=land(at);
        float id=hash(k+13), size=(.55+.35*hash(k+77))*TREE*.80;
        float n1=vnoise(at/26.); float d=distance(at,cameraPosition.xz);
        float grow=1.-smoothstep(${((R - 16) * TREE).toFixed(1)},${((R - 2) * TREE).toFixed(1)},d);
        if(t.g+(n1-.5)*.35<.45||grow<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        size*=.4+.6*grow;
        vSize=size; float near=1.-smoothstep(500.,1100.,d); vec3 c=vec3(at.x,t.r+(5.+4.*hash(k+31))*near+size*mix(.5,.74,near)*grow,at.y);
        vB=normalize(cameraPosition-c); vR=normalize(cross(vec3(0,1,0),vB)); vU=cross(vB,vR);
        // round from above, a little taller from the side
        float tall=mix(1.22,1.,abs(vB.y));
        vec3 w=c+(vR*position.x+vU*position.y*tall)*size*1.12;
        vP=position.xy*1.12; vId=id; vFam=family(at,id); vSun=t.b; vV=w-cameraPosition; vDist=length(vV);
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
      fragmentShader: COMMON + LAND + /* glsl */`
      varying vec2 vP; varying float vId,vFam,vSun,vDist; varying vec3 vV; varying vec3 vR,vU,vB; varying float vSize;
      void main(){
        if(smoothstep(vSize*.75,vSize*1.45,vDist)<bayer()) discard;    // step aside when the camera is right here
        float s=vId*91.; float lump=vnoise(vP*3.1+s), fine=vnoise(vP*8.+s*2.);
        float leafy=1.-smoothstep(60.,170.,vDist), bit=leafy>0.?vnoise(vP*vSize*2.4+s)*.65+vnoise(vP*vSize*5.5)*.35-.5:0.;   // single leaves up close
        float r=length(vP)+(lump-.5)*.42+(fine-.5)*.16+bit*leafy*.22; if(r>.96) discard;
        // Each crown is a few round clumps of leaves
        vec2 bump=vec2(vnoise(vP*2.6+s+vec2(.25,0.))-vnoise(vP*2.6+s-vec2(.25,0.)),vnoise(vP*2.6+s+vec2(0.,.25))-vnoise(vP*2.6+s-vec2(0.,.25)));
        vec2 q=vP*.85-bump*.75; float z=sqrt(max(0.05,1.-dot(q,q)));
        vec3 n=normalize(vR*q.x+vU*q.y+vB*z);
        float tone=dot(n,LIGHT)*2.4+1.25+(fine-.5)*1.5+(vP.y)*.35+bit*leafy*2.6; tone=mix(tone*.62,tone,smoothstep(.1,.6,vSun));
        if(r>.86&&dot(n,LIGHT)<.35) tone-=1.;
        vec3 c=leaf(vFam,clamp(tone,0.,3.99))*mix(vec3(.60,.50,.78),vec3(1.),smoothstep(.1,.6,vSun));
        float back=pow(max(dot(normalize(vV),SUN),0.),6.); c+=vec3(.35,.17,.03)*back*smoothstep(.55,.95,r);
        gl_FragColor=vec4(finish(fog(c,normalize(vV),vDist)),1.);
      }`,
    }));
    this.trees.frustumCulled = false; scene.add(this.trees);

    // ---------- trunks ----------
    const card = (cellsList) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', quad.getAttribute('position')); g.setIndex(quad.getIndex()); g.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(cellsList.flat()), 2)); return g; };
    this.trunks = new THREE.Mesh(card(cells.filter((c) => Math.hypot(...c) < 42)), new THREE.ShaderMaterial({ uniforms, defines, vertexShader: COMMON + LAND + /* glsl */`
      attribute vec2 cell; varying vec2 vP; varying float vSun,vId; varying vec3 vV,vR,vB;
      void main(){ ivec2 k=ivec2(floor(cameraPosition.xz/TREE))+ivec2(cell); vec2 at=(vec2(k)+.5+(hash2(k)-.5)*.7)*TREE; vec4 t=land(at);
        if(t.g+(vnoise(at/26.)-.5)*.35<.45){ gl_Position=vec4(2.,2.,2.,1.); return; }
        float w=(.55+.5*hash(k+77)), top=5.+4.*hash(k+31)+5.; vB=normalize(vec3(cameraPosition.x-at.x,0.,cameraPosition.z-at.y)); vR=vec3(vB.z,0.,-vB.x); vP=vec2(position.x,(position.y*.5+.5)*top); vId=hash(k+13); vSun=t.b;
        vec3 p=vec3(at.x,t.r-1.,at.y)+vR*position.x*w*(1.35-.35*smoothstep(0.,2.5,vP.y))+vec3(0.,vP.y+1.*step(.5,position.y),0.); vV=p-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: COMMON + `varying vec2 vP; varying float vSun,vId; varying vec3 vV,vR,vB;
      void main(){ float d=length(vV); if(smoothstep(1.2,2.6,d)<bayer()) discard; vec3 n=normalize(vR*vP.x+vB*sqrt(max(.05,1.-vP.x*vP.x))); float bark=vnoise(vec2(vP.x*3.+vId*50.,vP.y*.9)); float t=dot(n,LIGHT)*.5+.42+(bark-.5)*.5-.22*smoothstep(4.,9.,vP.y); t=floor(clamp(t,0.,.99)*4.)/3.;
        vec3 c=mix(vec3(.23,.13,.24),vec3(.66,.44,.36),t)*mix(vec3(.75,.68,.9),vec3(1.),vSun); if(abs(vP.x)>.86) c*=.7; gl_FragColor=vec4(finish(fog(c,normalize(vV),d)),1.); }` }));
    this.trunks.frustumCulled = false; scene.add(this.trunks);

    // ---------- grass, ferns and flowers near your feet ----------
    const tufts = []; for (let j = -34; j < 34; j++) for (let i = -34; i < 34; i++) if (Math.hypot(i, j) < 34) tufts.push([i, j]);
    this.grass = new THREE.Mesh(card(tufts), new THREE.ShaderMaterial({ uniforms, defines, vertexShader: COMMON + LAND + /* glsl */`
      attribute vec2 cell; const float G=1.7; varying vec2 vP; varying float vId,vWood,vSun; varying vec3 vC,vV;
      void main(){ ivec2 k=ivec2(floor(cameraPosition.xz/G))+ivec2(cell); vec2 at=(vec2(k)+hash2(k+5))*G; vec4 t=land(at); float id=hash(k+3), d=distance(at,cameraPosition.xz); vec2 q=field(at); float n1=vnoise(at/26.);
        float keep=step(id,.72)*step(4.6+n1*2.,t.r)*step(7.8,roadGap(at)); if(abs(q.x)<570.&&abs(q.y-10.)<190.) keep=0.; vec3 s=vec3(land(at+vec2(4.,0.)).r-land(at-vec2(4.,0.)).r,0.,land(at+vec2(0.,4.)).r-land(at-vec2(0.,4.)).r); if(dot(s,s)>40.) keep=0.;
        float grow=1.-smoothstep(38.,56.,d); if(keep*grow<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        vWood=step(.45,t.g+(n1-.5)*.35); vId=id; vSun=t.b; float z=zone(at); vC=vWood>.5?leaf(family(at,hash(k+9)),2.):mix(vec3(.52,.58,.28),vec3(.86,.69,.33),smoothstep(.6,2.2,z+n1));
        float hgt=(.22+.42*hash(k+8))*mix(1.,1.3,vWood)*grow; vec3 B=normalize(vec3(cameraPosition.x-at.x,0.,cameraPosition.z-at.y)), R=vec3(B.z,0.,-B.x); float sway=sin(uTime*1.7+at.x*.35+at.y*.2)*.12*(position.y*.5+.5);
        // Same two flat triangles as the ground mesh, so tufts never hover
        vec3 p=vec3(at.x,t.r-.06,at.y)+R*(position.x*.42+sway*hgt)+vec3(0.,(position.y*.5+.5)*hgt*1.5,0.); vP=position.xy; vV=p-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: COMMON + `varying vec2 vP; varying float vId,vWood,vSun; varying vec3 vC,vV;
      void main(){ float col=floor((vP.x*.5+.5)*7.), h=hash(ivec2(int(col),int(vId*900.))), y=vP.y*.5+.5, lean=(h-.5)*.9*y; float x=fract((vP.x*.5+.5)*7.+lean); if(y>.35+h*.6||abs(x-.5)>.42*(1.05-y)) discard;
        vec3 c=vC*(.66+.5*floor(y*3.+h*.8)/3.)*mix(vec3(.62,.54,.80),vec3(1.05,1.,.93),vSun); if(vId<.07&&y>.62) c=vId<.035?vec3(1.,.93,.80):vec3(.93,.42,.52); gl_FragColor=vec4(finish(c),1.); }` }));
    this.grass.frustumCulled = false; scene.add(this.grass);

    // ---------- clouds ----------
    const puffs = new THREE.InstancedBufferGeometry(); puffs.setAttribute('position', quad.getAttribute('position')); puffs.setIndex(quad.getIndex());
    const list = []; const C = 5, PUFFS = 15;
    for (let j = -C; j <= C; j++) for (let i = -C; i <= C; i++) for (let k = 0; k < PUFFS; k++) list.push(i, j, k);
    puffs.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(list), 3));
    this.clouds = new THREE.Mesh(puffs, new THREE.ShaderMaterial({
      uniforms: shared, vertexShader: COMMON + /* glsl */`
      attribute vec3 cell; const float S=1500.; varying vec2 vP; varying float vSeed,vH,vDist,vFade; varying vec3 vV,vR,vU,vB;
      void main(){
        vec2 drift=vec2(uTime*5.,uTime*2.);
        ivec2 k=ivec2(floor((cameraPosition.xz-drift)/S))+ivec2(cell.xy);
        float a=hash(k+101); int n=int(cell.z); ivec2 pk=k*17+ivec2(n*3,n*7);
        if(a>.52){ gl_Position=vec4(2.,2.,2.,1.); return; }
        vec2 at=(vec2(k)+.2+hash2(k)*.6)*S+drift; float big=.65+hash(k+7)*.9, base=430.+hash(k+55)*520.;
        float u=hash(pk)*6.283, rr=sqrt(hash(pk+1)); float up=pow(hash(pk+2),1.5)*(1.15-rr);
        vec3 c=vec3(at.x+cos(u)*rr*330.*big,base+up*330.*big,at.y+sin(u)*rr*210.*big);
        float size=(75.+75.*hash(pk+3))*big*(1.15-.45*rr);
        vB=normalize(cameraPosition-c); vR=normalize(cross(vec3(0,1,0),vB)); vU=cross(vB,vR);
        vec3 w=c+(vR*position.x+vU*position.y)*size*1.2; w.y=max(w.y,base-size*.35);
        vP=position.xy*1.2; vSeed=hash(pk+9)*50.; vH=clamp((c.y-base)/(260.*big),0.,1.); vV=w-cameraPosition; vDist=length(vV);
        vFade=1.-smoothstep(5400.,7000.,distance(at,cameraPosition.xz));
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
      fragmentShader: COMMON + /* glsl */`
      varying vec2 vP; varying float vSeed,vH,vDist,vFade; varying vec3 vV,vR,vU,vB;
      void main(){
        float lump=vnoise(vP*2.7+vSeed), fine=vnoise(vP*7.+vSeed);
        float r=length(vP)+(lump-.5)*.5+(fine-.5)*.14; if(r>1.) discard;
        // Close clouds turn into a dot screen, so you can see your jet through them.
        float solid=smoothstep(60.,620.,vDist)*vFade*(1.-smoothstep(.72,1.,r)*.55);
        if(solid<bayer()) discard;
        vec2 q=vP*.8-(lump-.5)*.5; vec3 n=normalize(vR*q.x+vU*q.y+vB*sqrt(max(.05,1.-dot(q,q))));
        float t=dot(n,LIGHT)*.42+.42+vH*.24+(fine-.5)*.16; t=floor(clamp(t,0.,.999)*5.)/4.;
        vec3 c=t<.2?vec3(.55,.45,.70):t<.45?vec3(.72,.60,.80):t<.7?vec3(.90,.80,.88):vec3(1.,.96,.92);
        vec3 V=normalize(vV); float b=max(dot(V,SUN),0.); c=mix(c,vec3(1.,.83,.62),pow(b,5.)*.55*smoothstep(.45,.95,r));
        float f=1.-exp(-pow(vDist/7600.,2.)); gl_FragColor=vec4(finish(mix(c,haze(V),f*.85)),1.);
      }`,
    }));
    this.clouds.frustumCulled = false; scene.add(this.clouds);
  }

  update(camera, high) {
    this.grass.visible = high < 45; this.trunks.visible = high < 420;
    this.sky.position.copy(camera.position);
    this.uSnap.value.set(Math.round(camera.position.x / SNAP) * SNAP, Math.round(camera.position.z / SNAP) * SNAP);
  }
}
