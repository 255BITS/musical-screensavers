import { mix } from '../../random.js';
import { Mason, arch, block, carve, paints, post, stuff } from './stairs-mason.js';
import { crater, edge, fir, ground, opening } from './stairs-works.js';

// The three worlds. A visit takes one hour of the day for each. The first three
// colors are for robes, balls and lamps.
export const gardens = [
  {
    dyes: [0x18a7a5, 0xff5f4a, 0xffc45e],
    sky: [0x2b2a78, 0x9a5aa4, 0xffa27c],
    sun: [0xffb27a, 1.05],
    sea: [0x0e2f5e, 0x2f8aa0],
    stone: [0xf0a98c, 0xc9697a],
    tile: [0x0f8f97, 0x1b4f9c],
    path: 0xffb04a,
    stars: 0.35,
  },
  {
    dyes: [0x17b890, 0xf25f5c, 0xffe08a],
    sky: [0x1f7fb5, 0x79b8d8, 0xffcdb4],
    sun: [0xffe6cc, 0.95],
    sea: [0x08435f, 0x2fa6a6],
    stone: [0xf3cbb4, 0xe08a74],
    tile: [0xd9573f, 0x1c8a86],
    path: 0xffb04a,
    stars: 0,
  },
  {
    dyes: [0xff5f7f, 0x3fc7c2, 0xffc75f],
    sky: [0x23104f, 0x7b2a78, 0xf08a72],
    sun: [0xffb890, 1],
    sea: [0x1a1048, 0x3f6fa0],
    stone: [0xe8b8a8, 0xb46a94],
    tile: [0x178f98, 0xc93f73],
    path: 0xffb04a,
    stars: 0.5,
  },
];
export const winters = [
  {
    sky: [0x071038, 0x1d3f86, 0x7fa6dc],
    sun: [0xc4d6ff, 0.9],
    sea: [0x05173c, 0x2a6ea8],
    stone: [0x9cc4ea, 0x6f9fd6],
    tile: [0xc9463c, 0x2d5fae],
    path: 0xffc27a,
    stars: 1,
  },
  {
    sky: [0x0c2456, 0x2f6f9e, 0xa9d8e4],
    sun: [0xffe9d8, 0.85],
    sea: [0x06304e, 0x2f8fb0],
    stone: [0x9fcbe6, 0x6fa4d2],
    tile: [0xc9463c, 0x2d5fae],
    path: 0xffc27a,
    stars: 0.6,
  },
];
export const moons = [
  {
    sky: [0x010208, 0x03061a, 0x0a1030],
    sun: [0xfff4e4, 1.25],
    sea: [0x0a0c14, 0x5a6a90],
    stone: [0xb9bcc9, 0x8a8ea2],
    tile: [0xe0692e, 0x3a4670],
    path: 0x5fe0ff,
    stars: 1.3,
  },
];

// The land under the block, in the middle of the sea. It stays when gravity
// turns, and another one takes its place.
export function* land(realm, rng, hand) {
  const m = new Mason(rng, hand);
  m.base = 1;
  m.realm = realm;
  const h = edge / 2;
  // The block itself darkens the ground beneath.
  m.fill([-h, ground, -h], [h, ground + 1, h]);
  yield* [terrace, floe, plain][realm](m, rng, h);
  yield;
  const grid = yield* m.glow([-7, -0.2, -7], [8, 2.6, 8], 0.25);
  yield;
  return { geometry: m.geometry(), grid, halos: m.halos ?? [] };
}

function* terrace(m, rng, h) {
  const a = -h - 0.6,
    b = h + 1.55;
  quay(m, [a, a], [b, b], ground, 0, rng);
  yield;
  for (const [x, z, t] of [
    [-h + 0.4, h + 0.85, 1.9],
    [-h + 1.2, h + 1.15, 1.3],
    [h + 0.9, h + 0.95, 1.25],
    [h + 1.05, -h + 0.5, 1.7],
    [h + 0.75, -h + 1.4, 1.2],
  ])
    m.cypress([x, ground, z], t, 0.13 + 0.05 * t);
  for (const [x, z] of [
    [h + 0.85, -0.6],
    [h + 0.85, 2.2],
    [-0.4, h + 0.85],
    [2.2, h + 0.85],
  ])
    m.lantern([x, ground, z], 0.6);
}

const slabs = (rng, n, r) => {
  // A broken outline, wide enough for the block.
  const line = Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.6 * rng()) / n) * 2 * Math.PI;
    return [r * (1 + 0.1 * (rng() - 0.5)) * Math.cos(a), r * (1 + 0.1 * (rng() - 0.5)) * Math.sin(a)];
  });
  return line;
};
// A flat piece of land with that outline and a slanting shore.
function shelf(m, line, [x, z], low, high, spread, material, side = stuff.stone) {
  m.face(
    line.map(([a, b]) => [x + a, high, z + b]),
    [0, 1, 0],
    [material, 0, 0.5, m.cue(0.05)],
  );
  line.forEach(([a, b], i) => {
    const [c, d] = line[(i + 1) % line.length];
    const s = Math.hypot(d - b, a - c);
    m.face(
      [
        [x + a, high, z + b],
        [x + c, high, z + d],
        [x + c * spread, low, z + d * spread],
        [x + a * spread, low, z + b * spread],
      ],
      [((d - b) / s) * 0.9, 0.43, ((a - c) / s) * 0.9],
      [side, 0, 0.5, m.cue(0.05)],
    );
  });
}

function* floe(m, rng, h) {
  shelf(m, slabs(rng, 17, 6.1), [0.2, 0.2], -0.4, ground, 1.03, stuff.ground);
  yield;
  for (const [x, z, t] of [
    [-h + 0.6, h + 0.7, 2.0],
    [-h + 1.3, h + 1.5, 1.3],
    [h + 1.2, -h + 0.9, 2.1],
    [h + 1.4, -h + 2.1, 1.4],
    [h + 0.5, h + 0.4, 1.1],
  ])
    fir(m, [x, ground, z], t);
  for (const [x, z] of [
    [h + 0.8, 0.4],
    [h + 0.8, 2.6],
    [0.2, h + 0.8],
    [2.5, h + 0.8],
  ])
    m.lantern([x, ground, z], 0.6);
  yield;
  // Three snowballs, a hat and a carrot.
  const [x, z] = [h + 1.55, 1.5];
  const ball = (y, r) =>
    m.lathe(
      [x, y, z],
      Array.from({ length: 13 }, (_, i) => [
        r * Math.sin((i / 12) * Math.PI),
        -r * Math.cos((i / 12) * Math.PI),
      ]),
      stuff.paint,
      { sides: 26, key: paints.white, cue: 0.3 },
    );
  ball(ground + 0.3, 0.34);
  ball(ground + 0.76, 0.25);
  ball(ground + 1.12, 0.18);
  m.lathe(
    [x, ground + 1.25, z],
    [
      [0.23, 0],
      [0.23, 0.025],
      [0.14, 0.03],
      [0.13, 0.24],
      [0, 0.24],
    ],
    stuff.paint,
    { sides: 20, key: paints.black, hollow: true, smooth: false },
  );
  // It looks towards the room.
  for (const t of [-0.05, 0.05]) {
    const [a, b] = [x + 0.12 + t, z + 0.12 - t],
      q = 0.022;
    const eye = block([a - q, ground + 1.14, b - q], [a + q, ground + 1.18, b + q], 0.01);
    m.solid(eye, stuff.paint, { key: paints.black, hollow: true });
  }
  const nose = Array.from({ length: 8 }, (_, i) => (i / 8) * 2 * Math.PI).map((t) => [
    x + 0.11 + 0.03 * Math.cos(t),
    ground + 1.1 + 0.04 * Math.sin(t),
    z + 0.11 - 0.03 * Math.cos(t),
  ]);
  nose.forEach((p, i) => {
    const t = ((i + 0.5) / 8) * 2 * Math.PI;
    m.face(
      [p, nose[(i + 1) % 8], [x + 0.33, ground + 1.08, z + 0.33]],
      [0.7 * Math.cos(t), Math.sin(t), -0.7 * Math.cos(t)],
      [stuff.paint, paints.orange, 0.5, m.cue(0.3)],
    );
  });
}

function* plain(m, rng, h) {
  shelf(m, slabs(rng, 26, 5.9), [0.2, 0.2], -0.05, ground, 1.09, stuff.ground, stuff.ground);
  yield;
  for (const [x, z, r] of [
    [h + 1.25, 0.6, 0.55],
    [0.5, h + 1.05, 0.55],
    [h + 1.0, 3.3, 0.3],
    [-2.6, h + 1.0, 0.35],
  ])
    crater(m, [x, ground, z], r);
  for (const [x, z] of [
    [h + 0.8, 2.3],
    [2.4, h + 0.8],
  ])
    m.lantern([x, ground, z], 0.6);
}

// A terrace on piers with steps into the water.
function quay(m, [x0, z0], [x1, z1], top, sea, rng) {
  const cue = 0.05;
  m.box([x0, top - 0.16, z0], [x1, top, z1], stuff.marble, { cue, key: -2, bevel: 0.03 });
  const deep = sea - 0.5;
  for (const [n, u, a, b] of [
    [0, 2, z0, z1],
    [2, 0, x0, x1],
  ]) {
    const holes = [];
    const count = Math.round((b - a) / 1.45);
    for (let i = 0; i < count; i++)
      holes.push({
        line: arch(a + ((i + 0.5) / count) * (b - a), deep + 0.02, 0.82, 0.55, { point: 0 }),
        key: i,
        lit: 0,
      });
    const outline = [
      [a + 0.08, deep],
      [a + 0.08, top - 0.16],
      [b - 0.08, top - 0.16],
      [b - 0.08, deep],
    ];
    const at = n ? [z0, z1] : [x0, x1];
    m.wall({
      u,
      v: 1,
      n,
      side: 1,
      at: at[1] - 0.08,
      thick: 0.5,
      cue,
      outline,
      holes,
      frame: 0.04,
      glass: stuff.dark,
    });
    m.wall({ u, v: 1, n, side: -1, at: at[0] + 0.08, cue, outline });
  }
  // The landing stage.
  for (let i = 0; i < 5; i++) {
    const h = top - 0.2 * (i + 1),
      r = 0.26 * (i + 1);
    m.box([x1 - 3.1, h - 0.6, z1 - 0.1], [x1 - 1.4, h, z1 + r], stuff.marble, { cue, key: -2, bevel: 0.02 });
  }
  // Rocks lie around the foot.
  for (let i = 0; i < 26; i++) {
    const t = rng() * 2,
      s = 0.12 + 0.24 * rng() ** 2;
    const p =
      t < 1
        ? [mix(x0, x1 - 3.3, t), sea - 0.1, z1 + 0.1 + 0.3 * rng()]
        : [x1 + 0.1 + 0.3 * rng(), sea - 0.1, mix(z0, z1, t - 1)];
    m.solid(post(p, sea - 0.1 + 1.1 * s, 1.5 * s, 5, 0.7 * s), stuff.rock, { cue: 0.02, hollow: true });
  }
}

// What stands far out, so that the sea has a size.
export function* horizon(realm, rng, hand) {
  const m = new Mason(rng, hand);
  m.base = 1;
  m.realm = realm;
  // side runs to the right on the screen, deep into the distance.
  const put = (make, side, deep, ...rest) =>
    make(m, rng, (side - deep) * Math.SQRT1_2, (-side - deep) * Math.SQRT1_2, ...rest);
  const spots = [
    [-13.4, 5.2, 1.15],
    [-9.2, 9.4, 0.6],
    [9.8, 8.2, 0.85],
    [14.2, 3.4, 1.2],
    [5.4, 11, 0.5],
    [-16.5, 0.4, 1.3],
  ];
  for (const [i, [side, deep, s]] of spots.entries()) {
    put([[tower, tower, triangle, arcade, tower, tower][i], berg, mesa][realm], side, deep, s, i);
    yield;
  }
  return m.geometry();
}

function berg(m, rng, x, z, s, i) {
  const n = 5 + (i % 3);
  for (let k = 0; k < 3; k++) {
    const r = s * (1.15 - 0.3 * k);
    const [a, b] = [x + (rng() - 0.5) * 1.3 * s, z + (rng() - 0.5) * 1.3 * s];
    const tall = s * (0.7 + 1.5 * k * (0.7 + 0.5 * rng()));
    const t = rng() * 6.28;
    // Leaning cuts make it a crystal and not a post.
    const cuts = [
      [
        [0.5 * Math.cos(t), 0.86, 0.5 * Math.sin(t)],
        0.5 * a * Math.cos(t) + 0.5 * b * Math.sin(t) + 0.8 * tall,
      ],
    ];
    m.solid(carve(post([a, -0.4, b], tall, r, n, 0.62 * r), cuts), stuff.stone, {
      hollow: true,
      cut: stuff.ground,
    });
  }
}
function mesa(m, rng, x, z, s, i) {
  if (i % 2) {
    crater(m, [x, 0, z], 1.5 * s);
    return;
  }
  for (let k = 0; k < 4; k++) {
    const r = s * (0.5 + 0.7 * rng());
    const p = [x + (rng() - 0.5) * 2.6 * s, -0.2, z + (rng() - 0.5) * 2.6 * s];
    m.solid(post(p, s * (0.5 + 1.2 * rng()), 1.3 * r, 7, 0.55 * r), stuff.rock, { hollow: true });
  }
}
function tower(m, rng, x, z, s, i) {
  const r = 0.8 * s,
    tall = s * (1.5 + 1.4 * rng());
  m.solid(post([x, -0.3, z], 0.16 * s, 1.5 * r, 9, 1.35 * r), stuff.rock, { hollow: true });
  for (const [n, u] of [
    [0, 2],
    [2, 0],
  ]) {
    const [c, d] = n ? [x, z] : [z, x];
    m.wall({
      u,
      v: 1,
      n,
      side: 1,
      at: d + 0.5 * r,
      thick: 0.1,
      outline: [
        [c - 0.5 * r, 0],
        [c - 0.5 * r, tall],
        [c + 0.5 * r, tall],
        [c + 0.5 * r, 0],
      ],
      holes: [opening(c, 0.5 * tall, 0.34 * r, 0.3 * r, 3), opening(c, 0.16 * tall, 0.4 * r, 0.36 * r, 7)],
      frame: 0.03,
    });
  }
  const lid = 0.55 * r;
  m.box([x - lid, tall, z - lid], [x + lid, tall + 0.08 * s, z + lid], stuff.marble, { key: -2 });
  m.dome([x, tall + 0.08 * s, z], 0.46 * r, stuff.tile);
  for (let k = 0; k < (i ? 3 : 2); k++)
    m.cypress(
      [x + (rng() - 0.2) * 1.6 * r, 0.12 * s, z + (rng() - 0.2) * 1.6 * r],
      s * (0.7 + 0.5 * rng()),
      0.16 * s,
    );
}
// A row of arches standing in the water.
function arcade(m, rng, x, z, s) {
  const tall = 1.5 * s;
  const holes = [-1, 0, 1].map((i) => ({ line: arch(x + i * 0.95 * s, -0.3, 0.66 * s, 0.85 * s), lit: 0 }));
  const [a, b] = [x - 1.6 * s, x + 1.6 * s];
  const outline = [
    [a, -0.4],
    [a, tall],
    [b, tall],
    [b, -0.4],
  ];
  m.wall({ u: 0, v: 1, n: 2, side: 1, at: z, thick: 0.4 * s, outline, holes, frame: 0.03, glass: null });
  m.box([a - 0.06, tall, z - 0.46 * s], [b + 0.06, tall + 0.1 * s, z + 0.06], stuff.marble, { key: -2 });
  m.box([b - 0.02, -0.4, z - 0.4 * s], [b, tall, z - 0.01], stuff.stone, { bevel: 0 });
}
// A triangle that cannot be, any more than the stair.
function triangle(m, rng, x, z, s) {
  const w = 0.16 * s,
    l = 1.7 * s,
    y = 0.75 * s;
  m.solid(post([x, -0.3, z], 0.16 * s, 1.05 * s, 9, 0.95 * s), stuff.rock, { hollow: true });
  m.solid(post([x, 0, z], y - w, 0.2 * s, 8), stuff.stone, { hollow: true });
  const beam = (min, max) =>
    block([x + min[0], y + min[1], z + min[2]], [x + max[0], y + max[1], z + max[2]], 0.012);
  m.solid(beam([-l - w, -w, -w], [w, w, w]), stuff.stone);
  m.solid(beam([-w, w, -w], [w, l + w, w]), stuff.stone);
  const c = [x, y + l, z + l];
  const cuts = [
    [[1, -1, 0], c[0] - c[1]],
    [[1, 0, -1], c[0] - c[2]],
    [[0, -1, 1], c[2] - c[1] - 2 * w],
  ];
  m.solid(carve(beam([-w, l - w, w], [w, l + w, l + w]), cuts), stuff.stone, { cut: stuff.stone });
}
