import { mix } from '../../random.js';
import { Mason, arch, block, carve, paints, post, stuff } from './stairs-mason.js';

// A block with a world on every side that is seen. Each world has its own up
// and its own endless stair: an open flight whose two ends lie far apart, one
// exactly behind the other when seen along (1, 1, 1). A third of a turn about
// that line brings the next world to the top and leaves every trick intact.
const wide = 0.68,
  long = 6,
  reach = 3.8,
  treads = 12,
  rise = reach / treads,
  slab = 0.16;
export const edge = long + 2 * wide;
// The height of the land under the block. The sea is at zero.
export const ground = 0.9;
export const middle = [0, ground + edge / 2, 0];
// The corner nearest to the viewer, where the three worlds meet.
const near = [edge / 2, ground + edge, edge / 2];
const here = [long + wide, 0, long + wide];
const y = (i) => i * rise;
const top = (p) => p.map((v, i) => v - here[i] + near[i]);
const swap = ([a, b, c], hand) => (hand < 0 ? [c, b, a] : [a, b, c]);

const flights = (x) => x.map(([a, b, h]) => ({ a, b, h }));
const steps = (list, low) => {
  // The outline of a wall under a flight of steps.
  const line = list.flatMap(({ a, b, h }) => [
    [a, h],
    [b, h],
  ]);
  return [[list[0].a, low], ...line, [list.at(-1).b, low]];
};
const opening = (u, v, w, h, key, lit = 1, point = 0.12) => ({ line: arch(u, v, w, h, { point }), key, lit });
const upward = (list) => list.map(([a, b, h]) => (a < b ? [a, b, h] : [b, a, h])).sort((a, b) => a[0] - b[0]);

const part = (long - 2 * wide) / 3,
  small = long - reach - 2 * wide;
const one = [1, 2, 3].map((i) => [wide + (i - 1) * part, wide + i * part, y(i) - slab]);
const two = [5, 6, 7].map((i) => [wide + (i - 5) * part, wide + (i - 4) * part, y(i) - slab]);
const three = [[long - wide, long - wide - small, y(9) - slab]];
const four = [[long - wide, long - wide - small, y(11) - slab]];
const mid = (a) => 0.5 * (a[0] + a[1]);
// A copy of the whole block stands on the second step, this much smaller.
export const shrink = 11;
export const tray = 6.6;
const toy = [mid(one[1]), y(2) + 0.012, 0];

// The way round. Nobody stands where the little block is: they jump over it.
export function way(hand) {
  const nodes = [
    [reach, y(12), reach],
    [mid(one[0]), y(1), 0],
    [mid(one[2]), y(3), 0],
    [long, y(4), 0],
    ...two.map((s, i) => [long, y(i + 5), mid(s)]),
    [long, y(8), long],
    [mid(three[0]), y(9), long],
    [reach, y(10), long],
    [reach, y(11), mid(four[0])],
  ].map((p) => swap(top(p), hand));
  return {
    nodes,
    keys: [12, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    // From the first of them to the second they cross the gap.
    gap: [reach, reach, reach],
    toy: swap(top(toy), hand),
  };
}

export function* palace(rng, hand, v) {
  const m = new Mason(rng, hand);
  for (let realm = 0; realm < 3; realm++) {
    const times = (3 - realm) % 3;
    m.along(
      times,
      near.map((n, i) => n - here[(i + realm) % 3]),
    );
    m.realm = realm;
    yield* stair(m, realm, v);
    yield;
    yield* [garden, winter, moon][realm](m, rng, v);
    yield;
  }
  // The three sides that are only seen when it turns.
  m.realm = 0;
  m.along(0, [0, 0, 0]);
  const half = edge / 2,
    low = ground,
    high = ground + edge;
  for (const [n, u, up] of [
    [0, 2, 1],
    [2, 0, 1],
    [1, 0, 2],
  ]) {
    yield;
    const [a, b] = [-half, half];
    const [c, d] = up === 1 ? [low, high] : [-half, half];
    const holes = [];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        holes.push(opening(mix(a, b, (i + 0.5) / 3), mix(c, d, (j + 0.24) / 3), 1.15, 0.8, 3 * i + j, 0.8));
    m.wall({
      u,
      v: up,
      n,
      side: -1,
      at: n === 1 ? low : -half,
      outline: [
        [a, c],
        [a, d],
        [b, d],
        [b, c],
      ],
      holes,
      cue: 0.1,
      frame: 0.07,
    });
  }
  const size = 3.9;
  const min = [-half - 0.3, low - 0.2, -half - 0.3],
    max = [half + size, high + size, half + size];
  const grid = yield* m.glow(min, max, 0.23);
  yield;
  return { geometry: m.geometry(), grid, halos: m.halos ?? [] };
}

function* stair(m, realm, v) {
  const w = wide,
    k = reach,
    n = treads;
  const key = (i) => 1 + 12 * realm + ((i - 1) % n);
  const tread = (i, x0, z0, x1, z1, planes) => {
    const lip = 0.05;
    const box = block([x0 - lip, y(i) - slab, z0 - lip], [x1 + lip, y(i), z1 + lip], 0.026);
    m.solid(planes ? carve(box, planes) : box, stuff.marble, { key: key(i), cue: 0.5 });
  };
  one.forEach(([a, b], i) => tread(i + 1, a, -w, b, w));
  tread(4, long - w, -w, long + w, w);
  two.forEach(([a, b], i) => tread(i + 5, long - w, a, long + w, b));
  tread(8, long - w, long - w, long + w, long + w);
  three.forEach(([a, b]) => tread(9, b, long - w, a, long + w));
  tread(10, k - w, long - w, k + w, long + w);
  four.forEach(([a, b]) => tread(11, k - w, b, k + w, a));
  // The top step is cut away where the first flight has to be seen.
  const cuts = [
    [[1, 0, -1], 0],
    [[1, -1, 0], w - rise],
  ];
  tread(12, k - w, k - w, k + w, k + w, cuts);
  m.solid(carve(block([k - w, 0, k - w], [k + w, y(12) - slab, k + w], 0), cuts), stuff.stone, { cue: 0.5 });
  yield;
  // A brass tray for the little block.
  const r = tray / shrink + 0.012,
    q = r + 0.035;
  for (const [a, b] of [
    [
      [-q, -q],
      [q, -r],
    ],
    [
      [-q, r],
      [q, q],
    ],
    [
      [-q, -r],
      [-r, r],
    ],
    [
      [r, -r],
      [q, r],
    ],
  ])
    m.box([toy[0] + a[0], y(2) - 0.01, a[1]], [toy[0] + b[0], y(2) + 0.045, b[1]], stuff.brass, {
      hollow: true,
      bevel: 0.006,
    });

  const right = flights([[-w, w, y(4) - slab], ...two, [long - w, long + w, y(8) - slab]]);
  const left = flights(upward([[long - w, long + w, y(8) - slab], ...three, [k - w, k + w, y(10) - slab]]));
  const back = flights(one),
    inner = flights(upward(four));
  yield;
  const doors = v[6] > 0 ? 5 : 4;
  const front = [];
  for (let i = 0; i < doors; i++) {
    const u = mix(0.35, long - 0.05, i / (doors - 1));
    const h = right.find(({ a, b }) => u >= a && u <= b).h;
    front.push(opening(u, 0.2, 0.62, Math.max(0.2, h - 0.95), i, 1.4));
  }
  m.wall({ u: 2, v: 1, n: 0, side: 1, at: long + w, outline: steps(right, 0), holes: front, cue: 0.3 });
  yield;
  const side = [];
  for (let i = 0; i < 3; i++) {
    const u = mix(k - 0.1, long + 0.1, i / 2);
    side.push(opening(u, 0.2, 0.66, 0.56, 5 + i, 1.4));
    const h = left.find(({ a, b }) => u >= a && u <= b).h;
    side.push(opening(u, h - 0.8, 0.34, 0.34, 8 - i, 0.6));
  }
  m.wall({ u: 0, v: 1, n: 2, side: 1, at: long + w, outline: steps(left, 0), holes: side, cue: 0.2 });
  yield;
  m.wall({ u: 0, v: 1, n: 2, side: 1, at: w, outline: steps(back, 0), cue: 0.42 });
  m.wall({
    u: 2,
    v: 1,
    n: 0,
    side: 1,
    at: k + w,
    outline: steps(inner, 0),
    cue: 0.46,
    holes: [opening(mid(four[0]), 1.55, 0.6, 0.6, 6, 1.2), opening(mid(four[0]), 0.3, 0.6, 0.6, 7, 1.2)],
  });
  // What is only seen when the trick is shown.
  yield;
  m.wall({ u: 0, v: 1, n: 2, side: -1, at: -w, outline: steps(back, 0), cue: 0.42 });
  m.wall({
    u: 2,
    v: 1,
    n: 0,
    side: -1,
    at: k - w,
    outline: steps(flights(upward([...four, [long - w, long + w, y(10) - slab]])), 0),
    holes: [opening(4.4, 0.3, 0.6, 0.8, 4, 1), opening(5.7, 0.3, 0.6, 0.8, 5, 1)],
    cue: 0.46,
  });
  m.wall({ u: 2, v: 1, n: 0, side: -1, at: long - w, outline: steps(flights(two), 0), cue: 0.3 });
  m.wall({ u: 0, v: 1, n: 2, side: -1, at: long - w, outline: steps(flights(upward(three)), 0), cue: 0.2 });
  m.box([w, 0, -w + 0.05], [w + 0.1, y(1) - slab - 0.01, w - 0.2], stuff.stone, { bevel: 0 });
  m.box([long - w, 0, -w], [long + w, y(4) - slab, -w + 0.1], stuff.stone, { bevel: 0 });
  yield;
  // The floor of this world, with a kerb.
  const [a, b] = [-w, long + w];
  m.face(
    [
      [a, 0, a],
      [b, 0, a],
      [b, 0, b],
      [a, 0, b],
    ],
    [0, 1, 0],
    [stuff.ground, 0, 0.5, 0.1],
  );
  m.fill([a, -0.5, a], [b, 0, b]);
  for (const [p, q] of [
    [
      [a, 0, a],
      [a + 0.16, 0.09, b],
    ],
    [
      [a, 0, b - 0.16],
      [k - w, 0.09, b],
    ],
    [
      [a, 0, a],
      [w, 0.09, a + 0.16],
    ],
  ])
    m.box(p, q, stuff.marble, { key: -2, bevel: 0.02, cue: 0.1 });
  // A flag marks the summit. Everyone passes it, on the way up.
  const [fx, fz] = [k - 0.5, k - 0.46];
  m.solid(post([fx, y(12), fz], y(12) + 1.75, 0.024, 8), stuff.brass, { hollow: true });
  const cloth = 10;
  for (let i = 0; i < cloth; i++) {
    const at = (j, s) => {
      const t = j / cloth;
      const h = y(12) + 1.42 + s * 0.29 * (1 - 0.9 * t);
      return [fx + 0.03 + 0.62 * t, h, fz - 0.62 * t];
    };
    m.face(
      [at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1)],
      [0.7, 0, 0.7],
      [stuff.flag, 0, 0.5, 0.5],
      [i, i + 1, i + 1, i].map((j, q) => [j / cloth, q < 2 ? -1 : 1]),
    );
  }
}

// What grows on the floor of each world. The corner on the left is free, and
// so is the court.
function* garden(m, rng) {
  const [tx, tz] = [0.12, 5.95],
    th = 2.35;
  m.solid(post([tx, 0, tz], th, 0.56, 12), stuff.stone, { cue: 0.6 });
  m.solid(post([tx, th, tz], th + 0.12, 0.7, 12, 0.66), stuff.marble, { key: -1 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    m.solid(
      post([tx + 0.52 * Math.cos(a), th + 0.12, tz + 0.52 * Math.sin(a)], th + 0.66, 0.042, 6),
      stuff.marble,
      { key: -1, hollow: true },
    );
  }
  m.solid(post([tx, th + 0.66, tz], th + 0.78, 0.66, 12, 0.7), stuff.marble, { key: -1 });
  m.lamp([tx, th + 0.4, tz], 1.6);
  m.dome([tx, th + 0.78, tz], 0.58, stuff.tile, { cue: 0.7 });
  yield;
  for (const [x, z, t] of [
    [1.25, 6.25, 1.5],
    [-0.35, 4.75, 1.9],
    [0.35, 4.6, 1.2],
    [1.1, 3.0, 0.8],
    [4.7, 1.2, 1.1],
  ])
    m.cypress([x, 0, z], t, 0.15 + 0.06 * t);
  yield;
  pool(m, [1.35, 0.95], [3.6, 2.15], 0);
  m.lantern([1.75, 0, 5.9], 0.6);
}

function* winter(m, rng) {
  // A house of snow with somebody at home.
  const [x, z, r] = [0.35, 5.75, 0.86];
  const dome = Array.from({ length: 13 }, (_, i) => [
    r * Math.cos((i / 24) * Math.PI),
    r * 0.94 * Math.sin((i / 24) * Math.PI),
  ]);
  m.lathe([x, 0, z], dome, stuff.stone, { sides: 32, cue: 0.5, key: 1 });
  yield;
  const porch = arch(z, 0, 0.8, 0.28, { sides: 14 }),
    out = x + 1.1;
  m.wall({
    u: 2,
    v: 1,
    n: 0,
    side: 1,
    at: out,
    thick: 0.3,
    outline: porch,
    holes: [opening(z, 0.03, 0.5, 0.24, 4, 1.6, 0)],
    frame: 0.03,
  });
  for (let i = 1; i < porch.length; i++) {
    const [p, q] = [porch[i - 1], porch[i]];
    const s = Math.hypot(q[0] - p[0], q[1] - p[1]);
    m.face(
      [
        [x + 0.5, p[1], p[0]],
        [out, p[1], p[0]],
        [out, q[1], q[0]],
        [x + 0.5, q[1], q[0]],
      ],
      [0, (q[0] - p[0]) / s, -(q[1] - p[1]) / s],
      [stuff.stone, 0, 0.5, 0.5],
    );
  }
  for (const [px, pz, t] of [
    [-0.32, 4.6, 1.9],
    [1.75, 6.25, 1.3],
    [1.2, 1.35, 0.9],
    [4.75, 1.15, 1.25],
  ])
    fir(m, [px, 0, pz], t);
  yield;
  // A pond, frozen over.
  pool(m, [1.85, 0.95], [3.7, 2.1], 0);
}

function* moon(m, rng) {
  // A small ship, of the kind that lands on its tail.
  const [x, z] = [0.25, 5.8];
  const hull = [
    [0.2, 0.36],
    [0.34, 0.55],
    [0.44, 1.0],
    [0.45, 1.5],
    [0.37, 2.1],
    [0.22, 2.62],
    [0.07, 3.0],
    [0, 3.12],
  ];
  m.lathe([x, 0, z], hull.slice(0, 5), stuff.paint, { sides: 28, key: paints.white });
  m.lathe([x, 0, z], hull.slice(4), stuff.paint, { sides: 28, key: paints.red });
  m.lathe(
    [x, 0, z],
    [
      [0.24, 0.16],
      [0.17, 0.38],
    ],
    stuff.brass,
    { sides: 20, hollow: true },
  );
  m.lathe(
    [x, 0, z],
    [
      [0.452, 1.02],
      [0.468, 1.06],
      [0.462, 1.12],
    ],
    stuff.brass,
    { sides: 28, hollow: true },
  );
  yield;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 2 * Math.PI + 0.35,
      [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (r, h, t) => [x + r * c - t * s, h, z + r * s + t * c];
    const line = [
      [0.36, 1.05],
      [0.72, 0.52],
      [0.78, 0.0],
      [0.62, 0.02],
      [0.5, 0.36],
      [0.3, 0.5],
    ];
    for (const t of [-0.03, 0.03])
      m.face(
        line.map(([r, h]) => at(r, h, t)),
        [-s * Math.sign(t), 0, c * Math.sign(t)],
        [stuff.paint, paints.red, 0.5, 0.5],
      );
    line.forEach((p, k) => {
      const q = line[(k + 1) % line.length];
      const n = [q[1] - p[1], p[0] - q[0]],
        l = Math.hypot(...n);
      m.face(
        [at(...p, -0.03), at(...q, -0.03), at(...q, 0.03), at(...p, 0.03)],
        [(n[0] / l) * c, n[1] / l, (n[0] / l) * s],
        [stuff.paint, paints.red, 0.5, 0.5],
      );
    });
  }
  yield;
  // Two round windows look at the stair.
  for (const [h, r] of [
    [1.62, 0.15],
    [2.14, 0.1],
  ]) {
    const out = h < 2 ? 0.43 : 0.35;
    const s = Math.SQRT1_2;
    const ring = (q, d) =>
      Array.from({ length: 20 }, (_, i) => {
        const t = (i / 20) * 2 * Math.PI;
        const e = q * Math.cos(t);
        return [x + s * d + s * e, h + q * Math.sin(t), z + s * d - s * e];
      });
    m.face(ring(r * 1.35, out + 0.015), [s, 0, s], [stuff.brass, 0, 0.5, 0.5]);
    m.face(ring(r, out + 0.03), [s, 0, s], [stuff.paint, paints.window, 0.5, 0.5]);
  }
  m.lamp([x + 0.55, 1.62, z + 0.55], 0.7);
  yield;
  // A dish listens, and a lamp marks the landing place.
  const [dx, dz] = [1.55, 6.15];
  m.solid(post([dx, 0, dz], 0.62, 0.045, 8, 0.03), stuff.brass, { hollow: true });
  m.lathe(
    [dx, 0.6, dz],
    [
      [0.02, 0],
      [0.2, 0.05],
      [0.34, 0.16],
      [0.42, 0.3],
    ],
    stuff.paint,
    { sides: 24, key: paints.white, hollow: true },
  );
  m.solid(post([dx, 0.62, dz], 1.0, 0.014, 6), stuff.brass, { hollow: true });
  crater(m, [2.55, 0, 1.55], 0.62);
  crater(m, [4.72, 0, 1.3], 0.34);
  crater(m, [-0.2, 0, 4.35], 0.3);
}

export function crater(m, at, r) {
  m.lathe(
    at,
    [
      [1.35 * r, -0.02],
      [1.12 * r, 0.07 * r + 0.02],
      [r, 0.2 * r + 0.02],
      [0.9 * r, 0.17 * r + 0.02],
      [0.62 * r, 0.05 * r + 0.012],
      [0, 0.012],
    ],
    stuff.ground,
    { sides: 36, hollow: true },
  );
}

export function fir(m, [x, h, z], tall) {
  const cue = 0.4 + 0.5 * m.rng();
  m.solid(post([x, h, z], h + 0.25 * tall, 0.05 * tall, 7), stuff.dark, { cue, hollow: true });
  for (let i = 0; i < 4; i++) {
    const r = tall * (0.31 - 0.066 * i),
      low = h + tall * (0.13 + 0.2 * i);
    m.lathe(
      [x, low, z],
      [
        [0.4 * r, 0.05 * tall],
        [r, 0],
        [0.97 * r, 0.03 * tall],
        [0.55 * r, 0.14 * tall],
        [0.12 * r, 0.3 * tall],
      ],
      stuff.leaf,
      { sides: 18, cue, hollow: true, key: 1 },
    );
  }
}

export function pool(m, [x0, z0], [x1, z1], h) {
  const t = 0.1,
    b = 0.13;
  for (const [p, q] of [
    [
      [x0, h, z0],
      [x1, h + b, z0 + t],
    ],
    [
      [x0, h, z1 - t],
      [x1, h + b, z1],
    ],
    [
      [x0, h, z0],
      [x0 + t, h + b, z1],
    ],
    [
      [x1 - t, h, z0],
      [x1, h + b, z1],
    ],
  ])
    m.box(p, q, stuff.marble, { key: -2, bevel: 0.02 });
  m.face(
    [
      [x0, h + 0.09, z0],
      [x1, h + 0.09, z0],
      [x1, h + 0.09, z1],
      [x0, h + 0.09, z1],
    ],
    [0, 1, 0],
    [stuff.water, 0, 0.5, m.cue(0.05)],
  );
}
export { opening };
