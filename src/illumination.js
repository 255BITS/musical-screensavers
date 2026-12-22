import { gradual } from './gradual.js';
import { strikesGLSL } from './radio/conduction.js';
import * as T from 'three';
import { Parts, gold, snow, star, CANDLE, ICE } from './craft.js';
import { fieldsGLSL } from './neural.js';
import { world, uniform, shader, noCull, additive } from './world.js';
import { bloom } from './lighting.js';
import { accents, noiseGLSL } from './shaders.js';
import { lake, snowfall } from './weather.js';
import { random, clamp, TAU, mix, smooth } from './random.js';
import { inscription } from './inscription.js';
import { dreamGLSL, figures, omens } from './radio/dream.js';
import { fir } from './greens.js';
import { Lightdeer, Winding, lane, skinned } from './lightdeer.js';

// Something rare in a winter scene: at a peak in the music its own snow,
// steam or sparks gather into a figure that learned generators draw.
//
// `body` places one grain. It reads id, clock and omen, and sets p (world),
// size (world radius), tint and alpha.
export function wonder(w, names, body, options = {}) {
  const { count = 4000, order = 6, code = '', solid = false, extra = {}, ready, ...when } = options;
  // The omen listens to four drums. These scenes hear the same music through
  // their own ears, so translate.
  const punch = [0, 0, 0, 0];
  w.simulations.push((dt, air) => {
    const awake = ready ? ready() : true;
    punch[0] = awake * air.accent.body;
    punch[1] = awake * air.accent.glint;
    punch[3] = awake * air.pulse;
  });
  const { uniforms, simulations } = w;
  const omen = omens({ uniforms, simulations, meter: { response: { punch } } }, when);
  // The figures travel apart from the scenes' own models. Without them the
  // scene plays on and simply has no secret.
  if (!names.every((name) => w.models.nets[name])) return omen;
  figures(w, names);
  const height = uniform(720);
  const material = shader(
    { ...uniforms, ...extra, targetHeight: height },
    /* glsl */ `
    precision highp int;
    uniform float clock,targetHeight;
    varying vec3 vTint;
    varying float vAlpha;
    const float TAU=6.2831853;
    mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    float sat(float x){return clamp(x,0.,1.);}
    float ramp(float a,float b,float x){x=sat((x-a)/(b-a));return x*x*(3.-2.*x);}
    // Across the picture, level with the ground.
    vec3 across(){return normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));}
    ${dreamGLSL}
    ${code}
    void main(){
      float id=float(gl_VertexID);
      vec3 p=vec3(0.),tint=vec3(1.);
      float size=0.,alpha=0.;
      // Asleep it costs nothing: no generator runs.
      if(omen.x>0.){${body}}
      vTint=tint;
      vAlpha=alpha;
      vec4 eye=viewMatrix*vec4(p,1.);
      gl_Position=alpha>.002?projectionMatrix*eye:vec4(9.,9.,9.,1.);
      float px=size*projectionMatrix[1][1]*targetHeight/max(.01,-eye.z);
      // A grain smaller than a pixel dims instead of flickering.
      vAlpha*=min(1.,px*px*.44);
      gl_PointSize=clamp(px,1.5,220.);
    }`,
    /* glsl */ `
    varying vec3 vTint;
    varying float vAlpha;
    void main(){
      vec2 q=gl_PointCoord*2.-1.;
      float r=dot(q,q);
      if(r>1.)discard;
      ${
        solid
          ? 'gl_FragColor=vec4(vTint,vAlpha*(1.-r)*(1.-r));'
          : 'gl_FragColor=vec4(vTint*(exp(-r*9.)+.12*(1.-r)),vAlpha);'
      }
    }`,
    solid ? { transparent: true, depthWrite: false } : additive
  );
  // Only gl_VertexID is read, so a draw range replaces the vertex buffer.
  const geometry = new T.BufferGeometry();
  const cloud = new T.Points(geometry, material);
  cloud.frustumCulled = false;
  cloud.renderOrder = order;
  cloud.onBeforeRender = (renderer) => {
    height.value = (renderer.getRenderTarget() || renderer.domElement).height;
  };
  // One hidden point keeps the program ready, so the first peak never stutters.
  geometry.setDrawRange(0, 1);
  w.updates.push(() => geometry.setDrawRange(0, omen.value.x > 0 ? count : 1));
  w.scene.add(cloud);
  return omen;
}

const starlight = /* glsl */ `
${strikesGLSL}
${accents}
uniform float clock,spin,windShift,pixels,shine,flutter;
// How far the gallop has come: height, angle, direction, whether the tree
// already stands ahead of it. moods are the colors before and behind it.
uniform vec4 front;
uniform vec2 moods;
uniform vec2 stag; // presence, the way it looks
attribute vec4 bust;
attribute vec3 cheek;
float mood;
uniform vec4 sound;
uniform float bands[12];
uniform vec4 waves[6];
uniform vec4 arcs[16];
${fieldsGLSL}
uniform int boughRow,filamentRow;
attribute vec4 randoms;
varying vec4 tint;
varying float glitter;
const float TAU=6.283185307;
vec3 ring(float a,float r,float y){return vec3(sin(a)*r,y,cos(a)*r);}
float sat(float a){return clamp(a,0.,1.);}
// How long ago, in height, the reindeer went by this place on the spiral.
float passed(float h,float phi){
  float pitch=1./(5.46-2.008*clamp(h,0.,1.));
  float turns=fract(front.z*(front.y-phi)/TAU);
  return front.z>0.?front.x-turns*pitch-h:h-front.x-turns*pitch;
}
vec3 palette(vec3 green,vec3 champagne,vec3 winter){
  vec3 q=vec3(cos(mood),cos(mood-2.094395),cos(mood+2.094395));
  q=smoothstep(vec3(-.27),vec3(.81),q);
  return (green*q.r+champagne*q.g+winter*q.b)/max(.001,dot(q,vec3(1.)));
}
void main(){
  int index=gl_VertexID;
  int row=(index*607+49)%8192;
  ivec2 uv=fieldCell(index<49152 ? boughRow:filamentRow,row);
  float phase=randoms.w;
  vec3 center;
  float stands=1.,fresh=0.;
  mood=moods.y;
  float size,energy;
  vec3 amber=vec3(1.,.343,.033);
  vec3 candle=vec3(1.,.764,.315);
  vec3 accent;
  vec3 col;
  float star=pow(max(0.,sin(phase*391.+clock*(1.16+phase))),30.);
  float spark=.64+.29*sin(71.*phase+clock*2.384)+.095*cos(randoms.y*251.+clock*4.47);
  if(index<61440){
    bool tree=index<49152;
    vec4 a=texelFetch(neuralA,uv,0);
    vec4 b=texelFetch(neuralB,uv,0);
    float h=tree?randoms.y:fract(randoms.y+.0197*spin);
    float tilt=spin*.548+TAU*(5.46*h-1.004*h*h+.496*randoms.x);
    // He runs along the first garland; the second lies half a turn below it.
    float since=tree?passed(h,randoms.x+spin*.119):front.z*(front.x-h)-.496*randoms.x/(5.46-2.008*h);
    float behind=smoothstep(0.,tree?.02:.004,since);
    stands=mix(front.w,1.,behind);
    fresh=behind*exp(-max(0.,since)*19.);
    mood=mix(moods.x,moods.y,behind);
    accent=palette(vec3(.94,.013,.027),vec3(1.,.265,.013),vec3(.163,.545,1.));
    // New boughs spread from the trunk.
    float sprout=max(front.w,smoothstep(0.,.13,since));
    float octave=clamp(h*12.-.5,0.,11.);
    int key=int(octave);
    float band=mix(bands[key],bands[min(11,key+1)],fract(octave));
    float impulse=0.;
    for(int i=0;i<6;i++){
      vec4 note=waves[i];
      float t=clock-note.x;
      float far=abs(h-note.z);
      float front=far-t*note.w;
      impulse+=note.y*exp(-front*front*291.-max(0.,t)*.68);
    }
    impulse=min(1.11,impulse);
    float sweep=crest(h);
    float r=(3.046-2.952*h)*(1.+.063*sound.x+.046*impulse+.041*band+.069*strike.x+.034*sweep);
    float y=.974+6.747*h;
    if(tree){
      // 128 different boughs. The learned local curve of each needle
      // determines its position, its response to air and its frost.
      float u=clamp(.512+a.x*.466,.069,1.039);
      r*=randoms.z*(.25+.75*sprout);
      float reach=u*r;
      float drift=(flutter+.248*band)*u*u;
      float phi=randoms.x+spin*.119+.057*windShift*u*b.z+.066*impulse*b.x+drift*.264;
      // The roots stay on the trunk. Play the flexible end of each
      // bough, then wind the two garlands in opposite directions.
      vec3 brush=chordAt(.63*h+.36*u,phi/TAU);
      phi+=.097*u*brush.y;
      y+=u*u*(.216*brush.x+.119*brush.z*b.x);
      float offset=a.y*r*.376;
      float sag=a.z*(.721-.392*h);
      float sway=(.031+.021*b.y)*u*sin(clock*1.97+phi*5.29+h*3.18);
      y+=sag+.069*impulse*u+sway;
      center=ring(phi,reach+drift*.63,y)+ring(phi+1.570796,offset,0.);
      center.y+=drift*(.398+.241*b.x);
      vec3 leaf=palette(vec3(.009,.414,.136),vec3(1.,.331,.023),vec3(.037,.339,.878));
      leaf=mix(leaf,palette(vec3(.158,1.,.454),vec3(1.,.811,.437),vec3(.261,1.,.95)),sat(.38+.67*a.w));
      col=mix(leaf,candle,smoothstep(.776,1.,phase)*.762);
      col=mix(col,candle,impulse*.41);
      col=mix(col,accent,smoothstep(.956,.991,phase));
      float point=sat(.49+.65*b.w+.113*b.x);
      energy=(.47+.989*point)*(.563+.487*spark)*(.53+.531*u);
      energy*=.049+smoothstep(.46,.97,phase)*.187;
      size=.029+.035*point+.026*phase;
      if(phase>.982){size*=1.657;energy*=3.879;}
      star*=smoothstep(.615,1.,phase);
    }else{
      float lane=randoms.x;
      float phi=tilt+.041*b.x+.028*a.z+.093*windShift+.052*sound.y;
      vec3 loopBeat=chordAt(h,tilt/TAU);
      phi+=.136*loopBeat.y*(2.*lane-1.);
      r+=.148*loopBeat.x;
      y+=.137*loopBeat.z;
      float spread=.078+.054*impulse+.034*sound.y;
      r+=.167+.059*cos(tilt*3.+h)+a.x*spread+flutter*(.712+.153*b.w);
      y+=.148*cos(phi*2.48+lane*4.)+a.y*spread+flutter*.19;
      center=ring(phi,r,y);
      col=mix(mix(amber,candle,.48+.53*b.y),accent,lane);
      col=mix(col,vec3(1.,.938,.679),.467*star+.258*impulse);
      size=.064+.081*randoms.z+.028*star;
      energy=(.464+.982*spark+.37*b.z)*smoothstep(0.,.041,h)*(1.-smoothstep(.96,1.,h));
      energy*=.079;
      star*=smoothstep(.511,1.,phase);
    }
    col=mix(col,vec3(1.,.648,.167),band*.246);
    col=mix(col,glintColor(),.29*sweep);
    float cue=.34*band+.14*shine+.46*impulse+.61*sweep+.23*strike.y*phase;
    size*=shimmerSize(cue)*(1.+.35*fresh);
    energy*=shimmer(cue)*stands*(1.+2.2*fresh);
    col=mix(col,vec3(1.,.72,.3),.7*fresh);
  }else{
    // Four independent comet wakes. The live filament network supplies
    // velocities and cross sections, and flight supplies new destinations.
    vec4 a=texelFetch(neuralA,uv,0),b=texelFetch(neuralB,uv,0);
    int lane=(index%4)*4;
    accent=palette(vec3(.94,.013,.027),vec3(1.,.265,.013),vec3(.163,.545,1.));
    vec4 v0=arcs[lane],v1=arcs[lane+1],v2=arcs[lane+2],v3=arcs[lane+3];
    float t=(clock-v0.w)/v1.w;
    float q=randoms.x*randoms.x;
    float u=clamp(t-q*(.357+a.w*.106),0.,1.);
    float s=1.-u;
    float scatter=.026+q*(.17+.27*randoms.z);
    center=s*s*s*v0.xyz+3.*s*s*u*v1.xyz+3.*s*u*u*v2.xyz+u*u*u*v3.xyz;
    center+=scatter*vec3(a.x,a.y,b.x);
    center.y+=.49*partAt(2.,q,float(lane)/16.)*u*s;
    float fade=smoothstep(.001,.094,u)*(1.-smoothstep(.927,1.,u));
    vec3 comet=mix(vec3(.31,.69,1.),accent,v2.w);
    col=mix(candle,comet,clamp(v3.w+q*.44,0.,1.));
    energy=front.w*(1.-stag.x)*fade*(.188+.619*star)*(.27+.681*spark)*(1.-.76*q)*shimmer(.49*sound.z);
    size=.043+.121*phase+.181*star*(1.-q);
  }
  // The tree was a crown all along: its lights settle on the antlers and the
  // face of the great stag that carries it.
  if(stag.x>0.&&index<61440){
    float lag=fract(phase*7.31);
    float q=smoothstep(0.,1.,clamp(stag.x*1.7-.7*lag,0.,1.));
    float c=cos(stag.y),s=sin(stag.y);
    mat3 toward=mat3(s,0.,c, 0.,1.,0., -c,0.,s);
    vec3 at=toward*bust.xyz+vec3(0.,.05*sin(clock*.9),0.);
    vec3 n=toward*cheek;
    float whirl=2.4*(1.-q)*q;
    float cw=cos(whirl),sw=sin(whirl);
    vec3 way=mix(center,at,q);
    center=vec3(cw*way.x+sw*way.z,way.y,cw*way.z-sw*way.x);
    float face=dot(n,normalize(cameraPosition-at));
    float rim=pow(1.-abs(face),2.);
    float lit=smoothstep(-.15,.3,face)*(.1+.55*rim+.5*fract(bust.w)+.5*star);
    vec3 gilt=mix(vec3(1.,.36,.06),vec3(1.,.83,.5),fract(bust.w));
    // The antlers keep the colors of the boughs.
    vec3 coat=bust.w>=3.?vec3(1.,.07,.03)*3.:bust.w>=2.?vec3(1.,.8,.5)*1.3:bust.w>=1.?mix(gilt,col,.55):gilt;
    if(bust.w>=2.)lit=.5;
    col=mix(col,coat,q);
    energy=mix(energy,lit*1.15*smoothstep(.1,1.4,at.y),q);
    size=mix(size,.045+.03*phase,q);
  }
  vec4 eye=viewMatrix*vec4(center,1.);
  float depth=-eye.z;
  float psize=size*pixels*projectionMatrix[1].y/(max(.4,depth)*2.);
  float defocus=smoothstep(2.4,6.2,abs(depth-13.6));
  psize*=1.+.213*star+.286*defocus;
  gl_PointSize=max(1.,psize);
  float light=energy*(1.-.239*defocus)*min(1.,psize*psize);
  tint=vec4(col*light,defocus);
  glitter=star;
  gl_Position=projectionMatrix*eye;
}
`;
const sparkFragment = /* glsl */ `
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

// Where each light of the tree goes when the stag shows himself. The last
// number is how pale the place is, plus 1 on the antlers, 2 in the eyes
// and 3 on the nose.
function* greatStag(count, seed) {
  const some = 20480;
  const skin = skinned(some, seed ^ 0x57a6, (limb, reach, y) =>
    limb === 7 ? 2 : limb !== 5 ? 0 : y > 0.68 ? 3.4 : y > 0.42 ? 4 : 1.2
  );
  const rng = random(seed ^ 0xbeef);
  const bust = new Float32Array(4 * count),
    cheek = new Float32Array(3 * count);
  const scale = 5.5;
  yield;
  for (let i = 0; i < count; i++) {
    if (i % 8192 === 8191) yield;
    const j = i % some;
    const [x, y, z] = skin.position.subarray(3 * j, 3 * j + 3);
    const horn = y > 0.68 ? 1 : 0;
    // Wider and bushier than any deer. It has been a fir.
    const high = smooth(0.66, 1.25, y);
    const loose = horn ? 0.006 + 0.05 * rng() ** 5 : 0.003;
    const own = [x - 0.62 - 0.12 * high, y + 0.06, z * (1 + 0.45 * high)];
    for (let k = 0; k < 3; k++) {
      bust[4 * i + k] = scale * (own[k] + loose * (rng() - 0.5) * 2);
      cheek[3 * i + k] = skin.normal[3 * j + k];
    }
    bust[4 * i + 3] = clamp(skin.paint[3 * j + 1], 0, 0.98) + horn;
    if (skin.rig[2 * j] > 6.5) bust[4 * i + 3] = 3.5;
    if (i % 73 === 0) {
      const a = TAU * rng(),
        b = Math.sqrt(rng()) * 0.024;
      const side = i % 2 ? 1 : -1;
      bust.set(
        [
          scale * (0.687 + b * Math.cos(a) - 0.62),
          scale * (0.583 + b * Math.sin(a) + 0.06),
          scale * side * 0.106,
          2.5,
        ],
        4 * i
      );
    }
  }
  return { bust, cheek };
}

function* canopy(w, control, rng) {
  // Attribute ranges describe boughs, two interleaved garlands and four
  // comet trails. The generator outputs are shared by all three groups.
  const attrs = new Float32Array(65536 * 4);
  const limbs = Array.from({ length: 128 }, (_, i) => {
    const height = 1 - Math.pow(1 - (i + 0.315) / 128, 0.66);
    return [i * 2.399963 + (0.5 - rng()) * 0.26, height, 0.881 + 0.221 * rng()];
  });
  for (let i = 0; i < 65536; i++) {
    if (i < 49152) attrs.set([...limbs[Math.floor(i / 384)], rng()], 4 * i);
    else if (i < 61440) attrs.set([i % 2, (i - 49152) / 12288, rng(), rng()], 4 * i);
    else attrs.set([rng(), rng(), rng(), rng()], 4 * i);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(65536 * 3), 3));
  g.setAttribute('randoms', new T.BufferAttribute(attrs, 4));
  yield;
  const { bust, cheek } = yield* greatStag(65536, w.seed);
  yield;
  g.setAttribute('bust', new T.BufferAttribute(bust, 4));
  g.setAttribute('cheek', new T.BufferAttribute(cheek, 3));
  const px = uniform(1440);
  const mat = shader(
    {
      ...w.uniforms,
      ...control,
      pixels: px,
    },
    starlight,
    sparkFragment,
    additive
  );
  const points = new T.Points(g, mat);
  points.renderOrder = 4;
  points.frustumCulled = false;
  const view = new T.Vector4();
  points.onBeforeRender = (renderer) => {
    px.value = renderer.getCurrentViewport(view).w;
  };
  w.scene.add(points);
}

const stageVertex = /* glsl */ `
varying vec3 d;
void main(){
  d=position;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  gl_Position.z=gl_Position.w*.99999;
}
`;
const stageFragment = /* glsl */ `
${noiseGLSL}
varying vec3 d;
${fieldsGLSL}
uniform int veilRow;
uniform float clock;
void main(){
  vec3 n=normalize(d);
  vec2 uv=vec2(atan(n.z,n.x),asin(clamp(n.y,-1.,1.)));
  float t=clock*.023;
  vec4 fold=fieldAt(neuralA,veilRow,8,n.xz*4.2+uv.y*1.118+vec2(-t,t*.37));
  vec4 ray=fieldAt(neuralB,veilRow,8,n.zx*3.5+vec2(uv.y*4.26-t*.3,uv.y));
  float v=clamp(.51+.44*fold.x+.21*ray.z,0.,1.);
  float u=clamp(.49+.42*ray.w+.13*fold.z,0.,1.);
  float mist=exp(-abs(uv.y-.079)*5.81)*(.27+.91*u);
  vec3 c=mix(vec3(.002,.004,.011),vec3(.003,.024,.032),u)*(.573+.43*v);
  c+=mix(vec3(.047,.019,.044),vec3(.016,.037,.092),v)*mist;
  c+=vec3(.003,.015,.021)*smoothstep(.51,.811,v);
  // A clear winter night: blue overhead, a last green light over the woods.
  float up=max(0.,uv.y);
  c=c*1.5+mix(vec3(.012,.05,.075),vec3(.004,.009,.03),smoothstep(0.,.42,up))*(1.+.5*v);
  gl_FragColor=vec4(c,1.);
}
`;

function* hall(w, rng) {
  const b = new Parts(w, w.seed ^ 713);
  const mat = shader(w.uniforms, stageVertex, stageFragment, { side: T.BackSide, depthWrite: false });
  w.scene.add(noCull(new T.SphereGeometry(1, 36, 26), mat, 11));
  for (let i = 0; i < 900; i++) {
    const site = w.models.nets.village.sample(rng, 0.2);
    const a = rng() * TAU + 0.29 * site[5],
      r = 44 + 8 * rng(),
      y = 6 + 34 * rng();
    b.glow(
      r * Math.sin(a),
      y,
      r * Math.cos(a),
      0.12 + 0.55 * rng() ** 5,
      i % 6 ? 0xa9c4ff : 0xffd6a0,
      1.1 + 0.5 * site[2],
      a + 103 * rng(),
      i % 23 === 0 ? 0.84 : 0
    );
  }
  // A frozen pond in the woods. The trees stand all around it.
  yield;
  for (let i = 0; i < 150; i++) {
    if (i % 25 === 24) yield;
    const site = w.models.nets.village.sample(rng, 0.22);
    const a = ((i + 0.4 * site[3]) * TAU) / 150,
      far = i % 3;
    const r = 23 + 4.2 * far + 1.4 * site[4];
    fir(b, r * Math.sin(a), 0.2 + 0.25 * far, r * Math.cos(a), 2.5 + 0.95 * far + 1.1 * site[1], {
      detail: 0,
      broad: 0.235,
    });
  }
  yield;
  for (let i = 0; i < 26; i++) {
    const a = (i * TAU) / 26;
    b.ball(snow, 25 * Math.sin(a), -0.35, 25 * Math.cos(a), 4.6, 1.05, 4.2, null, 20);
  }
  // Lights that were blown over the ice.
  for (let i = 0; i < 620; i++) {
    const a = rng() * TAU,
      r = 2.9 + 11 * rng() ** 1.6;
    b.glow(
      r * Math.sin(a),
      0.05 + 0.05 * rng(),
      r * Math.cos(a),
      0.05 + 0.13 * rng(),
      i % 5 === 0 ? ICE : CANDLE,
      0.45 + 0.8 * rng(),
      rng() * 60,
      i % 15 === 0 ? 0.817 : 0
    );
  }
  yield;
  b.bake();
  yield;
  const crown = new Parts(w);
  star(crown, 0, 0, 0, 0.638, gold);
  for (let k = 0; k < 512; k++) {
    const [x, y] = w.models.nets.star.sample(rng, 0.073);
    crown.glow(
      x * 0.824,
      y * 0.824,
      0.076,
      0.091 + 0.155 * rng(),
      CANDLE,
      1.348,
      k * 0.276,
      k % 9 === 0 ? 1 : 0
    );
  }
  crown.glow(0, 0, 0.031, 3.486, 0xff8f20, 1.096, 0, 0.819);
  const topper = crown.bake();
  topper.position.set(0, 8.079, 0);
  return topper;
}

export const illumination = gradual(function* (models, seed, showTitle = true, edition) {
  const w = world(models, {
    seed,
    fields: { village: 2, frost: 10, swell: 16, veil: 8, bough: 64, filament: 64, lace: 16 },
    sky: 0x5f7fa8,
    fill: 0x2a3354,
    light: 0x40546f,
    dir: [0.04, 0.93, -0.57],
    fog: 0x0a1a38,
    fade: [15, 30],
  });
  const rng = random(seed ^ 77721);
  const vectors = (n) => Array.from({ length: n }, () => new T.Vector4(-218, 0, 0, 1));
  const arcs = vectors(16),
    waves = vectors(6);
  const controls = {
    arcs: uniform(arcs),
    waves: uniform(waves),
    spin: uniform(0),
    front: uniform(null),
    moods: uniform(null),
    stag: uniform(new T.Vector2()),
    shine: uniform(0),
    flutter: uniform(0),
  };
  yield;
  const deer = new Lightdeer(w);
  yield;
  const winding = new Winding(deer);
  controls.front.value = winding.front;
  controls.moods.value = winding.moods;
  yield* canopy(w, controls, rng);
  yield;
  const topper = yield* hall(w, rng);
  yield;
  const ice = lake(w, { level: 0, z: 0, depth: 130, waves: 0.282, tint: 0x040a1c });
  // The mirror ends at the edges of the picture, and the ice must not show it.
  ice.fragmentShader = ice.fragmentShader.replace('smoothstep(.0,.033,min(edge.x,edge.y))', '1.');
  snowfall(w, { count: 1124, size: 1.16, speed: 0.531, tint: 0xc6bede });
  const born = [-10, -10, -10, -10];
  function fly(j, now, level) {
    const start = 4 * j;
    const p = models.nets.flight.sample(rng, 0.423);
    const a = rng() * TAU;
    const y0 = 1.1 + 5.306 * rng(),
      y1 = 0.93 + 6.674 * rng();
    const len = 2.338 + rng() * 3.271 - 0.892 * level;
    const side = rng() < 0.5 ? -1 : 1;
    const r = 3.684 - y0 * 0.426;
    const ox = r * Math.sin(a),
      oz = r * Math.cos(a);
    arcs[start].set(ox, y0, oz, now);
    arcs[start + 1].set(
      ox + side * (3.821 + 3.435 * p[0]),
      clamp(y0 + 6.5 * p[1], 0.63, 9.834),
      2.871 * p[2],
      len
    );
    arcs[start + 2].set(
      6.865 * p[6] + side * 0.956,
      clamp(y1 + 5.89 * p[7], 0.981, 9.99),
      5.122 * p[8],
      rng()
    );
    arcs[start + 3].set(
      (3.591 - y1 * 0.439) * Math.sin(a + 2.34),
      y1,
      (3.591 - y1 * 0.439) * Math.cos(a + 2.34),
      rng() * 0.611
    );
    born[j] = now + len * 1.349 + 0.673 * rng();
  }
  for (let j = 0; j < 4; j++) fly(j, -j * 0.696, 0);
  let cursor = 0,
    wait = 0.24,
    flutter = 0,
    spin = rng() * TAU;
  let path = w.director[5] < 0 ? -1 : 1;
  const from = w.director[0] * Math.PI + w.layout[7];
  const crest = edition?.name === 'musicbox' ? models.nets.carol.table() : null;
  yield;
  const title = showTitle ? inscription(w, undefined, false, crest) : null;
  yield;
  const travel = random(seed ^ 0x90c577);
  let start = 0,
    duration = 36,
    framing = w.director,
    side = 0,
    entering = true;
  w.begin = (at = 0, length = 36) => {
    start = at;
    duration = length;
    framing = models.nets.flight.sample(travel, 0.291);
    path = w.take.shot[4] + framing[5] < 0 ? -1 : 1;
    side = side ? -side : framing[3] < 0 ? -1 : 1;
    entering = true;
  };
  w.begin();
  let offset = 0,
    turn = 0,
    mood = (Math.floor(rng() * 3) * TAU) / 3,
    pause = 0;
  winding.begin(mood);
  const nextMood = () => (mood += ((w.take.shot[7] < 0 ? -1 : 1) * TAU) / 3);
  // The rarest sight waits until the tree is whole.
  const punch = [0, 0, 0, 0];
  w.simulations.push((dt, air) => {
    punch[0] = air.accent.body;
    punch[1] = air.accent.glint;
    punch[3] = air.pulse;
  });
  const hint = omens(
    { uniforms: w.uniforms, simulations: w.simulations, meter: { response: { punch } } },
    { rest: 75, first: 14 }
  );
  const vision = 11.5;
  let seen = 0,
    crowned = -1;
  w.simulations.push((dt, air, t) => {
    for (let i = 0; i < 4; i++) if (t >= born[i]) fly(i, t, air.level);
    wait -= dt;
    deer.step(dt, air);
    winding.step(dt, air);
    if (crowned >= 0) {
      crowned += dt;
      if (crowned > vision) {
        // Then he runs again before the stag may return.
        crowned = -1;
        pause = 7;
      }
    } else if (winding.resting) {
      pause += dt;
      const top = winding.way > 0;
      if (top && pause > 1.6 && pause < 6.5 && hint.value.z > seen) {
        seen = hint.value.z;
        crowned = 0;
      } else if (pause > (top ? 6.5 : 2.2) || (air.accent.fresh && pause > (top ? 4 : 1))) {
        // He goes on with the beat, and the colors go with him.
        if (top) winding.descend(nextMood());
        else winding.ascend(nextMood());
        pause = 0;
      }
    }
    if (air.accent.fresh || wait <= 0) {
      const p = models.nets.draft.sample(rng, 0.34);
      waves[cursor].set(
        t,
        0.747 + 0.273 * air.pulse,
        air.accent.fresh ? 0.5 + air.accent.code[9] * 0.477 : clamp(0.5 + p[3] * 0.56),
        0.437 + 0.226 * p[1] + 0.217 * air.level
      );
      cursor = (cursor + 1) % waves.length;
      wait = 1.096 + 2.56 * rng();
      flutter = clamp(flutter + 0.064 + 0.026 * air.pulse, 0, 0.146);
    }
    flutter *= Math.exp(-dt * 1.751);
    spin += dt * (0.413 + 0.891 * air.level + 0.213 * air.rotation + 0.264 * air.response[10]);
    offset += dt * (0.198 + 0.058 * air.rotation + 0.127 * air.level);
    turn += path * dt * (0.127 + 0.04 * air.energy + 0.055 * w.take.shot[11]);
  });
  // The crown moves across the picture as the camera circles. A song title
  // keeps to the wider piece of sky beside it.
  const crown = new T.Vector3(),
    foot = new T.Vector3(),
    head = new T.Vector3();
  let wing = 1;
  w.perch = (k) => {
    if (k === 0) {
      crown.set(0, 8.079, 0).project(w.camera);
      if (crown.x * wing > 0.24) wing = -wing;
    }
    // A tall picture has no room beside the star, only above it.
    const above = w.camera.aspect < 1;
    const near = clamp(crown.x * wing, -0.6, 0.24) + 0.21;
    const x = above ? 1.84 * (k - 0.5) : wing * mix(near, 0.93, wing > 0 ? k : 1 - k);
    foot.set(x, above ? 0.85 : 0.58, 0.5).unproject(w.camera);
    head.set(x, above ? 0.96 : 0.78, 0.5).unproject(w.camera);
    return [foot, head];
  };
  w.bloom = bloom.illumination;
  w.exposure = 0.781;
  const stag = controls.stag.value;
  w.hero = () => ({ at: [0, 4.4, 0], radius: 4, turn: 0.119 * spin });
  w.updates.push((t) => {
    const progress = clamp((t - start) / duration);
    const q = progress + 0.119 * w.take.verse[9] * Math.sin(Math.PI * progress);
    // Come out of the branches, circle the whole tree while the lights
    // write their message, skim the lake, then come round the other side.
    const wide = smooth(0, 0.21, q);
    const pass = smooth(0.674, 0.847, q) * (1 - smooth(0.855, 1, q));
    const arc = Math.sin(Math.PI * q);
    const lens = w.take.shot;
    const a = from + turn + 0.491 * framing[0] * arc + 0.314 * pass * framing[1] + 0.3 * lens[7];
    const portrait = w.camera.aspect < 1.21;
    const distance = portrait ? Math.max(20.43, 11.37 / w.camera.aspect) : 14.268;
    const full = distance + 1.23 * lens[6] + 0.673 * Math.sin(0.558 * offset + 0.978) + 0.512 * framing[6];
    // Open on the animal alone, low over the ice, and draw back as the tree grows.
    const r = mix(mix(8.3 + 0.8 * framing[2], full, wide), 9.376 + 1.351 * framing[7], pass);
    const height =
      4.269 + 1.682 * lens[5] + 2.823 * Math.cos(q * TAU + framing[8] * 2.43) + 1.916 * framing[4];
    const dive = smooth(-0.44, 0.7, w.take.verse[7]);
    const y = mix(mix(1.9 + 0.5 * framing[1], height, wide), 1.529 + 0.915 * framing[9] + 5.01 * dive, pass);
    w.clarity.value = clamp((4.9 - y) / 4);
    const focus = mix(mix(1.75, 4.192, wide), 3.382 + 0.867 * framing[10], pass);
    w.look(
      [r * Math.sin(a), Math.max(0.917, y), r * Math.cos(a)],
      [0, focus, 0],
      42.316 + 0.682 * framing[11]
    );
    w.titleState = title?.(t, q, side);
    if (entering) {
      // He starts on the near side and comes across the picture.
      spin = (a - 0.75 - lane.angle(0.012, 0)) / 0.548;
      winding.begin(mood);
      entering = false;
      pause = 0;
      crowned = -1;
      stag.x = 0;
      stag.y = a;
    }
    winding.show(spin);
    stag.x = crowned < 0 ? 0 : smooth(0, 2.6, crowned) * (1 - smooth(vision - 2.4, vision, crowned));
    if (stag.x < 0.02) stag.y = a - 0.62;
    else stag.y = a - 0.62 * Math.cos(0.5 * crowned);
    // He is swallowed by the light he runs into.
    const flare = winding.phase === 'rest' && winding.way > 0 ? Math.exp(-1.6 * winding.age) : 0;
    topper.rotation.y = a + 0.315 * Math.sin(offset);
    topper.rotation.x = 0.054 * Math.cos(offset * 1.729) + 0.47 * Math.atan2(8 - y, r);
    topper.scale.setScalar(
      winding.star * (0.946 + 0.043 * Math.sin(offset * 3.2) + w.air.pulse * 0.041 + 0.55 * flare)
    );
    topper.visible = winding.star > 0.01;
    controls.spin.value = spin;
    controls.shine.value = w.air.sparkle;
    controls.flutter.value = flutter;
  });
  return w;
});
