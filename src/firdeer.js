import * as T from 'three';
import { TAU, mix, random } from './random.js';
import { uniform, shader, additive, billboards, noCull } from './world.js';
import { accents, noiseGLSL } from './shaders.js';
import { fieldsGLSL } from './neural.js';
import { strikesGLSL } from './radio/conduction.js';
import { reindeer, troupe } from './reindeer.js';
import { skinned } from './lightdeer.js';

// A fir that is the crown of a reindeer. Planted, the animal stands under the
// ice and only the tree is seen. When he rises the trunk parts into the two
// beams of a pair of antlers, and the boughs of each side sweep up and gather
// into their tines. It is one set of boughs all the time, never two pictures.
//
// Crown space is the frame of his head: x forward, y up, z to the side, the
// foot of the tree in the origin. Number 0 is the great one, the others are
// young.
const { sin, cos, floor, abs } = Math;
export const YOUNG = 8;
const herd = YOUNG + 1;
export const HEIGHT = 7.9;
export const girth = 3.3; // of the great one, for a length of 1
const poll = [0.545, 0.665]; // where the antlers stand on the model

// From the root of an antler: how far up, which way it goes, how it curls,
// and how many boughs it takes to make it.
const tines = [
  [0.1, 1.9, 0.5, -0.25, 0.7, 7],
  [0.25, 1.7, 1.0, 0.75, 0.8, 7],
  [0.42, -1.2, 0.75, 1.1, 0.75, 7],
  [0.52, 0.9, 1.35, 0.75, 0.6, 7],
  [0.62, 1.3, 1.1, -0.75, 0.75, 7],
  [0.72, -1.0, 1.35, 0.35, 0.55, 7],
  [0.82, 0.3, 1.5, 1.05, 0.5, 7],
  [0.92, -0.35, 1.6, -0.1, 0.25, 7],
  [1, 0.9, 1.1, -0.65, 0.5, 7],
];

const boughGLSL = /* glsl */ `
uniform mat4 crown[${herd}];
uniform vec4 leaf[${herd}]; // how far the antlers are open, snow, lights, presence
uniform float clock,windShift;
${fieldsGLSL}
uniform int boughRow;
// A bough: height, way round the trunk, length, whose it is. Then its tine.
attribute vec4 limb,tine;
attribute float root; // of the tine, up the antler
float ease(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
float sideOf(float a){return sin(a)<0.?-1.:1.;}
vec3 beam(float v,float s){
  float w=1.-v;
  vec3 p=w*w*w*vec3(0.,0.,.1)+3.*w*w*v*vec3(-1.4,.75,1.9)+3.*w*v*v*vec3(-1.15,2.9,3.35)+v*v*v*vec3(1.05,4.3,2.05);
  p.z*=s;
  return p;
}
// It opens from the top down.
float opens(float v,float m){return ease(m*1.55-.55*(1.-v));}
vec3 stem(float v,float s,float m){
  float k=opens(v,m);
  return mix(vec3(0.,${HEIGHT}*v,s*.08*(1.-v)),beam(v,s),k)+vec3(0.,.5*v*sin(3.1416*k),0.);
}
void bough(float u,float m,vec4 whim,out vec3 p,out vec3 t,out float k){
  float s=sideOf(limb.y);
  k=ease(m*1.45-.45*(1.-limb.x));
  float a=limb.y+(1.-k)*.03*windShift*u;
  vec3 o=vec3(cos(a),0.,sin(a));
  float l=limb.z*(1.+.12*whim.x);
  float lift=mix(-.24,.62,limb.x)+.09*whim.y+.012*sin(clock*1.7+limb.y*5.);
  vec3 q=o*l*u+vec3(0.,l*(lift*u-.4*u*u+.34*u*u*u),0.);
  vec3 dq=o+vec3(0.,lift-.8*u+1.02*u*u,0.);
  vec3 r=tine.xyz*u+vec3(0.,tine.w*u*u,0.);
  vec3 dr=tine.xyz+vec3(0.,2.*tine.w*u,0.);
  p=stem(mix(limb.x,root,k),s,m)+mix(q,r,k)+vec3(0.,.4*l*u*sin(3.1416*k),0.);
  t=normalize(mix(dq,normalize(dr),k)+vec3(.001,.002,0.));
}
// A sprig of needles on a bough: place on it, side, length on the tree and on
// the antler. \`q\` is a point of the sprig: along, up, across.
void sprig(vec4 twig,vec3 q,float m,out vec3 p,out vec3 along,out vec3 up,out vec3 across,out float k){
  vec4 whim=texelFetch(neuralA,fieldCell(boughRow,int(fract(limb.y*7.13+limb.x)*8191.)),0);
  vec3 t;
  bough(twig.x,m,whim,p,t,k);
  vec3 z=normalize(cross(t,mix(vec3(0.,1.,0.),vec3(-.8,.1,.6*sideOf(limb.y)),k)));
  vec3 y=cross(z,t);
  float az=6.2831853*fract(dot(limb.xy,vec2(13.7,3.1))+twig.x*5.7+.5*twig.y);
  vec3 out1=cos(az)*y+sin(az)*z;
  along=normalize(mix(t*.66+z*twig.y*.75-y*.08,t*.8+out1*.62,k));
  up=mix(y,out1,.7*k);
  up=normalize(up-along*dot(up,along));
  across=cross(along,up);
  float l=mix(twig.z,twig.w,k);
  p+=(along*q.x+up*q.y+across*q.z)*l;
}
`;

const groundGLSL = /* glsl */ `
uniform vec3 skyLight,bounce,keyLight,keyDir,fogColor;
uniform vec2 fogRange;
float mist(float d){float t=max(0.,d-fogRange.x)/fogRange.y;return 1.-exp(-t*(.6+t));}
`;
const firFragment = /* glsl */ `
${noiseGLSL}
${groundGLSL}
uniform vec3 glowing;
varying vec3 vPos,vNormal,vTint;
varying vec4 vHow; // depth in the tree, snow, lights, antler
void main(){
  if(vPos.y<-.03)discard;
  vec3 n=normalize(vNormal);
  vec3 v=normalize(cameraPosition-vPos);
  if(dot(n,v)<0.)n=-n;
  float up=n.y;
  float grit=noise(vPos.xz*3.4+vPos.y*4.)*.6+noise(vPos.zx*17.+vPos.y*9.)*.4;
  // It lies in patches on what looks up, and more on the lower boughs.
  float snow=smoothstep(.5,.68,vHow.y*(.27+.38*up)+1.25*(grit-.5))*smoothstep(.05,.35,vHow.y);
  vec3 albedo=mix(vTint,vec3(.74,.85,1.),snow);
  vec3 light=mix(bounce,skyLight,up*.5+.5)*.75+keyLight*max(0.,.2+.8*dot(n,normalize(keyDir)))*1.5;
  float deep=mix(.16,1.,vHow.x);
  vec3 c=albedo*light*deep;
  c+=albedo*glowing*vHow.z*(.1+.55*vHow.x)*(.55+.45*dot(n,v));
  float rim=pow(1.-abs(dot(n,v)),3.);
  c+=rim*skyLight*.12*deep;
  gl_FragColor=vec4(mix(c,fogColor,mist(distance(vPos,cameraPosition))),1.);
}
`;

// One sprig: a stem with two rows of broad needles that hang a little.
function sprigShape() {
  const points = [],
    index = [];
  const rows = 7;
  for (let i = 0; i < rows; i++) {
    const x = 0.02 + (0.8 * i) / rows,
      long = 0.34 * (1 - 0.72 * (i / rows) ** 1.4) * (i ? 1 : 0.8);
    for (const s of [-1, 1]) {
      const k = points.length / 3;
      points.push(x, 0.045, 0, x + 0.19, 0.03, 0);
      points.push(x + 0.17 + 0.3 * long, -0.075 * (long / 0.3), s * long);
      index.push(k, k + 1, k + 2);
    }
  }
  const k = points.length / 3;
  points.push(0.7, 0.04, 0.05, 0.7, 0.04, -0.05, 1.05, -0.02, 0);
  index.push(k, k + 1, k + 2);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Along y from 0 to 1, round about it with radius 1.
function tubeShape(rows, sides) {
  const points = [],
    index = [];
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= sides; j++) {
      points.push(sin((j * TAU) / sides), i / rows, cos((j * TAU) / sides));
      if (!i || !j) continue;
      const n = i * (sides + 1) + j,
        m = n - sides - 1;
      index.push(m - 1, m, n - 1, m, n, n - 1);
    }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  return g;
}

// The boughs of one tree, as rows of eight numbers.
function grow(who, count, rng) {
  const boughs = [];
  for (let i = 0; i < count; i++) {
    const v = 0.085 + 0.9 * (1 - (1 - (i + 0.4) / count) ** 0.6);
    const long = 3.02 * (1 - v) ** 0.86 * (0.86 + 0.26 * rng()) + 0.16;
    boughs.push({ v, a: (i * 2.399963 + 0.3 * (rng() - 0.5)) % TAU, long, who });
  }
  // Every tine calls the nearest free boughs on its side.
  const young = count < 200;
  for (const side of [-1, 1])
    for (const [v, x, y, z, curl, n] of tines) {
      const free = boughs.filter((b) => !b.tine && (sin(b.a) < 0 ? -1 : 1) === side);
      free.sort((a, b) => abs(a.v - v) - abs(b.v - v));
      const size = 0.92 + 0.16 * rng();
      for (const b of free.slice(0, young ? 1 : n)) {
        b.v0 = v;
        b.tine = [x * size, y * size, z * side * size, curl];
      }
    }
  for (const b of boughs) {
    if (b.tine) continue;
    // The rest clothe the beams.
    const a = rng() * TAU;
    b.short = true;
    b.v0 = b.v;
    b.tine = [0.36 * cos(a), 0.4 + 0.3 * rng(), 0.36 * sin(a), 0];
  }
  return boughs;
}

export const evergreen = function* (w, control, seed) {
  const rng = random(seed ^ 0x71e5);
  const limb = [],
    tine = [],
    twig = [],
    root = [],
    tint = [],
    wood = { limb: [], tine: [], root: [], girth: [] };
  const spans = [];
  const greens = [
    [0.035, 0.2, 0.105],
    [0.05, 0.27, 0.12],
    [0.03, 0.17, 0.12],
    [0.075, 0.31, 0.13],
  ];
  for (let who = 0; who < herd; who++) {
    const first = twig.length / 4;
    const young = who > 0;
    for (const b of grow(who, young ? 84 : 210, rng)) {
      const row = [b.v, b.a, b.long, who];
      wood.limb.push(...row);
      wood.tine.push(...b.tine);
      wood.root.push(b.v0);
      wood.girth.push(0, b.short ? 0.012 : 0.115, young ? 1.5 : 1);
      const n = Math.max(3, Math.round(b.long / (young ? 0.34 : 0.17)));
      for (let i = 0; i <= n; i++) {
        const tip = i === n;
        const u = tip ? 0.97 : 0.1 + (0.86 * (i + 0.6 * rng())) / n;
        const reach = 0.16 + 0.42 * b.long ** 0.7 * (1 - 0.62 * u) * (young ? 1.5 : 1);
        limb.push(...row);
        tine.push(...b.tine);
        root.push(b.v0);
        twig.push(u, tip ? 0 : i % 2 ? 1 : -1, reach * (0.85 + 0.3 * rng()));
        twig.push((b.short ? 0.4 : 0.56 - 0.18 * u) * (0.8 + 0.4 * rng()) * (young ? 1.35 : 1));
        const c = greens[floor(rng() * 4)],
          lit = 0.75 + 0.5 * rng();
        tint.push(c[0] * lit, c[1] * lit, c[2] * lit);
      }
    }
    spans.push([first, twig.length / 4]);
    yield;
  }
  const own = {
    crown: control.crown,
    leaf: control.leaf,
    glowing: control.glowing,
  };
  const put = (g, name, data, size) =>
    g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(data), size));
  const solid = (g, vertex) => {
    const mesh = new T.Mesh(
      g,
      shader({ ...w.uniforms, ...own }, vertex, firFragment, { side: T.DoubleSide }),
    );
    mesh.frustumCulled = false;
    w.scene.add(mesh);
  };
  const needles = sprigShape();
  put(needles, 'limb', limb, 4);
  put(needles, 'tine', tine, 4);
  put(needles, 'root', root, 1);
  put(needles, 'twig', twig, 4);
  put(needles, 'tint', tint, 3);
  needles.instanceCount = twig.length / 4;
  solid(
    needles,
    /* glsl */ `
    ${boughGLSL}
    attribute vec4 twig;
    attribute vec3 tint;
    varying vec3 vPos,vNormal,vTint;
    varying vec4 vHow;
    void main(){
      int who=int(limb.w+.5);
      vec4 state=leaf[who];
      vec3 p,x,y,z;float k;
      sprig(twig,position,state.x,p,x,y,z,k);
      vec4 at=crown[who]*vec4(p,1.);
      vPos=at.xyz;
      vNormal=mat3(crown[who])*(x*normal.x+y*normal.y+z*normal.z);
      vTint=tint*(1.+.5*position.x);
      vHow=vec4(mix(smoothstep(.1,.95,twig.x),.85,k)*(.55+.45*position.x),state.y,state.z,k);
      gl_Position=state.w>.01?projectionMatrix*viewMatrix*at:vec4(9.,9.,9.,1.);
    }`,
  );
  yield;
  // The wood: a trunk of two halves for each, then every bough.
  for (let who = 0; who < herd; who++)
    for (const s of [-1, 1]) {
      wood.limb.push(0, s, 0, who);
      wood.tine.push(0, 0, 0, 0);
      wood.root.push(0);
      wood.girth.push(1, 0.19, 1);
    }
  const bark = tubeShape(12, 7);
  put(bark, 'limb', wood.limb, 4);
  put(bark, 'tine', wood.tine, 4);
  put(bark, 'root', wood.root, 1);
  put(bark, 'girth', wood.girth, 3);
  bark.instanceCount = wood.limb.length / 4;
  solid(
    bark,
    /* glsl */ `
    ${boughGLSL}
    attribute vec3 girth; // whether it is a beam, how thick on the antler
    varying vec3 vPos,vNormal,vTint;
    varying vec4 vHow;
    void main(){
      int who=int(limb.w+.5);
      vec4 state=leaf[who];
      float u=position.y,k,r;
      vec3 p,t;
      if(girth.x>.5){
        float s=limb.y,h=.02;
        k=opens(u,state.x);
        p=stem(u,s,state.x);
        t=normalize(stem(min(1.,u+h),s,state.x)-stem(max(0.,u-h),s,state.x));
        r=mix(.21*(1.-.9*u)+.01,.27*(1.-.62*u),k);
      }else{
        vec4 whim=texelFetch(neuralA,fieldCell(boughRow,int(fract(limb.y*7.13+limb.x)*8191.)),0);
        bough(u,state.x,whim,p,t,k);
        r=mix(.02*limb.z*(1.-u)+.006,girth.y*(1.-.75*u),k)*girth.z;
      }
      vec3 z=normalize(cross(t,vec3(.31,.17,.93)));
      vec3 n=position.x*z+position.z*cross(z,t);
      vec4 at=crown[who]*vec4(p+n*r,1.);
      vPos=at.xyz;
      vNormal=mat3(crown[who])*n;
      vTint=mix(vec3(.1,.055,.035),vec3(.62,.4,.2),k);
      vHow=vec4(mix(.35,.9,k),state.y*.8,state.z,k);
      gl_Position=state.w>.01?projectionMatrix*viewMatrix*at:vec4(9.,9.,9.,1.);
    }`,
  );
  yield;
  // Lights: frost on the needles, bulbs near the tips, and two garlands.
  const at = { limb: [], tine: [], root: [], twig: [], spot: [] };
  for (let who = 0; who < herd; who++) {
    const [from, to] = spans[who];
    const frost = who ? 260 : 13000,
      bulbs = who ? 40 : 620,
      band = who ? 420 : 11000;
    for (let i = 0; i < frost + bulbs; i++) {
      let j = from + floor(rng() * (to - from));
      const bulb = i >= frost;
      for (let n = 0; bulb && n < 8 && twig[4 * j] < 0.6; n++) j = from + floor(rng() * (to - from));
      at.limb.push(...limb.slice(4 * j, 4 * j + 4));
      at.tine.push(...tine.slice(4 * j, 4 * j + 4));
      at.root.push(root[j]);
      at.twig.push(...twig.slice(4 * j, 4 * j + 4));
      const x = bulb ? 0.75 : 0.15 + 0.85 * rng();
      at.spot.push(x, bulb ? 0 : (rng() - 0.5) * 0.7 * (1.1 - x), rng(), bulb ? 1 : 0);
    }
    if (who) {
      // Each young tree has a small star of its own.
      at.limb.push(1, 0, 0, who);
      at.tine.push(0, 0, 0, 0);
      at.root.push(0);
      at.twig.push(0, 0, 0, 0);
      at.spot.push(0, 0, 0.3 + 0.05 * who, 3);
    }
    yield;
    for (let i = 0; i < band; i++) {
      at.limb.push((i + rng()) / band, i % 2, rng(), who);
      at.tine.push(0, 0, 0, 0);
      at.root.push(0);
      at.twig.push(rng() - 0.5, rng() - 0.5, rng() - 0.5, 0);
      at.spot.push(0, 0, rng(), 2);
    }
    yield;
  }
  const g = new T.BufferGeometry();
  for (const [name, data] of Object.entries(at))
    g.setAttribute(name, new T.Float32BufferAttribute(data, name === 'root' ? 1 : 4));
  g.setAttribute('position', new T.BufferAttribute(new Float32Array((3 * at.limb.length) / 4), 3));
  const pixels = uniform(1080);
  const lights = new T.Points(
    g,
    shader({ ...w.uniforms, ...control, pixels }, lightVertex, sparkFragment, additive),
  );
  lights.frustumCulled = false;
  lights.renderOrder = 4;
  const view = new T.Vector4();
  lights.onBeforeRender = (renderer) => (pixels.value = renderer.getCurrentViewport(view).w);
  w.scene.add(lights);
};

const lightVertex = /* glsl */ `
${strikesGLSL}
${accents}
${boughGLSL}
uniform int filamentRow;
uniform float pixels,shine;
// How far the gallop has come: height, angle, direction, whether the tree
// already stands ahead of it. moods are the colors before and behind it.
uniform vec4 front;
uniform vec2 moods;
uniform vec4 sound;
uniform float bands[12];
uniform vec4 waves[6];
attribute vec4 twig,spot;
varying vec4 tint;
varying float glitter;
const float TAU=6.2831853;
// How long ago, in height, the reindeer went by this place on the spiral.
float passed(float h,float phi){
  float pitch=1./(5.46-2.008*clamp(h,0.,1.));
  float turns=fract(front.z*(front.y-phi)/TAU);
  return front.z>0.?front.x-turns*pitch-h:h-front.x-turns*pitch;
}
vec3 palette(float mood,vec3 green,vec3 champagne,vec3 winter){
  vec3 q=vec3(cos(mood),cos(mood-2.094395),cos(mood+2.094395));
  q=smoothstep(vec3(-.27),vec3(.81),q);
  return (green*q.r+champagne*q.g+winter*q.b)/max(.001,dot(q,vec3(1.)));
}
void main(){
  int who=int(limb.w+.5),kind=int(spot.w+.5);
  vec4 state=leaf[who];
  float phase=spot.z,h=limb.x,k,since;
  vec3 p,n;
  float size,energy;
  float glint=pow(max(0.,sin(phase*391.+clock*(1.16+phase))),24.);
  float spark=.62+.38*sin(71.*phase+clock*2.4);
  if(kind<2){
    vec3 x,y,z;
    sprig(twig,vec3(spot.x,.07,spot.y),state.x,p,x,y,z,k);
    n=y;
    h=p.y/${HEIGHT};
    since=who==0?passed(mix(h,limb.x,k),1.5707963-limb.y):1.;
  }else if(kind==3){
    k=ease(state.x);
    p=mix(vec3(0.,8.1,0.),vec3(.35,1.5,0.),k);
    n=vec3(0.,1.,0.);
    since=1.;
  }else{
    // Wound round the tree; then each half of a turn holds on to its beam.
    vec4 a=texelFetch(neuralA,fieldCell(filamentRow,(gl_VertexID*607)%8192),0);
    float tilt=TAU*(5.46*h-1.004*h*h)+.5*TAU*limb.y;
    float s=cos(tilt)<0.?-1.:1.;
    k=ease(state.x*1.45-.45*(1.-h));
    float r=(3.0-2.75*h)*(1.+.05*a.x)+.12;
    vec3 round=vec3(sin(tilt)*r,.62+6.95*h+.1*cos(tilt*2.48+limb.y*4.),cos(tilt)*r);
    float v=.03+.95*h,b=TAU*(9.*h+.5*limb.y);
    float hug=.34-.14*h;
    vec3 wound=beam(v,s)+vec3(cos(b)*hug,.1*sin(b*2.),sin(b)*hug);
    p=mix(round,wound,k)+twig.xyz*mix(.13*(1.-.6*h),.06,k)*(1.+a.y);
    p.y+=.5*h*sin(3.1416*k);
    n=mix(vec3(sin(tilt),.2,cos(tilt)),vec3(cos(b),0.,sin(b)),k);
    since=who==0?front.z*(front.x-h)-.496*limb.y/(5.46-2.008*h):1.;
  }
  float behind=smoothstep(0.,kind==2?.004:.02,since);
  float stands=who==0?mix(front.w,1.,behind):1.;
  float fresh=who==0?behind*exp(-max(0.,since)*17.):0.;
  float mood=mix(moods.x,moods.y,who==0?behind:1.);
  float octave=clamp(h*12.-.5,0.,11.);
  int key=int(octave);
  float band=mix(bands[key],bands[min(11,key+1)],fract(octave));
  float impulse=0.;
  for(int i=0;i<6;i++){
    float t=clock-waves[i].x;
    float d=abs(h-waves[i].z)-t*waves[i].w;
    impulse+=waves[i].y*exp(-d*d*291.-max(0.,t)*.68);
  }
  impulse=min(1.1,impulse);
  vec3 candle=vec3(1.,.72,.27);
  // Every young one has a color of its own.
  vec3 own=.56+.44*cos(TAU*(float(who)*.382+vec3(.02,.36,.68)));
  own=mix(own*own,vec3(1.,.5,.16),.12);
  vec3 berry=palette(mood,vec3(1.,.03,.035),vec3(1.,.3,.02),vec3(.2,.55,1.));
  vec3 leafy=palette(mood,vec3(.1,1.,.42),vec3(1.,.72,.3),vec3(.35,.95,1.));
  vec3 c;
  if(kind==0){
    c=mix(vec3(.62,.86,1.),leafy,.45);
    c=mix(c,candle,.7*impulse);
    size=.045+.03*phase+.05*glint;
    energy=.05+.5*glint+.4*impulse;
  }else if(kind==1){
    float pick=fract(phase*977.);
    c=pick<.45?candle:pick<.75?berry:leafy;
    size=.2+.06*spark;
    energy=(.75+.5*spark)*(1.+.8*band);
  }else if(kind==3){
    c=vec3(1.,.66,.2);
    c=mix(c,own,.25);
    size=2.7+.4*spark+.6*strike.x;
    energy=1.;
    glint=1.;
  }else{
    c=mix(vec3(1.,.5,.12),candle,phase);
    if(limb.y>.5)c=mix(c,berry,.55);
    size=.075+.05*phase+.05*glint;
    energy=(.26+.3*spark+.6*impulse)*smoothstep(0.,.03,h);
  }
  if(who>0&&kind>0&&kind<3){
    c=mix(c,own,.85);
    size*=kind==1?1.5:1.25;
    energy*=kind==1?1.5:1.9;
  }
  float sweep=crest(h);
  c=mix(c,glintColor(),.29*sweep);
  c=mix(c,vec3(1.,.72,.3),.7*fresh);
  float cue=.34*band+.14*shine+.46*impulse+.61*sweep+.23*strike.y*phase;
  energy*=shimmer(cue)*stands*state.z*(1.+2.2*fresh);
  vec4 at=crown[who]*vec4(p,1.);
  float scale=length(crown[who][1].xyz);
  if(kind==1)scale=mix(scale,1.,who==0?0.:.3);
  vec3 toEye=normalize(cameraPosition-at.xyz);
  float shown=mix(.12,1.,smoothstep(-.45,.25,dot(normalize(mat3(crown[who])*n),toEye)));
  if(kind==0||kind==3)shown=1.;
  vec4 eye=viewMatrix*at;
  // A light sits on its needle, not in it.
  eye.z+=.12*scale;
  float px=size*scale*pixels*projectionMatrix[1].y/(2.*max(.4,-eye.z));
  gl_PointSize=max(1.,px);
  tint=vec4(c*energy*shown*min(1.,px*px)*step(-.02,at.y),0.);
  glitter=glint*float(kind!=1)*(kind==3?.35:1.);
  gl_Position=state.w>.01&&stands*state.z>.003?projectionMatrix*eye:vec4(9.,9.,9.,1.);
}
`;
export const sparkFragment = /* glsl */ `
varying vec4 tint;
varying float glitter;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float d=dot(p,p);
  if(d>1.)discard;
  float core=3.85*exp(-d*(41.-14.*tint.w));
  float corona=.357*exp(-d*6.1)+.064*(1.-d);
  float ray=exp(-min(abs(p.x),abs(p.y))*28.-2.*d);
  gl_FragColor=vec4(tint.rgb*(core+corona+ray*glitter*1.816),1.);
}
`;

// Snow that he shakes from his antlers and his back.
export function powder(w, control, seed) {
  const count = 4200,
    rng = random(seed ^ 0x5b0e);
  const from = new T.Matrix4(),
    age = uniform(-1),
    height = uniform(720);
  const seat = new Float32Array(count * 4),
    toss = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seat.set(
      i % 4 ? [rng(), i % 2 ? 1 : -1, rng() - 0.5, rng() - 0.5] : [-1, rng(), rng() - 0.5, rng()],
      4 * i,
    );
    const a = rng() * TAU,
      out = 0.7 + 2.6 * rng() ** 2;
    toss.set([out * cos(a), 0.6 + 1.7 * rng(), out * sin(a), rng()], 4 * i);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * count), 3));
  g.setAttribute('seat', new T.BufferAttribute(seat, 4));
  g.setAttribute('toss', new T.BufferAttribute(toss, 4));
  const cloud = new T.Points(
    g,
    shader(
      { ...w.uniforms, ...control, shaken: uniform(from), age, pixels: height },
      /* glsl */ `
      ${boughGLSL}
      uniform mat4 shaken;
      uniform float age,pixels;
      attribute vec4 seat,toss;
      varying float vAlpha;
      void main(){
        float t=age-1.1*toss.w;
        float reach=1.4*(1.-seat.x)+.35;
        vec3 p=seat.x<0.?vec3(-3.3+2.6*seat.y,-2.1,.9*seat.z)
          :beam(seat.x,seat.y)+vec3(2.*seat.z*reach,.5*reach,2.*seat.w*reach);
        vec3 at=(shaken*vec4(p,1.)).xyz;
        float drag=(1.-exp(-1.5*t))/1.5;
        at+=vec3(toss.x*1.5,toss.y,toss.z*1.5)*drag*1.6;
        at.y-=1.5*t*t/(1.+.35*t);
        float life=smoothstep(0.,.12,t)*(1.-smoothstep(1.1,2.7,t))*smoothstep(-.05,.25,at.y);
        float big=fract(toss.w*61.);
        float size=mix(.022,.17,pow(big,7.))*(1.+.8*t);
        vAlpha=life*mix(.95,.2,smoothstep(.04,.2,size));
        vec4 eye=viewMatrix*vec4(at,1.);
        gl_Position=vAlpha>.004?projectionMatrix*eye:vec4(9.,9.,9.,1.);
        gl_PointSize=max(1.,2.*size*pixels*projectionMatrix[1].y/(2.*max(.4,-eye.z)));
      }`,
      /* glsl */ `
      varying float vAlpha;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float r=dot(q,q);
        if(r>1.)discard;
        gl_FragColor=vec4(vec3(.62,.74,.95),vAlpha*(1.-r)*(1.-r));
      }`,
      { transparent: true, depthWrite: false },
    ),
  );
  cloud.frustumCulled = false;
  cloud.renderOrder = 7;
  const view = new T.Vector4();
  cloud.onBeforeRender = (renderer) => (height.value = renderer.getCurrentViewport(view).w);
  w.scene.add(cloud);
  // Seconds since the shake began. Until then the snow stays with him.
  return (seconds, deer) => {
    if (seconds < 0.05) from.copy(deer.crown);
    age.value = seconds;
    cloud.visible = seconds > 0 && seconds < 4.2;
  };
}

// Light under the ice where one of them comes up or goes down.
export function pools(w, control) {
  const g = billboards(herd, { whose: [Array.from({ length: herd }, (_, i) => i), 1] });
  const mesh = noCull(
    g,
    shader(
      { ...w.uniforms, ...control },
      /* glsl */ `
      uniform vec4 pool[${herd}];
      attribute float whose;
      varying vec2 q;
      varying float strong;
      void main(){
        vec4 at=pool[int(whose+.5)];
        q=position.xy;
        strong=at.w;
        gl_Position=at.w>.002?projectionMatrix*viewMatrix*vec4(at.x+q.x*at.z,.02,at.y+q.y*at.z,1.):vec4(9.,9.,9.,1.);
      }`,
      /* glsl */ `
      ${noiseGLSL}
      uniform float clock;
      varying vec2 q;
      varying float strong;
      void main(){
        float r=length(q);
        if(r>1.)discard;
        float a=atan(q.y,q.x);
        // Rings run outwards, and cracks catch the light.
        float ring=pow(.5+.5*cos(26.*r-4.*clock),6.)*smoothstep(1.,.35,r);
        float crack=1.-smoothstep(0.,.05,abs(noise(vec2(cos(a),sin(a))*3.+r*5.)-.5));
        float glow=exp(-r*r*9.)*1.1+.3*ring*exp(-r*2.)+.35*crack*exp(-r*3.4);
        gl_FragColor=vec4(vec3(1.,.55,.18)*glow*(1.-r*r)*strong*.8,1.);
      }`,
      { ...additive, side: T.DoubleSide },
    ),
    1,
  );
  w.scene.add(mesh);
}

// Legs, neck and head of the herd. He walks on four beats and gallops when
// \`go\` is near 1. poise lifts the head, yaw turns it, kneel bends the knees.
const paceGLSL = /* glsl */ `
void pace(inout vec3 p,inout vec3 n,vec2 rig,vec4 gait,vec2 head){
  float limb=rig.x,reach=rig.y,go=gait.y;
  if(limb>.5&&limb<4.5){
    bool fore=limb<2.5;
    float run=smoothstep(.6,.95,go);
    float walk=limb<1.5?0.:limb<2.5?.5:limb<3.5?.75:.25;
    float leap=limb<1.5?0.:limb<2.5?.13:limb<3.5?.52:.66;
    float at=6.2831853*(gait.x+mix(walk,leap,run));
    float fold=smoothstep(-.35,1.,cos(at));
    float hip=go*(fore?.66*sin(at)+.16*run:.62*sin(at)-.1*run);
    vec4 bend=go*fold*(fore?vec4(0.,.18,-1.45,-.75):vec4(0.,-.72,.92,-.85));
    if(fore){hip+=(limb<1.5?.95:.42)*gait.w;bend.z-=(limb<1.5?1.9:.75)*gait.w;}
    vec2 a=fore?vec2(.25,-.24):vec2(-.27,-.23);
    vec2 b=fore?vec2(.285,-.47):vec2(-.46,-.45);
    vec2 c=fore?vec2(.27,-.7):vec2(-.41,-.7);
    vec2 root=fore?vec2(.28,-.02):vec2(-.34,.02);
    float w=bend.w*smoothstep(2.72,3.28,reach);
    p.xy=swing(p.xy,c,w);n.xy=swing(n.xy,vec2(0.),w);
    w=bend.z*smoothstep(1.7,2.3,reach);
    p.xy=swing(p.xy,b,w);n.xy=swing(n.xy,vec2(0.),w);
    w=bend.y*smoothstep(.6,1.4,reach);
    p.xy=swing(p.xy,a,w);n.xy=swing(n.xy,vec2(0.),w);
    w=hip*smoothstep(-.1,.8,reach);
    p.xy=swing(p.xy,root,w);n.xy=swing(n.xy,vec2(0.),w);
  }else if(limb>4.5){
    bool tail=limb>5.5&&limb<6.5;
    float r=smoothstep(0.,1.,reach);
    float w=(tail?.3*sin(6.2831853*gait.x+clock*2.):head.x)*r;
    vec2 joint=tail?vec2(-.47,.1):vec2(.36,.1);
    p.xy=swing(p.xy,joint,w);n.xy=swing(n.xy,vec2(0.),w);
    if(!tail){
      p.xz=swing(p.xz,vec2(.4,0.),head.y*r);n.xz=swing(n.xz,vec2(0.),head.y*r);
    }
  }
}
`;

// His skin without the antlers it was modelled with.
let bare;
function hornless() {
  if (bare) return bare;
  const base = reindeer();
  bare = new T.BufferGeometry();
  for (const [name, a] of Object.entries(base.attributes)) bare.setAttribute(name, a);
  const index = [...base.index.array];
  bare.setIndex(index.filter((_, i) => !base.userData.horns.some(([a, b]) => i >= a && i < b)));
  return bare;
}

const coatVertex = /* glsl */ `
uniform mat4 beast[${herd}];
uniform vec4 gait[${herd}],leaf[${herd}];
uniform vec2 head[${herd}];
uniform float clock,pixels;
${fieldsGLSL}
${accents}
uniform int filamentRow;
attribute vec3 paint;
attribute vec2 rig;
attribute float whose;
varying vec3 tint;
vec2 swing(vec2 p,vec2 joint,float a){
  float c=cos(a),s=sin(a);
  p-=joint;
  return joint+vec2(c*p.x-s*p.y,s*p.x+c*p.y);
}
${paceGLSL}
void main(){
  int who=int(whose+.5);
  float id=float(gl_VertexID);
  vec4 whim=texelFetch(neuralA,fieldCell(filamentRow,gl_VertexID%8192),0);
  vec3 p=position,n=normal;
  pace(p,n,rig,gait[who],head[who]);
  vec4 at=beast[who]*vec4(p+n*.006,1.);
  n=normalize(mat3(beast[who])*n);
  float face=dot(n,normalize(cameraPosition-at.xyz));
  float rim=pow(1.-abs(face),2.);
  float shine=pow(.5+.5*sin(id*2.4+clock*(1.6+1.2*whim.y)),10.);
  float pale=smoothstep(.12,.75,paint.g);
  vec3 c=mix(vec3(1.,.42,.08),vec3(1.,.84,.56),pale);
  if(paint.r>.4&&paint.g<.1)c=vec3(1.,.05,.04);
  tint=c*(.05+.16*pale+.5*rim+1.1*shine)*smoothstep(-.1,.25,face)*(1.+.5*strike.y)*leaf[who].z;
  // His eyes stay dark and clear.
  float eye=length(position.xy-vec2(.687,.583));
  if(abs(position.z)>.05)tint*=smoothstep(.034,.05,eye);
  vec4 view=viewMatrix*at;
  gl_Position=leaf[who].w>.01&&leaf[who].x>.01?projectionMatrix*view:vec4(9.,9.,9.,1.);
  float px=length(beast[who][0].xyz)*(.008+.009*shine)*(who==0?.62:1.4)*pixels*projectionMatrix[1].y/max(.3,-view.z);
  gl_PointSize=clamp(px,1.5,40.);
  tint*=min(1.,px*px*.4)*step(-.02,at.y);
}
`;
const dot = /* glsl */ `
varying vec3 tint;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float r=dot(q,q);
  if(r>1.)discard;
  gl_FragColor=vec4(tint*(1.6*exp(-r*7.)+.16*(1.-r)),1.);
}
`;

const turnY = new T.Matrix4(),
  turnZ = new T.Matrix4(),
  move = new T.Matrix4(),
  scale = new T.Vector3(),
  slim = new T.Vector3();

// Where each of the herd is and what it does. Set the fields, then call pose().
export class Firdeer {
  constructor(who, control) {
    this.who = who;
    this.size = who ? 0.26 : 1; // of the tree, against the great one
    // The young have small antlers on a good strong body.
    this.bulk = who ? 1.5 : 1;
    this.horns = who ? 0.62 : 0.86; // the antlers against the tree
    this.x = this.z = this.y = 0;
    this.yaw = 0; // of the heading: 0 looks along +x
    this.pitch = this.roll = 0;
    this.rise = 0; // 0 under the ice, 1 on it
    this.open = 0; // 0 a tree, 1 antlers
    this.grown = 1; // the tree against its full size
    this.turn = 0; // of the tree about its trunk
    this.beat = this.go = this.kneel = this.poise = this.look = 0;
    this.snow = 1;
    this.lit = 1;
    this.beast = control.beast.value[who];
    this.crown = control.crown.value[who];
    this.leaf = control.leaf.value[who];
    this.gait = control.gait.value[who];
    this.head = control.head.value[who];
    this.pool = control.pool.value[who];
    this.star = new T.Vector3();
    this.top = HEIGHT;
  }
  pose(shown = true) {
    const s = girth * this.size * this.bulk;
    const { beast, crown } = this;
    // A narrow tree, so that a row of them can be counted.
    const wide = this.who ? mix(0.66, 1, this.open) : 1;
    slim.set(wide, 1, wide);
    // The root of the antlers stands over (x, z) while he looks straight on.
    const sunk = (1 - this.rise) * (0.8 + poll[1]) * s;
    beast
      .makeTranslation(this.x, this.y + 0.8 * s - sunk, this.z)
      .multiply(turnY.makeRotationY(this.yaw))
      .multiply(turnZ.makeRotationZ(this.pitch))
      .multiply(move.makeRotationX(this.roll))
      .scale(scale.setScalar(s))
      .multiply(move.makeTranslation(-poll[0], 0, 0));
    // The same joints as in the shader: a nod about the shoulder, then a turn.
    crown
      .copy(beast)
      .multiply(move.makeTranslation(0.4, 0, 0))
      .multiply(turnY.makeRotationY(-this.look))
      .multiply(move.makeTranslation(0.36 - 0.4, 0.1, 0))
      .multiply(turnZ.makeRotationZ(this.poise))
      .multiply(move.makeTranslation(poll[0] - 0.36, poll[1] - 0.1, 0))
      .multiply(turnY.makeRotationY(this.turn))
      .scale(scale.setScalar((this.size * this.grown * mix(1, this.horns, this.open)) / s).multiply(slim));
    // The star comes down into the fork of the antlers and stays there.
    this.star.set(0.35 * this.open, mix(HEIGHT + 0.25, 1.5, this.open), 0).applyMatrix4(crown);
    this.top = crown.elements[13] + this.size * this.grown * mix(HEIGHT + 0.25, 5.9 * this.horns, this.open);
    this.leaf.set(this.open, this.snow, this.lit, shown && this.grown > 0.01 ? 1 : 0);
    this.gait.set(this.beat, this.go, 0, this.kneel);
    this.head.set(this.poise, this.look);
    const back = 0.3 * s;
    this.pool.set(
      this.x - back * cos(this.yaw),
      this.z + back * sin(this.yaw),
      1.5 * s,
      shown ? 4 * this.rise * (1 - this.rise) + (this.who ? 0.34 * this.lit * this.grown : 0) : 0,
    );
  }
}

export function controls() {
  const list = (make) => uniform(Array.from({ length: herd }, make));
  return {
    crown: list(() => new T.Matrix4()),
    leaf: list(() => new T.Vector4()),
    glowing: uniform(new T.Color()),
    beast: list(() => new T.Matrix4()),
    gait: list(() => new T.Vector4()),
    head: list(() => new T.Vector2()),
    pool: list(() => new T.Vector4()), // place, radius, strength
  };
}

// The bodies: solid animals with a coat of small lights.
export const bodies = function* (w, control, seed) {
  const code = /* glsl */ `
    uniform vec4 gaits[${herd}];
    uniform vec2 heads[${herd}];
    ${paceGLSL}`;
  const mesh = troupe(w, hornless(), herd, {
    extra: { gaits: control.gait, heads: control.head },
    place: /* glsl */ `
      body=position;n=normal;
      if(rig.x>6.5)body+=normal*.012;
      pace(body,n,rig,gaits[int(cue.x+.5)],heads[int(cue.x+.5)]);
      at=m*vec4(body,1.);
      norm=normalize(mat3(m)*n);`,
    start: 'if(pos.y<-.03)discard;',
    finish: /* glsl */ `
      float halo=1.-max(0.,dot(v,n));
      float fur=noise(loc.xy*vec2(46.,120.)+loc.z*60.);
      float under=max(0.,-n.y);
      if(style.x<6.5&&style.x>.5)outColor=albedo*(ambient*1.2+keyLight*max(0.,dot(n,sun))+vec3(.5,.28,.12)*halo);
      if(style.x<.5){
        vec3 coat=albedo*(.72+.5*fur);
        outColor=coat*(ambient*1.5+keyLight*max(0.,.25+.75*dot(n,sun))*2.4+vec3(1.,.55,.22)*(.35+.5*under));
        outColor+=vec3(1.,.62,.28)*pow(halo,3.)*.5*(.3+albedo);
        // Snow from the ice still lies along his back.
        float lies=smoothstep(.45,.8,n.y+.5*(noise(loc.xz*26.)-.5))*vCue.y*step(loc.y,.45);
        outColor=mix(outColor,vec3(.8,.88,1.)*(ambient*1.3+keyLight*1.6),lies);
      }
      if(albedo.r<.02)outColor=vec3(.012,.006,.004)+vec3(.9,.95,1.)*pow(max(0.,dot(reflect(-v,n),normalize(vec3(.3,.8,.2)))),30.);
      outColor=mix(outColor,fogColor,.6*mist(distanceToEye));`,
  });
  // Only the vertex shader walks.
  mesh.material.vertexShader = mesh.material.vertexShader.replace(
    'attribute vec3 paint,finish;',
    code + '\nattribute vec3 paint,finish;',
  );
  mesh.renderOrder = 2;
  w.scene.add(mesh);
  yield;
  const parts = [];
  const care = (limb, reach, y) =>
    limb === 5 && y > 0.72 ? 0 : limb === 7 ? 0.5 : limb === 5 && y > 0.4 ? 1.6 : 1;
  parts.push(yield* skinned.steps(30000, seed ^ 0x57a6, care));
  parts.push(yield* skinned.steps(2600, seed ^ 0x11d3, care));
  const all = 30000 + YOUNG * 2600;
  const g = new T.BufferGeometry();
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['paint', 3],
    ['rig', 2],
  ]) {
    const data = new Float32Array(all * size);
    data.set(parts[0][name]);
    for (let i = 0; i < YOUNG; i++) data.set(parts[1][name], (30000 + i * 2600) * size);
    g.setAttribute(name, new T.BufferAttribute(data, size));
  }
  g.setAttribute(
    'whose',
    new T.BufferAttribute(
      Float32Array.from({ length: all }, (_, i) => (i < 30000 ? 0 : 1 + floor((i - 30000) / 2600))),
      1,
    ),
  );
  const pixels = uniform(1080);
  const coat = new T.Points(g, shader({ ...w.uniforms, ...control, pixels }, coatVertex, dot, additive));
  coat.frustumCulled = false;
  coat.renderOrder = 6;
  const view = new T.Vector4();
  coat.onBeforeRender = (renderer) => (pixels.value = renderer.getCurrentViewport(view).w);
  w.scene.add(coat);
  // Hidden while they are all trees.
  return (deer) => {
    let up = 0;
    for (const d of deer) {
      mesh.cue.array.set([d.who, d.snow, 0, 0], 4 * d.who);
      mesh.pose.array[4 * d.who + 3] = d.who ? 0 : 1;
      if (d.rise > 0.001 && d.leaf.w > 0) (mesh.setMatrixAt(d.who, d.beast), up++);
      else mesh.setMatrixAt(d.who, nowhere);
    }
    mesh.visible = coat.visible = up > 0;
    mesh.send();
  };
};
const nowhere = new T.Matrix4().makeScale(0, 0, 0);
