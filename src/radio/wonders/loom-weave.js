import * as T from 'three';
import { clamp, random } from '../../random.js';
import { COLS, EDGE, ROWS } from './loom-cartoon.js';

export const DENSITY = 48, // threads to the unit, both ways
  HALF = COLS / 2 / DENSITY,
  FAR = 5.3, // where the warp leaves its beam
  HEDDLE = 2.35,
  PAST = 512; // rows of music the cloth remembers

// The line of the loom from the side: up and away over the warp, round the
// breast beam at the fell, down the face of the cloth and under the roller.
const from = -7.3,
  steps = 512;
const lean = (s) => {
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  return 0.7 + 0.82 * smooth(-0.05, -1.15, s) + 3.1 * clamp((-5.55 - s) / 1.35);
};
export const curve = (() => {
  const data = new Float32Array(steps * 4),
    ds = (FAR + 0.1 - from) / (steps - 1);
  const zero = Math.round(-from / ds);
  const at = (i) => from + i * ds;
  let y = 1.05,
    z = 0;
  const put = (i) => {
    const a = lean(at(i));
    data.set([y, z, Math.sin(a), -Math.cos(a)], 4 * i);
  };
  put(zero);
  for (let i = zero + 1; i < steps; i++) {
    const a = lean(at(i - 0.5));
    y += ds * Math.sin(a);
    z -= ds * Math.cos(a);
    put(i);
  }
  y = 1.05;
  z = 0;
  for (let i = zero - 1; i >= 0; i--) {
    const a = lean(at(i + 0.5));
    y -= ds * Math.sin(a);
    z += ds * Math.cos(a);
    put(i);
  }
  return { data, ds, from };
})();
// A place on the loom: x across, s along, h above the threads.
export function onLoom(x, s, h = 0) {
  const i = 4 * Math.round(clamp((s - from) / curve.ds, 0, steps - 1)),
    [y, z, sy, sz] = curve.data.subarray(i, i + 4);
  return [x, y - h * sz, z + h * sy];
}
export function curveMap() {
  const map = new T.DataTexture(curve.data, steps, 1, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  return map;
}

// Every row keeps the sound of the moment it was laid: twelve bands from the
// middle outwards in the ground, and once more, in full color, along both edges.
export class Record {
  constructor(seed, colors) {
    this.data = new Uint8Array(4 * COLS * PAST);
    this.colors = colors;
    this.map = new T.DataTexture(this.data, COLS, PAST, T.RGBAFormat);
    Object.assign(this.map, {
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      wrapT: T.RepeatWrapping,
      generateMipmaps: true,
      needsUpdate: true,
    });
    this.rng = random(seed ^ 0x77aa1);
    this.wave = 0;
  }
  // Music from before the visit, so that there is cloth on the roller.
  remember(rows, notes) {
    const v = new Float32Array(12);
    for (let r = rows - PAST + 4; r <= rows; r++) {
      const bar = r / 16;
      for (let i = 0; i < 12; i++) {
        const n = notes[(Math.floor(bar) + 5 * i + 4096) % notes.length];
        v[i] = clamp(
          0.42 +
            0.34 * n * Math.sin(bar * 1.7 + i) +
            0.25 * Math.cos(bar * 0.61 * (1 + 0.1 * i) + n) -
            0.02 * i,
        );
      }
      this.lay(r, v, r % 16 === 0, 0.5 + 0.3 * Math.sin(bar));
    }
  }
  // `motif` is a figure for the whole width, woven after a great moment.
  lay(row, levels, beat, level, motif) {
    const { data, colors } = this,
      at = 4 * COLS * (((row % PAST) + PAST) % PAST);
    const { ground, strip, gold } = colors;
    this.wave += 0.07 + 0.12 * level;
    // Tied and dyed yarn never lines up quite.
    const slip = 5 * (this.rng() - 0.5);
    const half = COLS / 2;
    for (let i = 0; i < half; i++) {
      // 0 in the middle, 1 at the selvedge.
      const u = (i + 0.5) / half,
        edge = half - i;
      const border = edge <= EDGE;
      const q = border ? clamp((edge - 10) / (EDGE - 20)) * 11 : clamp((i + slip) / (half - EDGE)) * 11;
      const k = Math.min(10, Math.floor(q)),
        f = q - k;
      const heard = levels[k] + (levels[k + 1] - levels[k]) * f * f * (3 - 2 * f);
      let c,
        metal = 0;
      if (border) {
        const step = Math.min(strip.length - 1, Math.floor(heard * strip.length * 1.05));
        c = strip[step];
        if (beat) [c, metal] = [gold, 255];
      } else {
        const flame =
          0.13 * (2 * Math.abs(((i / 23 + 1000) % 1) - 0.5) - 0.5) + 0.05 * Math.sin(this.wave + 7 * u);
        const v = heard * (0.72 + 0.4 * level) + flame + (beat ? 0.12 : 0);
        c = ground[v > 0.76 ? 3 : v > 0.52 ? 2 : v > 0.27 ? 1 : 0];
      }
      if (motif) {
        // Gold on the deep ground; the greatest moment lays it twice as thick.
        const k = motif.shape(i, row) % 4,
          gild = k === 0 || (motif.gilt && k === 2);
        [c, metal] = [gild ? gold : strip[[4, 3, motif.gilt ? 0 : 5, 0][k]], gild ? 255 : 0];
      }
      for (const x of [half + i, half - 1 - i]) {
        data[at + 4 * x] = c[0];
        data[at + 4 * x + 1] = c[1];
        data[at + 4 * x + 2] = c[2];
        data[at + 4 * x + 3] = metal;
      }
    }
    this.map.needsUpdate = true;
  }
}

// Chevrons, diamonds and waves: each passage keeps its own.
export const motifs = [
  (i, row) => Math.floor((row + Math.abs((i % 80) - 40)) / 14),
  (i, row) => Math.floor((Math.abs((i % 64) - 32) + Math.abs((((row % 64) + 64) % 64) - 32)) / 11),
  (i, row) => Math.floor((row + 14 * Math.sin(i / 17) + 4096) / 13),
];

export const weaveGLSL = /* glsl */ `
uniform highp sampler2D cartoon,dyes,side;
uniform vec4 loomAt;      // head, last row laid, first row of the cartoon, sheet
uniform vec4 pass;        // shuttle x, its direction, opening of the shed, reed
uniform vec2 band;        // the rows of the last figure
uniform vec3 silk,goldInk,dawn;
uniform vec3 lamp,window_;
uniform float sky_;       // 1 while the cloth flies
const float density=${DENSITY}.,half_=${HALF.toFixed(5)},far_=${FAR.toFixed(2)},heddle=${HEDDLE.toFixed(2)};
const ivec2 sheet=ivec2(${COLS},${ROWS});
// y, z and the slope of the loom at a distance s from the fell.
vec4 profile(float s){
  float q=clamp((s+${(-curve.from).toFixed(4)})/${curve.ds.toFixed(8)},0.,${steps - 1}.001);
  int i=int(q);
  return mix(texelFetch(side,ivec2(i,0),0),texelFetch(side,ivec2(min(i+1,${steps - 1}),0),0),fract(q));
}
vec3 onLoom(float x,float s,float h){vec4 p=profile(s);return vec3(x,p.xy+h*vec2(-p.w,p.z));}
vec3 lin(vec3 c){return c*c*(.32+.68*c);}
vec4 drawnAt(ivec2 cell){
  cell.y-=int(loomAt.z);
  if(any(lessThan(cell,ivec2(0)))||any(greaterThanEqual(cell,sheet)))return vec4(0.);
  return texelFetch(cartoon,cell,0);
}
vec4 dyeAt(ivec2 cell){return texelFetch(dyes,ivec2(clamp(cell.x,0,${COLS - 1}),cell.y&${PAST - 1}),0);}
// Pale colors are carried by the ivory warp, all others by the weft. Taking a
// color apart like this gives the share of warp that must lie on top.
struct Crossing{vec3 weft,warp;float tone,gold;};
Crossing plan(vec4 ink,vec4 dye,vec2 cell){
  vec3 ground=lin(dye.rgb);
  // A quiet damask figure in the ground.
  vec2 k=abs(fract(cell/vec2(64.,80.)+vec2(0.,.5*mod(floor(cell.x/64.),2.)))-.5);
  float ogee=abs(k.x-.25-.2*cos(6.2832*k.y));
  float bud=length(vec2(k.x*1.5,abs(k.y)))-.17+.05*cos(5.*atan(k.y,k.x));
  float figure=max(smoothstep(.035,.02,ogee),smoothstep(.02,-.01,abs(bud+.02)-.035));
  // The figure of a great moment crosses the picture too.
  if(cell.y>=band.x&&cell.y<band.y)ink.a=0.;
  // A second warp, dyed like the ground, binds it. Ivory stays for the picture.
  Crossing o=Crossing(ground,ground*1.25+.012,.14+.4*figure,dye.a);
  if(ink.a<.02)return o;
  vec3 c=lin(ink.rgb/ink.a);
  vec3 r=c/silk;
  float tone=.96*sat(min(r.r,min(r.g,r.b)));
  vec3 weft=max(vec3(0.),c-tone*silk)/max(.08,1.-tone);
  float gold=smoothstep(.3,.12,length(c-goldInk));
  o.weft=mix(o.weft,min(weft,vec3(1.)),ink.a);
  o.tone=mix(o.tone,tone,ink.a);
  o.gold=mix(o.gold,gold,ink.a);
  o.warp=mix(o.warp,mix(weft*1.1+.01,silk,smoothstep(.1,.45,tone)),ink.a);
  return o;
}
// Which thread is on top. A shaded satin of eight: no thread floats for ever.
bool lifted(ivec2 cell,float tone){
  int rank=(cell.x*3+cell.y)&7;
  return rank<int(clamp(floor(tone*8.+.5),1.,7.));
}
bool warpOn(ivec2 cell){
  Crossing o=plan(drawnAt(cell),dyeAt(cell),vec2(cell));
  return lifted(cell,o.tone);
}
`;

// The finished cloth. Near by every crossing is modeled, thread over thread.
// Once a thread is smaller than a pixel only its average is left: the sum of
// what the threads would have given, so nothing can shimmer.
export const clothGLSL = /* glsl */ `
struct Light{vec3 n,s,x,v,l,back;bool wrong;};
vec3 threads(vec2 cell,vec2 size,Light g){
  ivec2 id=ivec2(floor(cell));
  vec2 f=fract(cell);
  float wide=max(size.x,size.y);
  float near=1.-smoothstep(.3,.72,wide);
  // Sheen: silk answers along a line, not in a point.
  vec3 h=normalize(g.l+g.v),h2=normalize(g.back+g.v);
  float warpLine=pow(sqrt(max(0.,1.-sq(dot(g.s,h)))),34.),weftLine=pow(sqrt(max(0.,1.-sq(dot(g.x,h)))),34.);
  float warpBack=pow(sqrt(max(0.,1.-sq(dot(g.s,h2)))),18.),weftBack=pow(sqrt(max(0.,1.-sq(dot(g.x,h2)))),18.);
  float lit=sat(dot(g.n,g.l)*.82+.18),rim=sat(.25+.75*dot(g.n,g.back));
  vec3 key=vec3(1.18,1.05,.9),far=vec3(0.),close=vec3(0.);
  float slub=(noise(vec2(cell.x*.021,floor(cell.y)*7.3))-.5)*(1.-smoothstep(.35,.8,size.y));
  if(near<1.){
    vec2 uv=vec2(cell.x,cell.y-loomAt.z)/vec2(sheet);
    vec4 ink=textureGrad(cartoon,uv,vec2(size.x,0.)/vec2(sheet),vec2(0.,size.y)/vec2(sheet));
    vec2 du=cell/vec2(${COLS}.,${PAST}.);
    vec4 dye=textureGrad(dyes,du,vec2(size.x/${COLS}.,0.),vec2(0.,size.y/${PAST}.));
    Crossing o=plan(ink,dye,cell);
    if(g.wrong)o.tone=1.-o.tone;
    vec3 base=mix(o.weft,o.warp,o.tone);
    vec3 warm=base*1.5+.045;
    far=base*(key*lit*.86+dawn*rim*.34+.09);
    far+=.3*warm*(key*mix(weftLine,warpLine,o.tone)*lit+dawn*mix(weftBack,warpBack,o.tone)*.7);
    far+=o.gold*(1.-o.tone)*goldInk*(1.1*weftLine*lit+.8*weftBack*dawn+.12);
    far*=1.+.2*slub;
  }
  if(near>0.){
    Crossing o=plan(drawnAt(id),dyeAt(id),vec2(id));
    // What is on top here lies below on the wrong side of the cloth.
    bool warp=lifted(id,o.tone)!=g.wrong;
    ivec2 step_=warp?ivec2(0,1):ivec2(1,0);
    bool before=(warpOn(id-step_)!=g.wrong)==warp,after=(warpOn(id+step_)!=g.wrong)==warp;
    float a=2.*(warp?f.x:f.y)-1.,b=2.*(warp?f.y:f.x)-1.;
    // It dives where its neighbor along the thread lies under the other set.
    float end=b<0.?(before?0.:-b):(after?0.:b);
    float sink=smoothstep(.35,1.,end);
    float full=warp?.98:1.,across=a/full;
    float bulge=sqrt(max(0.,1.-across*across));
    float height=bulge*(1.-.5*sink)-.12*sink;
    float tilt=.95*sink*sign(b);
    vec3 along=warp?g.s:g.x,side_=warp?g.x:g.s;
    vec3 n=normalize(g.n*(.45+bulge)+side_*across*.9+along*tilt);
    vec3 t=normalize(along-n*dot(along,n));
    // Two plies twisted together, and loose fibers that catch the light.
    float fine=1.-smoothstep(.02,.09,wide);
    float ply=sin(6.2832*((warp?cell.y:cell.x)*1.5+a*.55)),fiber=0.;
    if(fine>0.){
      vec2 q=(warp?cell.yx:cell)*vec2(5.,34.);
      q.y+=q.x*.9;
      fiber=(noise(q)-.5)*fine;
      n=normalize(n+along*ply*.17*fine+side_*fiber*.5);
    }
    vec3 base=warp?o.warp*(.93+.1*hash21(vec2(id.x,3.))):o.weft;
    base*=.93+.14*hash21(vec2(warp?id.x:id.y,warp?id.y>>5:id.x>>6));
    float ndl=sat(dot(n,g.l)*.82+.18),ndb=sat(.2+.8*dot(n,g.back));
    float shade=mix(.3,1.,smoothstep(-.1,.75,height));
    float hs=pow(sqrt(max(0.,1.-sq(dot(t,h)))),70.)*sat(dot(n,h)*1.5-.4);
    float hb=pow(sqrt(max(0.,1.-sq(dot(t,h2)))),30.)*sat(dot(n,h2)*1.5-.4);
    vec3 warm=base*1.7+.05;
    close=base*(key*ndl*1.12+dawn*ndb*.42+.1)*shade*(1.+.3*fiber+.07*ply*fine);
    close+=warm*(key*hs*.62*ndl+dawn*hb*.5)*shade*(1.+1.4*fiber);
    float gold=warp?0.:o.gold;
    float strip_=.5+.5*sin(6.2832*(cell.x*.75+a*.4));
    close+=gold*goldInk*(1.7*hs+1.3*hb*dawn+.12+.22*strip_*fine)*shade;
    // Fuzz stands up over the gaps.
    if(fine>0.){
      float hair=smoothstep(.72,.9,noise(vec2(cell.x*3.+cell.y*9.,cell.y*3.-cell.x*7.)));
      close+=base*hair*fine*.22*(.4+ndl);
    }
    close*=1.+.16*slub;
  }
  return mix(far,close,near);
}
`;
