import { gradual } from './gradual.js';
import * as T from 'three';
import { bloom } from './lighting.js';
import { world } from './world.js';
import { Parts, snow, CANDLE, ICE } from './craft.js';
import { random, mix, smooth } from './random.js';
import { dedication } from './inscription.js';
import { sky, lake, peaks, snowfall } from './weather.js';
import { chalet } from './village.js';
import { fir, forest, lantern } from './greens.js';
import { sleigh as ride } from './sleigh.js';
import { omens } from './radio/dream.js';
import { linePerch } from './radio/stage.js';

export const wishes = gradual(function* (models, seed = 732, showTitle = true, edition) {
  const rng = random(seed ^ 101);
  const w = yield* world.steps(models, {
    seed,
    fields: { village: 2, frost: 32, swell: 16, veil: 8, kindle: 16, draft: 4, lace: 16 },
    sky: 0x425894,
    fill: 0x1d2148,
    light: 0x748ac2,
    dir: [0.26, 0.51, -0.82],
    fog: 0x152344,
    fade: [16, 42],
  });
  const curtain = sky(w, {
    moon: [rng() < 0.5 ? 0.309 : -0.31, 0.256 + rng() * 0.064, -1],
    radius: 0.031,
    dawn: 0x316c89,
    twilight: 0x112140,
    midnight: 0x010421,
    aurora: 0.51,
  });
  yield;
  yield* peaks.steps(w, { h: 9.53, y: -2.68, z: -34, seed: seed ^ 875 });
  yield;
  const b = new Parts(w, seed ^ 675);
  forest(b, -34, 34, -19, -0.64, 104, 1.8, 5.1, 4);
  yield;
  forest(b, -27, 27, -14, -0.5, 64, 1.35, 3.34, 3, 0);
  yield;
  for (let j = 0; j < 6; j++) {
    b.ball(snow, -46 + j * 18, -1.45, -14, 18, 2.11, 4.45, null, 32);
  }
  for (const side of [-1, 1]) {
    // A few warm windows along the far bank give the light sculptures
    // a scale without competing with the floating silhouette.
    const bank = side * (side < 0 ? 6.516 : 5.829);
    for (let j = 0; j < 2; j++) {
      const x = bank + side * j * 2.03;
      const z = -11.59 - 0.399 * j + (side > 0 ? 0.317 : -0.068);
      b.ball(snow, x, -0.681, z, 2.56, 1.286, 2.633);
      if (side > 0 && j === 1) {
        fir(b, x, 0.481, z + 0.29, 3.451, { detail: 1, iced: true, broad: 0.213 });
        continue;
      }
      chalet(b, x, 0.399, z, 0.508 + 0.147 * rng(), -side * (0.124 + rng() * 0.44), {
        fancy: false,
        smoke: j === 1,
      });
      w.point(4 + (side > 0 ? 2 : 0) + j, x, 1.439, z + 1.176, 0xffb665, 1.559, 3.215);
    }
    b.ball(snow, side * 14, -1.92, -0.36, 10.64, 2.76, 5.24, null, 32);
    b.ball(snow, side * 12, -1.4, 6.4, 6.47, 1.92, 3.35, null, 32);
    yield;
    for (let i = 0; i < 9; i++) {
      fir(b, side * (8.31 + b.random() * 6.0), 0.21, -3.4 + b.random() * 5, 2.4 + b.random() * 4.66, {
        iced: true,
        broad: 0.25,
      });
    }
    for (let j = 0; j < 8; j++) {
      const x = 5.21 + 0.49 * j + 0.24 * b.random();
      const z = 0.964 + b.random() * 0.61;
      const s = 0.192 + b.random() * 0.391;
      b.pebble(0x192945, x * side, 0.057, z, s, 0.614 * s, 0.647 * s, [0.143, 3 * b.random(), 0]);
      b.ball(snow, x * side, 0.336 * s + 0.071, z, s * 0.758, 0.232 * s, 0.602 * s, null, 8);
    }
    yield;
    fir(b, side * 7.84, 0.36, 0.68, side > 0 ? 6.22 : 6.87, {
      hero: true,
      festive: true,
      iced: true,
      broad: 0.24,
    });
    yield;
    fir(b, side * 10.4, 0.1, 4.45, 8.64, { detail: 1 });
    fir(b, side * 6.28, 0.2, 6.83, 3.09, { detail: 1 });
    lantern(b, side * 5.76, 0.16, 6, 0.75);
    b.ball(snow, side * 7.6, -0.15, 6.44, 2.43, 0.62, 1.31, null, 24);
    w.point(side > 0 ? 0 : 1, side * 5.73, 2, 6, CANDLE, 2.35, 5, -1);
    w.point(side > 0 ? 2 : 3, side * 7.3, 2.65, 1.77, 0xffb458, 1.5, 5);
    for (let i = 0; i < 47; i++) {
      const x = side * (2.63 + b.random() * 28.94);
      b.glow(
        x,
        0.72 + b.random() * 0.45,
        -10.45,
        b.random() * 0.77 + 0.22,
        b.random() > 0.2 ? CANDLE : ICE,
        1.187,
        b.random() * 7
      );
    }
  }
  yield;
  yield* b.baking();
  yield;
  const phase = Math.PI * w.director[0] + w.director[1];
  const { waves } = lake(w, { level: 0, z: 2, depth: 30, waves: 0.87, tint: 0x08122d, samples: 4 }).uniforms;
  snowfall(w, { count: 3900, speed: 0.68, size: 0.92 });
  yield;
  const pen = showTitle && dedication(w, 'wishes', edition);
  yield;
  const sleigh = yield* ride(w);
  yield;
  // Now and then he throws a line around the moon and takes it along.
  const punch = [0, 0, 0, 0];
  let lastAccent = -Infinity;
  w.simulations.push((dt, air, t) => {
    if (air.accent.fresh) lastAccent = t;
    punch[0] = air.accent.body;
    punch[1] = air.accent.glint;
    punch[3] = air.pulse;
    sleigh.step(dt, air);
  });
  const hint = omens(
    { uniforms: w.uniforms, simulations: w.simulations, meter: { response: { punch } } },
    { rest: 70, first: 11 }
  );
  // A song title stands on the far water between the two trees.
  w.perch = linePerch([-6.2, 0, -1.4], [6.2, 0, -1.4], [0, 1.52, 0]);
  w.mirrorScale = 0.75;
  const moon = curtain.uniforms.moon.value;
  let start = 0,
    duration = 40,
    lap = null,
    begun = 0,
    towed = 0;
  w.begin = (at, length) => {
    start = at;
    duration = length;
    lap = null;
    lastAccent = -Infinity;
    const shot = w.take.shot;
    moon.set((shot[4] > 0 ? -1 : 1) * (0.297 + 0.081 * shot[10]), 0.256 + 0.079 * shot[5], -1).normalize();
    curtain.uniforms.moonRadius.value = 0.037 + 0.006 * shot[6];
  };
  const rest = new T.Vector3(),
    toMoon = new T.Vector3();
  w.hero = () => ({
    at: toMoon.copy(moon).multiplyScalar(100).add(w.camera.position).toArray(),
    radius: 100 * curtain.uniforms.moonRadius.value,
  });
  w.bloom = bloom.wishes;
  w.exposure = 0.81;
  w.updates.push((t) => {
    const { shot, verse } = w.take;
    const time = t - start;
    const narrow = Math.min(1, w.camera.aspect / 1.12);
    const sign = {
      size: (9.42 + 0.67 * verse[10]) * narrow,
      center: 5.09 + 0.14 * shot[8],
      depth: -1.7,
    };
    const title = (w.titleState = pen ? pen(t, time, duration, sign) : null);
    const cover = title?.cover || 0;
    // After one pass leave a still lake until the music calls him back.
    if (!lap || (lastAccent - begun > lap + 6 && t - lastAccent < 0.25)) {
      const first = !lap;
      // He is already in the water when the scene opens, and gallops in on later laps.
      begun = first ? start : t + 5;
      rest.copy(moon);
      sleigh.plan(
        first && title ? title.opensAt : 9.5,
        first && title ? title.endsAt : 23,
        moon.x < 0 ? 1 : -1
      );
      lap = Math.max(sleigh.length + 1, first ? duration + 3.5 : 0);
    }
    const now = t - begun;
    if (!sleigh.tow && now < sleigh.moonTime - 2.5 && hint.value.z > towed) {
      towed = hint.value.z;
      sleigh.route(true);
    }
    // Raise both eye and aim. Lifting the eye alone tips the lens down
    // and brings even more lake into frame during the writing.
    const sweep = Math.sin(t * 0.083 + phase);
    const horizon = smooth(-0.79, 0.86, shot[5] - 0.43 * shot[6]);
    // Look into the water first. It lies still until the hoofs come through,
    // and again when he has gone home.
    const mirror = Math.max(1 - smooth(9, 12.5, now), smooth(sleigh.home + 3, sleigh.home + 6, now));
    const low = mix(0.94 - 0.74 * horizon, 0.83, cover);
    // The sky is nearly empty. What hangs there later he has left behind.
    const lit = smooth(11, 24, now) * (1 - smooth(lap - 3.5, lap, now));
    curtain.uniforms.aurora.value = mix(0.2, 0.66, lit) + 0.12 * w.air.phrase.energy;
    waves.value = mix(0.87, 0.13, mirror);
    w.clarity.value = mix(0.21 + 0.23 * low, 0.5, mirror);
    w.still.value = mirror;
    const distance = 17.89 + 1.67 * shot[6] + 0.53 * Math.cos(t * 0.185 + phase);
    w.look(
      [
        (2.47 * shot[4] + (0.738 + 0.44 * shot[7]) * sweep) * (1 - 0.52 * cover),
        mix(2.32 + 1.91 * (1 - low) + 0.33 * shot[5], 2.75, mirror) + 0.19 * sweep,
        mix(distance, 16.9, mirror),
      ],
      [0.49 * shot[10] + 0.22 * sweep, mix(mix(4.07, 2.54, low), 2.45, mirror), -1.66],
      44.23 + 2.14 * shot[9] + 1.33 * low
    );
    sleigh.chart(rest, w.camera.position);
    sleigh.show(t, now, 1 - smooth(lap - 3.5, lap, now));
    if (sleigh.towed) moon.copy(sleigh.towed).sub(w.camera.position).normalize();
  });
  return w;
});
