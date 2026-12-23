// A dancer on the tip of one foot, in a few long sweeps. The ribbon leaves by her hand.
import { TAU, mix, smooth } from '../random.js';
import { Limb, Path, add, cross, mirrored, unit } from './silks-path.js';
import { dollHead, placed } from './silks-solid.js';

const { sin, cos } = Math;
const tube = (limb) => (v, a) => limb.at(v, a);
export const figureOf = (path) => ({ path, start: path.at[0], end: path.at.at(-1) });

const skin = [0.94, 0.93],
  shoe = 0.98;
// Where her ribbon goes from her hand: up and over and round, as gymnasts throw it. On a horse
// it streams behind her.
const thrown = [
  [1.5, 4.3, 0.4],
  [1.95, 4.62, 0.4],
  [2.6, 4.5, 0.2],
  [3.05, 3.85, 0],
  [2.85, 3.1, 0],
  [2.25, 2.95, 0.2],
  [1.95, 3.45, 0.4],
  [2.4, 3.9, 0.4],
  [3.1, 3.6, 0.2],
  [3.6, 2.85, 0],
  [4.1, 2.5, 0],
  [4.7, 2.7, 0.1],
];
const streaming = [
  [1.36, 4.5, 0.4],
  [0.95, 5.0, 0.3],
  [0.1, 5.1, 0.1],
  [-0.8, 4.7, 0],
  [-1.6, 4.45, 0.1],
  [-2.4, 4.75, 0.2],
  [-3.2, 4.8, 0.1],
  [-3.9, 4.35, 0],
];
export function* dancer(ribbon = thrown) {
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
  // Ivory, and a bright shoe whose laces run up to the calf.
  const stocking = (v) => [shoe, 0.8 * smooth(0.9, 0.2, v)];
  const leg = { cover: 0.68, dye: stocking };
  to.coil(tube(stand), 9, 32, { ...leg, from: 0.995, till: 0.02 });
  yield;
  to.hop(free.frame(0.03).c, [[-0.02, 2.2, 0]]);
  to.coil(tube(free), 9, 32, { ...leg, from: 0.03, till: 0.995 });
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
  const under = (v, a) => {
    const { p, c } = trunk.at(v, a);
    return { p: p.map((x, i) => mix(c[i], x, 0.96)), c };
  };
  to.hop(trunk.frame(0.66).c);
  to.dyed(...skin);
  to.coil(under, 3, 56, { from: 0.66, till: 0.97, cover: 0.8 });
  yield;
  const first = to.size;
  const seat = { at: [0.24, 3.62, 0], size: 0.32, turn: -0.95 };
  yield* dollHead(to, placed(seat), seat.size, skin);
  const quick = [first, to.size];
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
  to.dyed(...skin);
  to.coil(tube(back), 5, 40, { cover: 0.76 });
  // The skirt: three rounds of petals.
  const waist = [0, 2.34, 0],
    tip = unit([0.2, 1, 0.2]),
    X = unit(cross(tip, [0, 0, 1])),
    Z = cross(X, tip);
  to.hop([0, 2.28, 0], [[0.15, 3, 0]]);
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
  to.dyed(...skin);
  to.hop(front.frame(0.02).c, [
    [0.05, 2.5, 0],
    [0.14, 3, 0],
  ]);
  to.coil(tube(front), 5, 40, { cover: 0.76 });
  to.dyed(0.02, 0);
  to.fly(ribbon, 170, {
    // It shows us its broad side to the end.
    end: [0.03, 0.15, 0.05],
    wide: 0.17,
    twists: 1,
    open: 0.05,
    loose: (u) => 0.3 * u,
  });
  return { ...figureOf(to), radius: 2.35, high: 2.42, face: seat, quick };
}
// The same, looking the other way.
export function* rider() {
  const { path, face, quick } = yield* dancer(streaming);
  return {
    quick,
    path: mirrored(path),
    face: { ...face, at: [-face.at[0], face.at[1], face.at[2]], turn: -face.turn },
  };
}
