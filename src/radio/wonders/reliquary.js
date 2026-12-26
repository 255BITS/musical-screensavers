// A hundred thousand grains of dust remember dead gods. They float in a dark church as a carved
// skull, a jackal, a dragon; then the stone breaks from the head down, streams away in a whirl and
// closes as the next one. Where a grain belongs, a generator says. A great moment in the song
// throws them all outward, and what was stone turns slowly as a galaxy.
import * as T from 'three';
import { gradual } from '../../gradual.js';
import { clamp, mix } from '../../random.js';
import { color, uniform } from '../../world.js';
import { omens } from '../dream.js';
import { studio } from '../stage.js';
import { Cloud } from './reliquary-cloud.js';
import { Hall } from './reliquary-hall.js';
import { Light } from './reliquary-light.js';
import { figures, FOV, names, Walk } from './reliquary-walk.js';
import { inscription } from './reliquary-words.js';

const { sin, cos, min } = Math;

// Stone, veins, lamp, edge and cold light; metal, gloss, veins, how the veins glow; oil on it.
const materials = [
  {
    stone: 0xc9c8c6,
    vein: 0x2a2024,
    lamp: 0xffd9b4,
    rim: 0x2f5cff,
    cool: 0x38589a,
    stuff: [0, 0.62, 0.95, 0],
    film: 0,
    power: 1.5,
  },
  {
    stone: 0x6a6a78,
    vein: 0xff2408,
    lamp: 0xbcd0ff,
    rim: 0xff2410,
    cool: 0x5a78c8,
    stuff: [0.45, 0.55, 0.5, 0.7],
    film: 0.12,
    power: 2.9,
  },
  {
    stone: 0xa8682e,
    vein: 0x1c0804,
    lamp: 0xffb468,
    rim: 0x7a28ff,
    cool: 0x6a48c0,
    stuff: [0.9, 0.62, 0.7, 0],
    film: 0.2,
    power: 1.5,
  },
  {
    stone: 0x324244,
    vein: 0x14ffb4,
    lamp: 0xdcfff0,
    rim: 0xa020ff,
    cool: 0x2c8f88,
    stuff: [0.3, 0.8, 0.35, 0.55],
    film: 0.45,
    power: 3.6,
  },
];

export const reliquary = gradual(function* (models, seed) {
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const w = studio(models, seed, 'reliquary', { bloom: 0.2, exposure: 1.05 });
  const { rng } = w;
  w.scene.background = new T.Color(0);
  yield;
  const { bytes } = models.nets['reliquary-stone'];
  const cloud = new Cloud(bytes);
  yield;
  const order = Math.floor(4 * ((0.35 * w.design[3] + rng() + 4) % 1));
  const walk = new Walk(w, cloud, { rng, calm, order, materials: materials.length });
  const omen = omens(w, { rest: 30, first: 12, rise: 1.6, hold: 9, fall: 1, ready: () => walk.free && !walk.writing && w.musicActivity > 0.55 });
  const hall = yield* Hall.build(w, models.nets['nave-glass'], rng, order);
  yield;
  const tints = Object.fromEntries(
    ['stoneTint', 'veinTint', 'lampTint', 'rimTint', 'coolTint'].map((k) => [k, uniform(new T.Color())]),
  );
  const light = new Light(w, cloud, hall, tints);
  w.offstage = light.stages;
  const { u, move } = light;
  const paints = materials.map((m) => ({
    stoneTint: color(m.stone),
    veinTint: color(m.vein),
    lampTint: color(m.lamp, m.power),
    rimTint: color(m.rim, 1.2),
    coolTint: color(m.cool),
    stuff: new T.Vector4(...m.stuff),
    film: m.film,
  }));
  yield;

  const title = inscription(w, {
    hall,
    tints,
    ready: () => walk.room,
    tall: () => walk.bounds(walk.shape).tall,
    bytes: models.nets['reliquary-pour'],
  });
  let stirred = false;
  w.simulations.push((dt) => {
    // The figure holds for a title, and is raised to leave it room.
    walk.writing = title.due || w.uniforms.wordsTake.value.z > 0;
    walk.rows = title.box.z;
    walk.step(dt, omen.value);
    // Each time the stone breaks up and streams away, the church feels it: hardest at the great moment.
    if (walk.moving && !stirred) hall.blow(walk.turnWay * (walk.to === 2 ? 1 : 0.7) * (calm ? 0.4 : 1));
    stirred = walk.moving;
    const { mass, punch } = w.meter.response;
    hall.step(
      dt,
      walk.now.is,
      (calm ? 0.2 : 0.42) * (0.15 + 0.85 * w.musicActivity) + 0.25 * hall.swell,
      clamp(0.55 * mass[0] + 0.6 * punch[0]),
    );
  });

  const scratch = new T.Vector4();
  const about = (slot, out) => {
    const i = walk.show[slot],
      [, , foot, top] = cloud.net.reach[i];
    out.set(foot, top, figures[names[i]]?.crumbles ?? 0, slot === 2 ? 1 : 0);
  };
  w.updates.push((t, fraction) => {
    const { signal } = w.foresight;
    const s = walk.read(fraction);
    const a = paints[s.was],
      b = paints[s.is];
    for (const k in tints) tints[k].value.copy(a[k]).lerp(b[k], s.dye);
    // The high windows pass, and each throws its light on the stone in turn.
    tints.lampTint.value.multiplyScalar(0.62 + 0.55 * hall.window(fraction));
    u.stuff.value.copy(a.stuff).lerp(scratch.copy(b.stuff), s.dye);
    u.film.value = mix(a.film, b.film, s.dye);
    u.space.value = s.space;
    u.pull.value.set(min(1.2, signal[0]), signal[1], calm ? 0.2 : 1, w.musicActivity);
    u.heave.value =
      (calm ? 0.4 : 1) *
      (0.03 * s.swell - 0.035 * min(1, signal[0]) + 0.015 * clamp(w.uniforms.mass.value[0]));
    u.heat.value = 1 + 0.4 * min(1, signal[0]);
    for (const [slot, name] of [
      [walk.from, 'from'],
      [walk.to, 'to'],
    ]) {
      const [p, n] = cloud.slots[slot].rt.textures;
      move[`${name}P`].value = p;
      move[`${name}N`].value = n;
      walk.pose(slot, fraction, move[`${name}At`].value);
      about(slot, move[`${name}Is`].value);
    }
    move.change.value.set(s.change, s.way, calm ? 0.3 : 1, s.force);

    // The lamp is the moon in the windows on the left: low, from the side.
    const la = -1.12 + s.lamp * 0.6;
    u.lamp.value.set(6.4 * sin(la), 3.6 + 0.8 * sin(0.07 * t + 1), 6.4 * cos(la));
    w.view(
      [
        s.at[0] + s.far * cos(s.pitch) * sin(s.yaw),
        s.at[1] + s.far * sin(s.pitch),
        s.far * cos(s.pitch) * cos(s.yaw),
      ],
      s.at,
      FOV,
      1.2,
    );
    w.camera.updateMatrixWorld();
    w.camera.matrixWorldInverse.copy(w.camera.matrixWorld).invert();
    hall.read(fraction, w.camera, s.space);
  });
  // The first call comes while the scene is made ready: it does all that the first picture needs.
  const { generate } = w;
  w.generate = function (renderer) {
    generate.call(this, renderer);
    cloud.step(renderer, [walk.from, walk.to]);
    hall.paint(renderer);
  };
  w.prepass = (renderer, width, height) => {
    light.draw(renderer, width, height);
  };
  w.hero = () => ({ at: [0, 0, 0], radius: 1.5, turn: 0 });
  const { dispose } = w;
  w.dispose = () => {
    cloud.dispose();
    light.dispose();
    hall.dispose();
    title.dispose();
    dispose?.call(w);
  };
  return w;
});
