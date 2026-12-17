import { world } from './world.js';
import { Parts, snow, CANDLE, ICE } from './craft.js';
import { random, mix, smooth } from './random.js';
import { dedication } from './inscription.js';
import { sky, lake, peaks, snowfall } from './weather.js';
import { chalet } from './village.js';
import { fir, forest, lantern } from './greens.js';
import { lightShow } from './lights.js';
import { procession } from './procession.js';

export function wishes(models, seed = 732, showTitle = true) {
  const rng = random(seed ^ 101);
  const w = world(models, {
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
  peaks(w, { h: 9.53, y: -2.68, z: -34, seed: seed ^ 875 });
  const b = new Parts(w, seed ^ 675);
  forest(b, -34, 34, -19, -0.64, 104, 1.8, 5.1, 4);
  forest(b, -27, 27, -14, -0.5, 64, 1.35, 3.34, 3, 0);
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
    fir(b, side * 7.84, 0.36, 0.68, side > 0 ? 6.22 : 6.87, {
      hero: true,
      festive: true,
      iced: true,
      broad: 0.24,
    });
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
  b.bake();
  lightShow(w, [0, 5.0, -1.73], seed ^ 801);
  const phase = Math.PI * w.director[0] + w.director[1];
  lake(w, { level: 0, z: 2, depth: 30, waves: 0.32, tint: 0x08122d });
  snowfall(w, { count: 3900, speed: 0.68, size: 0.92 });
  const pen = showTitle && dedication(w, 'wishes');
  const crossing = pen && procession(w);
  w.mirrorScale = 0.557;
  let start = 0,
    duration = 40;
  w.begin = (at, length) => {
    start = at;
    duration = length;
    const shot = w.take.shot;
    curtain.uniforms.moon.value
      .set((shot[4] > 0 ? -1 : 1) * (0.297 + 0.081 * shot[10]), 0.246 + 0.089 * shot[5], -1)
      .normalize();
    curtain.uniforms.moonRadius.value = 0.032 + 0.009 * shot[6];
  };
  w.bloom = 0.29;
  w.exposure = 0.81;
  w.updates.push((t) => {
    const { shot, verse } = w.take;
    const time = t - start;
    const narrow = Math.min(1, w.camera.aspect / 1.12);
    const sign = {
      size: (9.42 + 0.67 * verse[10]) * narrow,
      center: 3.34 + 0.17 * shot[8],
      depth: -1.7,
    };
    const title = (w.titleState = pen ? pen(t, time, duration, sign) : null);
    const crossingNow = crossing ? crossing(time, title, duration, narrow) : 0;
    const cover = Math.max(title?.cover || 0, crossingNow);
    // Give the reflected tip of the tallest sculpture room in frame.
    // Some passes skim the water. Others rise to look into the valley.
    const sweep = Math.sin(t * 0.156 + phase);
    const horizon = smooth(-0.79, 0.86, shot[5] - 0.43 * shot[6]);
    const low = mix(0.94 - 0.66 * horizon, 1, cover);
    const reach = mix(0.953 + 0.061 * shot[9], 0.863, low);
    w.showFlock(1 - cover, mix(4.39, 3.74, low), reach * narrow);
    curtain.uniforms.aurora.value = 0.63 + 0.11 * w.air.energy + 0.27 * w.air.spectrum.mid;
    w.clarity.value = 0.51 + 0.46 * low;
    w.bloom = 0.277 + 0.034 * w.air.sparkle + 0.031 * w.air.accent.glint;
    const distance = 17.89 + 1.67 * shot[6] + 0.53 * Math.cos(t * 0.185 + phase);
    w.look(
      [
        (2.47 * shot[4] + (0.738 + 0.44 * shot[7]) * sweep) * (1 - 0.52 * cover),
        1.09 + 2.34 * (1 - low) + 0.42 * shot[5] + 0.19 * sweep,
        distance,
      ],
      [0.49 * shot[10] + 0.22 * sweep, mix(2.66, 0.434, low), -1.66],
      44.23 + 2.14 * shot[9] + 1.33 * low
    );
  });
  return w;
}
