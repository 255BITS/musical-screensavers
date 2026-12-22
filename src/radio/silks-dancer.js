// A dancer on the tip of one foot, in a few long sweeps. The ribbon leaves by her hand.
import { TAU, mix, smooth } from '../random.js';
import { placed } from './silks-head.js';
import { Limb, Path, add, cross, mirrored, unit } from './silks-path.js';
import { closed, dollHead, wind } from './silks-solid.js';

const { sin, cos, PI } = Math;
export const figureOf = (path) => ({ path, start: path.at[0], end: path.at.at(-1) });

const skin = [0.94, 0.93],
  shoe = 0.98;
export function* dancer() {
  const to = new Path(),
    limb = [
      [0, 0.16, 0.17],
      [0.2, 0.175, 0.18],
      [0.46, 0.1, 0.105],
      [0.53, 0.098, 0.1],
      [0.67, 0.105, 0.115],
      [0.88, 0.05, 0.052],
      [0.94, 0.056, 0.066],
      [1, 0.02, 0.022],
    ];
  const stand = new Limb(
      [
        [-0.02, 2.2, 0.06],
        [0.03, 1.25, 0.09],
        [-0.02, 0.42, 0.04],
        [0.02, 0.02, 0.05],
      ],
      limb,
    ),
    free = new Limb(
      [
        [-0.02, 2.24, -0.05],
        [-0.92, 2.42, -0.16],
        [-1.72, 2.9, -0.2],
        [-2.02, 3.2, -0.2],
      ],
      limb,
    );
  // Ivory, and a shoe whose laces run up to the calf.
  const stocking = (i) => (v) => [shoe, i === 1 ? 0 : skin[1] * smooth(0.86, 0.8, v)];
  const legs = { fill: 0.76, twist: 2.4, steps: 44, tip: 0.06, dyes: stocking };
  to.gores(stand, 3, { ...legs, from: 0.998, till: 0.01 });
  yield;
  to.hop(free.frame(0.03).c, [[-0.02, 2.2, 0]]);
  to.gores(free, 4, { ...legs, from: 0.03, till: 0.998, fill: 0.8 });
  yield;
  // The skirt: three rounds of petals.
  const waist = [0, 2.34, 0],
    tip = unit([0.2, 1, 0.2]),
    X = unit(cross(tip, [0, 0, 1])),
    Z = cross(X, tip);
  to.hop([0, 2.28, 0], [free.frame(0.5).c]);
  for (const [n, far, high, tone, turn] of [
    [11, 1.42, -0.09, 0.55, 0],
    [11, 1.18, 0.0, 0.78, 0.5],
    [9, 0.88, 0.08, 0.98, 0.25],
  ]) {
    to.dyed(tone, 0.04);
    to.lay(
      (u) => {
        const k = u * n + turn,
          q = 0.5 - 0.5 * cos(TAU * u * n),
          a = (TAU / n) * (k + 0.36 * sin(TAU * u * n)),
          r = mix(0.17, far, q),
          y = high - 0.24 * q * q + 0.11 * q * sin(3 * a);
        return add(add(add(waist, X, r * cos(a)), Z, r * sin(a)), tip, y);
      },
      n * 36,
      () => tip,
      () => 0.135,
      0.05,
    );
  }
  yield;
  // The bodice: staves from the waist to the breast.
  const trunk = new Limb(
    [
      [-0.03, 2.26, 0],
      [0.03, 2.56, 0],
      [0.12, 2.94, 0],
      [0.18, 3.26, 0],
    ],
    [
      [0, 0.17, 0.17],
      [0.25, 0.14, 0.15],
      [0.58, 0.195, 0.215],
      [0.76, 0.185, 0.225],
      [0.86, 0.125, 0.205],
      [0.93, 0.095, 0.12],
      [1, 0.075, 0.075],
    ],
  );
  to.hop(trunk.frame(0.02).c);
  to.gores(trunk, 9, {
    from: 0.02,
    till: 0.78,
    fill: 0.8,
    steps: 22,
    tip: 0.12,
    dyes: (i) => [i % 3 === 1 ? 0.55 : 0.99, 0],
  });
  // Her skin goes on under the bodice.
  const under = ({ p, c }) => ({ p: p.map((x, i) => mix(c[i], x, 0.96)), c });
  to.hop(trunk.frame(0.68).c);
  yield* wind(to, (v, a) => under(trunk.at(v, a)), 8, 48, { dye: closed(...skin), from: 0.68 });
  yield;
  const seat = { at: [0.24, 3.7, 0], size: 0.32, turn: -0.95 };
  yield* dollHead(to, placed(seat), seat.size, skin);
  const arm = [
      [0, 0.06, 0.06],
      [0.14, 0.076, 0.08],
      [0.48, 0.05, 0.052],
      [0.64, 0.05, 0.05],
      [0.86, 0.029, 0.029],
      [0.93, 0.03, 0.026],
      [1, 0.004, 0.004],
    ],
    back = new Limb(
      [
        [0.1, 3.08, -0.19],
        [-0.3, 3.06, -0.42],
        [-0.8, 3.24, -0.5],
        [-1.16, 3.5, -0.46],
      ],
      arm,
    ),
    front = new Limb(
      [
        [0.18, 3.09, 0.2],
        [0.58, 3.14, 0.36],
        [1.04, 3.46, 0.38],
        [1.32, 3.9, 0.36],
      ],
      arm,
    );
  to.hop(back.frame(0.02).c, [
    [0.25, 3.5, 0],
    [0.13, 3.1, 0],
  ]);
  yield* wind(to, (v, a) => back.at(v, a), 18, 20, { dye: closed(...skin) });
  to.hop(front.frame(0.02).c, [[0.12, 3.05, 0]]);
  yield* wind(to, (v, a) => front.at(v, a), 18, 20, { dye: closed(...skin) });
  // From her hand it goes in rings, as gymnasts throw it.
  const rings = Array.from({ length: 17 }, (_, i) => {
    const k = i / 16,
      a = 1.4 + k * 3 * TAU,
      r = 0.36 * smooth(0, 0.2, k);
    return [1.42 + 1.75 * k, 3.98 + r * sin(a) + 0.12 * k, 0.36 + r * cos(a)];
  });
  to.dyed(0.3, 0);
  to.fly(rings, 150, { wide: 0.14, twists: 0, loose: (u) => 0.35 * u });
  return { ...figureOf(to), radius: 2.2, high: 2.35, face: seat };
}
// The same, looking the other way.
export function* rider() {
  const { path, face } = yield* dancer();
  return {
    path: mirrored(path),
    face: { ...face, at: [-face.at[0], face.at[1], face.at[2]], turn: -face.turn },
  };
}
