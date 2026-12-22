import { path, poly, rect, disc, place, flip, star, smoothly, under } from './popup-cut.js';
import { unit, cross } from './popup-fold.js';

const { sin, cos, PI, max, abs } = Math;

// The room around the book. All of it is cut from card as well, and stands on
// two boards with a fold between them, right under the spine: this desk is
// itself a page. The set piece only shows what was true all along.
export const drop = 0.42;

export function desk(rig, cut, h, { rng, v, tone }) {
  rig.group('desk');
  cut.begin('desk');
  const table = rig.pages(h);
  cut.cut(table, rect(-18, -9.5, 36, 25), {
    ink: tone.desk,
    print: 'plank',
    param: 1.32,
    lift: -0.05,
    thick: 0.05,
  });
  book(rig, cut, table, tone);
  room(rig, cut, h, tone, rng, v);
  clutter(rig, cut, table, tone, rng);
}

function book(rig, cut, table, tone) {
  const cloth = { ink: tone.cloth, print: 'cloth' };
  const corner = (x, y) => {
    const a = 0.16;
    return [
      [x - a, y],
      [x - 0.4 * a, y - 0.12 * a],
      [x, y - a],
    ];
  };
  const board = (x, y) =>
    [
      ...corner(x, y),
      ...flip(corner(x, y)).reverse(),
      ...corner(x, y).map(([p, q]) => [-p, -q]),
      ...corner(x, y)
        .map(([p, q]) => [p, -q])
        .reverse(),
    ].reverse();
  cut.cut(table, board(3.92, 2.78).reverse(), { ...cloth, thick: 0.1, both: true });
  for (const [sx, sy] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ])
    cut.cut(
      table,
      poly(
        3.76 * sx,
        2.785 * sy,
        3.2 * sx,
        2.785 * sy,
        3.36 * sx,
        2.4 * sy,
        3.925 * sx,
        2.1 * sy,
        3.925 * sx,
        2.62 * sy,
      ),
      {
        ink: [0xe0a94a, 0xffd98a],
        print: 'brass',
        lift: 0.1,
        thick: 0.012,
      },
    );
  cut.cut(table, rect(-3.66, -2.52, 7.32, 5.04), {
    ink: [0xe9dcc0, 0xd8c6a0],
    print: 'card',
    core: 0xf3e5c6,
    lift: 0.1,
    thick: drop - 0.125,
  });
  // Whoever looks through a hole in a page sees the page below.
  cut.cut(table, disc(-1.1, -1.0, 0.7), {
    ink: [0x0c2352, 0x1f5a92],
    print: 'water',
    lift: drop - 0.018,
    flat: true,
  });
  // The ribbon that marks a place.
  const tail = smoothly(
    [
      [-0.1, -2.4, 1],
      [-0.05, -2.75],
      [0.12, -3.05],
      [0.05, -3.5],
      [0.2, -3.86, 1],
      [0.27, -3.7, 1],
      [0.38, -3.84, 1],
      [0.27, -3.45],
      [0.34, -3.05],
      [0.16, -2.7],
      [0.08, -2.4, 1],
    ].map(([x, y, c]) => [x + 0.55, y, c]),
  );
  cut.cut(table, tail, { ink: [0xc3203a, 0xe8485a], print: 'cloth', lift: 0.012, thick: 0.012 });
}

function room(rig, cut, h, tone, rng) {
  const wall = rig.fold(h, { at: -7.6, alpha: 79 });
  const pane = (x, y) => rect(x, y, 1.42, 1.62);
  const panes = [2.5, 4.08].flatMap((x) => [0.95, 2.73, 4.51].map((y) => pane(x, y)));
  cut.cut(wall, rect(-17, 0, 34, 7.3), { ink: tone.wall, print: 'paper', holes: panes });
  // What stands in the window: a winter night in four sheets.
  const night = { left: wall.left, right: wall.right, cot: 0 };
  cut.cut(night, rect(1.2, 0, 6, 7), { ink: [0x3f79c9, 0x0d1c55], print: 'night', lift: -1.0 });
  const hill = (y, a, f, k) =>
    under(
      Array.from({ length: 40 }, (_, i) => [
        1.3 + i * 0.145,
        y + a * sin(f * i + k) + 0.4 * a * sin(2.7 * f * i),
      ]),
      0,
    );
  cut.cut(night, hill(2.55, 0.28, 0.2, 1), { ink: [0x6fa0dc, 0xb9d6f5], print: 'wash', lift: -0.8 });
  cut.cut(night, hill(1.75, 0.2, 0.27, 3.2), { ink: [0x9fc4ea, 0xe6f2ff], print: 'wash', lift: -0.55 });
  for (const [x, y, s] of [
    [2.9, 1.6, 0.9],
    [3.45, 1.55, 0.6],
    [5.1, 1.7, 1.05],
    [5.5, 1.5, 0.75],
  ])
    cut.cut(night, pine(x, y, s), { ink: [0x173a63, 0x2f6791], print: 'needles', lift: -0.45 });
  cut.cut(night, poly(4.2, 1.6, 4.75, 1.6, 4.75, 1.95, 4.85, 1.95, 4.47, 2.3, 4.1, 1.95, 4.2, 1.95), {
    ink: 0x243a66,
    lift: -0.4,
  });
  cut.cut(night, rect(4.36, 1.68, 0.22, 0.2), {
    ink: [0xffb545, 0xffd98a],
    print: 'tissue',
    param: -1,
    lift: -0.37,
  });
  const frame = [0x35588f, 0x5d86bd];
  for (const x of [2.36, 3.92, 5.5])
    cut.cut(wall, rect(x, 0.8, 0.16, 5.5), { ink: frame, print: 'wood', lift: 0.03 });
  for (const y of [0.78, 2.57, 4.35, 6.13])
    cut.cut(wall, rect(2.3, y, 3.42, 0.16), { ink: frame, print: 'wood', lift: 0.05 });
  cut.cut(wall, rect(2.1, 0.6, 3.82, 0.22), { ink: frame, print: 'wood', lift: 0.08, thick: 0.14 });
  const drape = (x, k) =>
    smoothly([
      [x, 6.9, 1],
      [x + 0.75 * k, 6.9, 1],
      [x + 0.7 * k, 4],
      [x + 0.34 * k, 2.2],
      [x + 0.52 * k, 0.5, 1],
      [x - 0.1 * k, 0.4, 1],
      [x - 0.02 * k, 2.4],
    ]);
  for (const [x, k] of [
    [1.75, 1],
    [6.3, -1],
  ])
    cut.cut(wall, drape(x, k), { ink: tone.drape, print: 'stripe', param: 7, lift: 0.12 });
  // Panelling below, and a shelf of books with odd things between them.
  cut.cut(wall, rect(-17, 0, 34, 0.42), { ink: frame, print: 'wood', lift: 0.02 });
  cut.cut(wall, rect(-8.6, 1.28, 6.6, 0.14), {
    ink: [0x6d3f2a, 0xa86a3e],
    print: 'wood',
    lift: 0.05,
    thick: 0.35,
  });
  cut.cut(wall, rect(-8.6, 3.1, 6.6, 0.14), {
    ink: [0x6d3f2a, 0xa86a3e],
    print: 'wood',
    lift: 0.05,
    thick: 0.35,
  });
  const spines = [0xb5423a, 0xd98a3a, 0x2f7f86, 0x8a3f6b, 0xe0c07a, 0x3c5fa8, 0x4f8a56, 0xc9665a];
  for (const y of [1.42, 3.24]) {
    let x = -8.4;
    while (x < -2.4) {
      if (rng() < 0.16) {
        x += 0.35 + 0.3 * rng();
        continue;
      }
      const wide = 0.13 + 0.16 * rng(),
        tall = 0.85 + 0.6 * rng(),
        lean = rng() < 0.12 ? 0.16 : 0;
      const ink = spines[Math.floor(rng() * spines.length)];
      cut.cut(wall, place(rect(0, 0, wide, tall), x, y, 1, lean), {
        ink: [ink, 0x2a2140],
        print: 'cloth',
        lift: 0.1,
        thick: 0.1,
      });
      for (const k of [0.14, 0.8])
        cut.cut(wall, place(rect(0, k * tall, wide, 0.05), x, y, 1, lean), {
          ink: 0xf0cf86,
          lift: 0.203,
          flat: true,
        });
      x += wide + 0.015 + (lean ? 0.16 : 0);
    }
  }
}

export function pine(x, y, s, tiers = 4) {
  const right = [];
  for (let i = 0; i < tiers; i++) {
    const a = i / tiers,
      wide = 0.4 * (1 - a) + 0.05;
    right.push([wide, 0.16 + 0.78 * a], [0.45 * wide, 0.2 + 0.78 * a + 0.09]);
  }
  const all = [[0.05, 0], [0.05, 0.16], ...right, [0, 1.12]];
  return place([...all, ...flip(all.slice(0, -1)).reverse()], x, y, s);
}

function clutter(rig, cut, table, tone, rng) {
  // The lamp: its arm leaves the picture where the light comes from.
  const lamp = rig.flap(table, { x: -5.7, y: 3.3, turn: -8 });
  const iron = [0xb98236, 0xf0c070];
  cut.cut(
    lamp,
    smoothly([
      [-0.75, 0, 1],
      [0.75, 0, 1],
      [0.7, 0.14],
      [0.2, 0.26],
      [-0.2, 0.26],
      [-0.7, 0.14],
    ]),
    { ink: iron, print: 'halftone', thick: 0.06 },
  );
  cut.cut(lamp, place(rect(-0.05, 0, 0.1, 2.9), 0, 0.2, 1, 0.42), {
    ink: iron,
    print: 'halftone',
    lift: -0.03,
  });
  cut.cut(lamp, place(rect(-0.05, 0, 0.1, 4.2), -1.17, 2.82, 1, -0.5), {
    ink: iron,
    print: 'halftone',
    lift: 0.03,
  });
  cut.cut(lamp, disc(-1.17, 2.83, 0.15), { ink: 0xffd98a, lift: 0.06 });
  // A pot of brushes and pencils.
  const pot = rig.flap(table, { x: 5.5, y: 2.9, turn: 10 });
  [
    [-0.3, 1.9, 0.12, 0xd8463c],
    [-0.12, 2.3, 0.05, 0xf2b63c],
    [0.05, 2.0, -0.04, 0x2f8f8a],
    [0.24, 2.4, -0.12, 0x5a6fd0],
    [0.36, 1.8, -0.2, 0xe9dcc0],
  ].forEach(([x, tall, a, ink], i) => {
    const l = -0.05 - 0.03 * i;
    cut.cut(pot, place(rect(-0.05, 0, 0.1, tall), x * 0.8, 0.2, 1, a), {
      ink: [ink, 0x5b2f22],
      print: 'wood',
      lift: l,
    });
    const tip =
      i % 2 ? path('M -8 0 C -14 16 -8 26 0 42 C 9 26 14 16 8 0 Z', 0.01) : poly(-0.05, 0, 0.05, 0, 0, 0.17);
    cut.cut(pot, place(tip, x * 0.8 - (tall - 0.004) * sin(a), 0.2 + (tall - 0.004) * cos(a), 1, a), {
      ink: i % 2 ? [0x4a2a1c, ink] : [0xe8c89a, ink],
      lift: l + 0.004,
    });
  });
  cut.cut(
    pot,
    smoothly([
      [-0.42, 0, 1],
      [0.42, 0, 1],
      [0.5, 0.6],
      [0.44, 1.12, 1],
      [-0.44, 1.12, 1],
      [-0.5, 0.6],
    ]),
    {
      ink: tone.drape,
      print: 'scales',
      param: 7,
    },
  );
  // The maker's things lie about: scissors, a pencil, offcuts.
  const flat = { lift: 0.004 };
  const blade = path('M -4 0 C 2 30 10 62 16 104 C 6 70 -10 34 -12 4 Z', 0.012);
  for (const k of [1, -1]) {
    const a = -1.15 + 0.2 * k;
    const spot = (p) => place(k > 0 ? p : flip(p), 5.05, -1.75, 1, a);
    cut.cut(table, spot(blade), {
      ink: [0x9fb4cf, 0xe6eef8],
      print: 'halftone',
      lift: 0.012 + 0.012 * (k > 0),
    });
    const ring = smoothly([
      [-0.02, 0.02],
      [0.02, -0.3],
      [-0.14, -0.72],
      [-0.42, -0.8],
      [-0.52, -0.5],
      [-0.3, -0.16],
    ]);
    const hole = smoothly([
      [-0.12, -0.32],
      [-0.18, -0.6],
      [-0.36, -0.68],
      [-0.42, -0.5],
      [-0.3, -0.3],
    ]);
    cut.cut(table, spot(ring), { ink: tone.drape, holes: [spot(hole)], lift: 0.012 + 0.012 * (k > 0) });
  }
  cut.cut(table, disc(5.05, -1.75, 0.05), { ink: 0xffd98a, print: 'brass', lift: 0.05 });
  const pencil = (p) => place(p, -5.6, -1.9, 1, 1.05);
  cut.cut(table, pencil(rect(-0.06, 0, 0.12, 1.9)), {
    ink: [0xf2b63c, 0xd98a2a],
    print: 'stripe',
    param: 25,
    lift: 0.004,
    thick: 0.08,
  });
  cut.cut(table, pencil(poly(-0.06, 1.9, 0.06, 1.9, 0, 2.2)), {
    ink: [0xf3d8ae, 0x33272b],
    print: 'halftone',
    lift: 0.004,
    thick: 0.07,
  });
  cut.cut(table, pencil(rect(-0.06, -0.16, 0.12, 0.16)), { ink: 0xe2788a, lift: 0.004, thick: 0.08 });
  cut.cut(table, place(rect(-0.9, -0.7, 1.8, 1.4), -5.9, 0.6, 1, 0.24), {
    ink: [0xf1e6cf, 0xd8c6a0],
    holes: [place(star(0, 0.1, 0.4), -5.9, 0.6, 1, 0.24), place(disc(0.55, -0.38, 0.17), -5.9, 0.6, 1, 0.24)],
    ...flat,
  });
  cut.cut(table, place(star(0, 0, 0.4), -4.75, -0.75, 1, 0.5), {
    ink: [0xf6c453, 0xffe6a0],
    print: 'halftone',
    ...flat,
  });
  for (let i = 0; i < 26; i++) {
    const a = rng() * 2 * PI,
      r = 4.7 + 2.6 * rng();
    const x = r * cos(a) * 1.05,
      y = 0.3 + r * sin(a) * 0.72;
    if (abs(x) < 4.1 && abs(y) < 2.95) continue;
    const s = 0.06 + 0.12 * rng();
    const ink = [0xe8573f, 0xf2b63c, 0x3aa6a0, 0xf1e6cf, 0xd86a9a, 0x7fb35a][Math.floor(rng() * 6)];
    cut.cut(table, place(poly(-1, -0.6, 0.9, -0.8, 0.5, 0.8, -0.3, 0.5), x, y, s, a * 5), { ink, ...flat });
  }
}

// The two who live in the book, and the bird. They are paper puppets with
// brass pins in their joints; popup.js says where they are.
export function players(rig, cut) {
  rig.group('players');
  cut.begin('players');
  fox(rig, cut);
  hare(rig, cut);
  bird(rig, cut);
}
const stand = (who) => (act) => {
  const { at, yaw = 0, roll = 0, squash = 1, up = [0, 1, 0] } = act[who];
  const size = max(0.001, act.rise);
  const side = unit(cross(up, [sin(yaw), 0, cos(yaw)]));
  const c = cos(roll),
    s = sin(roll);
  const x = [0, 1, 2].map((i) => side[i] * c + up[i] * s),
    y = [0, 1, 2].map((i) => up[i] * c - side[i] * s);
  // Turn about the middle of the body, not about the feet.
  const o = [0, 1, 2].map((i) => at[i] + up[i] * 0.36 * size - y[i] * 0.36 * size * squash);
  return { x: x.map((k) => (k * size) / Math.sqrt(squash)), y: y.map((k) => k * size * squash), o };
};
const rivet = { ink: 0xffd27a, print: 'brass', thick: 0.012 };

function fox(rig, cut) {
  const k = 0.0105;
  const p = (d) => path(d, k);
  const red = { ink: [0xc8401a, 0xf58a3c], print: 'fur' },
    dark = { ink: [0x2a1a20, 0x4a2c2c], print: 'fur' },
    white = { ink: [0xf6e7d0, 0xffffff], print: 'fur' };
  const body = rig.loose(stand('fox'));
  const joint = (x, y, lift, move) => rig.pin(body, x * k, y * k, lift, move);
  const swing = (n, a) => (act) => ({
    a: a * act.fox.stride * sin(act.fox.pace + n) + (n > 3 ? -1 : 1) * (act.fox.tuck ?? 0),
  });
  const legs = [
    [27, 32, -0.03, 4],
    [-13, 30, -0.03, 1],
    [31, 33, 0.03, 5.2],
    [-10, 30, 0.03, 2.2],
  ];
  legs.forEach(([x, y, l, n], i) => {
    const leg = joint(x, y, l, swing(n, 0.7));
    const hind = i % 2 === 0;
    cut.cut(
      leg,
      p(
        hind
          ? 'M -9 6 C 4 12 11 4 8 -7 C 6 -13 3 -15 5 -21 L 4 -33 L -7 -33 C -7 -30 -3 -29 -2 -27 L -1 -20 C -8 -14 -12 -4 -9 6 Z'
          : 'M -6 5 L 6 5 C 7 -8 4 -18 3 -30 L -8 -30 C -7 -27 -3 -26 -3 -23 C -3 -12 -7 -6 -6 5 Z',
      ),
      red,
    );
    cut.cut(
      leg,
      p(
        hind
          ? 'M 4 -19 L 4 -33 L -7 -33 C -7 -30 -3 -29 -2 -27 L -1 -19 Z'
          : 'M 4 -16 L 3 -30 L -8 -30 C -7 -27 -3 -26 -3 -23 L -4 -16 Z',
      ),
      { ...dark, lift: 0.019 },
    );
    if (l > 0) cut.cut(leg, disc(0, 0, 0.022, 14), { ...rivet, lift: 0.02 });
  });
  const tail = joint(34, 40, -0.02, (a) => ({
    a: 0.32 * sin(a.time * 2.1) + 0.5 * a.hit + (a.fox.brush ?? 0),
  }));
  cut.cut(
    tail,
    p('M -4 -5 C 10 -6 22 -2 32 10 C 42 24 42 40 32 54 C 24 50 16 40 15 28 C 13 18 4 10 -5 6 Z'),
    red,
  );
  cut.cut(
    tail,
    p('M 39 26 C 42 38 38 48 32 54 C 26 51 19 44 16 34 C 22 38 25 33 29 36 C 32 31 36 32 39 26 Z'),
    { ...white, lift: 0.019 },
  );
  cut.cut(
    body,
    p(
      'M -24 40 C -27 54 -12 58 4 53 C 18 50 32 55 39 44 C 43 34 36 24 26 25 C 12 27 -4 22 -15 23 C -23 26 -24 32 -24 40 Z',
    ),
    red,
  );
  cut.cut(body, p('M -25 44 C -27 30 -20 21 -9 23 C -11 30 -9 38 -14 47 C -18 52 -24 50 -25 44 Z'), {
    ...white,
    lift: 0.019,
  });
  const head = joint(-17, 50, 0.055, (a) => ({ a: (a.fox.nod ?? 0) - 0.16 * a.hit }));
  cut.cut(
    head,
    p(
      'M 9 -6 C 14 6 9 16 3 20 L 5 37 L -7 25 L -15 37 L -17 18 C -24 13 -31 7 -41 5 C -43 2 -40 -2 -35 -3 C -26 -10 -8 -15 9 -6 Z',
    ),
    red,
  );
  cut.cut(head, p('M 9 -6 C 2 -13 -16 -13 -28 -7 L -36 -2 C -26 1 -18 0 -13 4 C -6 9 2 4 9 -6 Z'), {
    ...white,
    lift: 0.019,
  });
  cut.cut(head, p('M 2 22 L 3 32 L -4 25 Z'), { ...dark, lift: 0.019 });
  cut.cut(head, disc(-0.405, 0.03, 0.032, 14), { ink: 0x1c1218, lift: 0.024 });
  cut.cut(head, disc(-0.165, 0.09, 0.026, 14), { ink: 0x1c1218, lift: 0.022 });
  cut.cut(head, disc(-0.172, 0.099, 0.008, 8), { ink: 0xffffff, lift: 0.041, flat: true });
  // A blue scarf, so nobody loses him among the autumn leaves.
  cut.cut(body, p('M -29 47 C -20 40 -8 42 0 48 L 0 55 C -10 50 -22 50 -28 54 Z'), {
    ink: [0x1f6fc4, 0x57b0f0],
    print: 'stripe',
    param: 9,
    lift: 0.095,
  });
  const end = joint(-2, 50, 0.08, (a) => ({ a: 0.35 * sin(a.time * 3.2) + 0.4 * (a.fox.stride ?? 0) }));
  cut.cut(end, p('M 0 3 C 10 6 20 2 30 6 L 30 -3 C 20 -6 10 -2 0 -5 Z'), {
    ink: [0x1f6fc4, 0x57b0f0],
    print: 'stripe',
    param: 9,
  });
}

function hare(rig, cut) {
  const k = 0.0082;
  const p = (d) => path(d, k);
  const grey = { ink: [0xb49a84, 0xf0e2cc], print: 'fur' },
    pale = { ink: 0xfff6e8, print: 'fur' };
  const body = rig.loose(stand('hare'));
  const joint = (x, y, lift, move) => rig.pin(body, x * k, y * k, lift, move);
  const hind = joint(16, 18, 0.03, (a) => ({ a: 1.1 * a.hare.stride }));
  cut.cut(body, p('M 26 6 C 40 24 30 48 10 50 C -4 52 -16 46 -15 30 C -15 18 -12 8 -8 2 L 14 2 Z'), grey);
  cut.cut(body, disc(0.27, 0.12, 0.075, 18), { ...pale, lift: -0.02 });
  cut.cut(
    hind,
    p('M -16 10 C 0 22 16 10 12 -8 L 8 -18 L -22 -18 C -20 -12 -12 -12 -10 -10 C -16 -4 -20 2 -16 10 Z'),
    grey,
  );
  cut.cut(hind, disc(0, 0, 0.02, 12), { ...rivet, lift: 0.02 });
  const paw = joint(-10, 34, 0.03, (a) => ({ a: -0.9 * a.hare.stride - 0.35 * a.hit }));
  cut.cut(paw, p('M -4 4 L 6 4 C 6 -10 2 -20 -6 -26 L -12 -22 C -6 -14 -6 -6 -4 4 Z'), grey);
  const head = joint(-10, 50, 0.05, (a) => ({ a: (a.hare.nod ?? 0) + 0.1 * a.hit }));
  for (const [x, l, n] of [
    [4, -0.02, 0],
    [-4, 0.02, 1],
  ]) {
    const ear = rig.pin(head, x * k, 16 * k, l, (a) => ({
      a: 0.1 * sin(a.time * 1.7 + n) - 0.5 * (a.hare.stride ?? 0) + 0.25 * a.hit * (n ? 1 : -0.6),
    }));
    cut.cut(ear, p('M -5 -4 C -10 14 -8 36 0 46 C 9 36 9 14 5 -4 Z'), grey);
    cut.cut(ear, p('M -2 2 C -5 16 -4 30 0 38 C 4 30 4 16 2 2 Z'), {
      ink: [0xe89a90, 0xf6c0ae],
      lift: 0.019,
    });
  }
  cut.cut(
    head,
    p('M 12 -4 C 16 10 10 20 0 21 C -12 22 -22 12 -26 4 C -27 -2 -20 -7 -10 -8 C 0 -10 8 -10 12 -4 Z'),
    grey,
  );
  cut.cut(head, p('M 4 -8 C -4 -10 -18 -9 -25 -2 C -18 2 -8 2 4 -8 Z'), { ...pale, lift: 0.019 });
  cut.cut(head, disc(-0.066, 0.075, 0.024, 14), { ink: 0x221520, lift: 0.02 });
  cut.cut(head, disc(-0.21, 0.03, 0.016, 10), { ink: 0xd2606a, lift: 0.02 });
}

// Folded from one square sheet: a body and two wings that beat.
function bird(rig, cut) {
  const frame = (act) => {
    const { at, way, bank } = act.bird;
    const z = unit(way),
      side = unit(cross([0, 1, 0], z)),
      up = cross(z, side);
    const x = side.map((k, i) => k * cos(bank) + up[i] * sin(bank)),
      y = up.map((k, i) => k * cos(bank) - side[i] * sin(bank));
    return { at, x, y, z };
  };
  const sheet = { ink: [0xf4f0ff, 0xffffff], print: 'stripe', param: 11, both: true };
  const body = rig.loose((act) => {
    const f = frame(act);
    return { x: f.z.map((v) => v * act.rise), y: f.y.map((v) => v * act.rise), o: f.at };
  });
  cut.cut(
    body,
    poly(
      -0.46,
      0.2,
      -0.16,
      -0.02,
      0.1,
      -0.1,
      0.3,
      0.12,
      0.42,
      0.3,
      0.56,
      0.24,
      0.42,
      0.37,
      0.28,
      0.32,
      0.12,
      0.08,
      -0.14,
      0.1,
    ),
    { ink: [0xe9e4ff, 0xffffff], both: true },
  );
  for (const k of [1, -1]) {
    const wing = rig.loose((act) => {
      const f = frame(act),
        a = act.bird.beat;
      const x = f.x.map((s, i) => k * s * cos(a) + f.y[i] * sin(a));
      return {
        x: x.map((v) => v * act.rise),
        y: f.z.map((v) => v * act.rise),
        o: f.at.map((s, i) => s + 0.05 * f.y[i]),
      };
    });
    const print = { ...sheet, ink: k > 0 ? [0xf4f0ff, 0xe25a5a] : [0xf4f0ff, 0xe25a5a] };
    cut.cut(wing, poly(0, -0.2, 0.34, -0.3, 0.86, -0.16, 0.34, 0.18, 0, 0.2), print);
  }
}
