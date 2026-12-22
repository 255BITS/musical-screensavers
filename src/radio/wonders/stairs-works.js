import { clamp, mix } from '../../random.js';
import { Mason, arch, block, carve, post, stuff } from './stairs-mason.js';

// The impossible buildings. Each is real: an open chain of parts whose two ends
// lie far apart, one exactly behind the other when seen along (1, 1, 1).
// They return a Mason and
//   nodes   places [x, y, z] with the way up there, one a note
//   brink   the node at the edge of the gap, and the gap to the next
//   sea     the height of the water, and centre, half: what to look at
//   swing   how the camera turns to show the trick
//   floors  the routes when gravity points along another axis

const flights = (x) => x.map(([a, b, h]) => ({ a, b, h }));
const steps = (list, low) => {
  // The outline of a wall under a flight of steps.
  const top = list.flatMap(({ a, b, h }) => [
    [a, h],
    [b, h],
  ]);
  return [[list[0].a, low], ...top, [list.at(-1).b, low]];
};
const opening = (u, v, w, h, key, lit = 1, point = 0.12) => ({ line: arch(u, v, w, h, { point }), key, lit });

// Penrose's staircase as the crown of a palace in the sea. Sixteen steps go
// round a court. The last lies three steps nearer than the first and as many
// higher.
export function* staircase(rng, hand, v) {
  const m = new Mason(rng, hand);
  const w = 0.68,
    long = 6,
    k = 3.4,
    n = 16,
    rise = k / n,
    slab = 0.16,
    low = -3,
    sea = low - 1.25;
  const y = (i) => i * rise;
  const tread = (i, x0, z0, x1, z1, planes) => {
    const lip = 0.045;
    const box = block([x0 - lip, y(i) - slab, z0 - lip], [x1 + lip, y(i), z1 + lip], 0.022);
    m.solid(planes ? carve(box, planes) : box, stuff.marble, { key: 1 + (i % n), cue: 0.55 + 0.026 * i });
  };
  // Four short treads on the long sides, two on the short ones.
  const part = (long - 2 * w) / 4,
    small = (long - k - 2 * w) / 2;
  const one = [1, 2, 3, 4].map((i) => [w + (i - 1) * part, w + i * part, y(i) - slab]);
  const two = [6, 7, 8, 9].map((i) => [w + (i - 6) * part, w + (i - 5) * part, y(i) - slab]);
  const three = [11, 12].map((i) => [long - w - (i - 11) * small, long - w - (i - 10) * small, y(i) - slab]);
  const four = [14, 15].map((i) => [long - w - (i - 14) * small, long - w - (i - 13) * small, y(i) - slab]);
  one.forEach(([a, b], i) => tread(i + 1, a, -w, b, w));
  tread(5, long - w, -w, long + w, w);
  two.forEach(([a, b], i) => tread(i + 6, long - w, a, long + w, b));
  tread(10, long - w, long - w, long + w, long + w);
  three.forEach(([a, b], i) => tread(i + 11, b, long - w, a, long + w));
  tread(13, k - w, long - w, k + w, long + w);
  four.forEach(([a, b], i) => tread(i + 14, k - w, b, k + w, a));
  // The top step is cut away where the first flight has to be seen.
  const cuts = [
    [[1, 0, -1], 0],
    [[1, -1, 0], k + w - rise - y(n)],
  ];
  tread(16, k - w, k - w, k + w, k + w, cuts);
  m.solid(carve(block([k - w, low, k - w], [k + w, y(16) - slab, k + w], 0), cuts), stuff.stone, {
    cue: 0.5,
  });

  const up = (list) => list.map(([a, b, h]) => (a < b ? [a, b, h] : [b, a, h])).sort((a, b) => a[0] - b[0]);
  const right = flights([[-w, w, y(5) - slab], ...two, [long - w, long + w, y(10) - slab]]);
  const left = flights(up([[long - w, long + w, y(10) - slab], ...three, [k - w, k + w, y(13) - slab]]));
  const back = flights(one),
    inner = flights(up(four));
  yield;
  // The great front: tall doors below, a row of lights climbs with the steps.
  const doors = v[6] > 0 ? 5 : 4;
  const front = [];
  for (let i = 0; i < doors; i++)
    front.push(opening(mix(0.25, long - 0.25, i / (doors - 1)), low + 0.32, 0.74, 1.02, i, 1.5));
  for (let i = 0; i < 9; i++) {
    const u = mix(-0.28, long + 0.28, i / 8);
    const top = right.find(({ a, b }) => u >= a && u <= b).h;
    front.push(opening(u, top - 0.78, 0.24, 0.26, i + 3, 0.55));
  }
  m.wall({ u: 2, v: 1, n: 0, side: 1, at: long + w, outline: steps(right, low), holes: front, cue: 0.3 });
  yield;
  const side = [];
  for (let i = 0; i < 3; i++)
    side.push(opening(mix(k - 0.05, long + 0.05, i / 2), low + 0.32, 0.74, 1.02, 5 + i, 1.5));
  for (let i = 0; i < 5; i++) {
    const u = mix(k - 0.35, long + 0.35, i / 4);
    const top = left.find(({ a, b }) => u >= a && u <= b).h;
    side.push(opening(u, top - 0.82, 0.24, 0.3, 8 - i, 0.55));
  }
  for (let i = 0; i < 2; i++) side.push(opening(mix(k + 0.5, long - 0.5, i), -0.42, 0.42, 0.62, 2 + i, 0.8));
  m.wall({ u: 0, v: 1, n: 2, side: 1, at: long + w, outline: steps(left, low), holes: side, cue: 0.2 });
  // Loggias look into the court.
  const loggia = [0, 1, 2, 3].map((i) =>
    opening(w + (i + 0.5) * part, y(i + 1) - 1.62, 0.66, 0.66, i + 1, 1.2),
  );
  yield;
  m.wall({ u: 0, v: 1, n: 2, side: 1, at: w, outline: steps(back, low), holes: loggia, cue: 0.42 });
  m.wall({
    u: 2,
    v: 1,
    n: 0,
    side: 1,
    at: k + w,
    outline: steps(inner, low),
    cue: 0.46,
    holes: [opening(k + w + small, y(14) - 1.62, 0.66, 0.66, 6, 1.2)],
  });
  // What is only seen when the trick is shown.
  yield;
  m.wall({ u: 0, v: 1, n: 2, side: -1, at: -w, outline: steps(back, low), holes: loggia, cue: 0.42 });
  m.wall({
    u: 2,
    v: 1,
    n: 0,
    side: -1,
    at: k - w,
    outline: steps(flights(up([...four, [long - w, long + w, y(13) - slab]])), low),
    cue: 0.46,
  });
  m.wall({ u: 2, v: 1, n: 0, side: -1, at: long - w, outline: steps(flights(two), low), cue: 0.3 });
  m.wall({ u: 0, v: 1, n: 2, side: -1, at: long - w, outline: steps(flights(up(three)), low), cue: 0.2 });
  m.box([w, low, -w + 0.05], [w + 0.1, y(1) - slab - 0.01, w - 0.2], stuff.stone, { bevel: 0 });
  m.box([long - w, low, -w], [long + w, y(5) - slab, -w + 0.1], stuff.stone, { bevel: 0 });
  yield;
  // Bands of brass tie the walls together.
  for (const [h, t] of [
    [low + 0.02, 0.1],
    [-1.06, 0.05],
  ]) {
    m.box([long + w - 0.02, h, -w - 0.03], [long + w + 0.045, h + t, long + w + 0.045], stuff.brass, {
      bevel: 0.012,
      cue: 0.3,
    });
    m.box([k - w - 0.03, h, long + w - 0.02], [long + w + 0.045, h + t, long + w + 0.045], stuff.brass, {
      bevel: 0.012,
      cue: 0.2,
    });
  }
  yield;
  // A round tower leans on the far corner, where it hides nothing.
  const tx = long + w + 0.42,
    tz = -w - 0.3,
    th = y(5) + 0.72;
  m.solid(post([tx, low, tz], th, 0.62, 12), stuff.stone, { cue: 0.62 });
  m.solid(post([tx, th, tz], th + 0.12, 0.74, 12, 0.7), stuff.marble, { cue: 0.7 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    m.solid(
      post([tx + 0.56 * Math.cos(a), th + 0.12, tz + 0.56 * Math.sin(a)], th + 0.72, 0.045, 6),
      stuff.marble,
      { cue: 0.72, hollow: true },
    );
  }
  m.solid(post([tx, th + 0.72, tz], th + 0.84, 0.7, 12, 0.74), stuff.marble, { cue: 0.74 });
  m.lamp([tx, th + 0.4, tz], 1.6);
  m.dome([tx, th + 0.84, tz], 0.62, stuff.tile, { cue: 0.78 });

  yield;
  // The quay does not move when the palace turns.
  m.base = 1;
  const q0 = -1.3,
    q1 = long + w + 1.5;
  quay(m, [q0, q0], [q1, q1], low, sea, rng);
  for (const [x, z, t] of [
    [0.1, 7.2, 1.9],
    [0.9, 7.6, 1.45],
    [-0.5, 6.4, 2.3],
    [7.55, 7.55, 1.3],
    [7.7, 0.9, 1.7],
    [0.2, 4.6, 2],
  ])
    m.cypress([x, low, z], t, 0.13 + 0.05 * t);
  for (const [x, z] of [
    [1.55, 6.7],
    [7.72, 2.6],
    [7.72, 5.2],
    [3.2, 7.75],
    [5.6, 7.75],
  ])
    m.lantern([x, low, z], 0.6);
  pool(m, [0.05, 5.1], [1.65, 6.1], low);

  const mid = (a) => 0.5 * (a[0] + a[1]);
  const nodes = [
    [k, y(16), k],
    ...one.map((s, i) => [mid(s), y(i + 1), 0]),
    [long, y(5), 0],
    ...two.map((s, i) => [long, y(i + 6), mid(s)]),
    [long, y(10), long],
    ...three.map((s, i) => [mid(s), y(i + 11), long]),
    [k, y(13), long],
    ...four.map((s, i) => [k, y(i + 14), mid(s)]),
  ];
  const round = (f) => Array.from({ length: n }, (_, i) => f((i / n) * 4));
  // Around a wall, once gravity has made a floor of it.
  const lane = (u0, u1, v0, v1) => (t) => {
    const [a, f] = [Math.floor(t), t % 1];
    return [
      [mix(u0, u1, f), v0],
      [u1, mix(v0, v1, f)],
      [mix(u1, u0, f), v1],
      [u0, mix(v1, v0, f)],
    ][a];
  };
  const east = lane(-0.3, long + 0.3, -1.25, -0.2),
    south = lane(k - 0.3, long + 0.3, -1.3, 0.62);
  return {
    mason: m,
    travellers: 'pilgrim',
    crowd: 4,
    nodes: nodes.map((p) => ({ p, up: [0, 1, 0] })),
    brink: 0,
    gap: [k, k, k],
    sea,
    quay: [q0, q0, q1, q1],
    pivot: [4, 0, 4],
    centre: [3.55, -1.75, 3.55],
    half: 6.2,
    swing: [1.02, 0.34],
    lift: 3.2,
    floors: [
      round((t) => {
        const [a, b] = east(t);
        return { p: [long + w, b, a], up: [1, 0, 0] };
      }),
      round((t) => {
        const [a, b] = south(t);
        return { p: [a, b, long + w], up: [0, 0, 1] };
      }),
    ],
    min: [-1.6, sea - 0.2, -1.6],
    max: [8.6, 4.4, 8.6],
  };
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
    const count = top - sea > 0.9 ? Math.round((b - a) / 1.45) : 0;
    for (let i = 0; i < count; i++)
      holes.push({
        line: arch(a + ((i + 0.5) / count) * (b - a), deep + 0.02, 0.82, 0.72, { point: 0 }),
        key: i,
        lit: 0,
      });
    m.wall({
      u,
      v: 1,
      n,
      side: 1,
      at: (n ? z1 : x1) - 0.08,
      thick: 0.5,
      cue,
      outline: [
        [a + 0.08, deep],
        [a + 0.08, top - 0.16],
        [b - 0.08, top - 0.16],
        [b - 0.08, deep],
      ],
      holes,
      frame: 0.04,
      glass: stuff.dark,
    });
    m.wall({
      u,
      v: 1,
      n,
      side: -1,
      at: (n ? z0 : x0) + 0.08,
      cue,
      outline: [
        [a + 0.08, deep],
        [a + 0.08, top - 0.16],
        [b - 0.08, top - 0.16],
        [b - 0.08, deep],
      ],
    });
  }
  // The landing stage.
  for (let i = 0; i < 6; i++) {
    const h = top - 0.2 * (i + 1),
      r = 0.26 * (i + 1);
    m.box([x1 - 2.9, h - 0.6, z1 - 0.1], [x1 - 1.2, h, z1 + r], stuff.marble, { cue, key: -2, bevel: 0.02 });
  }
  // Rocks lie around the foot.
  for (let i = 0; i < 26; i++) {
    const t = rng() * 2,
      s = 0.12 + 0.24 * rng() ** 2;
    const p =
      t < 1
        ? [mix(x0, x1 - 3.1, t), sea - 0.1, z1 + 0.1 + 0.3 * rng()]
        : [x1 + 0.1 + 0.3 * rng(), sea - 0.1, mix(z0, z1, t - 1)];
    m.solid(post(p, sea - 0.1 + 1.1 * s, 1.5 * s, 5, 0.7 * s), stuff.rock, { cue: 0.02, hollow: true });
  }
}

function pool(m, [x0, z0], [x1, z1], y) {
  const t = 0.1,
    h = 0.13;
  for (const [a, b] of [
    [
      [x0, y, z0],
      [x1, y + h, z0 + t],
    ],
    [
      [x0, y, z1 - t],
      [x1, y + h, z1],
    ],
    [
      [x0, y, z0],
      [x0 + t, y + h, z1],
    ],
    [
      [x1 - t, y, z0],
      [x1, y + h, z1],
    ],
  ])
    m.box(a, b, stuff.marble, { key: -2, bevel: 0.02 });
  m.face(
    [
      [x0, y + 0.09, z0],
      [x1, y + 0.09, z0],
      [x1, y + 0.09, z1],
      [x0, y + 0.09, z1],
    ],
    [0, 1, 0],
    [stuff.water, 0, 0.5, m.cue(0.05)],
  );
}

// Penrose's triangle as three galleries at right angles. Marbles roll along
// them and over an edge in each, so they never leave the visible side.
export function* tribar(rng, hand, v) {
  const m = new Mason(rng, hand);
  const w = 0.66,
    long = 7.2,
    part = long / 6,
    end = long - 4 * w;
  const sea = -2.35;
  const niches = v[7] > 0 ? 3 : 4;
  for (let beam = 0; beam < 3; beam++) {
    yield;
    const at = [
      [0, 0, 0],
      [long, 0, 0],
      [long, long, 0],
    ][beam];
    m.along(beam, at);
    const last = beam === 2 ? end : long - w;
    const cue = 0.2 + 0.25 * beam;
    // Lit niches in the side, a keyboard of slabs along the top.
    const holes = [];
    const from = 0.95,
      to = 3 * part + 0.35;
    for (let i = 0; i < niches; i++) {
      const u = mix(from, to, (i + 0.5) / niches);
      const width = ((to - from) / niches) * 0.68;
      // An arch must stand on its feet when its gallery stands on end.
      const line =
        beam === 1
          ? arch(0, 0, 0.74, 0.34).map(([a, b]) => [u - 0.42 + b, a])
          : arch(u, -0.44, width, 0.3, { point: 0.1 });
      holes.push({ line, key: 3 * beam + i, lit: 1.3 });
    }
    // Along the upright gallery "up" is x, along the last one it is z.
    const outline = [
      [-w, -w],
      [-w, w - 0.1],
      [last, w - 0.1],
      [last, -w],
    ];
    m.wall({ u: 0, v: 1, n: 2, side: 1, at: w, thick: 0.42, outline, holes, cue, frame: 0.04 });
    m.box([-w, -w, -w], [last, w - 0.1, w - 0.43], stuff.stone, { cue, bevel: 0 });
    for (let i = 0; i < 6; i++) {
      const a = Math.max(-w, (i - 0.5) * part),
        b = Math.min(last, (i + 0.5) * part);
      if (b - a < 0.1) continue;
      m.box([a + 0.015, w - 0.1, -w - 0.03], [b - 0.015, w, w + 0.03], stuff.marble, {
        cue: cue + 0.03 * i,
        key: 1 + 6 * beam + i,
        bevel: 0.02,
      });
    }
    m.box([-w, -w - 0.03, w - 0.02], [last, -w + 0.07, w + 0.03], stuff.brass, { cue, bevel: 0.01 });
    // The path goes over the edge here and on along the side.
    m.box([4 * part - 0.13, w - 0.24, w - 0.05], [4 * part + 0.13, w + 0.03, w + 0.06], stuff.brass, {
      cue,
      bevel: 0.03,
    });
    if (beam < 2)
      m.box([4.5 * part, -0.34, w - 0.05], [long - w, 0.34, w + 0.035], stuff.marble, {
        cue,
        key: 6 + 6 * beam,
        bevel: 0.015,
      });
  }
  yield;
  // The free end, cut along the line of sight.
  m.along(0);
  const cuts = [
    [[1, -1, 0], 0],
    [[1, 0, -1], 0],
    [[0, -1, 1], -2 * w],
  ];
  const tip = (min, max, material, options = {}) =>
    m.solid(carve(block(min, max, options.bevel ?? 0), cuts), material, { cue: 0.9, ...options });
  const l = long;
  tip([l - w, l - w, end], [l + w - 0.1, l + w, l + w], stuff.stone);
  for (const [a, b, key] of [[4.5, 5.5, 18]].map(([a, b, k_]) => [a * part, b * part, k_]))
    tip([l + w - 0.1, l - w - 0.03, a + 0.015], [l + w, l + w + 0.03, b - 0.015], stuff.marble, {
      key,
      bevel: 0.02,
    });
  tip([l + w - 0.1, l - w - 0.03, end], [l + w, l + w + 0.03, 4.5 * part - 0.015], stuff.marble, {
    key: 17,
    bevel: 0.02,
  });
  tip([l - 0.34, l + w - 0.05, 4.5 * part], [l + 0.34, l + w + 0.035, l + w], stuff.marble, {
    key: 18,
    bevel: 0.015,
  });
  tip([l + w - 0.1, l - w, 5.5 * part], [l + w, l + w, l + w], stuff.stone);

  yield;
  // The tower that carries the lowest corner stays where it is.
  m.base = 1;
  const top = -w;
  const r = 1.02;
  const holes = (key) => [-0.6, 0, 0.6].map((u, i) => opening(u, sea + 0.42, 0.4, 0.52, key + i, 0.9));
  const outline = [
    [-r, sea - 0.5],
    [-r, top - 0.14],
    [r, top - 0.14],
    [r, sea - 0.5],
  ];
  for (const [n, side] of [
    [0, 1],
    [0, -1],
    [2, 1],
    [2, -1],
  ]) {
    const middle = n ? long : 0;
    const move = (line) => line.map(([a, b]) => [a + middle, b]);
    m.wall({
      u: 2 - n,
      v: 1,
      n,
      side,
      at: (n ? 0 : long) + side * r,
      outline: move(outline),
      holes: holes(n + side + 2).map((h) => ({ ...h, line: move(h.line) })),
      cue: 0.05,
    });
  }
  m.box([long - r - 0.14, top - 0.14, -r - 0.14], [long + r + 0.14, top, r + 0.14], stuff.marble, {
    key: -2,
    cue: 0.08,
  });
  const q = [long - 2.6, -2.2, long + 2.4, 3];
  quay(m, [q[0], q[1]], [q[2], q[3]], sea + 0.4, sea, rng);
  for (const [x, z, t] of [
    [-2, 2.2, 1.7],
    [-1.5, 1.6, 1.25],
    [1.9, -1.5, 1.6],
    [1.9, 2.5, 1.15],
    [-2.1, 0.7, 2.1],
  ])
    m.cypress([long + x, sea + 0.4, z], t, 0.13 + 0.05 * t);
  for (const [x, z] of [
    [-0.8, 2.3],
    [1.9, 0.9],
    [1.9, -0.4],
  ])
    m.lantern([long + x, sea + 0.4, z], 0.55);

  const nodes = [];
  for (let beam = 0; beam < 3; beam++)
    for (let i = 0; i < 6; i++) {
      const x = i * part,
        s = Math.SQRT1_2;
      const [p, up] =
        i < 4
          ? [
              [x, w, 0],
              [0, 1, 0],
            ]
          : i === 4
            ? [
                [x, w, w],
                [0, s, s],
              ]
            : [
                [x, 0, w + 0.03],
                [0, 0, 1],
              ];
      const at = beam ? [long, beam > 1 ? long : 0, 0] : [0, 0, 0];
      const turn = (q) => [0, 1, 2].map((j) => q[(j + 3 - beam) % 3]);
      nodes.push({ p: turn(p).map((c, j) => c + at[j]), up: turn(up) });
    }
  // The first place exists twice. The one on the free end comes first.
  nodes[0] = { p: [long, long + w, long], up: [0, 1, 0] };
  const floors = [nodes, nodes];
  return {
    mason: m,
    travellers: 'marble',
    crowd: 6,
    nodes,
    brink: 0,
    gap: [long, long, long],
    sea,
    quay: q,
    pivot: [(2 * long) / 3, long / 3, 0],
    centre: [(2 * long) / 3, long / 3 - 1.25, 0],
    half: 5.35,
    room: 0.3,
    swing: [-0.86, -0.16],
    lift: 0.6,
    floors,
    min: [-1, sea - 0.2, -2.6],
    max: [long + 2.8, long + 1, long + 1],
  };
}

// Water that feeds itself. The channel is level all the way and runs away from
// the room, so that its end seems to stand high above its beginning.
export function* falls(rng, hand, v) {
  const m = new Mason(rng, hand);
  const w = 0.56,
    drop = 6,
    sea = -2.7,
    bed = -0.24,
    under = -0.46,
    rim = 0.17,
    thin = 0.13;
  const level = 0.02;
  // Corners of the channel, from the mill to the lip.
  const line = [
    [0, 1.9],
    [0, -4],
    [-2, -4],
    [-2, -6],
    [-6, -6],
  ];
  const trough = (x0, z0, x1, z1, sides, cue) => {
    m.box([x0, under, z0], [x1, bed, z1], stuff.stone, { cue, bevel: 0.012 });
    if (sides.includes('e'))
      m.box([x1 - thin, bed, z0], [x1, rim, z1], stuff.marble, { cue, key: -2, bevel: 0.02 });
    if (sides.includes('w'))
      m.box([x0, bed, z0], [x0 + thin, rim, z1], stuff.marble, { cue, key: -2, bevel: 0.02 });
    if (sides.includes('n'))
      m.box([x0, bed, z0], [x1, rim, z0 + thin], stuff.marble, { cue, key: -2, bevel: 0.02 });
    if (sides.includes('s'))
      m.box([x0, bed, z1 - thin], [x1, rim, z1], stuff.marble, { cue, key: -2, bevel: 0.02 });
    // A brass line below the rim, on the two sides that are seen.
    m.box([x0, under - 0.02, z1 - 0.02], [x1, under + 0.05, z1 + 0.03], stuff.brass, { cue, bevel: 0.01 });
    m.box([x1 - 0.02, under - 0.02, z0], [x1 + 0.03, under + 0.05, z1 + 0.03], stuff.brass, {
      cue,
      bevel: 0.01,
    });
  };
  const stream = (x0, z0, x1, z1, along, from, cue) => {
    // uv.x is the distance the water has come, uv.y its place across.
    const run = ([x, z]) => along(x, z) + from;
    const c = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ];
    m.face(
      c.map(([x, z]) => [x, level, z]),
      [0, 1, 0],
      [stuff.water, 1, 0.5, m.cue(cue)],
      c.map((p) => [run(p), 0.5]),
    );
  };
  trough(-w, -4 + w, w, 1.9, 'ews', 0.2);
  yield;
  stream(-w, -4 + w, w, 1.9, (x, z) => 1.9 - z, 0, 0.2);
  trough(-w, -4 - w, w, -4 + w, 'en', 0.35);
  trough(-2 + w, -4 - w, -w, -4 + w, 'ns', 0.4);
  stream(-2 + w, -4 - w, w, -4 + w, (x) => -x, 5.9, 0.4);
  trough(-2 - w, -4 - w, -2 + w, -4 + w, 'ws', 0.5);
  trough(-2 - w, -6 + w, -2 + w, -4 - w, 'ew', 0.55);
  stream(-2 - w, -6 + w, -2 + w, -4 + w, (x, z) => -4 - z, 7.9, 0.55);
  yield;
  trough(-2 - w, -6 - w, -2 + w, -6 + w, 'en', 0.6);
  trough(-6 + w, -6 - w, -2 - w, -6 + w, 'ns', 0.66);
  stream(-6 - w, -6 - w, -2 + w, -6 + w, (x) => -2 - x, 9.9, 0.66);
  trough(-6 - w, -6 - w, -6 + w, -6 + w, 'wn', 0.75);
  yield;
  // The lip is open towards the room.
  for (const x of [-6 - w, -6 + w - 0.2])
    m.box([x, bed, -6 + w - thin], [x + 0.2, rim, -6 + w], stuff.marble, { cue: 0.75, key: -2, bevel: 0.02 });
  for (const x of [-6 - w + 0.1, -6 + w - 0.1]) {
    m.solid(post([x, rim, -6 - w + 0.1], rim + 1.15, 0.06, 8), stuff.marble, { cue: 0.8, hollow: true });
    m.solid(post([x, rim, -6 + w - 0.1], rim + 1.15, 0.06, 8), stuff.marble, { cue: 0.8, hollow: true });
  }
  m.box(
    [-6 - w - 0.06, rim + 1.15, -6 - w - 0.06],
    [-6 + w + 0.06, rim + 1.27, -6 + w + 0.06],
    stuff.marble,
    { cue: 0.85, key: -2 },
  );
  m.dome([-6, rim + 1.27, -6], 0.55, stuff.tile, { cue: 0.88 });
  m.lamp([-6, rim + 0.8, -6], 1.2);

  yield;
  // Pillars really stand on the channel, but they end in the air. The slanted
  // cut hides behind nothing: it lies along the line of sight.
  const pillar = (x, z, y0, tall, a, b, cue) => {
    const y1 = y0 + tall;
    const cuts = [
      [[-1, 1, 0], y1 - a],
      [[0, 1, -1], y1 - b],
    ];
    m.box([x - 0.12, y0, z - 0.12], [x + 0.12, y0 + 0.09, z + 0.12], stuff.marble, {
      cue,
      key: -2,
      bevel: 0.015,
      hollow: true,
    });
    m.solid(carve(post([x, y0 + 0.09, z], y1, 0.078, 8, 0.07), cuts), stuff.stone, { cue, hollow: true });
    m.solid(post([x, y0 + 0.13, z], y0 + 0.18, 0.1, 8), stuff.brass, { cue, hollow: true });
  };
  const set = (cx, cz, tall, spots, right, near, cue) => {
    const top = tall + under;
    for (const [x, z] of spots) {
      const s = w - 0.1;
      pillar(cx + x * s, cz + z * s, rim, top - rim, cx + right, cz + near, cue);
    }
  };
  yield;
  set(
    0,
    -4,
    2,
    [
      [1, -1],
      [1, 1],
      [-1, -1],
    ],
    w,
    2 + w,
    0.4,
  );
  yield;
  set(
    0,
    -2,
    2,
    [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ],
    2 + w,
    w,
    0.45,
  );
  yield;
  set(
    -2,
    -4,
    2,
    [
      [-1, 1],
      [1, 1],
      [-1, -1],
    ],
    2 + w,
    w,
    0.6,
  );
  yield;
  set(
    0,
    0,
    drop,
    [
      [1, -1],
      [-1, -1],
      [1, 0.9],
      [-1, 0.9],
    ],
    4 + w,
    w,
    0.7,
  );

  yield;
  // The viaduct under the first channel.
  const holes = [];
  for (let i = 0; i < 4; i++)
    holes.push({ line: arch(-3.72 + i * 1.44, sea - 0.4, 1.02, 1.62, { point: 0.05 }), key: i, lit: 0 });
  const outline = [
    [-4 - w, sea - 0.5],
    [-4 - w, under],
    [1.9, under],
    [1.9, sea - 0.5],
  ];
  m.wall({ u: 2, v: 1, n: 0, side: 1, at: w, thick: 2 * w, outline, holes, cue: 0.15, glass: null });
  m.box([-w, sea - 0.5, 1.6], [w, under, 1.9], stuff.stone, { cue: 0.15 });

  yield;
  // The mill beside the wheel.
  m.base = 1;
  const q = [-4.2, 0.6, 2.6, 4.6];
  const deck = -1.5;
  quay(m, [q[0], q[1] + 1.4], [q[2], q[3]], deck, sea, rng);
  const hx = -2.9,
    hz = 2.3;
  const house = [
    [hz, deck],
    [hz, 0.35],
    [hz + 1.7, 0.35],
    [hz + 1.7, deck],
  ];
  m.wall({
    u: 2,
    v: 1,
    n: 0,
    side: 1,
    at: hx + 1.7,
    outline: house,
    holes: [
      opening(hz + 0.5, deck + 0.05, 0.5, 0.75, 1, 1.4),
      opening(hz + 1.25, deck + 0.55, 0.36, 0.4, 2, 1),
    ],
    cue: 0.1,
  });
  yield;
  m.wall({
    u: 0,
    v: 1,
    n: 2,
    side: 1,
    at: hz + 1.7,
    outline: [
      [hx, deck],
      [hx, 0.35],
      [hx + 1.7, 0.35],
      [hx + 1.7, deck],
    ],
    holes: [
      opening(hx + 0.45, deck + 0.55, 0.36, 0.4, 3, 1),
      opening(hx + 1.2, deck + 0.55, 0.36, 0.4, 4, 1),
    ],
    cue: 0.1,
  });
  yield;
  m.box([hx, deck, hz], [hx + 1.4, 0.35, hz + 1.4], stuff.stone, { cue: 0.1, bevel: 0 });
  m.box([hx - 0.08, 0.35, hz - 0.08], [hx + 1.78, 0.47, hz + 1.78], stuff.marble, { cue: 0.12, key: -2 });
  m.dome([hx + 0.85, 0.47, hz + 0.85], 0.72, stuff.tile, { cue: 0.14 });
  for (const [x, z, t] of [
    [-3.8, 4.2, 1.6],
    [0.3, 2.6, 1.2],
    [2.2, 2.5, 1.7],
    [1.9, 3.1, 1.2],
  ])
    m.cypress([x, deck, z], t, 0.13 + 0.05 * t);
  for (const [x, z] of [
    [-0.6, 3.6],
    [2.2, 4.1],
    [-3.7, 2.5],
  ])
    m.lantern([x, deck, z], 0.55);
  m.base = 0;

  yield;
  // The fall itself is close by, right in front of its source on the screen.
  const fallen = (t) => [level + drop * (1 - t), w - 0.02 + 0.52 * Math.sqrt(t)];
  for (let i = 0; i < 12; i++) {
    const [a, b] = [i / 12, (i + 1) / 12].map((t) => t * 0.985);
    const [y0, z0] = fallen(a),
      [y1, z1] = fallen(b);
    const r = w - thin - 0.02;
    m.face(
      [
        [-r, y0, z0],
        [r, y0, z0],
        [r, y1, z1],
        [-r, y1, z1],
      ],
      [0, 0.25, 0.97],
      [stuff.water, 2, 0.5, m.cue(0.8)],
      [a, a, b, b].map((t, j) => [13.9 + drop * t, j % 3 ? 1 : 0]),
    );
  }
  yield;
  // The wheel. A negative seed makes the shader turn a part about its axle.
  const wheel = { at: [0, 0.72, 1.16], r: 1.02 };
  const spoke = (faces, material, turn) => {
    const c = Math.cos(turn),
      s = Math.sin(turn);
    const spin = ([x, y, z]) => [x, y * c - z * s, y * s + z * c];
    const set = (p) => spin(p).map((q, i) => q + wheel.at[i]);
    for (const { n, p } of faces) m.face(p.map(set), spin(n), [material, 0, -0.5, m.cue(0.6)]);
  };
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 2 * Math.PI,
      half = (Math.PI / 16) * wheel.r * 1.03;
    for (const x of [-0.36, 0.3])
      spoke(block([x, wheel.r - 0.14, -half], [x + 0.06, wheel.r, half], 0.008), stuff.brass, a);
    spoke(block([-0.34, wheel.r - 0.24, -0.02], [0.34, wheel.r + 0.02, 0.02], 0.006), stuff.stone, a);
    if (i % 2)
      for (const x of [-0.35, 0.31])
        spoke(block([x, 0.05, -0.022], [x + 0.04, wheel.r - 0.1, 0.022], 0.004), stuff.stone, a);
  }
  for (const a of [0, Math.PI / 4])
    spoke(block([-0.5, -0.09, -0.09], [0.5, 0.09, 0.09], 0.02), stuff.brass, a);

  // The way of the boats. Then over the lip and down into the wheel.
  const nodes = [];
  const total = 13.9;
  const walk = (d) => {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d <= size + 1e-6)
        return [mix(a[0], b[0], clamp(d / size)), level, mix(a[1], b[1], clamp(d / size))];
      d -= size;
    }
    return [line.at(-1)[0], level, line.at(-1)[1]];
  };
  for (let i = 0; i < 14; i++) nodes.push({ p: walk(1.2 + (i / 13) * (total - 1.2)), up: [0, 1, 0] });
  nodes.push({ p: [0, drop + 0.02, 0.62], up: [0, 0.7, 0.7] }, { p: [0, 1.75, 0.9], up: [0, 0, 1] });
  return {
    mason: m,
    travellers: 'boat',
    crowd: 4,
    nodes,
    brink: 13,
    gap: [-drop, -drop, -drop],
    sea,
    quay: [q[0], q[1] + 1.4, q[2], q[3]],
    wheel: wheel.at,
    early: true,
    pivot: [-1, -0.05, -3.1],
    centre: [-0.9, 1.35, 0.1],
    half: 5.5,
    swing: [0.92, 0.2],
    lift: 1.2,
    space: 0.36,
    floors: null,
    min: [-6.9, sea - 0.2, -6.9],
    max: [3, drop + 0.6, 5],
  };
}

// Turn a finished building round its own spot in the sea, so that whatever
// stands there next needs no other horizon.
export function* settle(work, hand) {
  const { centre, sea, mason } = work;
  const o = [-centre[0], -sea, -centre[2]];
  const move = (p) => p.map((v, i) => v + o[i]);
  const swap = ([a, b, c]) => (hand < 0 ? [c, b, a] : [a, b, c]);
  const grid = yield* mason.glow(work.min, work.max);
  yield;
  const geometry = mason.geometry();
  yield;
  const shift = swap(o);
  geometry.translate(...shift);
  const route = (list) => list.map(({ p, up }) => ({ p: swap(move(p)), up: swap(up) }));
  const [x0, z0, x1, z1] = work.quay;
  const [a, c] = [swap(move([x0, 0, z0])), swap(move([x1, 0, z1]))];
  return {
    ...work,
    geometry,
    grid: { ...grid, min: grid.min.map((v, i) => v + shift[i]) },
    halos: (mason.halos ?? []).map(([x, y, z, ...rest]) => [...swap(move([x, y, z])), ...rest]),
    nodes: route(work.nodes),
    floors: work.floors?.map(route),
    gap: swap(work.gap),
    pivot: swap(move(work.pivot)),
    centre: swap(move(centre)),
    quay: [a[0], a[2], c[0], c[2]],
    wheel: work.wheel && swap(move(work.wheel)),
  };
}

// Small palaces far out on the water.
export function islands(rng, hand) {
  const m = new Mason(rng, hand);
  m.base = 1;
  const rock = (x, z, r, s) =>
    m.solid(post([x, -0.3, z], 0.16 * s, 1.5 * r, 9, 1.35 * r), stuff.rock, { hollow: true });
  const grove = (x, z, r, s) => {
    for (let i = 0; i < 3; i++) {
      const spot = [x + (rng() - 0.2) * 1.6 * r, 0.12 * s, z + (rng() - 0.2) * 1.6 * r];
      m.cypress(spot, s * (0.7 + 0.5 * rng()), 0.16 * s);
    }
  };
  const tower = (x, z, s, bridge) => {
    const r = 0.8 * s,
      tall = s * (1.5 + 1.4 * rng());
    rock(x, z, r, s);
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
    if (bridge) {
      // Half a bridge that goes nowhere.
      const from = x + 0.5 * r,
        to = from + 1.1 * s,
        h = 0.62 * tall;
      m.box([from, h, z - 0.12 * s], [to, h + 0.1 * s, z + 0.12 * s], stuff.marble, { key: -2 });
      m.box([to - 0.2 * s, -0.3, z - 0.1 * s], [to, h, z + 0.1 * s], stuff.stone);
    }
    grove(x, z, r, s);
  };
  // A row of arches standing in the water.
  const arcade = (x, z, s) => {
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
  };
  // A small relative of the great triangle, just as impossible.
  const triangle = (x, z, s) => {
    const w = 0.16 * s,
      l = 1.7 * s,
      y = 0.75 * s;
    rock(x, z, 0.7 * s, s);
    m.solid(post([x, 0, z], y - w, 0.2 * s, 8), stuff.stone, { hollow: true });
    const beam = (min, max) =>
      block([x + min[0], y + min[1], z + min[2]], [x + max[0], y + max[1], z + max[2]], 0.012);
    m.solid(beam([-l - w, -w, -w], [w, w, w]), stuff.stone);
    m.solid(beam([-w, w, -w], [w, l + w, w]), stuff.stone);
    // The planes are those of the free end, as in the great one.
    const c = [x, y + l, z + l];
    const cuts = [
      [[1, -1, 0], c[0] - c[1]],
      [[1, 0, -1], c[0] - c[2]],
      [[0, -1, 1], c[2] - c[1] - 2 * w],
    ];
    m.solid(carve(beam([-w, l - w, w], [w, l + w, l + w]), cuts), stuff.stone, { cut: stuff.stone });
  };
  // side runs to the right on the screen, deep into the distance.
  const put = (make, side, deep, ...rest) =>
    make((side - deep) * Math.SQRT1_2, (-side - deep) * Math.SQRT1_2, ...rest);
  put(tower, -9.6, 4.8, 0.95, true);
  put(triangle, -6, 7.4, 0.62);
  put(tower, 8.6, 7.4, 0.7);
  put(arcade, 12.2, 3, 0.95);
  put(tower, 4.6, 10.2, 0.45);
  put(tower, -13.2, 0.6, 1.1);
  put(arcade, -3.4, 11, 0.5);
  return m;
}
