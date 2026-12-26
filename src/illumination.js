import { gradual } from './gradual.js';
import * as T from 'three';
import { Parts, gold, snow, star, CANDLE, ICE } from './craft.js';
import { fieldsGLSL } from './neural.js';
import { world, uniform, shader, noCull, additive } from './world.js';
import { bloom } from './lighting.js';
import { accents, noiseGLSL } from './shaders.js';
import { lake, snowfall } from './weather.js';
import { random, clamp, TAU, mix, smooth } from './random.js';
import { inscription } from './inscription.js';
import { framing as cardAt, playerInset } from './greetings.js';
import { dreamGLSL, figures, omens } from './radio/dream.js';
import { fir } from './greens.js';
import { lightdeer, Winding, lane } from './lightdeer.js';
import { bodies, controls as herdControls, evergreen, pools, powder, sparkFragment } from './firdeer.js';
import { Procession } from './procession.js';
import { deerStrides } from './deer-stride.js';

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
    solid ? { transparent: true, depthWrite: false } : additive,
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

// The woods answer. Once the star is lit, garlands come on round the shore.
const groveVertex = /* glsl */ `
${accents}
uniform float clock,pixels,wave;
uniform vec2 moods;
uniform vec4 sound;
uniform float bands[12];
attribute vec4 bulb; // way round the shore from the first tree, height, two of chance
varying vec4 tint;
varying float glitter;
void main(){
  vec4 eye=viewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*eye;
  float on=smoothstep(0.,.35,wave-3.*bulb.x-.8*bulb.y-.25*bulb.z);
  float fresh=on*exp(-3.*max(0.,wave-3.*bulb.x-.8*bulb.y));
  vec3 q=smoothstep(vec3(-.27),vec3(.81),vec3(cos(moods.y),cos(moods.y-2.094395),cos(moods.y+2.094395)));
  vec3 leaf=(vec3(.05,1.,.3)*q.r+vec3(1.,.42,.06)*q.g+vec3(.08,.45,1.)*q.b)/max(.001,q.r+q.g+q.b);
  vec3 berry=(vec3(1.,.03,.04)*q.r+vec3(1.,.8,.45)*q.g+vec3(.6,.9,1.)*q.b)/max(.001,q.r+q.g+q.b);
  vec3 c=bulb.w<.4?leaf:bulb.w<.72?berry:vec3(1.,.62,.2);
  float beat=.55+.45*sin(clock*(1.2+bulb.z)+40.*bulb.w)+1.1*bands[int(bulb.z*11.9)];
  glitter=.3*bulb.z;
  tint=vec4(c*on*(.95*beat+2.6*fresh+.7*strike.y*bulb.z),0.);
  gl_PointSize=max(1.,(.2+.17*bulb.z)*pixels*projectionMatrix[1].y/(2.*max(1.,-eye.z)));
}
`;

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
uniform float clock,aurora;
uniform vec4 strike;
// One sheet of northern light: a sharp lower hem that wanders, and rays that
// stand on it.
vec3 sheet(vec2 way,float up,float foot,float k,float t){
  vec2 p=way*k;
  float fold=noise(p*1.3+vec2(t,-.6*t))+.5*noise(p*3.1-vec2(.8*t,t));
  float over=up-foot-.17*(fold-.75);
  float ray=noise(way*k*17.+vec2(2.*t,-t))*.65+noise(way*k*43.-vec2(t,3.*t))*.35;
  float band=.3+.7*smoothstep(.15,.9,noise(p*.9+vec2(-.7*t,.4*t)+7.));
  float veil=smoothstep(-.035,.05,over)*exp(-max(0.,over)*mix(9.,3.6,ray))*(.25+1.1*ray*ray);
  vec3 c=mix(vec3(.05,.85,.42),vec3(.05,.42,.62),smoothstep(.02,.2,over));
  c=mix(c,vec3(.5,.13,.62),smoothstep(.13,.42,over));
  return c*veil*band;
}
// Stars in the squares of a net, each away from the edge of its own.
vec3 stars(vec2 p,float rare){
  vec2 id=floor(p),q=fract(p)-.5;
  float s=hash21(id);
  q-=.6*(vec2(hash21(id+3.7),hash21(id+9.1))-.5);
  float r=dot(q,q);
  float on=smoothstep(rare,1.,s)*(.75+.25*sin(clock*(.7+s)+90.*s));
  return mix(vec3(.62,.78,1.),vec3(1.,.85,.66),step(.8,fract(s*57.)))*on*(1.9*exp(-r*900.)+.07*exp(-r*60.));
}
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
  // Quiet curtains over the woods, so that no part of the sky is only dark.
  float curtain=smoothstep(.07,.2+.1*fold.y,up)*exp(-up*3.2)*clamp(.5+.6*fold.w,0.,1.)*(.55+.45*ray.y);
  c+=.6*curtain*mix(vec3(.012,.2,.15),vec3(.11,.05,.2),smoothstep(.15,.5,up+.12*ray.x));
  vec2 way=normalize(n.xz+1e-5);
  // The milky way, and more stars in it than beside it.
  float across=dot(n,normalize(vec3(.62,.5,-.4)));
  float dust=fbm(n.xz*5.+n.y*4.);
  float milk=exp(-across*across*26.)*smoothstep(.05,.3,up);
  c+=milk*mix(vec3(.02,.035,.075),vec3(.1,.085,.12),dust)*(.3+1.3*dust*dust);
  vec2 net=vec2(uv.x*24.19155,uv.y*25.);
  c+=(stars(net,.72-.2*milk)+.8*stars(net*2.+.5,.8-.3*milk))*smoothstep(.06,.24,up);
  vec3 lights=sheet(way,up,.17,1.,.05*clock)+.75*sheet(way.yx,up,.3,1.35,.04*clock+4.);
  c+=lights*aurora*(1.+.3*strike.y);
  gl_FragColor=vec4(c,1.);
}
`;

function* hall(w, rng, control, aurora) {
  const b = new Parts(w, w.seed ^ 713);
  const mat = shader({ ...w.uniforms, aurora }, stageVertex, stageFragment, {
    side: T.BackSide,
    depthWrite: false,
  });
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
      i % 23 === 0 ? 0.84 : 0,
    );
  }
  // A frozen pond in the woods. The trees stand all around it.
  yield;
  const bulbs = [],
    sites = [];
  const front = TAU * rng();
  for (let i = 0; i < 150; i++) {
    if (i % 25 === 24) yield;
    const site = w.models.nets.village.sample(rng, 0.22);
    const a = ((i + 0.4 * site[3]) * TAU) / 150,
      far = i % 3;
    const r = 26 + 4.2 * far + 1.4 * site[4];
    const tall = 2.8 + 0.95 * far + 1.1 * site[1];
    fir(b, r * Math.sin(a), 0.2 + 0.25 * far, r * Math.cos(a), tall, { detail: 0, broad: 0.235 });
    // Lights only where the pond can see them.
    const round = Math.abs(Math.atan2(Math.sin(a - front), Math.cos(a - front))) / Math.PI;
    for (let k = 0; k < 74; k++) {
      const up = 1 - (1 - (k + rng()) / 74) ** 0.6;
      const c = a + Math.PI + 2.6 * (rng() - 0.5),
        d = 0.25 * tall * (1 - up);
      sites.push(r * Math.sin(a) + d * Math.sin(c), 0.2 + 0.25 * far + tall * (0.14 + 0.84 * up));
      sites.push(r * Math.cos(a) + d * Math.cos(c));
      bulbs.push(round, up, rng(), rng());
    }
  }
  const grove = new T.BufferGeometry();
  grove.setAttribute('position', new T.Float32BufferAttribute(sites, 3));
  grove.setAttribute('bulb', new T.Float32BufferAttribute(bulbs, 4));
  const pixels = uniform(1080);
  const lights = new T.Points(
    grove,
    shader({ ...w.uniforms, ...control, pixels }, groveVertex, sparkFragment, additive),
  );
  lights.frustumCulled = false;
  lights.renderOrder = 4;
  const view = new T.Vector4();
  lights.onBeforeRender = (renderer) => (pixels.value = renderer.getCurrentViewport(view).w);
  w.scene.add(lights);
  yield;
  for (let i = 0; i < 26; i++) {
    const a = (i * TAU) / 26;
    b.ball(snow, 28 * Math.sin(a), -0.35, 28 * Math.cos(a), 5.1, 1.05, 4.2, null, 20);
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
      i % 15 === 0 ? 0.817 : 0,
    );
  }
  yield;
  yield* b.baking();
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
      k % 9 === 0 ? 1 : 0,
    );
  }
  crown.glow(0, 0, 0.031, 3.486, 0xff8f20, 1.096, 0, 0.819);
  const topper = crown.bake();
  topper.position.set(0, 8.079, 0);
  return topper;
}

const tones = [
  [0.78, 0.98, 0.7],
  [1.2, 0.84, 0.5],
  [0.5, 0.78, 1.15],
];

export const illumination = gradual(function* (models, seed, showTitle = true, edition) {
  const w = yield* world.steps(models, {
    seed,
    fields: { village: 2, frost: 10, swell: 16, veil: 8, bough: 64, filament: 64, lace: 16 },
    sky: 0x5f7fa8,
    fill: 0x2a3354,
    light: 0x40546f,
    dir: [0.04, 0.93, -0.57],
    fog: 0x0a1a38,
    fade: [18, 34],
  });
  const rng = random(seed ^ 77721);
  const waves = Array.from({ length: 6 }, () => new T.Vector4(-218, 0, 0, 1));
  const own = herdControls();
  const controls = {
    ...own,
    waves: uniform(waves),
    front: uniform(null),
    moods: uniform(null),
    shine: uniform(0),
  };
  const wave = uniform(0),
    aurora = uniform(0.5);
  yield;
  const runner = yield* lightdeer(w);
  yield;
  const winding = new Winding(runner);
  controls.front.value = winding.front;
  controls.moods.value = winding.moods;
  const strides = deerStrides(w.gaits);
  const procession = new Procession(own, edition?.days ?? 3, seed, strides);
  const great = procession.deer[0];
  yield* evergreen(w, controls, seed);
  yield;
  const herd = yield* bodies(w, own, seed);
  const shake = powder(w, own, seed);
  pools(w, own);
  yield;
  const topper = yield* hall(w, rng, { moods: controls.moods, wave }, aurora);
  yield;
  const ice = lake(w, { level: 0, z: 0, depth: 130, waves: 0.282, tint: 0x040a1c, samples: 4 });
  w.mirrorScale = 0.6;
  w.still.value = 0.8;
  // The mirror ends at the edges of the picture, and the ice must not show it.
  ice.fragmentShader = ice.fragmentShader.replace('smoothstep(.0,.033,min(edge.x,edge.y))', '1.');
  snowfall(w, { count: 1124, size: 1.16, speed: 0.531, tint: 0xc6bede });
  let cursor = 0,
    wait = 0.24;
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
    path = 1,
    stand = from, // where the camera stands while he is up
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
    drift = [0, 0, 0], // of the camera round the dance: before a step, after it, pace
    spin = 0,
    mood = (Math.floor(rng() * 3) * TAU) / 3,
    pause = 0,
    tired = 0; // passes of the tree before he wakes again
  winding.begin(mood);
  const nextMood = () => (mood += ((w.take.shot[7] < 0 ? -1 : 1) * TAU) / 3);
  // On a rare peak in the music he will fly.
  const punch = [0, 0, 0, 0];
  w.simulations.push((dt, air) => {
    punch[0] = air.accent.body;
    punch[1] = air.accent.glint;
    punch[3] = air.pulse;
  });
  const hint = omens(
    { uniforms: w.uniforms, simulations: w.simulations, meter: { response: { punch } } },
    { rest: 75, first: 30 },
  );
  let seen = 0,
    settle = -1; // seconds since the tree began to turn towards its course
  let rate = 0,
    turned = [0, 0];
  let was = { h: 0, age: 0, spin: 0, phase: '' };
  w.simulations.push((dt, air, t) => {
    was = { h: winding.h, age: winding.age, spin, phase: winding.phase };
    wait -= dt;
    winding.step(dt, air);
    wave.value = winding.stands ? wave.value + dt : 0;
    const age = t - start;
    const going = !procession.awake && settle < 0 && age > duration + 1;
    drift[2] += ((going ? (still ? 0.01 : 0.05) * path : 0) - drift[2]) * (1 - Math.exp(-dt));
    drift = [drift[1], drift[1] + dt * drift[2], drift[2]];
    // The stag finishes lighting the tree in all weather. Let it stand
    // in silence. The first accent calls the calves and another wakes it.
    const cue = air.accent.fresh && air.level > 0.035;
    if (procession.sprung === Infinity && age > 0.27 * duration && cue) procession.sprout(t);
    if (procession.awake) pause = 0;
    else if (winding.resting) {
      pause += dt;
      const top = winding.way > 0;
      if (top && !tired) {
        if (settle < 0) settle = 0;
        const due = age > 0.385 * duration && settle > 3 && !procession.dancing;
        if (due && cue && t > procession.sprung + 3) {
          procession.wake(t, clamp(duration / 37, 0.86, 1.1));
          spin = was.spin = turned[0] = turned[1] = rate = 0;
          tired = 1;
        }
      } else if (pause > (top ? 2.8 : 2.2) || (air.accent.fresh && pause > (top ? 1.8 : 1))) {
        // He goes on with the beat, and the colors go with him.
        if (top) {
          winding.descend(nextMood());
          procession.dance(t);
        } else {
          tired = 0;
          winding.ascend(nextMood());
        }
        pause = 0;
      }
    }
    if (air.accent.fresh || wait <= 0) {
      const p = models.nets.draft.sample(rng, 0.34);
      waves[cursor].set(
        t,
        0.22 + 0.52 * smooth(0.03, 0.22, air.level) + 0.273 * air.pulse,
        air.accent.fresh ? 0.5 + air.accent.code[9] * 0.477 : clamp(0.5 + p[3] * 0.56),
        0.437 + 0.226 * p[1] + 0.217 * air.level,
      );
      cursor = (cursor + 1) % waves.length;
      wait = 1.096 + 2.56 * rng() + 3 * (1 - smooth(0.03, 0.22, air.level));
    }
    offset += dt * (0.198 + 0.058 * air.rotation + 0.127 * air.level);
    rate += (0.2 + 0.4 * air.level + 0.1 * air.rotation - rate) * (1 - Math.exp(-dt));
    if (settle < 0) spin += procession.awake ? 0 : rate * dt;
    else {
      // The tree comes to rest facing the way he will go.
      if (!settle) {
        const back = procession.aim(!still && hint.value.z > seen, view(age) + drift[1]);
        spin += back;
        was.spin += back;
        seen = hint.value.z;
        turned = [spin, Math.round((spin + 0.6) / TAU) * TAU - spin];
      }
      settle += dt;
      spin = turned[0] + turned[1] * smooth(0, 3, settle);
      if (procession.awake) settle = -1;
    }
  });
  // Come round to him while he winds the tree, stand almost still while it
  // walks, and go round slowly for the dance.
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const view = (age) =>
    stand -
    (still ? 0.3 : 1.15) * path * (1 - smooth(0, 0.36 * duration, age)) ** 1.5 +
    0.1 * Math.sin(0.13 * age + framing[0]);
  // The crown moves across the picture as the camera circles. A song title
  // keeps to the wider piece of sky beside it.
  const crown = new T.Vector3(),
    foot = new T.Vector3(),
    head = new T.Vector3();
  let wing = 1;
  w.perch = (k) => {
    if (k === 0) {
      crown.copy(topper.position).project(w.camera);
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
  w.exposure = 0.9;
  w.hero = () => ({ at: [great.x, great.y + 4.4, great.z], radius: 4, turn: great.yaw });
  w.updates.push((t, fraction) => {
    const age = t - start;
    if (entering) {
      // Every visit sees him from another side.
      stand += 0.4 + rng() * 2.4;
      procession.begin(stand, side);
      // He starts on the near side and comes across the picture.
      spin = view(0) - 0.75 - lane.angle(0.012, 0) - great.yaw;
      winding.begin(mood);
      was.phase = '';
      entering = false;
      drift = [0, 0, 0];
      pause = tired = wave.value = 0;
      settle = -1;
    }
    const a = view(age) + mix(drift[0], drift[1], fraction);
    const q = clamp(age / duration);
    const lens = w.take.shot;
    great.grown = winding.stands ? 1 : mix(0.24, 1, smooth(-0.05, 0.95, winding.h));
    great.turn = mix(was.phase ? was.spin : spin, spin, fraction);
    procession.update(t);
    herd(procession.deer);
    shake(procession.shaking(t), great);
    // Open on the animal alone, low over the ice, and draw back as the tree
    // grows. Make room for the great one, and more when he flies.
    const wide = smooth(0, 0.22, q);
    const up = procession.stature(t),
      high = procession.height(t);
    const portrait = w.camera.aspect < 1.21;
    // The whole tree on his head must stay in the picture.
    const tall = Math.max(0, great.top - great.y - 8.35) + 1.4 * great.kneel;
    const full =
      (portrait ? Math.max(20.43, 12.6 / w.camera.aspect) : 16.6) +
      0.7 * lens[6] +
      1.5 * tall +
      (portrait ? 0 : procession.many > 5 ? 1.5 : 0.4) * procession.room(t);
    const [x, z] = procession.focus(t);
    // Never back into the woods on the shore.
    const shore = 23.4 - x * Math.sin(a) - z * Math.cos(a);
    const r = Math.min(shore, mix(8.3 + 0.8 * framing[2], full + 1.7 * up, wide) + 1.6 * high);
    const eye = mix(1.9 + 0.5 * framing[1], mix(3.3 + 0.9 * framing[4], 2.5, up), wide) + 0.1 * high;
    const focus = mix(1.75, 3.5 + 0.45 * up, wide) + 0.56 * high + 0.42 * tall;
    w.clarity.value = clamp((4.9 - eye) / 4);
    w.look([x + r * Math.sin(a), eye, z + r * Math.cos(a)], [x, focus, z], 42.3 + 0.7 * framing[11]);
    // The words stand in the sky, clear of everything that stands on the ice.
    const inset = playerInset(w.viewer),
      aspect = w.camera.aspect;
    const card = aspect < 1.21 ? undefined : { ...cardAt(aspect, side, inset), y: inset ? 0.55 : 0.61 };
    w.titleState = title?.(t, q, side, card);
    if (card) {
      // The young ones need the same half of the picture as the words.
      const share = side * (w.titleState?.balance ?? 0),
        room = procession.wing * procession.room(t);
      const shift = Math.abs(room) > Math.abs(share) ? room : share;
      w.camera.setViewOffset(
        1000 * aspect,
        1000,
        Math.abs(card.shiftX) * shift * 1000 * aspect,
        0,
        1000 * aspect,
        1000,
      );
    }
    // Most light in the sky over the empty lake, and again when he stands up.
    aurora.value = 0.38 + 0.52 * (1 - smooth(0.12, 0.34, q)) + 0.4 * up;
    winding.show(fraction, was, great);
    topper.position.copy(great.star);
    // He is swallowed by the light he runs into.
    const flare = winding.phase === 'rest' && winding.way > 0 ? Math.exp(-1.6 * winding.age) : 0;
    topper.rotation.y = a + 0.315 * Math.sin(offset);
    topper.rotation.x = 0.054 * Math.cos(offset * 1.729) + 0.47 * Math.atan2(8 - eye, r);
    topper.scale.setScalar(
      winding.star * (0.946 + 0.043 * Math.sin(offset * 3.2) + w.air.pulse * 0.041 + 0.55 * flare),
    );
    topper.visible = winding.star > 0.01;
    const share = tones.map((_, k) => smooth(-0.27, 0.81, Math.cos(winding.moods.y - (k * TAU) / 3)));
    const sum = share[0] + share[1] + share[2] || 1;
    const lit = winding.stands ? 1 : 0.1 + 0.9 * clamp(winding.h);
    own.glowing.value.setRGB(
      ...[0, 1, 2].map((c) => (lit * tones.reduce((v, tone, k) => v + tone[c] * share[k], 0)) / sum),
    );
    controls.shine.value = w.air.sparkle;
  });
  const { dispose } = w;
  w.dispose = () => {
    strides.table.dispose();
    dispose?.call(w);
  };
  return w;
});
