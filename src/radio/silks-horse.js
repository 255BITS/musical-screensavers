// A horse of long sweeps: they run side by side from the tail over the back to the ears, and
// down every leg. It prances, and a dancer stands on its back; or it has wings and rears.
import { TAU, clamp, mix, smooth } from '../random.js';
import { figureOf, rider } from './silks-dancer.js';
import { Limb, Path, add, cross, mirrored, unit } from './silks-path.js';
import { closed, hoofed, muzzle, steed, wind } from './silks-solid.js';

const { sin, cos, min, PI } = Math;
const ink = [2, 0];

export function* horse(wings) {
  const to = new Path(),
    tilt = wings ? 0.62 : 0.05,
    c = cos(tilt),
    s = sin(tilt);
  // The body is raised about the hips; x runs to the nose until the end.
  const up = ([x, y, z = 0], k = 1) => {
    const px = x + 0.95,
      py = y - 1.9;
    return [
      mix(x, -0.95 + c * px - s * py, k) - (wings ? 0.35 : 0),
      mix(y, 1.9 + s * px + c * py, k) - (wings ? 0.05 : 0),
      z,
    ];
  };
  // Haunch, stifle, hock, cannon, fetlock, pastern, hoof.
  const hind = [
      [0, 0.05, 0.04],
      [0.05, 0.22, 0.13],
      [0.13, 0.35, 0.2],
      [0.24, 0.29, 0.18],
      [0.38, 0.155, 0.125],
      [0.47, 0.115, 0.095],
      [0.515, 0.14, 0.105],
      [0.58, 0.088, 0.08],
      [0.7, 0.078, 0.074],
      [0.755, 0.104, 0.092],
      [0.83, 0.076, 0.074],
      [0.875, 0.104, 0.096],
      [1, 0.16, 0.135],
    ],
    fore = [
      [0, 0.1, 0.06],
      [0.13, 0.25, 0.16],
      [0.26, 0.185, 0.14],
      [0.42, 0.105, 0.095],
      [0.5, 0.124, 0.106],
      [0.58, 0.08, 0.075],
      [0.7, 0.074, 0.07],
      [0.755, 0.1, 0.09],
      [0.83, 0.073, 0.07],
      [0.875, 0.1, 0.092],
      [1, 0.152, 0.13],
    ];
  const leg = (joints, z, k, profile) =>
    new Limb(
      joints.map(([x, y], i) => up([x, y, z * [0.75, 1, 0.9, 0.86, 0.86][i]], k[i] ?? k)),
      profile,
    );
  const down = wings ? [0.8, 0.45, 0.15, 0, 0] : [0, 0, 0, 0, 0],
    whole = [1, 1, 1, 1, 1];
  const legs = [
    leg(
      [
        [-1.0, 2.1],
        [-0.72, 1.42],
        [-1.2, 0.86],
        [-1.1, 0.32],
        [-0.98, 0.05],
      ],
      0.3,
      down,
      hind,
    ),
    leg(
      [
        [-1.0, 2.1],
        [-0.86, 1.4],
        [-1.5, 0.98],
        [-1.72, 0.46],
        [-1.68, 0.16],
      ],
      -0.3,
      down,
      hind,
    ),
    leg(
      wings
        ? [
            [0.74, 2.05],
            [0.92, 1.45],
            [1.42, 1.18],
            [1.15, 0.72],
            [0.98, 0.6],
          ]
        : [
            [0.74, 2.05],
            [0.72, 1.45],
            [0.82, 0.86],
            [0.78, 0.32],
            [0.88, 0.05],
          ],
      -0.27,
      whole,
      fore,
    ),
    leg(
      [
        [0.76, 2.05],
        [0.96, 1.5],
        [1.62, 1.42],
        [1.52, 0.88],
        [1.3, 0.7],
      ],
      0.27,
      whole,
      fore,
    ),
  ];
  const coat = [0.5, 0.86],
    colors = [
      [0.06, 0],
      [0.98, 0],
      [0.55, 0],
    ];
  const paw = up([0.76, 2.0, 0.27]),
    withers = up([0.62, 2.35]);
  // Up the first leg, then down the others: porcelain, with a wrap of bright ribbon over
  // each cannon and a dark hoof.
  const strides = (i) => (v) =>
    v > 0.862 ? closed(0.04) : v > 0.58 && v < 0.72 ? [i % 2 ? 0.55 : 0.98, 0] : closed(0.5, 0.86);
  const walk = function* (i) {
    const start = to.size,
      one = legs[i],
      ends = [0.01, 1.045];
    if (i) to.hop(one.frame(0.02).c, [up([i > 1 ? 0.6 : -0.6, 2.1])]);
    yield* wind(to, hoofed(one), 34, 26, {
      from: ends[i ? 0 : 1],
      till: ends[i ? 1 : 0],
      dye: strides(i),
    });
    if (i === 3) to.tie(start, 3, paw, 0.15, 0.6);
  };
  yield* walk(0);
  const bow = wings ? 0.75 : 1;
  // From the dock over the back to the poll in one.
  const trunk = new Limb(
    [
      up([-1.5, 2.28]),
      up([-1.12, 2.2]),
      up([-0.62, 2.12]),
      up([-0.08, 2.04]),
      up([0.42, 2.08]),
      up([0.86, 2.36], mix(1, bow, 0.4)),
      up([1.16, 2.84], mix(1, bow, 0.8)),
      up([1.36, 3.28], bow),
      up([1.56, 3.6], bow),
    ],
    [
      [0, 0.06, 0.05],
      [0.03, 0.2, 0.17],
      [0.08, 0.34, 0.29],
      [0.15, 0.43, 0.37],
      [0.24, 0.47, 0.41],
      [0.4, 0.42, 0.42],
      [0.53, 0.5, 0.44],
      [0.64, 0.55, 0.36],
      [0.77, 0.36, 0.21],
      [0.9, 0.235, 0.15],
      [1, 0.12, 0.1],
    ],
  );
  const crest = to.size,
    bands = 11;
  to.hop(trunk.frame(0.01).c, [up([0.3, 2]), up([-0.8, 2])]);
  const sash = function* (first, last) {
    for (let i = first; i < last; i++) {
      // Every way round the body early on.
      const place = (4 * i) % bands;
      to.gores(trunk, 1, {
        from: i % 2 ? 0.995 : 0.01,
        till: i % 2 ? 0.01 : 0.995,
        phase: PI + (TAU * place) / bands,
        twist: 0.35,
        fill: 0.76 / bands,
        steps: 84,
        tip: 0.05,
        dyes: () => (place % 3 === 0 ? colors[(place / 3) % 3] : coat),
      });
      if (i % 3 === 2) yield;
    }
  };
  // The lines of the neck, and then the head at once: it is never without one.
  yield* sash(0, 3);
  // The head: a deep cheek, a straight nose, a small soft muzzle.
  const late = to.size,
    poll = up([1.47, 3.6], bow),
    nose = up([2.02, 2.76], bow),
    long = 1.06,
    on = unit(add(nose, poll, -1)),
    brow = [-on[1], on[0], 0];
  const seat = ([x, y, z]) => add(add(add(poll, on, long * x), brow, long * y), [0, 0, 1], long * z);
  const skull = (v, a, off) => {
    const { p, c } = muzzle(v, a, off);
    return { p: seat(p), c: seat(c) };
  };
  to.hop(seat([0, -0.05, 0]));
  yield* wind(to, skull, 26, 48, { dye: closed(0.5, 0.86), from: 0.005 });
  // Of the skin at a place seen from the side.
  const cheek = (x, y, side, off = 0.012) => {
    let z = 0.2;
    for (let i = 0; i < 24; i++) z -= 0.8 * steed(x, y, z);
    return seat([x, y, side * (z + off)]);
  };
  for (const side of [1, -1]) {
    const face = () => [0, 0, side];
    // A large dark eye, and a nostril.
    for (const [x, y, wide, tall] of [
      [0.3, 0.035, 0.06, 0.044],
      [0.895, -0.03, 0.02, 0.013],
    ]) {
      to.dyed(...ink);
      to.hop(cheek(x, y, side), [seat([x, -0.05, 0])]);
      to.lay(
        (u) => {
          const a = TAU * 2 * u,
            k = 0.12 + 0.55 * u;
          return cheek(x + wide * k * cos(a), y + tall * k * sin(a), side, 0.008);
        },
        36,
        face,
        () => 0.34 * tall * long,
      );
    }
    // An ear, pricked: one leaf.
    const root = seat([0.04, 0.1, 0.075 * side]),
      tip = add(root, [wings ? 0.03 : 0.1, 0.36, 0.03 * side]);
    to.dyed(0.5, 0.75);
    to.hop(root, [seat([0.1, -0.05, 0])]);
    to.lay(
      (u) => root.map((x, i) => mix(x, tip[i], u)),
      16,
      () => [0.45, 0, side],
      (u) => 0.082 * sin(PI * (0.14 + 0.86 * u)) ** 0.8,
    );
    // The halter runs from behind the ear to the nose.
    to.dyed(0.02, 0);
    to.hop(cheek(0.02, 0.04, side), [seat([0.1, -0.05, 0])]);
    to.lay(
      (u) => cheek(mix(0.02, 0.64, u), mix(0.04, -0.1, u) - 0.05 * sin(PI * u), side),
      24,
      face,
      () => 0.026,
    );
  }
  to.dyed(0.02, 0);
  to.hop(skull(0.61, 0).p, [seat([0.6, -0.05, 0])]);
  to.coil((v, a) => skull(v, a, 0.014), 1, 40, { from: 0.61, till: 0.65, cover: 1.5 });
  yield;
  // The mane: long tongues that the wind lifts from the crest.
  const locks = 9;
  for (let i = 0; i < locks; i++) {
    const k = i / (locks - 1),
      root = trunk.at(mix(0.99, 0.66, k), PI).p,
      side = i % 2 ? 1 : -1,
      far = (wings ? 0.95 : 0.7) + 0.3 * sin(PI * k) + 0.12 * sin(2.4 * i),
      d = unit([-0.9, 0.34 - 0.55 * k, 0.12 * side]),
      n = unit([0.15 * side, 0.4, 1]),
      across = unit(cross(n, d));
    to.hop(root, [trunk.frame(mix(0.97, 0.66, k)).c]);
    to.dyed([0.04, 0.3, 0.98][i % 3], 0.05);
    to.lay(
      (u) => {
        const q = 0.5 - 0.5 * cos(TAU * u);
        return add(
          add(root, d, far * q),
          across,
          0.09 * sin(TAU * u) * (0.4 + 0.6 * q) + 0.2 * sin(3.6 * q + 0.4 * i) * q - 0.24 * q * q,
        );
      },
      40,
      () => n,
      (u) => 0.062 * (0.45 + 0.55 * smooth(0, 0.15, min(u, 1 - u))),
      (u) => 0.12 * sin(PI * u),
    );
  }
  to.tie(late, 4, withers, 0.5, 1.5);
  const rest = to.size;
  to.hop(trunk.frame(0.99).c);
  yield* sash(3, bands);
  to.tie(rest, 4, withers, 0.5, 1.5);
  for (let i = crest; i < to.size; i++)
    if (to.at[i][0] < withers[0] && (i < late || i >= rest)) to.kind[i][3] = 0;
  if (wings) {
    // Long feathers side by side, each there and back in one loop.
    for (const side of [1, -1]) {
      const start = to.size,
        root = [0.42, 2.42, 0.3 * side];
      to.hop(up(root), [up([0.5, 2.1])]);
      for (const [count, long, tone] of [
        [11, 2.75, 0.05],
        [9, 1.55, 0.45],
      ])
        for (let i = 0; i < count; i++) {
          const k = i / (count - 1),
            seat = add(root, [0.18 - 0.62 * k * (long > 2 ? 1 : 0.7), 0.05 + 0.1 * k, 0.06 * side]),
            a = mix(1.62, 2.86, k),
            far = long * (1 - 0.42 * k ** 1.5) * (0.86 + 0.14 * sin(PI * min(1, k * 2)));
          const d = [cos(a), sin(a) * 0.86, side * mix(0.62, 0.5, k)],
            n = unit(cross([sin(a), -cos(a), 0], d)),
            across = unit(cross(n, d));
          to.dyed(clamp(tone + 0.4 * k), 0.12);
          to.lay(
            (u) => {
              const q = 0.5 - 0.5 * cos(TAU * u),
                over = 0.17 * sin(TAU * u) * (0.35 + 0.65 * q) * (long > 2 ? 1 : 0.85);
              const p = add(seat, d, far * q);
              return up(
                add(add(p, across, over), n, (long > 2 ? 0 : 0.1) + 0.03 * k + 0.22 * q * q * side * n[2]),
              );
            },
            44,
            () => n,
            (u) => 0.088 * (0.4 + 0.6 * smooth(0, 0.12, min(u, 1 - u))),
          );
        }
      to.tie(start, side > 0 ? 1 : 2, up(root), 0.1, 0.5);
    }
  }
  yield;
  for (const i of [1, 2, 3]) yield* walk(i);
  // The tail: two tongues, and what is left of the ribbon.
  const dock = up([-1.46, 2.32]);
  to.hop(dock, [up([0.6, 2.2]), up([-0.2, 2.1])]);
  for (let i = 0; i < 4; i++) {
    const far = 1.75 - 0.22 * i;
    to.dyed([0.3, 0.04, 0.98, 0.5][i], 0.05);
    to.lay(
      (u) => {
        const q = 0.5 - 0.5 * cos(TAU * u),
          o = 0.12 * sin(TAU * u);
        return add(dock, [
          -far * (0.55 * sin(1.9 * q) + 0.12 * q * i) + 0.5 * o,
          0.34 * sin(PI * min(1, 1.6 * q)) * (1 - 0.2 * i) - far * 0.75 * q * q * q + o,
          0.1 * (i - 1.5) * q,
        ]);
      },
      56,
      () => [0.1, 0.25, 1],
      (u) => 0.085 * (0.4 + 0.6 * smooth(0, 0.15, min(u, 1 - u))),
      (u) => 0.3 * sin(PI * u),
    );
  }
  if (wings) {
    to.dyed(0.12, 0.05);
    to.fly(
      [
        add(dock, [-0.3, 0.3, 0]),
        add(dock, [-0.85, 0.2, 0.05]),
        add(dock, [-1.15, -0.45, 0.1]),
        add(dock, [-1.35, -0.95, 0.05]),
        add(dock, [-1.85, -1.0, -0.1]),
      ],
      90,
      { wide: 0.2, twists: 0, loose: (u) => 0.5 * u },
    );
  }
  const it = mirrored(to);
  const joints = [up([0.42, 2.42, 0.3]), up([0.42, 2.42, -0.3]), paw, withers].map(([x, y, z]) => [-x, y, z]);
  if (wings) return { ...figureOf(it), radius: 3.15, high: 2.75, joints };
  // On its back, on one foot, the dancer.
  const back = [0.42, 2.55, 0];
  it.hop(back, [
    [0.6, 2.2, 0],
    [0.2, 2.1, 0],
  ]);
  const { path, face } = yield* rider();
  it.join(path, 0.62, back);
  return {
    ...figureOf(it),
    radius: 3.0,
    high: 2.75,
    joints,
    face: { at: face.at.map((x, i) => back[i] + 0.62 * x), size: 0.62 * face.size, turn: face.turn },
  };
}
