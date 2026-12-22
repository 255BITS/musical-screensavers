import * as T from 'three';
import { mix, smooth, TAU } from '../../random.js';
import { uniform } from '../../world.js';
import { studio } from '../stage.js';
import { omens } from '../dream.js';
import { heap, herd } from './cumulus-herd.js';
import { Sky, sculpt } from './cumulus-puffs.js';
import { skylight } from './cumulus-light.js';
import { landscape } from './cumulus-land.js';
import { meadow } from './cumulus-meadow.js';
import { daylight } from './cumulus-day.js';
import { tale } from './cumulus-tale.js';

// Lying in the grass and finding animals in the clouds. Every cloud is a heap of
// balls (cumulus-puffs.js) lit as cumulus (cumulus-light.js). The animals are
// other places for the same balls (cumulus-herd.js), and cumulus-tale.js tells
// what they are up to.
const bank = 380,
  spray = 130;
// Large, middle and small balls: the hero, its guest, and three idle clouds.
const groups = [
  [96, 220, 560],
  [52, 120, 230],
  [26, 60, 110],
  [26, 60, 110],
  [26, 60, 110],
];

export function cumulus(models, seed) {
  const w = studio(models, seed, 'cumulus', { bloom: 0.055, exposure: 0.92 });
  const u = w.uniforms,
    { rng, design } = w;
  w.palette([0x2f7bff, 0xff4a3d, 0xffc22e], [0x4a5cff, 0xff7a1c, 0x14c7b4], [0x1f9bff, 0xf03a7a, 0xffd94a]);
  const hand = design[3] + 0.4 * (rng() - 0.5) > 0 ? 1 : -1;
  const omen = omens(w, { rest: 52, first: 32, rise: 3, hold: 13, fall: 3 });
  const vec = () => uniform(new T.Vector4());
  Object.assign(u, {
    frame: vec(),
    sun: vec(),
    disc: vec(),
    moon: vec(),
    thump: uniform(new T.Vector4(0, 0, 9, 0)),
    haze: uniform(0.62),
    night: uniform(0),
    eyes: uniform(Array.from({ length: 4 }, () => new T.Vector4())),
    folds: uniform(Array.from({ length: 24 }, () => new T.Vector4())),
    foldInk: uniform(Array.from({ length: 24 }, () => new T.Vector2())),
  });
  const day = daylight();
  const tints = day(0);
  for (const [name, key] of Object.entries({
    zenithTint: 'zenith',
    middleTint: 'middle',
    lowTint: 'low',
    hazeTint: 'low',
    sunTint: 'sun',
    skyTint: 'sky',
    groundTint: 'ground',
    landTint: 'land',
  }))
    u[name] = uniform(tints[key]);
  u.emberTint = uniform(new T.Color(1.5, 0.42, 0.12));

  // The balls that act, and a still bank of far cloud over the hills.
  const sky = new Sky(groups, spray, rng);
  const total = sky.count + bank;
  const seats = new Float32Array(4 * total),
    trait = new Float32Array(4 * total);
  for (let i = 0; i < total; i++) {
    const v = w.sample(2);
    trait.set([rng(), 0, sky.count > i ? 0.5 + 0.5 * rng() : 0, i < sky.count ? 0 : 1], 4 * i);
    if (i < sky.count) continue;
    // Towers grow where the drift field is high.
    const k = i - sky.count,
      a = (k * 0.61803) % 1,
      x = (2 * a - 1) * 2.3;
    const tower = 0.5 + 0.5 * Math.sin(3.1 * x + 9 * design[4]) * Math.cos(5.3 * x + 7 * design[6]);
    const f = rng(),
      r = (0.045 + 0.05 * (1 - f)) * (0.85 + 0.25 * v[0]);
    seats.set([x + 0.03 * v[1], -0.62 + (0.05 + 0.24 * tower ** 2) * f, -0.6 - 0.1 * v[2], r], 4 * i);
  }
  const cache = new Map();
  const figure = (name, cloud) => {
    const key = name + cloud.sizes[0];
    if (!cache.has(key)) cache.set(key, sculpt(herd[name], cloud.sizes, rng, models.nets[herd[name].figure]));
    return cache.get(key);
  };
  const pile = (cloud, tall) => sculpt(heap(Math.floor(rng() * 1e9), tall), cloud.sizes, rng);
  landscape(w);
  meadow(w);
  skylight(w, seats, trait);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const story = tale(w, { sky, figure, pile, omen, hand, still });

  const span = sky.count * 4,
    moving = seats.subarray(0, span);
  const from = 14 * rng();
  w.updates.push((t, fraction) => {
    const { aspect } = w.camera;
    const zoom = Math.max(1, 1.42 / aspect);
    u.frame.value.set(aspect * zoom, zoom, 0, zoom - 1);
    w.look([0, zoom - 1, 4], [0, zoom - 1, 0], (720 / TAU) * Math.atan(zoom / 4));
    w.focus = 4;
    w.aperture = 0;
    sky.read(moving, fraction);
    for (let i = 0; i < sky.count; i++) trait[4 * i + 1] = sky.warm[i];
    // The light.
    const now = day(t + from);
    const { rise, night, silver } = now;
    const x = hand * (1.16 + 0.22 * (0.8 - rise)),
      dark = smooth(0.55, 0.98, night);
    u.disc.value.set(x, rise, 0.062 + 0.03 * smooth(0.5, -0.2, rise), 1 - dark);
    u.moon.value.set(-hand * 1.12, mix(-0.75, 0.62, dark), 0.075, smooth(0.2, 0.6, night));
    u.sun.value.set(
      mix(x, -hand * 1.12, dark),
      mix(rise, 0.62, dark),
      mix(0.75, 0.5, smooth(0.6, -0.3, rise)),
      silver,
    );
    u.night.value = night;
    story.show(t, fraction);
  });
  // The sun, or later the moon.
  w.hero = () => {
    const { x, y, z } = u.night.value > 0.8 ? u.moon.value : u.disc.value;
    return { at: [x, y, 0], radius: z, turn: 0 };
  };
  return w;
}
