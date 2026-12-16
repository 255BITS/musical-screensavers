import * as T from 'three';
import { Parts, gold, star, CANDLE, ICE } from './craft.js';
import { NeuralField } from './neural.js';
import { world, uniform, shader, noCull, additive } from './world.js';
import { noiseGLSL } from './shaders.js';
import { lake, snowfall } from './weather.js';
import { sparks } from './lights.js';
import { random, clamp, TAU } from './random.js';

const starlight = /* glsl */ `
uniform float clock,spin,windShift,pixels,mood,shine,flutter;
uniform vec4 sound;
uniform float bands[12];
uniform vec4 waves[6];
uniform vec4 arcs[16];
uniform highp sampler2D needlesA,needlesB,strandA,strandB;
attribute vec4 randoms;
varying vec4 tint;
varying float glitter;
const float TAU=6.283185307;
vec3 ring(float a,float r,float y){return vec3(sin(a)*r,y,cos(a)*r);}
float sat(float a){return clamp(a,0.,1.);}
vec3 palette(vec3 green,vec3 champagne,vec3 winter){
  vec3 q=vec3(cos(mood),cos(mood-2.094395),cos(mood+2.094395));
  q=smoothstep(vec3(-.27),vec3(.81),q);
  return (green*q.r+champagne*q.g+winter*q.b)/max(.001,dot(q,vec3(1.)));
}
void main(){
  int index=gl_VertexID;
  int row=(index*607+49)%8192;
  ivec2 uv=ivec2(row%128,row/128);
  float phase=randoms.w;
  vec3 center;
  float size,energy;
  vec3 amber=vec3(1.,.343,.033);
  vec3 candle=vec3(1.,.764,.315);
  vec3 accent=palette(vec3(.94,.013,.027),vec3(1.,.265,.013),vec3(.163,.545,1.));
  vec3 col;
  float star=pow(max(0.,sin(phase*391.+clock*(1.16+phase))),30.);
  float spark=.64+.29*sin(71.*phase+clock*2.384)+.095*cos(randoms.y*251.+clock*4.47);
  if(index<61440){
    bool tree=index<49152;
    vec4 a=tree?texelFetch(needlesA,uv,0):texelFetch(strandA,uv,0);
    vec4 b=tree?texelFetch(needlesB,uv,0):texelFetch(strandB,uv,0);
    float h=tree?randoms.y:fract(randoms.y+.0197*spin);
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
    float r=(3.046-2.952*h)*(1.+.063*sound.x+.126*impulse+.084*band);
    float y=.974+6.747*h;
    if(tree){
      // 128 different boughs. The learned local curve of each needle
      // determines its position, its response to air and its frost.
      float u=clamp(.512+a.x*.466,.069,1.039);
      r*=randoms.z;
      float reach=u*r;
      float drift=(flutter+.248*band)*u*u;
      float phi=randoms.x+spin*.119+.057*windShift*u*b.z+.066*impulse*b.x+drift*.264;
      float offset=a.y*r*.376;
      float sag=a.z*(.721-.392*h);
      float sway=(.031+.021*b.y)*u*sin(clock*1.97+phi*5.29+h*3.18);
      y+=sag+.141*impulse*u+sway;
      center=ring(phi,reach+drift*.63,y)+ring(phi+1.570796,offset,0.);
      center.y+=drift*(.398+.241*b.x);
      vec3 leaf=palette(vec3(.009,.414,.136),vec3(1.,.331,.023),vec3(.037,.339,.878));
      leaf=mix(leaf,palette(vec3(.158,1.,.454),vec3(1.,.811,.437),vec3(.261,1.,.95)),sat(.38+.67*a.w));
      col=mix(leaf,candle,smoothstep(.776,1.,phase)*.762);
      col=mix(col,candle,impulse*.41);
      col=mix(col,accent,smoothstep(.956,.991,phase));
      float point=sat(.49+.65*b.w+.113*b.x);
      energy=(.47+.989*point)*(.563+.487*spark)*(.53+.531*u)*(1.+.76*impulse);
      energy*=.049+smoothstep(.46,.97,phase)*.187;
      size=.029+.035*point+.026*phase;
      if(phase>.982){size*=1.657;energy*=3.879;}
      star*=smoothstep(.615,1.,phase);
    }else{
      float lane=randoms.x;
      float tilt=spin*.548+TAU*(5.46*h-1.004*h*h+.496*lane);
      float phi=tilt+.041*b.x+.028*a.z+.093*windShift+.052*sound.y;
      float spread=.078+.054*impulse+.034*sound.y;
      r+=.167+.059*cos(tilt*3.+h)+a.x*spread+flutter*(.712+.153*b.w);
      y+=.148*cos(phi*2.48+lane*4.)+a.y*spread+flutter*.19;
      center=ring(phi,r,y);
      col=mix(mix(amber,candle,.48+.53*b.y),accent,lane);
      col=mix(col,vec3(1.,.938,.679),.467*star+.258*impulse);
      size=.064+.081*randoms.z+.028*star;
      energy=(.464+.982*spark+.37*b.z)*(1.+.441*impulse)*smoothstep(0.,.041,h)*(1.-smoothstep(.96,1.,h));
      energy*=.079;
      star*=smoothstep(.511,1.,phase);
    }
    col=mix(col,vec3(1.,.648,.167),band*.246);
    size*=1.+.216*band;
    energy*=.964+.13*sound.z+.26*shine+.832*band;
  }else{
    // Four independent comet wakes. The live filament network supplies
    // velocities and cross sections, and flight supplies new destinations.
    vec4 a=texelFetch(strandA,uv,0),b=texelFetch(strandB,uv,0);
    int lane=(index%4)*4;
    vec4 v0=arcs[lane],v1=arcs[lane+1],v2=arcs[lane+2],v3=arcs[lane+3];
    float t=(clock-v0.w)/v1.w;
    float q=randoms.x*randoms.x;
    float u=clamp(t-q*(.357+a.w*.106),0.,1.);
    float s=1.-u;
    float scatter=.026+q*(.17+.27*randoms.z);
    center=s*s*s*v0.xyz+3.*s*s*u*v1.xyz+3.*s*u*u*v2.xyz+u*u*u*v3.xyz;
    center+=scatter*vec3(a.x,a.y,b.x);
    float fade=smoothstep(.001,.094,u)*(1.-smoothstep(.927,1.,u));
    vec3 comet=mix(vec3(.31,.69,1.),accent,v2.w);
    col=mix(candle,comet,clamp(v3.w+q*.44,0.,1.));
    energy=fade*(.188+.619*star)*(.27+.681*spark)*(1.-.76*q)*(1.+sound.z*.57);
    size=.043+.121*phase+.181*star*(1.-q);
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

function canopy(w, branch, filament, control, rng) {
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
  const px = uniform(1440);
  const mat = shader(
    {
      ...w.uniforms,
      ...control,
      pixels: px,
      needlesA: uniform(branch.output.textures[0]),
      needlesB: uniform(branch.output.textures[1]),
      strandA: uniform(filament.output.textures[0]),
      strandB: uniform(filament.output.textures[1]),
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
uniform float clock;
void main(){
  vec3 n=normalize(d);
  vec2 uv=vec2(atan(n.z,n.x),asin(clamp(n.y,-1.,1.)));
  float t=clock*.023;
  float v=fbm(n.xz*4.2+uv.y*1.118+vec2(-t,t*.37));
  float u=fbm(n.zx*3.5+vec2(uv.y*4.26-t*.3,uv.y));
  float mist=exp(-abs(uv.y-.079)*5.81)*(.27+.91*u);
  vec3 c=mix(vec3(.002,.004,.011),vec3(.003,.024,.032),u)*(.573+.43*v);
  c+=mix(vec3(.047,.019,.044),vec3(.016,.037,.092),v)*mist;
  c+=vec3(.003,.015,.021)*smoothstep(.51,.811,v);
  gl_FragColor=vec4(c,1.);
}
`;

function hall(w, rng) {
  const b = new Parts(w, w.seed ^ 713);
  const mat = shader(w.uniforms, stageVertex, stageFragment, { side: T.BackSide, depthWrite: false });
  w.scene.add(noCull(new T.SphereGeometry(1, 36, 26), mat, 11));
  // Distant lights are independent of the tree and maintain parallax
  // when the camera arcs through the scene.
  for (let i = 0; i < 3210; i++) {
    const a = rng() * TAU,
      r = 10.26 + 25 * rng(),
      y = 0.224 + 23 * rng() ** 3;
    const tint = [0xffb24e, 0x57449c, 0x238581, 0x3879b1, 0xefa147][i % 5];
    b.glow(
      r * Math.sin(a),
      y,
      r * Math.cos(a),
      0.056 + 1.34 * rng() ** 4,
      tint,
      0.216 + 0.674 * rng(),
      a + 103 * rng(),
      i % 29 === 0 ? 0.84 : 0
    );
  }
  for (let i = 0; i < 1017; i++) {
    const a = rng() * TAU,
      r = 2.62 + 7.71 * rng(),
      y = 0.061 + rng() ** 3 * 0.284;
    b.glow(
      r * Math.sin(a),
      y,
      r * Math.cos(a),
      0.074 + 0.211 * rng(),
      i % 5 === 0 ? ICE : CANDLE,
      0.479 + rng(),
      rng() * 60,
      i % 15 === 0 ? 0.817 : 0
    );
  }
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 801; i++) {
      const a = (i * TAU) / 801,
        r = 2.11 + 0.191 * j + 0.073 * Math.sin(3 * a + j);
      b.glow(
        Math.sin(a) * r,
        0.173 + 0.056 * Math.sin(a * 4 - j),
        Math.cos(a) * r,
        0.079 + rng() * 0.041,
        j === 2 ? 0xfa5223 : 0xffbc4e,
        0.49 + rng() * 0.46,
        12 * a
      );
    }
  b.bake();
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

export function illumination(models, seed) {
  const w = world(models, {
    seed,
    sky: 0x393647,
    fill: 0x311933,
    light: 0xffb347,
    dir: [0.04, 0.93, -0.57],
    fog: 0x03081b,
    fade: [13, 37],
  });
  const rng = random(seed ^ 77721);
  const branch = new NeuralField(models.nets.bough, seed ^ 618);
  const strand = new NeuralField(models.nets.filament, seed ^ 92);
  const vectors = (n) => Array.from({ length: n }, () => new T.Vector4(-218, 0, 0, 1));
  const arcs = vectors(16),
    waves = vectors(6);
  const controls = {
    arcs: uniform(arcs),
    waves: uniform(waves),
    spin: uniform(0),
    mood: uniform(0),
    shine: uniform(0),
    flutter: uniform(0),
  };
  canopy(w, branch, strand, controls, rng);
  const topper = hall(w, rng);
  lake(w, { level: 0, z: 0, depth: 103, waves: 0.282, tint: 0x040617 });
  snowfall(w, { count: 1124, size: 1.16, speed: 0.531, tint: 0xc6bede });
  let tested = false;
  w.generate = (renderer) => {
    branch.compute(renderer, w);
    strand.compute(renderer, w);
    if (MIDWINTER_METER && !tested) {
      tested = true;
      console.info('Midwinter GPU deviations', branch.check(renderer), strand.check(renderer));
    }
  };
  const born = [-10, -10, -10, -10];
  const burst = sparks(w, { seed: seed ^ 4321, max: 1236 });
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
    flare = 0,
    flutter = 0,
    spin = rng() * TAU;
  const path = rng() < 0.5 ? -1 : 1;
  const from = rng() * TAU;
  let offset = 0,
    turn = 0,
    mood = (Math.floor(rng() * 3) * TAU) / 3,
    goal = mood,
    change = 7.881 + rng() * 8;
  w.simulations.push((dt, air, t) => {
    for (let i = 0; i < 4; i++) if (t >= born[i]) fly(i, t, air.level);
    wait -= dt;
    change -= dt;
    if (change <= 0 || (air.justBeat && change < 1.46)) {
      goal += ((rng() < 0.5 ? -1 : 1) * TAU) / 3;
      change = 8.861 + rng() * 11.174;
    }
    mood += (goal - mood) * (1 - Math.exp(-dt * 0.689));
    if (air.justBeat || wait <= 0) {
      const p = models.nets.draft.sample(rng, 0.34);
      waves[cursor].set(
        t,
        0.747 + 0.273 * air.pulse,
        air.justBeat ? 0.03 : rng(),
        0.437 + 0.226 * p[1] + 0.217 * air.level
      );
      cursor = (cursor + 1) % waves.length;
      wait = 1.096 + 2.56 * rng();
      flutter = clamp(flutter + 0.198 + 0.08 * air.pulse, 0, 0.416);
      if (flare <= 0) {
        burst(
          t,
          Math.floor(104 + air.pulse * 117),
          [0, 8.086, 0],
          rng() > 0.173 ? CANDLE : ICE,
          1.558 + 0.991 * rng(),
          [0, 1.3, 0]
        );
        flare = 1.164 + rng() * 2.712;
      }
    }
    flare -= dt;
    flutter *= Math.exp(-dt * 1.751);
    spin += dt * (0.413 + 0.891 * air.level + 0.213 * air.rotation + 0.264 * air.response[10]);
    offset += dt * (0.198 + 0.058 * air.rotation + 0.127 * air.level);
    turn += path * dt * (0.127 + 0.04 * air.energy);
  });
  w.bloom = 0.214;
  w.exposure = 0.781;
  w.updates.push(() => {
    const a = from + turn;
    const r = 13.456 + 0.803 * Math.sin(0.558 * offset + 0.978);
    const y = 3.816 + 1.674 * Math.cos(offset * 0.674 + 0.941);
    w.look([r * Math.sin(a), y, r * Math.cos(a)], [0.129 * Math.cos(a), 4.089, 0], 41.78);
    topper.rotation.y = a + 0.315 * Math.sin(offset);
    topper.rotation.x = 0.048 * Math.cos(offset * 1.729);
    topper.scale.setScalar(0.946 + 0.043 * Math.sin(offset * 3.2) + w.air.pulse * 0.094);
    controls.mood.value = mood + w.air.response[11] * 0.27;
    controls.spin.value = spin;
    controls.shine.value = w.air.sparkle;
    controls.flutter.value = flutter;
  });
  return w;
}
