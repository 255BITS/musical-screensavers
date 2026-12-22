import * as T from 'three';
import { mix, random, smooth } from '../random.js';
import { color, uniform } from '../world.js';
import { lake } from '../weather.js';
import { omens } from '../radio/dream.js';
import { flutter } from './atmosphere.js';
import { dusk, lanterns, mist, reeds, wakes } from './courtship-lake.js';
import { meet } from './courtship-poses.js';
import { swan } from './courtship-swan.js';
import { lane } from './lane.js';
import { frame, stage, titles } from './stage.js';

const { sin, cos, PI } = Math;

// Two swans meet in front of the rising moon. Their necks are the only heart
// in the picture, and the lake makes it two. Between the meetings one of them
// bows to the water, and its reflection is the other half.
export function courtship(models, seed, showTitle, edition) {
  const w = stage(models, seed, edition, {
    sky: 0x9e9dd7,
    fill: 0x604383,
    light: 0xffcfae,
    dir: [0, 0.2, -1],
    fog: 0x2a1330,
    fade: [18, 34],
    fields: { swell: 16 },
  });
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const rng = random(seed ^ 0x6872);
  const orb = new T.Vector3(0, 0.09, -1);
  w.uniforms.orb = uniform(orb);
  w.uniforms.dawn = uniform(color(0xffb48e, 1.25));
  w.uniforms.flush = uniform(0);
  w.uniforms.glint = uniform(0);
  w.titleHalo = 0.55;
  dusk(w);
  reeds(w);
  lanterns(w, w.special ? 120 : 70);
  mist(w);
  const birds = [-1, 1].map((side) => swan(w, { side }));
  const young = Array.from({ length: 5 }, (_, i) => swan(w, { side: i % 2 ? 1 : -1, young: true }));
  const rings = wakes(w, 7);
  flutter(w, 'petal', {
    kind: 'petal',
    count: w.special ? 150 : 80,
    extent: [15, 8, 9, 1.413],
    center: [0, 3.2, -1.4],
    size: 0.05,
    rate: 0.6,
    palette: [0xb33a62, 0xff8fa8, 0xffc9bd],
  });
  lake(w, { level: 0, z: -4, depth: 34, waves: 0.62, tint: 0x120a20, gleam: 1.9 });
  w.clarity.value = 0.55;
  w.mirrorScale = 0.5;
  w.bloom = 0.16;
  w.exposure = 1;

  // The young ones only come out while the pair stands together.
  let act = 'meet',
    age = 0,
    solo = rng() < 0.5 ? 0 : 1,
    turned = 0;
  const forced = MIDWINTER_QA && globalThis.midwinterOmen;
  const quiet = [0, 0, 0, 0];
  const meter = {
    response: {
      get punch() {
        const v = act === 'meet' && age > 5 && age < 9 ? w.air.accent.body : 0;
        return forced && !(act === 'meet' && age > 5) ? quiet : [v, v, 0, v];
      },
    },
  };
  const omen = omens(Object.assign(Object.create(w), { meter }), {
    first: forced ? 9 : rng() < 0.3 ? 8 : -20,
    rest: 45,
    rise: 0.4,
    hold: 17,
    fall: 0.6,
  });
  const now = { apart: 2.7, heart: 0, bow: 0, busk: 0.3, low: 0, away: 0 };
  const speed = { ...now };
  for (const k in speed) speed[k] = 0;
  // A bird has weight: it starts slowly and stops slowly.
  function seek(key, to, rate, dt) {
    speed[key] += (rate * rate * (to - now[key]) - 2 * rate * speed[key]) * dt;
    now[key] += speed[key] * dt;
  }
  w.simulations.push((dt, air) => {
    age += dt;
    const beat = air.accent.fresh;
    const visit = omen.value.y;
    const over = (least, most) => age > most || (age > least && beat);
    if (act === 'meet' && visit < 0 && over(16, 19)) [act, age] = ['bow', 0];
    else if (act === 'bow' && over(12, 14)) [act, age, solo] = ['dance', 0, 1 - solo];
    else if (act === 'dance' && over(11.5, 13)) [act, age, turned] = ['meet', 0, turned + 1];
    const bowing = act === 'bow' && age > 1.6;
    seek('apart', act === 'meet' ? meet : act === 'bow' ? 2.15 : 2.35, 1.15, dt);
    seek('heart', act === 'meet' && now.apart < 1.75 ? 1 : 0, 1.7, dt);
    seek('bow', bowing && age < 11.4 ? 1 : 0, 1.5, dt);
    seek('low', act === 'bow' && age < 11.6 ? 1 : 0, 0.95, dt);
    seek('away', act === 'bow' ? 1 : 0, 0.8, dt);
    seek('busk', act === 'dance' ? 0.95 : act === 'meet' && age > 3 ? 0.72 : 0.35, 1.3, dt);
    w.uniforms.flush.value += (air.accent.body - w.uniforms.flush.value) * -Math.expm1(-5 * dt);
    w.uniforms.glint.value += (air.level - w.uniforms.glint.value) * -Math.expm1(-2 * dt);
  });

  const write = titles(
    w,
    w.special
      ? [
          ['Yours', 'Always'],
          ['Two of', 'a Kind'],
          ['With', 'Love'],
          ['Save this', 'Dance'],
          ['My heart', 'is Yours'],
        ]
      : [
          ['Be my', 'Valentine'],
          ['Side by', 'Side'],
          ['Better', 'Together'],
          ['Under the', 'Same Moon'],
          ['Just us', 'Two'],
        ],
    { y: 0.735, width: 0.352, ready: () => act === 'meet' && age > 1 && omen.value.y < 0 },
  );
  w.perch = lane(w, { at: 0.15, tall: 0.115 });

  const place = (bird, i, x, y, z, yaw, size) => {
    bird.root.visible = size > 0;
    bird.root.position.set(x, y, z);
    bird.root.rotation.y = yaw;
    bird.root.scale.setScalar(Math.max(size, 0.001));
    rings[i].set(x, z, size, 0.6 * w.stroke.part(i % 3, 0.3, 0.2 * i));
  };
  // Where the young ones are in the time of their visit: three swim past, the
  // last two do what they have just seen.
  function brood(t) {
    const v = omen.value.y;
    young.forEach((bird, i) => {
      const size = 0.4;
      if (v < 0) return place(bird, i + 2, 0, 0, 0, 0, 0);
      const bobbing = 0.012 * sin(4.2 * t + i * 1.9);
      if (i < 3) {
        const x = 5.6 - 0.86 * v + 0.95 * i;
        const seen = smooth(8, 6.6, Math.abs(x));
        bird.trace(0, 0, 0.5 * sin(1.1 * t + i), 0.6 * sin(5 * t + i));
        bird.fan.value = 0.1;
        place(bird, i + 2, x, bobbing, 1.75 + 0.1 * sin(i * 2 + t * 0.7), PI, seen * size);
        return;
      }
      const s = i === 3 ? 1 : -1;
      const come = smooth(3.5 + 0.6 * (i - 3), 9.4, v) - smooth(15, 18.4, v);
      const both = smooth(8.6, 10.2, v) - smooth(14.6, 15.8, v);
      bird.trace(both, 0, 0.3 * (1 - both) * sin(1.7 * t + i), 0);
      bird.fan.value = 0.8 * both;
      const x = s * mix(7, meet * size, come);
      place(bird, i + 2, x, bobbing, 1.9, s > 0 ? PI : 0, smooth(7, 6, Math.abs(x)) * size);
    });
  }

  const eye = new T.Vector3();
  const view = { x: 0, y: 1 };
  w.updates.push((t) => {
    const a = w.movement.pose;
    const q = write(t);
    const { apart, heart, bow, low, away } = now;
    const whirl = act === 'dance' ? smooth(0.5, 11, age) : 0;
    const swirl = act === 'dance' ? smooth(0, 2.6, age) * (1 - smooth(8.4, 11.4, age)) : 0;
    const free = 1 - Math.max(heart, 0);
    birds.forEach((bird, i) => {
      const side = i ? 1 : -1;
      const alone = i === solo ? 1 : 0;
      const phi = PI * (turned + whirl) + (i ? 0 : PI);
      const r = apart + away * (alone ? 0.1 : 1.15) + 0.07 * free * sin(0.6 * t + side);
      const x = r * cos(phi),
        z = 0.92 * r * sin(phi) + (1 - Math.abs(cos(phi))) * 0.2 - 3.4 * away * (1 - alone);
      const yaw = -(phi + PI) + 1.2 * swirl + 0.07 * free * sin(0.43 * t + 2 * side);
      const nod = alone * bow;
      const note = w.stroke.part(0, 0.15, 0.25 * side);
      bird.trace(
        heart * (1 + 0.012 * sin(1.1 * t)),
        nod,
        free * (0.8 * sin(0.37 * t + side) + 0.5 * a[9] * side),
        free * (0.6 * sin(0.9 * t + side) + 0.9 * note),
      );
      bird.fan.value =
        now.busk +
        0.1 * a[8] +
        0.16 * w.stroke.part(1, 0.31, 0.25 * side) -
        0.25 * nod +
        0.04 * sin(1.2 * t + i);
      place(bird, i, x, 0.018 * sin(1.35 * t + 2 * side) - 0.02, z, yaw, 1);
    });
    brood(t);

    // Where the heart is. It must stand before the moon, whoever makes it.
    const at = solo ? 1 : -1;
    const facing = turned % 2 ? -1 : 1;
    const lone = at * facing * (2.15 + 0.1 - 1.95);
    view.x = mix(0, lone, low);
    const range = mix(9.1 + 0.35 * a[6], 6.1, low);
    const sway = (calm ? 0.25 : 1) * (0.075 * a[4] + 0.05 * sin(0.17 * t)) * (1 - 0.6 * low);
    eye.set(view.x + range * sin(sway), mix(0.62 + 0.1 * a[5], 0.66, low), range * cos(sway));
    const middle = mix(1.24, 0.34, low);
    orb.set(view.x - eye.x, 0, -eye.z).normalize();
    orb.y = mix((middle - eye.y) / range, 0.012, low);
    orb.normalize();
    frame(w, eye.toArray(), [view.x, mix(0.52, 0.22, low), 0], mix(35.6, 33, low), 0.19 * q, 1.75);
    w.focus = range;
    w.aperture = 1.1;
  });
  w.hero = () => ({ at: [view.x, mix(1.35, 0.4, now.low), 0], radius: 1, normal: [0, 0, 1] });
  return w;
}
