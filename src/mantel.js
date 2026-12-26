import { gradual } from './gradual.js';
import {
  Parts,
  wood,
  lit,
  stone,
  brass,
  gold,
  iron,
  ruby,
  pine,
  knit,
  star,
  bow,
  RIGHT,
  PI,
  CANDLE,
} from './craft.js';
import { garland, wreath } from './greens.js';
import { fire } from './fire.js';
import { TAU } from './random.js';

const { cos, sin } = Math;
const stockings = [0x7d2730, 0x285344];
// Distinct from the electric lights, which can still shine in the dream.
export const candleFlame = 10;
const limestone = [0x9e7562, 0x764a41, 0x815952, 0x92685a, 0x795c58, 0xa07757, 0x866051].map(stone);
const beam = wood(0x6b3221);
const charcoal = stone(0x281620);
const sides = [-1, 1];
export function candle(b, x, y, z, r = 0.1, h = 0.326, tint = 0xffddad) {
  b.cyl(brass, x, y + 0.019, z, r * 1.49, 0.04);
  b.cyl(tint, x, y + h * 0.5, z, r, h, null, 20);
  b.cyl(lit(tint, 0.683, -2), x, y + h - 0.034, z, r * 1.017, 0.057);
  b.cyl(charcoal, x, y + h + 0.021, z, 0.007, 0.066);
  b.ball(lit(0xff9318, 4.171, -1, candleFlame), x, y + h + 0.087, z, 0.039, 0.091, 0.04, [0, 0, 0.076]);
  b.ball(lit(0xffeb68, 6.321, -1, candleFlame), x, y + h + 0.065, z + 0.017, 0.024, 0.049, 0.024);
  b.glow(x, y + h + 0.092, z + 0.054, 0.65, lit(CANDLE, 1, -21 * b.random(), candleFlame), 1.32, 0, 0.156);
}
function stocking(w, x, y, z, tint, side, index) {
  const b = new Parts(w, 146 + index);
  const cuff = knit(0xffefdc),
    body = knit(tint);
  b.ring(brass, 0, 0.01, 0.004, 0.057, 0.01, null, 14);
  b.soft(body, 0, -0.363, 0.013, 0.348, 0.609, 0.16, null, 0.37);
  b.ball(body, side * 0.116, -0.65, 0.036, 0.317, 0.151, 0.115, [0, 0, side * 0.176], 20);
  b.ball(cuff, side * 0.319, -0.603, 0.041, 0.137, 0.147, 0.116, [0, 0, side * 0.19], 16);
  b.ball(cuff, side * -0.09, -0.649, 0.023, 0.104, 0.136, 0.093);
  b.soft(cuff, 0, -0.104, 0.014, 0.396, 0.184, 0.196, null, 0.412);
  for (let i = 0; i < 16; i++) {
    const t = (i - 7.5) * 0.0234;
    b.ball(cuff, t, -0.101, 0.077, 0.027, 0.094, 0.049, null, 8);
  }
  for (const v of [-0.22, -0.519]) {
    b.box(cuff, 0, v, 0.094, 0.306, 0.018, 0.013);
    b.box(cuff, 0, v + 0.032, 0.096, 0.292, 0.008, 0.013);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3;
    b.at(0, -0.355, 0.103, [0, 0, a], () => {
      b.box(cuff, 0, 0.054, 0, 0.017, 0.109, 0.012);
      for (const s of sides) b.box(cuff, 0.018 * s, 0.067, 0, 0.015, 0.053, 0.013, [0, 0, -s * 0.757]);
    });
  }
  const sock = b.bake();
  sock.position.set(x, y, z);
  w.updates.push((t) => {
    const swing = w.stroke.swing(index);
    sock.rotation.z =
      side * (0.16 + 0.137 * swing) + 0.023 * sin(t * 1.1 + 1.67 * index) + w.air.wind * 0.039;
    // In the cat's dream the room is full of water and they float.
    const afloat = w.afloat || 0;
    sock.rotation.z += side * afloat * (0.62 + 0.14 * sin(t * 0.8 + 2.1 * index));
    sock.rotation.y = 0.16 * side + 0.042 * sin(t * 1.94 + index);
  });
}

function stonework(b) {
  const stoneAt = () => limestone[Math.floor(b.random() * limestone.length)];
  // Recessed firebox lined with soot-stained bricks.
  b.box(charcoal, 0, 1.309, -1.169, 3.04, 2.518, 0.296);
  for (let row = 0; row < 11; row++) {
    for (let j = -4; j <= 4; j++) {
      const px = j * 0.408 + (row % 2) * 0.2;
      if (Math.abs(px) > 1.639) continue;
      const hot = Math.abs(px) < 0.946 && row < 6;
      b.box(stone(hot ? 0x7c301a : 0x471f21), px, 0.266 + row * 0.193, -0.986, 0.393, 0.178, 0.099);
    }
  }
  for (const s of sides) {
    b.box(charcoal, s * 1.684, 1.206, -0.542, 0.833, 2.403, 1.014);
    for (let j = 0; j < 6; j++) {
      b.soft(stoneAt(), s * 1.695, 0.409 + j * 0.346, -0.447, 0.87, 0.335, 1.183, null, 0.076);
      b.box(stone(0x4a2c28), s * 1.284, 0.411 + j * 0.346, -0.443, 0.062, 0.324, 1.021);
    }
    for (const y of [0.323, 1.933]) {
      b.soft(stone(0xa07359), s * 1.683, y, -0.457, 0.994, 0.186, 1.392);
    }
  }
  // Shallow segmental arch, recessed with individual voussoirs.
  const r = 1.89,
    cy = 0.325,
    delta = 0.759;
  const cut = [
    [-2.074, 1.709],
    [-2.074, 2.641],
    [2.074, 2.641],
    [2.074, 1.709],
  ];
  for (let j = 0; j <= 30; j++) {
    const a = (1 - j / 15) * delta;
    cut.push([r * sin(a), cy + r * cos(a)]);
  }
  b.polygon(stone(0x734c3d), cut, -0.497, 1.248);
  for (let j = -6; j <= 6; j++) {
    const a = j * ((delta * 2) / 13);
    b.at(0, cy, 0, [0, 0, -a], () => {
      b.polygon(
        j === 0 ? stone(0xc39069) : stoneAt(),
        [
          [-0.105, 1.861],
          [0.105, 1.861],
          [0.129, 2.243],
          [-0.129, 2.243],
        ],
        -0.391,
        j === 0 ? 1.28 : 1.223,
        0.012
      );
    });
  }
  // Taller breast with staggered stones behind the wreath.
  b.box(0x452c2d, 0, 4.166, -1.004, 3.93, 3.32, 1.163);
  for (let j = 0; j <= 9; j++) {
    const widths = j % 2 ? [0.461, 0.947, 0.909, 1.068, 0.591] : [0.818, 1.25, 0.795, 1.113];
    let x = -1.988;
    for (const width of widths) {
      b.soft(
        stoneAt(),
        x + width * 0.5,
        2.778 + j * 0.341,
        -0.977,
        width - 0.017,
        0.328,
        1.218 + b.random() * 0.052,
        null,
        0.063
      );
      x += width;
    }
  }
  b.soft(stone(0x63413c), 0, 0.113, -0.163, 4.691, 0.264, 2.318);
  for (let j = 0; j < 7; j++)
    b.soft(stoneAt(), (j - 3) * 0.674, 0.263, -0.106, 0.666, 0.138, 2.274, null, 0.088);
  for (const s of sides) b.soft(beam, s * 1.863, 2.367, 0.128, 0.257, 0.512, 0.51, null, 0.068);
  b.soft(wood(0x542018), 0, 2.587, -0.382, 4.64, 0.21, 1.612, null, 0.082);
  b.soft(wood(0x853c1e), 0, 2.732, -0.377, 4.813, 0.141, 1.751, null, 0.157);
  b.box(brass, 0, 2.664, 0.499, 4.76, 0.024, 0.022);
}

function logs(b) {
  for (const side of sides) {
    for (const d of [-0.641, 0.043]) b.cyl(iron, side * 0.89, 0.489, d, 0.046, 0.37);
    b.box(iron, side * 0.89, 0.56, -0.302, 0.087, 0.091, 0.855);
    b.cyl(iron, side * 0.987, 0.604, 0.135, 0.037, 0.53);
    b.ball(brass, side * 0.987, 0.878, 0.135, 0.077);
    b.cyl(brass, side * 0.987, 0.777, 0.135, 0.062, 0.066);
  }
  for (let k = -5; k <= 5; k++) {
    b.box(iron, k * 0.181, 0.491, -0.279, 0.051, 0.053, 0.784);
    b.box(iron, k * 0.181, 0.572, 0.127, 0.045, 0.229, 0.045, [0.305, 0, 0]);
  }
  for (let j = 0; j < 101; j++) {
    const x = (b.random() - 0.5) * 1.86;
    const p =
      b.random() < 0.53
        ? charcoal
        : lit(b.random() > 0.5 ? 0xff3511 : 0xfe6907, 1.291 + b.random() * 2.4, -6 * b.random());
    b.pebble(p, x, 0.396 + 0.078 * b.random(), -0.261 + (b.random() - 0.5) * 0.617, 0.107, 0.062, 0.119, [
      0.522,
      b.random() * TAU,
      0.3,
    ]);
  }
  b.box(iron, 0, 0.539, 0.136, 1.997, 0.074, 0.058);
  for (const [x, y, z, tilt, angle, len, r] of [
    [-0.03, 0.637, -0.495, 0.035, -0.161, 1.97, 0.154],
    [0.034, 0.662, -0.117, 0.051, 0.082, 1.951, 0.13],
    [0.036, 0.834, -0.28, -0.042, 0.358, 1.675, 0.141],
    [-0.369, 0.822, -0.22, -0.394, -0.812, 0.962, 0.123],
  ]) {
    b.at(x, y, z, [0, angle, tilt], () => {
      const rot = [0, 0, RIGHT];
      b.cyl(wood(0x3c1d19), 0, 0, 0, r, len, rot);
      for (const s of sides) {
        b.cyl(wood(0xad5531), s * len * 0.501, 0, 0, r * 0.935, 0.015, rot);
        b.ring(lit(0xeb3c06, 0.857, -4), s * len * 0.506, 0, 0, 0.723 * r, 0.008, [0, RIGHT, 0], 16);
      }
      for (let j = 0; j < 21; j++) {
        const a = j * 2.387;
        const l = (0.13 + 0.22 * b.random()) * len;
        const p = j % 4 === 0 ? lit(0xff4106, 1.392, -j) : charcoal;
        b.rod(
          p,
          [(b.random() - 0.5) * (len - l) - l * 0.5, r * cos(a), r * sin(a)],
          [l * 0.61, r * 0.97 * cos(a + 0.136), r * 0.97 * sin(a + 0.136)],
          j % 4 === 0 ? 0.009 : 0.024,
          5
        );
      }
    });
  }
  b.glow(0, 0.911, -0.613, 2.488, 0xff4809, 0.774, -0.24);
  b.glow(0, 0.514, 0.308, 1.119, 0xff6013, 0.61, -0.49);
}

export const mantel = gradual(function* (w, b, x) {
  w.point(0, x, 1.153, 0.414, 0xff8227, 5.3, 6.33, 1.57);
  w.point(2, x, 1.17, -0.53, 0xff5521, 2.727, 3.414);
  w.point(3, x, 3.013, 0.533, CANDLE, 0.832, 3.241);
  const flames = fire(w, x, 0.558, 0);
  yield;
  b.at(x, 0, 0, null, () => {
    stonework(b);
    logs(b);
  });
  yield;
  b.at(x, 0, 0, null, () => {
    wreath(b, 0, 4.051, -0.079, 1.032);
    star(b, 0, 4.099, -0.178, 0.261, gold, false);
    garland(b, (u) => [4.511 * (u - 0.5), 2.766 - 0.302 * Math.abs(sin(PI * u * 3)), 0.568], 86, 0.116);
    for (const s of sides) {
      bow(b, s * 2.146, 2.681, 0.718, 0.328, ruby, -s * 0.137);
      for (let j = 0; j < 3; j++)
        candle(
          b,
          s * (1.335 + j * 0.331),
          2.816,
          0.026 + (j % 2) * 0.078,
          0.119,
          [0.284, 0.557, 0.4][s > 0 ? 2 - j : j],
          j === 2 ? 0xc52728 : 0xffe7bc
        );
      w.point(s === 1 ? 4 : 5, x + s * 1.649, 3.337, 0.132, CANDLE, 0.916, 2.225);
    }
    for (let j = 0; j < 11; j++) {
      const sx = (j - 5) * 0.203;
      b.cyl(j % 2 ? pine : gold, sx, 2.986, -0.036, 0.126, 0.256 + 0.199 * b.random(), null, 7, 0.011);
      b.cyl(timberColor, sx, 2.861, -0.036, 0.041, 0.13);
    }
    for (const [k, tint] of stockings.entries()) {
      const side = k ? 1 : -1;
      const dx = side * 1.348;
      b.ball(brass, dx, 2.608, 0.768, 0.067);
      stocking(w, x + dx, 2.575, 0.767, tint, side, k);
    }
  });
  return flames;
});
const timberColor = wood(0x43262a);
