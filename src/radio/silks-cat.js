// A cat that sits and pats at a butterfly. The butterfly is the end of her own tail.
import { TAU, mix, smooth } from '../random.js';
import { figureOf } from './silks-dancer.js';
import { Limb, Path, add } from './silks-path.js';
import { catHead, hoofed, placed } from './silks-solid.js';

const { sin, cos, PI } = Math;
const tube = (limb) => (v, a) => limb.at(v, a);
const coat = 0.98,
  mark = 0.52;
const cream = [0.98, 0.9];

export function* cat(butterfly) {
  const to = new Path();
  const leg = [
    [0, 0.24, 0.27],
    [0.35, 0.15, 0.17],
    [0.8, 0.115, 0.12],
    [0.92, 0.155, 0.16],
    [1, 0.1, 0.12],
  ];
  // White socks.
  const sock = (v) => (v > 0.72 ? cream : [coat, 0]);
  const stand = new Limb(
    [
      [0.3, 1.6, -0.2],
      [0.5, 0.95, -0.2],
      [0.52, 0.4, -0.18],
      [0.68, 0.1, -0.12],
    ],
    leg,
  );
  to.coil(hoofed(stand), 8, 34, { from: 1, till: 0.06, cover: 0.72, dye: sock });
  const shoulder = [0.36, 1.55, 0.26],
    lifted = new Limb([shoulder, [0.98, 1.08, 0.42], [1.42, 1.26, 0.5], [1.66, 1.66, 0.5]], leg);
  to.hop(lifted.frame(0.04).c);
  const paw = to.size;
  to.coil(tube(lifted), 8, 34, { from: 0.04, till: 0.995, cover: 0.72, dye: sock });
  to.tie(paw, 3, shoulder, 0.1, 0.45);
  yield;
  // From the nape down the back, wider and wider.
  const trunk = new Limb(
    [
      [0.36, 2.3, 0],
      [0.22, 1.9, 0],
      [-0.06, 1.4, 0],
      [-0.4, 0.86, 0],
      [-0.72, 0.42, 0],
      [-0.98, 0.26, 0],
    ],
    [
      [0, 0.3, 0.3],
      [0.18, 0.38, 0.37],
      [0.45, 0.52, 0.5],
      [0.66, 0.6, 0.56],
      [0.86, 0.42, 0.42],
      [1, 0.12, 0.12],
    ],
    [0, 0, 1],
  );
  const face = { at: [0.5, 2.66, 0.16], size: 0.66, turn: -0.5, tip: -0.2 };
  const nape = [0.36, 2.2, 0];
  to.hop(trunk.frame(0.02).c, [[0.3, 1.8, 0]]);
  const first = to.size;
  yield* catHead(to, placed(face), face.size, { coat, mark, cream });
  to.tie(first, 4, nape, 0, 0.02);
  const quick = [first, to.size];
  to.hop(trunk.frame(0.02).c);
  to.coil(tube(trunk), 12, 60, {
    from: 0.02,
    till: 0.97,
    cover: 0.72,
    dye: (v) => [mix(coat, mark, smooth(0.35, 0.95, v)), 0],
  });
  yield;
  // The haunch is a rosette, and a foot looks out below it.
  const hip = [-0.42, 0.66, 0.3];
  const foot = new Limb(
    [
      [-0.35, 0.22, 0.52],
      [0.05, 0.15, 0.64],
      [0.42, 0.13, 0.68],
    ],
    [
      [0, 0.16, 0.12],
      [0.7, 0.14, 0.11],
      [0.9, 0.15, 0.12],
      [1, 0.09, 0.08],
    ],
    [0, 1, 0],
  );
  to.hop(foot.frame(0.02).c);
  to.coil(tube(foot), 5, 30, { from: 0.02, till: 0.98, cover: 0.74, dye: () => cream });
  to.hop(add(hip, [0, 0, 0.36]), [[-0.2, 0.3, 0.4]]);
  to.coil(
    (v, a) => {
      const k = PI * 0.5 * v;
      return {
        p: add(hip, [0.6 * sin(k) * cos(a), 0.62 * sin(k) * sin(a), 0.36 * cos(k)]),
        c: hip,
      };
    },
    5,
    52,
    { from: 0.04, till: 1, cover: 0.74, dye: (v) => [mix(mark, coat, v), 0] },
  );
  yield;
  // Out behind her, up and over her head.
  const home = [2.0, 2.95, 0.5],
    size = 0.4,
    seat = add(home, [0, -2.3 * size, 0]);
  to.hop([-0.98, 0.26, 0], [[-0.6, 0.5, 0]]);
  const tail = to.size;
  to.dyed(mark, 0);
  to.push([-1.0, 0.27, 0], [0, 0.13, 0], 0.2);
  to.fly(
    [
      [-1.45, 0.24, 0.1],
      [-1.98, 0.62, 0.1],
      [-2.12, 1.5, 0],
      [-1.86, 2.6, -0.15],
      [-1.15, 3.6, -0.2],
      [-0.1, 4.2, -0.1],
      [1.0, 4.2, 0.15],
      [1.85, 3.7, 0.4],
      add(seat, butterfly.path.at[butterfly.wings[0]], size),
    ],
    150,
    {
      end: butterfly.path.wide[butterfly.wings[0]].map((x) => x * size),
      wide: 0.2,
      twists: 0.5,
      loose: (s) => 0.5 * sin(PI * s),
      tones: (s) => [mix(mark, 0.02, smooth(0.25, 0.8, s)), 0],
    },
  );
  const held = to.size;
  // It gives way more and more towards the butterfly.
  for (let i = tail; i < held; i++) {
    to.kind[i][1] = 5;
    to.kind[i][3] = smooth(0.1, 1, (i - tail) / (held - tail));
  }
  to.join(butterfly.path, size, seat, ...butterfly.wings);
  const loose = to.size;
  for (let i = held; i < loose; i++) if (!to.kind[i][1]) Object.assign(to.kind[i], { 1: 5, 3: 1 });
  to.dyed(0.02, 0);
  to.fly(
    [
      add(home, [0.25, -0.5, 0.2]),
      add(home, [0.7, -0.95, 0.2]),
      add(home, [1.25, -0.85, 0.1]),
      add(home, [1.9, -0.4, 0]),
    ],
    80,
    { wide: 0.14, twists: 1, loose: (s) => 0.6 * s },
  );
  for (let i = loose; i < to.size; i++) {
    to.kind[i][1] = 5;
    to.kind[i][3] = smooth(1, 0.4, (i - loose) / (to.size - loose));
  }
  return {
    ...figureOf(to),
    radius: 2.65,
    high: 2.35,
    joints: [home, home, shoulder, nape],
    face: { ...face, cat: true },
    quick,
  };
}
