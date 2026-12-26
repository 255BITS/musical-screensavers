import { Matrix4 } from 'three';
import { gradual } from '../gradual.js';
import { mix, random, smooth, TAU } from '../random.js';
import { lake } from '../weather.js';
import { uniform } from '../world.js';
import { clockHands, countdown, newYearShow } from './calendar.js';
import { lane } from './lane.js';
import { city } from './midnight-city.js';
import { apex, radius, skyClock } from './midnight-dial.js';
import { floor, layout, stand } from './midnight-plan.js';
import { night, shells } from './midnight-shells.js';
import { dial, tower } from './midnight-tower.js';
import { frame, stage, titles } from './stage.js';

const { sin, cos } = Math;
const chimes = 10.6, strike = 0.33, meet = chimes + 11 * strike + 1.1;
const release = meet + 2.8, end = release + 4.6;

// The windows count the last minute and spell the new year. Fireworks
// reflect in the harbor above a fixed skyline. Twelve gold bursts form
// a dial over the rooftops before the embers fall.
export const midnight = gradual(function* (models, seed, showTitle, edition) {
  const day = edition.phase === 'day';
  const w = yield* stage.steps(models, seed, edition, {
    sky: 0x56689f,
    fill: 0x3a2452,
    light: 0xf3bd86,
    dir: [0.34, 0.5, 0.8],
    fog: 0x0a0b1e,
    fade: [70, 130],
    fields: { swell: 16 },
  });
  w.uniforms.grounded = uniform(new Matrix4());
  w.titleHalo = 0.5;
  const rng = random(seed ^ 14078);
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const celebrate = newYearShow(edition.year);
  let start = null, age = -1, next = 0.23, volley = 0, hours = 0;
  // The browser samples the wall clock once per rendered frame. Comparing
  // it with the first physics substep of a long frame can look like a wake
  // even when the clocks have advanced by exactly the same amount.
  w.updates.push((t) => {
    const elapsed = day ? celebrate(w.date, t) : null;
    if (elapsed !== null && elapsed < end) {
      start ??= t;
      age = elapsed;
    } else if (start !== null) {
      fire.clear();
      town.set(t, 1, { dance: 1 });
      start = null;
      age = -1;
    }
  });
  const fire = shells(w);
  night(w);
  yield;
  const town = yield* city(w, layout(w));
  yield;
  const clock = tower(w, town.land);
  const face = skyClock(w);
  lake(w, { level: 0, z: -2, width: 300, depth: 126, waves: 0.8, tint: 0x02040b, gleam: 1.75 });
  w.clarity.value = 0.5;
  w.mirrorScale = 0.5;
  w.bloom = 0.2;
  w.exposure = 1.02;

  const cascade = w.models.nets.cascade;
  const v = cascade.sample(rng, 0.22);
  function show(t, age, beat) {
    // First leave room on the right for the lettering. A note may bring
    // the next shell forward a little, but the chimes never change pace.
    if (age < 9.4 && (age >= next || (beat && age >= next - 0.2))) {
      cascade.sample(rng, 0.22, v);
      const side = age < 5 || volley % 2 === 0 ? -1 : 1;
      const x = side * ((volley % 2 ? 5.5 : 15.5) + 1.6 * v[1]);
      const y = 13.6 + 0.34 * Math.min(6, age) + 0.75 * v[2];
      const size = (calm ? 3.1 : 4.4) + 0.19 * Math.min(6, age) + 0.53 * v[3];
      fire.grand(t, [x, y, -8 + 2 * v[4]], size, volley * 3 + (volley >> 1) + (seed & 1));
      next = age + (calm ? 2.25 : 1.42) + 0.25 * v[5];
      volley++;
    }
    if (hours < 12 && age >= chimes + hours * strike) {
      const a = (TAU * ++hours) / 12;
      fire.fire(t, [apex[0] + radius * sin(a), apex[1] + radius * cos(a), apex[2]], {
        size: hours % 3 ? 0.68 : 1,
        style: 4,
        ink: hours % 3 ? 7 : 2,
        life: 18,
        power: 0.72,
        slot: hours - 1,
        light: 0.72,
      });
    }
  }
  w.simulations.push((dt, air, t) => {
    const final = countdown(w.date);
    const elapsed = start === null ? -1 : t - start;
    if (elapsed >= 0 && elapsed < end) show(t, elapsed, air.accent.fresh);
    const year = elapsed >= 5.4 && elapsed < release;
    const words = final !== null ? String(final) : year ? String(edition.year) : null;
    town.set(t, dt, { words, spell: Number(words !== null), dance: words === null ? 1 : 0.3 });
  });

  const write = titles(w, { y: 0.775, width: 0.345, pace: 0.72 });
  w.perch = lane(w, { at: 0.16, tall: 0.115 });
  w.updates.push((t) => {
    write(t);
    clock.turn(clockHands(w.date));
    const falling = Math.max(0, age - release);
    fire.letGo.value = falling;
    const swept = smooth(meet - 1.1, meet, age);
    const rim = hours && hours < 12 ? smooth(0, 0.2, age - chimes - (hours - 1) * strike) - 1 : 0;
    face.set(age >= 0 && falling < 3.6 ? hours + rim : 0, -0.78 * (1 - swept * swept), 1.95 * (1 - swept), falling);

    const a = w.movement.pose;
    const wide = smooth(0, 5.8, age) * (1 - smooth(release, end, age));
    const sway = calm ? 0.2 : 1;
    const yaw = sway * (0.045 * a[4] + 0.025 * sin(t * 0.133));
    const dist = mix(36.5, 51, wide) + 0.8 * a[6] * sway;
    frame(
      w,
      [dist * sin(yaw), mix(2.5, 4.1, wide) + 0.4 * a[5] * sway, 1 + dist * cos(yaw)],
      [0.3 * a[7] * sway, mix(5.1, 8.7, wide) + 0.12 * a[8] * sway, 1],
      mix(27.6, 31, wide),
      0,
      1.619,
    );
    w.focus = dist;
    w.aperture = 0;
  });
  w.hero = () =>
    face.x > 6
      ? { at: apex, radius: radius * 1.05, normal: [0, 0, 1] }
      : { at: [stand[0], floor + dial.y, stand[2] + 0.95], radius: dial.radius, normal: [0, 0, 1] };
  return w;
});
