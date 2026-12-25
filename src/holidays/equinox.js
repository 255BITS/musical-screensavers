import { gradual } from '../gradual.js';
import { Parts } from '../craft.js';
import { mix, random } from '../random.js';
import { butterflies } from './equinox-butterflies.js';
import { mill } from './equinox-mill.js';
import { copses, furrow, skies, tree, weather, weathered } from './equinox-land.js';
import { year } from './equinox-year.js';
import { lane } from './lane.js';
import { meadow } from './meadow.js';
import { frame, stage, titles } from './stage.js';

const { sin, cos } = Math;

// A mill turns, and its golden sail wipes the winter off the land like the
// hand of a clock. Later the other seasons follow, and sometimes all four
// sails work at once.
export const equinox = gradual(function* (models, seed, showTitle, edition) {
  const w = yield* stage.steps(models, seed, edition, {
    sky: 0xb4c6f2,
    fill: 0x786996,
    light: 0xffe0b0,
    dir: [-0.6, 0.62, 0.62],
    fog: 0xb3c4d1,
    fade: [90, 200],
  });
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const forced = Boolean(MIDWINTER_QA && globalThis.midwinterOmen);
  const rng = random(seed ^ 0x810be);
  const time = year(w, rng, { special: w.special, forced });
  w.uniforms.villageRow = w.uniforms.nectarRow;
  w.titleHalo = 0.6;
  skies(w);
  yield;
  const field = yield* meadow(w, rng);
  copses(w, rng);
  yield;
  const b = new Parts(Object.assign(Object.create(w), { material: weathered(w) }), seed);
  yield* tree(w, b, rng, -5.1, -0.9);
  yield;
  const sails = mill(w, b, rng);
  yield* b.baking();
  yield* butterflies(w, rng, time, field, calm);
  weather(w);
  furrow(w, sails.at);

  let angle = 1.15 + 0.5 * rng(),
    speed = 0.4;
  w.simulations.push((dt, air) => {
    time.step(dt, air);
    const d = w.movement.pose;
    const push = 0.9 * air.accent.body + 0.25 * air.level + 0.1 * d[9];
    const target = time.sweeping ? (time.wheel ? 1.02 : 0.86) + 0.4 * push : 0.24 + 0.55 * push;
    speed = mix(speed, target, 1 - Math.exp(-2.2 * dt));
    angle -= dt * speed;
  });

  const write = titles(
    w,
    w.special
      ? [
          ['In full', 'Bloom'],
          ['Here comes', 'the Sun'],
          ['Welcome', 'Spring'],
          ['Day equals', 'Night'],
          ['Turn, turn', 'Turn'],
        ]
      : [
          ['Soon in', 'Bloom'],
          ['A little', 'Sunshine'],
          ['Hello', 'Spring'],
          ['Ready to', 'Grow'],
          ['A change', 'in the Air'],
        ],
    { side: -1, y: 0.775, width: 0.352, above: true, ready: () => !time.wheel && time.season !== 2 },
  );
  w.exposure = 0.92;
  w.bloom = 0.1;
  w.perch = lane(w, { at: 0.13, tall: 0.1, side: 1 });
  w.updates.push((t) => {
    const { pose: d } = w.movement;
    const balance = write(t);
    const sway = calm ? 0.2 : 1;
    const yaw = sway * (0.055 * d[4] + 0.03 * sin(t * 0.16));
    const dist = 13.4 + 0.35 * d[6];
    frame(
      w,
      [dist * sin(yaw), 2.75 + sway * 0.4 * d[5], dist * cos(yaw) - 1.24],
      [0.35 + 0.2 * d[7] * sway, 3.45, -1.24],
      41,
      -0.03 * balance,
      1.42,
    );
    w.focus = dist - 1;
    w.aperture = 0.9;
    sails.turn(angle);
    time.follow(...sails.seen(w.camera), w.camera.aspect);
  });
  w.hero = () => ({ at: sails.at.toArray(), radius: 2.9, normal: [0, 0, 1] });
  return w;
});
