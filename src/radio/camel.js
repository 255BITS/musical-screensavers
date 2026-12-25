import * as T from 'three';
import { random } from '../random.js';
import { sculpt, join, egg, rod } from './sculpt.js';

// A dromedary, about 2.5 high, walking toward +x. `bone` says what moves a
// point: 0 body, 1 neck and head, 2 to 5 the legs, 6 the rider, 7 the load of
// one that nobody rides, 8 the closed litter of a giant. `cloth` is what a
// point is made of: 0 hide and hair, 1 the saddle cloth, 2 a robe, 3 sacking,
// 4 leather, rope and wood, 5 the light in the litter.
const { abs, sin, max, min, hypot } = Math;
const all = (k, ...d) => d.reduce((a, b) => join(a, b, k));
const step = (a, b, x) => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Matted hair.
const matted = (x, y, z) =>
  0.011 * sin(21 * x + 6 * y) * sin(13 * y - 5 * x + 11 * z) + 0.007 * sin(37 * x - 9 * z) * sin(29 * y + 7 * x);

function trunk(x, y, z) {
  const s = abs(z);
  const d = all(
    0.2,
    egg(x, y, z, 0.02, 1.55, 0, 0.82, 0.35, 0.33),
    egg(x, y, z, 0.5, 1.42, 0, 0.38, 0.44, 0.29),
    egg(x, y, z, -0.62, 1.6, 0, 0.36, 0.33, 0.29),
    egg(x, y, s, 0.5, 1.45, 0.17, 0.22, 0.38, 0.14),
    egg(x, y, s, -0.6, 1.47, 0.18, 0.26, 0.36, 0.14)
  );
  // The hump leans a little to the rear, and its top is ragged.
  const hump = join(egg(x, y, z, -0.1, 1.94, 0, 0.42, 0.36, 0.22), egg(x, y, z, -0.16, 2.14, 0, 0.22, 0.25, 0.14), 0.16);
  return join(d, hump, 0.24) + matted(x, y, z);
}
function throat(x, y, z) {
  const d = all(
    0.11,
    rod(x, y, z, [0.62, 1.52, 0], [0.98, 1.31, 0], 0.29, 0.21),
    rod(x, y, z, [0.98, 1.31, 0], [1.27, 1.43, 0], 0.21, 0.165),
    rod(x, y, z, [1.27, 1.43, 0], [1.42, 1.83, 0], 0.165, 0.12),
    rod(x, y, z, [1.42, 1.83, 0], [1.48, 2.24, 0], 0.12, 0.095)
  );
  return d + matted(x, y, z) * step(2.25, 1.9, y);
}
function skull(x, y, z) {
  const s = abs(z);
  let d = all(
    0.07,
    egg(x, y, z, 1.55, 2.32, 0, 0.17, 0.115, 0.095),
    rod(x, y, z, [1.62, 2.31, 0], [1.87, 2.235, 0], 0.085, 0.062),
    // The long jaw and a hanging lip.
    rod(x, y, z, [1.55, 2.24, 0], [1.86, 2.155, 0], 0.07, 0.036),
    egg(x, y, z, 1.915, 2.2, 0, 0.06, 0.062, 0.058),
    // Heavy brows over sunken eyes.
    egg(x, y, s, 1.62, 2.385, 0.07, 0.07, 0.032, 0.03)
  );
  d = -join(-d, egg(x, y, s, 1.665, 2.335, 0.105, 0.045, 0.026, 0.035), 0.03);
  d = join(d, rod(x, y, s, [1.45, 2.39, 0.07], [1.36, 2.49, 0.105], 0.034, 0.012), 0.03);
  return d;
}
const neck = (x, y, z) => join(throat(x, y, z), skull(x, y, z), 0.08);

// A leg as it stands, in its own frame: x from the hip, z from its middle.
const fore = (x, y, z) =>
  all(
    0.09,
    rod(x, y, z, [0, 1.42, 0], [0.01, 1.03, 0], 0.165, 0.1),
    rod(x, y, z, [0.01, 1.03, 0], [0.01, 0.74, 0], 0.1, 0.066),
    egg(x, y, z, 0.022, 0.71, 0, 0.078, 0.1, 0.074),
    rod(x, y, z, [0.005, 0.66, 0], [0, 0.17, 0], 0.052, 0.043),
    egg(x, y, z, 0.0, 0.16, 0, 0.066, 0.06, 0.062)
  );
const hind = (x, y, z) =>
  all(
    0.1,
    rod(x, y, z, [0.02, 1.42, 0], [0.07, 1.08, 0], 0.22, 0.135),
    rod(x, y, z, [0.07, 1.08, 0], [-0.045, 0.76, 0], 0.13, 0.062),
    // The point of the hock.
    egg(x, y, z, -0.075, 0.74, 0, 0.062, 0.085, 0.052),
    rod(x, y, z, [-0.045, 0.72, 0], [-0.005, 0.17, 0], 0.053, 0.042),
    egg(x, y, z, 0.0, 0.16, 0, 0.064, 0.06, 0.06)
  );
const foot = (x, y, z) => {
  const pad = join(egg(x, y, z, 0.045, 0.045, 0, 0.145, 0.062, 0.115), egg(x, y, z, 0.12, 0.05, 0, 0.08, 0.05, 0.1), 0.05);
  return -join(-pad, rod(x, y, z, [0.13, 0.1, 0], [0.24, 0.05, 0], 0.014, 0.02), 0.03);
};
const leg = (back) => (x, y, z) => {
  const d = join((back ? hind : fore)(x, y, z), foot(x, y, z), 0.07);
  return max(d + matted(x, y, z + 3) * step(0.75, 1.0, y), -y);
};

// Somebody bent forward, in a cloak that lies over the back of the animal.
const cloak = (x, y, z) => {
  const s = abs(z),
    fold =
      (0.02 * sin(17 * Math.atan2(z, x + 0.13) + 3 * y) + 0.01 * sin(31 * Math.atan2(z, x + 0.13) - 5 * y)) *
      step(2.85, 2.35, y);
  return (
    all(
      0.18,
      egg(x, y, z, -0.12, 2.42, 0, 0.29, 0.3, 0.25),
      rod(x, y, z, [-0.13, 2.4, 0], [-0.02, 2.82, 0], 0.24, 0.17),
      // Shoulders, arms brought together at the rein, thighs.
      egg(x, y, s, -0.03, 2.68, 0.14, 0.15, 0.16, 0.11),
      rod(x, y, s, [0.0, 2.64, 0.2], [0.17, 2.45, 0.23], 0.085, 0.075),
      rod(x, y, s, [0.17, 2.45, 0.24], [0.38, 2.42, 0.08], 0.075, 0.045),
      rod(x, y, s, [-0.05, 2.28, 0.2], [0.2, 1.92, 0.34], 0.14, 0.09),
      rod(x, y, s, [0.2, 1.92, 0.34], [0.12, 1.58, 0.36], 0.085, 0.05),
      // Its train, down behind.
      rod(x, y, z, [-0.24, 2.5, 0], [-0.56, 1.98, 0], 0.17, 0.1)
    ) + fold
  );
};
const cowl = (x, y, z) => {
  const d = all(
    0.08,
    egg(x, y, z, 0.05, 3.0, 0, 0.165, 0.18, 0.15),
    // It falls over the shoulders in one piece, and comes to a point in front.
    rod(x, y, z, [-0.05, 2.68, 0], [0.0, 2.98, 0], 0.31, 0.15),
    rod(x, y, z, [0.06, 3.1, 0], [0.2, 3.13, 0], 0.075, 0.03),
    // Its long end, thrown back over the shoulder.
    rod(x, y, z, [-0.04, 3.1, 0], [-0.17, 2.9, 0.02], 0.09, 0.07),
    rod(x, y, z, [-0.17, 2.9, 0.02], [-0.33, 2.58, 0.05], 0.07, 0.045)
  );
  return -join(-d, egg(x, y, z, 0.2, 2.98, 0, 0.09, 0.115, 0.088), 0.03) + 0.014 * sin(13 * Math.atan2(z, x + 0.05) + 2 * y) * step(3.0, 2.72, y);
};

const roll = (x, y, z) => {
  const s = abs(z);
  return all(
    0.04,
    rod(x, y, s, [-0.68, 1.8, 0.37], [0.5, 1.78, 0.37], 0.135) + 0.008 * sin(60 * hypot(y - 1.79, s - 0.37)),
    egg(x, y, s, -0.32, 1.42, 0.4, 0.27, 0.25, 0.14) + 0.014 * sin(19 * x) * sin(15 * y),
    egg(x, y, s, 0.2, 1.46, 0.39, 0.22, 0.22, 0.13) + 0.014 * sin(17 * x + 2) * sin(13 * y),
    egg(x, y, z, -0.12, 2.4, 0, 0.46, 0.19, 0.29) + 0.02 * sin(11 * x + 5 * z) * sin(9 * z + 1)
  );
};

// The litter of a giant: hide over ribs that spread from the saddle, low on the
// hump like the hood of a snake. The front ribs are bare, and a lamp hangs
// between them. The angle of a rib is from upright, positive toward the head.
const RIBS = [-1.26, -0.84, -0.42, 0, 0.42, 0.84],
  SEAT = [-0.08, 1.98];
const { cos } = Math;
const hood = (a) => 1 / hypot(sin(a) / 0.66, cos(a) / 0.96);
const litter = (x, y, z) => {
  const a = Math.atan2(x - SEAT[0], max(0.02, y - SEAT[1]));
  // Between two ribs the hide hangs in.
  const sag = 0.05 * (0.5 - 0.5 * cos((6.28318 * a) / 0.42)) * step(2.05, 2.35, y);
  const shell = (hypot((x - SEAT[0]) / 0.66, max(0, y - SEAT[1]) / 0.96, z / 0.46) - 1) * 0.44 + sag;
  const folds = 0.013 * sin(29 * x + 3 * y) * step(2.5, 2.0, y);
  // Torn away in front, along a slanting edge.
  const torn = (a - 0.1 - 0.09 * sin(19 * y) - 0.05 * sin(43 * y + 5 * z)) * 0.5;
  return max(shell + folds, torn, 1.72 + 0.05 * sin(9 * x) - y);
};
// `coarse` is how large its facets are.
export function* camel(coarse = 1) {
  const model = (distance, lo, hi, cell) => sculpt(distance, lo, hi, cell * coarse);
  const position = [],
    normal = [],
    bone = [],
    cloth = [],
    index = [];
  const rng = random(0x0ca3e1);
  function add(solid, b, k, dx = 0, dz = 0) {
    const first = position.length / 3;
    for (let i = 0; i < solid.position.length; i += 3) {
      position.push(solid.position[i] + dx, solid.position[i + 1], solid.position[i + 2] + dz);
      normal.push(solid.normal[i], solid.normal[i + 1], solid.normal[i + 2]);
      bone.push(b);
      cloth.push(k);
    }
    for (const i of solid.index) index.push(i + first);
  }
  // A pole, a cord or a strut.
  function stick(a, b, r, r1, k, m, sides = 6) {
    // Thin things need some width to have a shadow.
    if (coarse > 1.5) [r, r1] = [1.7 * r, 1.7 * r1];
    const d = b.map((v, i) => v - a[i]),
      l = hypot(...d);
    const u = abs(d[1]) < 0.8 * l ? [d[2], 0, -d[0]] : [0, -d[2], d[1]],
      n = hypot(...u);
    const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]].map(
      (q) => q / (l * n)
    );
    const first = position.length / 3;
    for (const [end, r2] of [
      [a, r],
      [b, r1],
    ])
      for (let i = 0; i < sides; i++) {
        const t = (6.28318 * i) / sides,
          away = u.map((q, j) => (q / n) * Math.cos(t) + v[j] * Math.sin(t));
        position.push(...end.map((q, j) => q + r2 * away[j]));
        normal.push(...away);
        bone.push(k);
        cloth.push(m);
      }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      index.push(first + i, first + j, first + sides + i, first + j, first + sides + j, first + sides + i);
    }
  }
  // One lock of hair, or one thread of a fringe. It is as lit as the skin under it.
  function lock([x, y, z], n, [a, b, c], long, wide, k, m) {
    const l = hypot(a, b, c) || 1,
      turn = rng() * 6.283,
      first = position.length / 3;
    const across = [Math.cos(turn) * wide, 0.2 * wide, Math.sin(turn) * wide];
    for (const s of [-1, 1]) position.push(x + s * across[0], y + s * across[1], z + s * across[2]);
    position.push(x + (a / l) * long, y + (b / l) * long, z + (c / l) * long);
    for (let i = 0; i < 3; i++) {
      normal.push(...n);
      bone.push(k);
      cloth.push(m);
    }
    index.push(first, first + 1, first + 2);
  }
  function hair(solid, k, m, zone, dx = 0, dz = 0) {
    for (let i = 0; i < solid.position.length; i += 3) {
      const [x, y, z] = solid.position.slice(i, i + 3),
        n = solid.normal.slice(i, i + 3);
      const r = rng(),
        z1 = zone(x, y, z, n);
      if (!z1 || r > z1[0] * Math.min(0.85, 1.3 / coarse)) continue;
      const [, long, lift, back] = z1;
      const seat = [x + dx - 0.02 * n[0], y - 0.02 * n[1], z + dz - 0.02 * n[2]];
      lock(
        seat,
        n,
        [n[0] * lift - back + 0.3 * (rng() - 0.5), n[1] * lift - 0.8, n[2] * lift + 0.3 * (rng() - 0.5)],
        long * (0.6 + 0.8 * rng()),
        0.018 + 0.017 * rng(),
        k,
        m
      );
    }
  }

  const body = yield* model(trunk, [-1.1, 0.9, -0.5], [1.05, 2.5, 0.5], 0.052);
  add(body, 0, 0);
  hair(body, 0, 0, (x, y, z, n) => {
    if (y > 1.95) return [0.75, 0.15, 1.5, 0.5];
    if (x > 0.35 && y < 1.75) return [0.5, 0.16, 0.35, 0.35];
    if (x < -0.45 && y > 1.3) return [0.25, 0.1, 0.4, 0.6];
    return y < 1.3 ? [0.5, 0.1, 0.3, 0.4] : n[1] > 0.3 ? [0.3, 0.09, 0.6, 0.9] : null;
  });
  yield;
  const front = yield* model(neck, [0.35, 0.95, -0.36], [2.05, 2.6, 0.36], 0.036);
  add(front, 1, 0);
  hair(front, 1, 0, (x, y, z, n) => {
    // A long beard down the throat, and a short mane.
    if (y > 2.16) return x < 1.52 && n[1] > 0.2 ? [0.5, 0.075, 1.2, 0.3] : null;
    if (y < 2.0 && (n[1] < -0.1 || (y > 1.45 && n[0] > 0.45))) return [0.75, 0.05 + 0.13 * step(2.0, 1.5, y), 0.25, 0.3];
    if (y > 2.0 && x > 1.52) return null;
    return n[0] < -0.3 || n[1] > 0.5 ? [0.45, 0.1, 0.9, 0.5] : null;
  });
  yield;
  // Fore legs first, then hind, near and far side.
  for (const back of [false, true]) {
    const one = yield* model(leg(back), [-0.32, -0.03, -0.27], [0.34, 1.72, 0.27], 0.036);
    for (const side of [0, 1]) {
      const k = (back ? 4 : 2) + side,
        dx = back ? -0.62 : 0.55,
        dz = (side ? 1 : -1) * (back ? 0.17 : 0.16);
      add(one, k, 0, dx, dz);
      // Cuffs of long hair over the knee.
      hair(one, k, 0, (x, y) => (y > 0.86 && y < 1.4 ? [0.5, 0.13, 0.3, 0.2] : null), dx, dz);
    }
    yield;
  }
  const tail = yield* model(
    (x, y, z) =>
      all(
        0.05,
        rod(x, y, z, [-0.88, 1.7, 0], [-1.03, 1.46, 0], 0.055, 0.03),
        rod(x, y, z, [-1.03, 1.46, 0], [-1.04, 1.12, 0], 0.028, 0.03),
        egg(x, y, z, -1.04, 1.02, 0, 0.045, 0.12, 0.045)
      ),
    [-1.2, 0.82, -0.12],
    [-0.76, 1.82, 0.12],
    0.03
  );
  add(tail, 0, 0);
  hair(tail, 0, 0, (x, y) => (y < 1.2 ? [0.9, 0.16, 0.25, 0.1] : null));

  // The saddle cloth is the skin of the animal, a little farther out, with a
  // worn hem.
  const hem = (x) => 1.27 + 0.05 * sin(5 * x + 1) + 0.025 * sin(23 * x);
  const rug = yield* model(
    (x, y, z) =>
      max(
        trunk(x, y, z) - 0.05 - 0.014 * sin(17 * x + 4 * abs(z)) * step(1.9, 1.35, y),
        abs(x + 0.1) - 0.5 - 0.02 * sin(15 * y),
        hem(x) - y
      ),
    [-0.75, 1.1, -0.52],
    [0.55, 2.55, 0.52],
    0.05
  );
  add(rug, 0, 1);
  hair(rug, 0, 1, (x, y) => (y < hem(x) + 0.05 ? [1, 0.16, 0.05, 0.05] : null));
  yield;
  // Girth, breast strap and crupper; a collar and a halter; a water skin.
  const strap = (d, k, wide) => max(d - 0.022, abs(k) - wide);
  add(
    yield* model(
      (x, y, z) => {
        const d = trunk(x, y, z);
        return min(
          strap(d, x - 0.3 + 0.12 * (y - 1.5), 0.034),
          max(strap(d, x + 0.4, 0.03), y - 1.75),
          max(strap(d, y - 1.52 + 0.18 * (x - 0.5), 0.03), 0.3 - x),
          max(strap(d, y - 1.72, 0.027), x + 0.5)
        );
      },
      [-1.1, 0.95, -0.5],
      [1.02, 1.95, 0.5],
      0.028
    ),
    0,
    4
  );
  yield;
  const halter = yield* model(
    (x, y, z) => {
      const d = skull(x, y, z);
      return min(
        max(d - 0.016, abs(x - 1.78) - 0.02),
        max(d - 0.016, abs(x - 1.52 + 0.4 * (y - 2.3)) - 0.02),
        max(d - 0.014, abs(y - 2.29 + 0.28 * (x - 1.65)) - 0.014, x - 1.78, 1.5 - x),
        max(throat(x, y, z) - 0.022, abs(0.8 * (y - 1.62) + 0.55 * (x - 1.36)) - 0.035)
      );
    },
    [1.0, 1.3, -0.24],
    [2.0, 2.52, 0.24],
    0.026
  );
  add(halter, 1, 4);
  hair(halter, 1, 1, (x, y) => (y < 1.8 && y > 1.3 ? [0.4, 0.17, 0.2, 0] : null));
  // The rein, to the hand of a rider or to the pack.
  for (const s of [-1, 1]) {
    stick([1.76, 2.24, 0.07 * s], [1.2, 1.94, 0.13 * s], 0.012, 0.012, 1, 4, 5);
    stick([1.2, 1.94, 0.13 * s], [0.3, 2.36, 0.09 * s], 0.012, 0.012, 1, 4, 5);
  }
  add(
    yield* model(
      (x, y, z) =>
        join(
          egg(x, y, abs(z), -0.2, 1.4, 0.42, 0.25, 0.2, 0.1) + 0.012 * sin(21 * x) * sin(17 * y),
          rod(x, y, abs(z), [-0.02, 1.5, 0.42], [0.12, 1.66, 0.4], 0.05, 0.025),
          0.06
        ),
      [-0.55, 1.1, -0.6],
      [0.25, 1.75, 0.6],
      0.045
    ),
    0,
    3
  );
  yield;

  // Who rides, with a lance and a torn pennant.
  const robe = yield* model(cloak, [-0.78, 1.42, -0.5], [0.52, 2.98, 0.5], 0.045);
  add(robe, 6, 2);
  hair(robe, 6, 2, (x, y, z, n) => (y < 2.05 && n[1] < 0.2 ? [0.6, 0.13, 0.2, 0.3] : null));
  add(yield* model(cowl, [-0.48, 2.36, -0.36], [0.36, 3.3, 0.36], 0.034), 6, 2);
  stick([0.36, 1.75, 0.3], [-0.12, 3.82, 0.3], 0.022, 0.016, 6, 4);
  stick([-0.12, 3.82, 0.3], [-0.14, 3.92, 0.3], 0.018, 0.05, 6, 4, 4);
  stick([-0.14, 3.92, 0.3], [-0.2, 4.2, 0.3], 0.05, 0.003, 6, 4, 4);
  for (const [y, long] of [
    [3.72, 0.62],
    [3.62, 0.44],
    [3.53, 0.56],
    [3.44, 0.3],
  ]) {
    const x = 0.36 - ((y - 1.75) * 0.48) / 2.07,
      first = position.length / 3;
    position.push(x, y + 0.06, 0.3, x, y - 0.06, 0.3, x - long, y - 0.1 - 0.2 * long, 0.3 + 0.08 * long);
    for (let i = 0; i < 3; i++) {
      normal.push(0.1, 0.2, 0.97);
      bone.push(6);
      cloth.push(1);
    }
    index.push(first, first + 1, first + 2);
  }
  yield;

  // What the others carry.
  add(yield* model(roll, [-0.9, 1.1, -0.6], [0.72, 2.7, 0.6], 0.05), 7, 3);
  add(
    yield* model(
      (x, y, z) => {
        const d = roll(x, y, z) - 0.018;
        return max(d, min(abs(x + 0.46), abs(x - 0.26), abs(x + 0.1)) - 0.024);
      },
      [-0.62, 1.1, -0.62],
      [0.42, 2.7, 0.62],
      0.036
    ),
    7,
    4
  );
  // Tent poles.
  stick([-1.14, 2.02, 0.2], [0.72, 2.5, 0.16], 0.026, 0.016, 7, 4);
  stick([-1.2, 2.08, -0.2], [0.66, 2.46, -0.18], 0.026, 0.016, 7, 4);
  stick([-1.3, 2.2, -0.05], [0.6, 2.62, 0.08], 0.022, 0.014, 7, 4);
  yield;
  const tent = yield* model(litter, [-0.8, 1.6, -0.56], [0.36, 3.02, 0.56], 0.045);
  add(tent, 8, 1);
  hair(tent, 8, 1, (x, y) =>
    y < 1.86 ? [0.9, 0.17, 0.05, 0] : x > 0 && y > 2 && Math.atan2(x + 0.08, y - 1.98) > 0.02 ? [0.4, 0.12, 0.1, -0.3] : null
  );
  for (const a of RIBS) {
    const r = hood(a) + 0.012,
      at = (t, out = 0) => [
        SEAT[0] + (r * sin(t) + out) * sin(a),
        SEAT[1] + (r * sin(t) + out) * cos(a),
        -0.475 * cos(t),
      ];
    for (let i = 0; i < 9; i++) stick(at((Math.PI * i) / 9), at((Math.PI * (i + 1)) / 9), 0.021, 0.021, 8, 4, 5);
    // The spine of it stands out beyond the hide, bent to the rear.
    const top = at(Math.PI / 2);
    stick(top, [top[0] + 0.11 * sin(a) - 0.05, top[1] + 0.13 * cos(a) + 0.03, 0], 0.026, 0.004, 8, 4, 5);
  }
  for (const s of [-1, 1]) stick([-0.86, 1.95, 0.48 * s], [0.68, 2.0, 0.48 * s], 0.028, 0.02, 8, 4);
  // The lamp, and one seam in the hide that does not close.
  stick([0.27, 2.82, 0], [0.27, 2.6, 0], 0.012, 0.012, 8, 4, 4);
  for (const [y, r, y1, r1] of [
    [2.61, 0.02, 2.55, 0.06],
    [2.55, 0.06, 2.41, 0.045],
  ])
    stick([0.27, y, 0], [0.27, y1, 0], r, r1, 8, 5, 6);
  for (const s of [-1, 1]) {
    const first = position.length / 3;
    for (const [x, y] of [
      [-0.15, 2.24],
      [-0.11, 2.32],
      [-0.27, 2.62],
      [-0.23, 2.74],
    ]) {
      const up = (y - SEAT[1]) / 0.96,
        out = (x - SEAT[0]) / 0.66;
      position.push(x, y, s * 0.468 * Math.sqrt(1 - up * up - out * out));
      normal.push(0, 0, s);
      bone.push(8);
      cloth.push(5);
    }
    index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('bone', new T.Float32BufferAttribute(bone, 1));
  g.setAttribute('cloth', new T.Float32BufferAttribute(cloth, 1));
  g.setIndex(index);
  return g;
}
