import { wood, lit, stone, snow, gold, brass, iron, metal, star, CANDLE, RIGHT, PI, Parts } from './craft.js';
import { garland, wreath, fir } from './greens.js';
import { lamp } from './lighting.js';
import { plume } from './plume.js';
import { TAU, random, clamp } from './random.js';

const timber = wood(0x52272a),
  trim = wood(0x773627),
  clay = stone(0xa3422a);
const sides = [-1, 1],
  roof = [0x153a49, 0x821b21, 0x354163, 0x11545b];
const plaster = [0xe8b871, 0xc06951, 0xd49059, 0x719e99, 0xd18268, 0xd8c29f, 0xb76840];
const shutters = [0x12554c, 0x882631, 0x26434e];
function windowLight(b, x, y, z, yaw, width = 0.44, h = 0.604, slats = false, type = lamp.steady) {
  const rng = b.random,
    room = b.world.models.nets.village.sample(rng, 0.23),
    litUp = room[2] + 0.16 * b.world.layout[2] > -0.624;
  const tint = room[6] < -0.23 ? 0xff8c2a : 0xffbe61;
  const paint = litUp ? lit(tint, 1.563 + 0.66 * room[2], -22 - 17 * room[7] - rng(), type) : 0x263048;
  b.at(x, y, z, [0, yaw, 0], () => {
    b.box(timber, 0, 0, 0, width + 0.092, h + 0.084, 0.06);
    b.box(paint, 0, 0, 0.041, width, h, 0.033);
    b.box(timber, 0, 0.042, 0.072, width, 0.029, 0.028);
    b.box(timber, 0, 0, 0.072, 0.028, h, 0.028);
    b.box(trim, 0, -h * 0.5 - 0.048, 0.067, width + 0.2, 0.081, 0.19);
    b.box(snow, 0, -h * 0.5, 0.119, width + 0.186, 0.052, 0.11);
    if (litUp) b.glow(0, 0.024, 0.137, h * 1.29, paint, 0.69);
    if (slats) {
      const p = shutters[Math.floor(rng() * shutters.length)];
      for (const s of sides) {
        const dx = s * width * 0.789;
        b.box(p, dx, 0, 0.003, width * 0.34, h + 0.008, 0.035);
        for (const v of sides) b.box(trim, dx, h * v * 0.296, 0.032, width * 0.36, 0.05, 0.046);
      }
    }
  });
}
export function chalet(b, x, y, z, size = 1, yaw = 0, { fancy = true, smoke = false } = {}) {
  const rng = b.random;
  const house = b.world.models.nets.village.sample(rng, 0.21);
  const paint = (colors, value) => colors[Math.floor(clamp(0.5 + 0.56 * value, 0, 0.999) * colors.length)];
  const wall = paint(plaster, house[0]),
    roofColor = paint(roof, house[1]);
  b.at(
    x,
    y,
    z,
    [0, yaw, 0],
    () => {
      b.box(stone(0x635359), 0, 0.109, 0, 3.36, 0.48, 2.52);
      b.box(wall, 0, 1.38, 0, 3.17, 2.23, 2.43);
      b.polygon(
        wall,
        [
          [-1.585, 2.46],
          [0, 3.89],
          [1.585, 2.46],
        ],
        0,
        2.43
      );
      for (const h of [1.361, 2.47]) b.box(timber, 0, h, 0, 3.31, 0.123, 2.55);
      for (const s of sides) {
        for (const j of sides) b.box(timber, s * 1.548, 1.289, j * 1.193, 0.176, 2.52, 0.151);
        b.box(timber, s * 0.457, 1.407, 1.22, 0.094, 2.16, 0.089);
        b.box(timber, s * 0.531, 2.914, 1.22, 0.096, 0.827, 0.092);
        b.box(trim, s * 1.02, 2.749, 1.231, 0.062, 1.41, 0.13, [0, 0, -s * 0.806]);
        const slant = -s * 0.732;
        b.box(timber, s * 0.947, 3.104, 0, 2.637, 0.225, 3.073, [0, 0, slant]);
        b.box(roofColor, s * 0.976, 3.198, 0, 2.696, 0.117, 3.155, [0, 0, slant]);
        b.box(snow, s * 1.005, 3.279, 0, 2.66, 0.176, 3.165, [0, 0, slant]);
        b.box(snow, s * 1.958, 2.394, 0, 0.22, 0.224, 3.176);
        for (const h of [0.855, 1.918]) {
          windowLight(b, 1.015 * s, h, 1.237, 0, 0.467, 0.592, fancy, lamp.house);
          for (const j of sides)
            windowLight(b, 1.6 * s, h, j * 0.526, RIGHT * s, 0.451, 0.585, false, lamp.house);
        }
        if (!fancy) continue;
        for (let k = 0; k < 15; k++) {
          const u = (k + 0.3) / 15;
          const h = 3.828 - u * 1.715;
          b.lamp(
            s * (u * 1.901),
            h,
            1.567,
            0.033,
            k % 3 ? 0xffcd61 : 0xff802e,
            3.68,
            7.4,
            k * 0.311 + s,
            0,
            lamp.house
          );
          if (rng() > 0.43)
            b.cyl(snow, s * (u * 1.901), h - 0.025, 1.421, 0.018, 0.09 + 0.34 * rng(), null, 4, 2.1);
          if (k % 2 === 0)
            b.ball(snow, s * (u * 1.94), h + 0.374, 1.528, 0.237, 0.099, 0.101, [0, 0, slant], 8);
        }
      }
      windowLight(b, 0, 1.971, 1.237, 0, 0.467, 0.592, false, lamp.house);
      b.box(timber, 0, 0.613, 1.223, 0.722, 1.303, 0.154);
      b.box(roofColor, 0, 0.641, 1.315, 0.61, 1.258, 0.073);
      b.box(lit(CANDLE, 1.34, 0, lamp.house), 0, 0.961, 1.359, 0.422, 0.38, 0.02);
      b.box(timber, 0, 0.961, 1.383, 0.039, 0.38, 0.033);
      b.box(timber, 0, 0.961, 1.383, 0.434, 0.039, 0.033);
      b.box(snow, 0, 0.134, 1.442, 1.031, 0.176, 0.499);
      b.ball(gold, 0.219, 0.602, 1.392, 0.047);
      b.cyl(timber, 0, 3.062, 1.241, 0.33, 0.104, [RIGHT, 0, 0], 16);
      const attic = lit(0xffb849, 1.703, 0, lamp.house);
      b.cyl(attic, 0, 3.062, 1.302, 0.261, 0.042, [RIGHT, 0, 0], 16);
      b.box(timber, 0, 3.062, 1.34, 0.55, 0.04, 0.041);
      b.box(timber, 0, 3.062, 1.34, 0.04, 0.55, 0.041);
      b.glow(0, 3.062, 1.401, 0.847, attic, 0.68);
      if (fancy) {
        b.box(timber, 0, 1.445, 1.497, 2.836, 0.153, 0.5);
        b.box(trim, 0, 1.764, 1.742, 2.682, 0.054, 0.066);
        for (let k = 0; k < 21; k++) b.box(trim, (k - 10) * 0.131, 1.611, 1.746, 0.039, 0.311, 0.044);
        garland(b, (u) => [2.75 * (u - 0.5), 1.758 - 0.191 * Math.abs(Math.sin(u * TAU)), 1.8], 23, 0.057);
        wreath(b, 0, 1.692, 1.864, 0.236);
      }
      b.box(clay, 0.984, 3.439, -0.533, 0.443, 1.48, 0.49);
      b.box(timber, 0.984, 4.14, -0.533, 0.541, 0.171, 0.58);
      b.box(snow, 0.984, 4.254, -0.533, 0.553, 0.113, 0.59);
      if (smoke)
        plume(
          b.world,
          b.world.scene,
          x + size * (0.984 * Math.cos(yaw) - 0.533 * Math.sin(yaw)),
          y + 4.25 * size,
          z + size * (-0.984 * Math.sin(yaw) - 0.533 * Math.cos(yaw)),
          {
            size: size * 0.97,
            wind: 1.291,
            count: 67,
            period: 4.84 + rng() * 2.23,
            heat: 0,
            tint: 0x8586ad,
            seed: Math.floor(2394 * rng()),
          }
        );
    },
    size
  );
}

export function clockTower(w, b, x, y, z, size = 1, yaw = 0) {
  const bronze = metal(0x256965, 0.49);
  const h = 4.901;
  b.at(
    x,
    y,
    z,
    [0, yaw, 0],
    () => {
      b.box(stone(0xc59267), 0, 2.92, 0, 2.067, 5.84, 2.067);
      for (const s of sides)
        for (const j of sides) b.box(stone(0x7a4336), s * 0.976, 2.919, j * 0.976, 0.181, 5.859, 0.181);
      for (const y of [1.463, 2.74, 3.862, 5.98]) {
        b.box(timber, 0, y, 0, 2.359, 0.188, 2.359);
        b.box(snow, 0, y + 0.098, 0, 2.36, 0.083, 2.36);
      }
      for (let i = 0; i < 4; i++)
        b.at(0, 0, 0, [0, i * RIGHT, 0], () => {
          for (const a of [-0.476, 0, 0.476]) windowLight(b, a, 3.312, 1.041, 0, 0.209, 0.686);
          for (const a of [-0.351, 0.351]) windowLight(b, a, 2.07, 1.041, 0, 0.373, 0.701);
          b.cyl(timber, 0, h, 1.024, 0.932, 0.174, [RIGHT, 0, 0], 36);
          b.cyl(lit(0xffcf79, 1.79), 0, h, 1.136, 0.788, 0.051, [RIGHT, 0, 0], 36);
          b.ring(gold, 0, h, 1.143, 0.873, 0.057);
          for (let j = 0; j < 12; j++) {
            const a = (j * TAU) / 12;
            b.box(
              0x381729,
              0.674 * Math.sin(a),
              h + 0.674 * Math.cos(a),
              1.172,
              0.045,
              j % 3 ? 0.118 : 0.191,
              0.039,
              [0, 0, -a]
            );
          }
          b.cyl(gold, 0, h, 1.241, 0.083, 0.104, [RIGHT, 0, 0], 12);
          b.glow(0, h, 1.284, 2.13, CANDLE, 0.545);
          if (i !== 0) {
            b.rod(iron, [0, h, 1.191], [0.224, h + 0.36, 1.191], 0.038);
            b.rod(iron, [0, h, 1.201], [-0.477, h + 0.292, 1.201], 0.033);
          }
          for (const a of [-0.731, -0.425, -0.119, 0.187, 0.493, 0.799]) {
            b.box(lit(CANDLE, 1.22), a, 6.43, 0.829, 0.142, 0.548, 0.021);
          }
          for (let n = 0; n <= 12; n++)
            b.lamp((n - 6) * 0.196, 5.902, 1.191, 0.039, 0xffc05a, 4, 7, n * 0.419);
        });
      b.box(0x472830, 0, 6.428, 0, 1.624, 0.82, 1.624);
      for (const s of sides) for (const j of sides) b.cyl(brass, s * 0.915, 6.411, j * 0.915, 0.117, 0.751);
      b.box(timber, 0, 6.846, 0, 2.32, 0.102, 2.32);
      b.cyl(bronze, 0, 7.321, 0, 1.891, 0.958, [0, PI * 0.25, 0], 4, 0.382);
      b.cyl(snow, 0, 7.426, 0, 1.851, 0.93, [0, PI * 0.25, 0], 4, 0.329);
      b.cyl(bronze, 0, 8.505, 0, 0.581, 1.627, [0, PI * 0.25, 0], 8, 0.068);
      b.cyl(brass, 0, 9.329, 0, 0.068, 0.604);
      star(b, 0, 9.72, 0, 0.383);
    },
    size
  );
  for (const long of [false, true]) {
    const hand = new Parts(w);
    hand.box(0x291421, 0, long ? 0.26 : 0.167, 0, long ? 0.056 : 0.081, long ? 0.76 : 0.591, 0.02);
    const pointer = hand.bake();
    const d = (long ? 1.211 : 1.189) * size;
    pointer.position.set(x + d * Math.sin(yaw), y + h * size, z + d * Math.cos(yaw));
    pointer.scale.setScalar(size);
    pointer.rotation.order = 'YXZ';
    pointer.rotation.y = yaw;
    w.updates.push((t) => {
      const now = MIDWINTER_QA ? new Date(2026, 11, 24, 10, 8, t) : new Date();
      const minute = now.getMinutes() + now.getSeconds() / 60;
      pointer.rotation.z = -TAU * (long ? minute / 60 : (now.getHours() + minute / 60) / 12);
    });
  }
}

export function hamlet(
  b,
  { x = 0, y = 0, z = -10, n = 11, step = 4.19, scale = 1, seed = 231, warm = false } = {}
) {
  const rand = random(seed);
  for (let i = 0; i < n; i++) {
    const lot = b.world.models.nets.village.sample(rand, 0.17);
    const dx =
      (i - (n - 1) * 0.5) * step * (1 + 0.062 * b.world.layout[0]) + clamp(lot[3], -1, 1) * step * 0.091;
    const s = (0.906 + 0.169 * lot[4]) * scale;
    const dz = (0.56 + 0.61 * lot[7]) * scale;
    chalet(b, x + dx, y, z + dz, s, 0.442 * lot[5], { fancy: warm, smoke: warm && lot[6] > 0.216 });
    if (i % 2 === 0)
      fir(b, x + dx + step * 0.47, y - 0.173, z + dz + s, s * (3.62 + lot[1] * 1.21), {
        detail: warm ? 1 : 0,
        broad: 0.191,
      });
  }
}
