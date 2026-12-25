import * as T from 'three';
import { gradual } from '../gradual.js';
import { mix, smooth } from '../random.js';
import { uniform } from '../world.js';
import { studio, scatter } from './stage.js';
import { watch } from './encounters.js';
import { omens } from './dream.js';
import { chains, links } from './polar-fox.js';
import { land, landGLSL, prints } from './polar-land.js';
import { curtain, foxes } from './polar-light.js';
import { FoxFires } from './polar-tale.js';
import { polarWords } from './polar-words.js';
import { greatWeight } from './polar-great.js';

const nights = [
  [0x2059cb, 0x0ae39b, 0xb3123c],
  [0x2c28ad, 0x22edce, 0xd01440],
  [0x490fa4, 0x4bdd8d, 0x8a1b52],
  [0x4c3897, 0x18d8ee, 0xa8143f],
];

export const polar = gradual(function* (models, seed) {
  const w = studio(models, seed, 'polar', { bloom: 0.15, exposure: 0.86 });
  // One note turned the great fox from blue to green and back. A third of that is a shimmer.
  w.stain = 0.35;
  const { uniforms: u, rng } = w;
  w.palette(...nights);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Its first round is a full visit. Every third visit opens with the set piece.
  // While a title is asked for, the chase and the sitting go on a little longer.
  const wanted = () => !!(w.inscription?.live || w.inscription?.due);
  const omen = omens(w, {
    rest: 96,
    first: seed % 3 ? 90 : -24,
    rise: 1,
    hold: 60,
    fall: 1,
    ready: () => !wanted(),
  });
  const sky = watch(w.design);
  polarWords(w, () => ['wake', 'run', 'whirl'].includes(tale.act));
  land(w);
  yield;
  const pack = foxes(w);
  yield;
  const cloth = curtain(w);
  yield;
  // Where two noses meet there is a spark, and it runs through both.
  scatter(
    w,
    460,
    /* glsl */ `
    float h=fract(id*.61803),h2=fract(id*.7548),h3=fract(id*.5698),a=tau*h2;
    // Warm breath in the cold: thin torn wisps from both noses, that curl
    // up round each other, lit from within where they meet. The sparks leave
    // one after the other and climb in two strands about the breath.
    bool mist=idx<34,core=idx<8;
    float age=kissed-(core?.7*h:mist?1.3*h:1.9*h3);
    if(touch.w<=.004||age<=0.){size=0.;alpha=0.;p=vec3(0.,-60.,0.);}
    else if(core){
      p=touch.xyz+vec3(.16*sin(1.1*age+id*2.4),.06+.17*age*h2+.05*sin(1.7*age+id),.05*(h-.5));
      size=.12+.42*(1.-exp(-1.1*age))*(.5+h2);
      shape=vec2(1.);
      paint=mix(aurora(.04),vec3(.85,1.,.96),.25);
      alpha=.33*smoothstep(0.,1.1,age)*exp(-.62*age);
    }else if(mist){
      float way_=idx%2==0?1.:-1.,out_=1.-exp(-1.7*age);
      p=touch.xyz+vec3(-way_*.07+way_*.3*out_*(.4+.6*h2)+.05*sin(3.*age+id),(.16+.3*h3)*out_*age*.7+.03*sin(2.2*age+2.*id),.12*(h2-.5));
      size=.05+.15*out_*(.5+h);
      shape=vec2(1.,.55+.3*h2);angle=.6*way_*age+id;
      paint=mix(aurora(.05),vec3(.8,.95,1.),.35);
      alpha=.24*smoothstep(0.,.5,age)*exp(-.7*age);
    }else{
      float far=1.-exp(-1.3*age),strand=float(idx%2)*pi,coil=strand+2.6*age+5.*h;
      vec3 up_=vec3(cos(coil)*(.1+.5*far*(.4+h2)),(.05+1.5*h*h)*far+.16*age,sin(coil)*(.08+.3*far));
      vec3 off_=vec3(cos(a),sin(a)+.3*age,.5*sin(9.*id))*(.1+1.15*h)*far;
      p=touch.xyz+mix(up_,off_,step(.62,fract(h2*7.)));
      size=.01+.026*h*h;
      paint=mix(aurora(.8*h),vec3(1.),.35)*1.35;
      alpha=smoothstep(0.,.35,age)*exp(-.85*age)*(sin(5.*age+id)*.2+.8);
    }
  `,
    { code: `${landGLSL} uniform vec4 touch;uniform float kissed;`, order: 7 },
  );
  u.home = uniform(0);
  u.touch = uniform(new T.Vector4());
  u.kissed = uniform(99);
  // Where the great fox is and how much light it has; where it went down.
  u.great = uniform(new T.Vector4());
  u.sunk = uniform(new T.Vector2());
  const tale = new FoxFires(rng, cloth.cells, still, w.gaits);
  greatWeight(w, tale, models);
  const row = 2 * chains * links * 4;
  const older = new Float32Array(pack.cells.length),
    newer = new Float32Array(pack.cells.length);
  const pose = () => {
    older.set(newer);
    tale.small.write(newer, 0);
    if (tale.now.weave > 0) tale.big.write(newer.subarray(row), 0);
  };
  pose();
  pose();
  const calling = () => omen.value.x > 0;
  w.simulations.push((dt, air) => {
    const { response, low } = w.meter;
    tale.step(
      dt,
      {
        beat: air.justBeat,
        hit: 0.6 * response.punch[0] + 0.4 * response.punch[3],
        low,
        linger: wanted(),
      },
      calling(),
    );
    pose();
    cloth.picture.needsUpdate = true;
  });
  const tint = [0, 1, 2].map(() => new T.Color());
  w.updates.push((_, fraction) => {
    const s = tale.read(fraction),
      { small, big } = tale;
    for (let i = 0; i < newer.length; i++) pack.cells[i] = mix(older[i], newer[i], fraction);
    pack.picture.needsUpdate = true;
    const tip = 4 * (3 * links - 1);
    u.now.value = tale.time + (fraction - 1) / 30;
    u.foxInfo.value[0].set(1, 0, 0.5 * Math.max(0, Math.sin(2.7 * w.time) - 0.8) * 5, 0.25 + 0.75 * s.wet);
    u.foxInfo.value[1].set(big.size, big.y + big.up, s.shut, s.there);
    u.brush.value.set(
      pack.cells[tip],
      pack.cells[tip + 1],
      pack.cells[tip + 2] + 0.12,
      0.34 * s.wet + 0.8 * s.touch,
    );
    // The color of the light in the sky, for the snow.
    tint.forEach((c, i) => c.copy(u.dye.value[i]));
    const mean = tint[1].multiplyScalar(0.58).add(tint[2].multiplyScalar(0.27));
    u.sheen.value.set(mean.r, mean.g, mean.b, s.sheen * (0.8 + 0.3 * w.meter.lightLevel[0]));
    u.home.value = s.home;
    cloth.measure(tale.time, s.home, tale.held * 30);
    u.foxAt.value.set(small.x, small.hop, small.z);
    // What has gone over into the great fox stays with it, wherever it goes.
    u.weave.value.set(s.weave, tale.act === 'meet' || tale.act === 'moon' ? 1 : s.left, sky.spread, tale.held * 30);
    u.great.value.set(big.x, big.y + 0.5 * big.size, big.z, s.there);
    // Across the picture, as the sky is painted.
    const cam = w.camera.position;
    if (tale.act === 'meet' && tale.age < 18.5)
      u.sunk.value.x = (big.x - cam.x) / (cam.z - big.z) + 0.0075 * cam.x;
    u.sunk.value.y = tale.sunk;
    u.lids.value = s.lids;
    u.kneel.value = big.pose.bow;
    const near = 4 * (links - 1);
    u.touch.value.set(pack.cells[near] - 0.05, pack.cells[near + 1], 0, s.touch);
    u.kissed.value = tale.kissed + (fraction - 1) / 30;
    // Out on the lake it stands before the far shore, not behind it.
    u.range.value = tale.far ? 99 : 9;
    // Whatever is as far as the mountains is mirrored as they are.
    u.pool.value = tale.act === 'moon' ? w.camera.position.y : -1.1;
    u.moonAt.value.set(
      big.x,
      s.moon > 0 ? mix(-1.5, tale.high + 0.41 * big.size, smooth(0, 1, s.moon)) : -50,
      big.z - 0.4,
      0.2 * big.size,
    );
    for (let i = 0; i < prints; i++) if (tale.steps[i]) u.steps.value[i].fromArray(tale.steps[i]);
    w.view([s.ex, s.ey, s.ez], [s.tx, s.ty, s.tz], 40, 1.3);
  });
  w.hero = () => {
    const { x, y, z, w: radius } = u.moonAt.value;
    return y > 0 ? { at: [x, y, z], radius, turn: 0 } : null;
  };
  return w;
});
