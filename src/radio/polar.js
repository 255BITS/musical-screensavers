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
    260,
    /* glsl */ `
    float age=1.-touch.w,h=fract(id*.61803),h2=fract(id*.7548),a=tau*h2;
    if(touch.w<=.02){size=0.;alpha=0.;p=vec3(0.,-60.,0.);}
    else{
      float far=(.15+1.5*h)*(1.-exp(-3.2*age));
      p=touch.xyz+vec3(cos(a),sin(a)+.35*age,.5*sin(9.*id))*far;
      size=idx==0?.55:.012+.022*h*h;
      paint=idx==0?aurora(.05)+.4:mix(aurora(.8*h),vec3(1.),.35);
      alpha=touch.w*(idx==0?.8:sin(20.*age+id)*.4+.6);
    }
  `,
    { code: `${landGLSL} uniform vec4 touch;`, order: 7 },
  );
  u.home = uniform(0);
  u.touch = uniform(new T.Vector4());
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
    u.foxInfo.value[1].set(big.size, big.y, s.shut, s.there);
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
    u.foxAt.value.set(small.x, small.hop, small.z);
    if (tale.recast) {
      tale.recast = false;
      w.melt(1.4);
    }
    // What has gone over into the great fox stays with it, wherever it goes.
    u.weave.value.set(s.weave, tale.act === 'meet' || tale.act === 'moon' ? 1 : s.left, sky.spread, tale.held * 30);
    u.great.value.set(big.x, big.y + 0.5 * big.size, big.z, s.there);
    // Across the picture, as the sky is painted.
    const cam = w.camera.position;
    if (tale.act === 'meet' && tale.age < 18.5)
      u.sunk.value.x = (big.x - cam.x) / (cam.z - big.z) + 0.0075 * cam.x;
    u.sunk.value.y = tale.sunk;
    u.lids.value = s.lids;
    const near = 4 * (links - 1);
    u.touch.value.set(pack.cells[near] - 0.05, pack.cells[near + 1], 0, s.touch);
    u.moonAt.value.set(
      big.x,
      s.moon > 0 ? mix(-1.5, 1.75 + 0.43 * big.size, smooth(0, 1, s.moon)) : -50,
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
