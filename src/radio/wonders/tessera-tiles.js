// Two animals that fill the plane between them. One tile of each lies in every
// 2 x 1.6 rectangle: A around (0, 0) and B around (1, .8). Both have their four
// corners at left, top, right and bottom, (-1, 0) (0, .8) (1, 0) (0, -.8), and
// the four edges of A are, moved, the four edges of B. So whatever is drawn
// here, there can be no gap and no overlap.
// A third number in a point makes a sharp corner there.
export const high = 0.8;
const corners = [
  [-1, 0],
  [0, high],
  [1, 0],
  [0, -high],
];

// A smooth curve through the points, Catmull-Rom by chord length.
export function smoothLine(points, step = 0.015) {
  const out = [points[0].slice(0, 2)];
  let from = 0;
  for (let to = 1; to < points.length; to++) {
    if (to < points.length - 1 && !points[to][2]) continue;
    const run = points.slice(from, to + 1);
    for (let i = 0; i + 1 < run.length; i++) {
      const b = run[i],
        c = run[i + 1],
        a = run[i - 1] ?? [2 * b[0] - c[0], 2 * b[1] - c[1]],
        d = run[i + 2] ?? [2 * c[0] - b[0], 2 * c[1] - b[1]];
      const far = (p, q) => Math.sqrt(Math.hypot(p[0] - q[0], p[1] - q[1])) + 1e-6;
      const t1 = far(a, b),
        t2 = t1 + far(b, c),
        t3 = t2 + far(c, d);
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - c[0], b[1] - c[1]) / step));
      for (let k = 1; k <= n; k++) {
        const t = t1 + ((t2 - t1) * k) / n;
        out.push(
          [0, 1].map((j) => {
            const at = (p, q, u, v) => ((v - t) * p + (t - u) * q) / (v - u);
            const x = at(a[j], b[j], 0, t1),
              y = at(b[j], c[j], t1, t2),
              z = at(c[j], d[j], t2, t3);
            return at(at(x, y, 0, t2), at(y, z, t1, t3), t1, t2);
          })
        );
      }
    }
    from = to;
  }
  return out;
}

// When both animals are the same, half of the edges follow from the others: B is
// A moved by (1, -.8), or moved and turned round to look the other way.
const twins = {
  shift: ([a, b]) => [
    a.map(([x, y, s]) => [x + 1, y - high, s]).reverse(),
    b.map(([x, y, s]) => [x - 1, y - high, s]).reverse(),
  ],
  glide: ([a, b]) => [
    b.map(([x, y, s]) => [1 - x, y - high, s]),
    a.map(([x, y, s]) => [-1 - x, y - high, s]),
  ],
};

// The four edges of A, clockwise from the left corner.
export const edges = (tile) =>
  [...tile.edges, ...(twins[tile.twin]?.(tile.edges) ?? [])].map((edge, i) =>
    smoothLine([[...corners[i], 1], ...edge, [...corners[(i + 1) % 4], 1]])
  );

// B from A, in its own frame and the same order.
const others = [
  [2, 1, -high],
  [3, -1, -high],
  [0, -1, high],
  [1, 1, high],
];
// Every edge as the same number of even steps, on the curve and on the straight
// line under it. Between the two lie the plain diamonds.
export const each = 64;
export function even(run) {
  const far = [0];
  for (let i = 1; i < run.length; i++)
    far.push(far[i - 1] + Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]));
  let j = 0;
  return Array.from({ length: each }, (_, i) => {
    const s = (far.at(-1) * i) / each;
    while (far[j + 1] < s) j++;
    const t = (s - far[j]) / (far[j + 1] - far[j]);
    return [0, 1].map((k) => run[j][k] + t * (run[j + 1][k] - run[j][k]));
  });
}
export const chords = corners.map((from, i) => {
  const to = corners[(i + 1) % 4];
  return Array.from({ length: each }, (_, j) => from.map((v, k) => v + (j / each) * (to[k] - v)));
});

export const outlines = (tile) => {
  const a = edges(tile);
  return [a, others.map(([i, x, y]) => a[i].map((p) => [p[0] - x, p[1] - y]).reverse())];
};

// prettier-ignore
export const tiles = {
  // A flies left, B swims right.
  bird: {
    edges: [
      [[-0.9, 0.05], [-0.8, 0.115], [-0.68, 0.115], [-0.57, 0.085], [-0.47, 0.1], [-0.4, 0.2], [-0.34, 0.36], [-0.25, 0.55], [-0.12, 0.71]],
      [[0.05, 0.58, 1], [0.2, 0.66], [0.34, 0.7], [0.46, 0.62], [0.54, 0.46], [0.58, 0.3], [0.63, 0.17], [0.72, 0.15], [0.85, 0.21], [0.93, 0.235, 1], [0.985, 0.12]],
      [[0.96, -0.12], [0.9, -0.2, 1], [0.78, -0.15], [0.62, -0.13], [0.56, -0.25], [0.52, -0.42], [0.42, -0.6], [0.3, -0.68], [0.16, -0.64], [0.05, -0.58, 1]],
      [[-0.12, -0.71], [-0.25, -0.55], [-0.34, -0.37], [-0.4, -0.2], [-0.48, -0.1], [-0.6, -0.08], [-0.75, -0.09], [-0.88, -0.04]],
    ],
  },
  // A butterfly from above, and a manta ray with its tail down.
  butterfly: {
    edges: [
      [[-0.955, 0.2], [-0.915, 0.43], [-0.82, 0.585], [-0.64, 0.66], [-0.42, 0.67], [-0.2, 0.6], [-0.085, 0.575, 1], [-0.05, 0.68]],
      [[0.05, 0.68], [0.085, 0.575, 1], [0.2, 0.6], [0.42, 0.67], [0.64, 0.66], [0.82, 0.585], [0.915, 0.43], [0.955, 0.2]],
      [[0.93, -0.05], [0.87, -0.05, 1], [0.8, -0.12], [0.8, -0.24], [0.75, -0.36], [0.62, -0.45], [0.45, -0.49], [0.34, -0.6, 1], [0.23, -0.52], [0.12, -0.44], [0.07, -0.5], [0.045, -0.65]],
      [[-0.045, -0.65], [-0.07, -0.5], [-0.12, -0.44], [-0.23, -0.52], [-0.34, -0.6, 1], [-0.45, -0.49], [-0.62, -0.45], [-0.75, -0.36], [-0.8, -0.24], [-0.8, -0.12], [-0.87, -0.05, 1], [-0.93, -0.05]],
    ],
  },
  // Lizards seen from above. The dark ones walk the other way.
  lizard: {
    twin: 'glide',
    edges: [
      [[-0.906, 0.151], [-0.921, 0.214], [-0.867, 0.306], [-0.65, 0.29], [-0.439, 0.24], [-0.362, 0.147], [-0.337, 0.024], [-0.348, -0.095], [-0.27, -0.085], [-0.087, 0.092], [0.007, 0.274], [-0.063, 0.38], [-0.159, 0.467], [-0.384, 0.586], [-0.436, 0.696], [-0.358, 0.781], [-0.245, 0.82]],
      [[0.114, 0.647], [0.331, 0.545], [0.45, 0.562], [0.528, 0.66], [0.632, 0.685], [0.856, 0.584], [0.951, 0.418], [0.862, 0.334], [0.745, 0.288], [0.677, 0.21], [0.698, 0.105], [0.815, 0.049]],
    ],
  },
  pegasus: {
    twin: 'shift',
    edges: [
      [[-0.839, 0.322], [-0.71, 0.46], [-0.65, 0.57, 1], [-0.57, 0.45], [-0.47, 0.38], [-0.223, 0.247], [-0.119, 0.108], [-0.089, 0.133], [-0.057, 0.235], [-0.051, 0.461], [-0.09, 0.612]],
      [[0.274, 0.86], [0.372, 0.926], [0.484, 0.945], [0.575, 0.915], [0.627, 0.821], [0.639, 0.722], [0.462, 0.451], [0.433, 0.348], [0.45, 0.17], [0.49, 0.185], [0.511, 0.236], [0.687, 0.307], [0.802, 0.317], [0.91, 0.276], [0.955, 0.19], [0.975, 0.09]],
    ],
  },
  // Lucky cats, one paw up. The next one along is looking the other way.
  cat: {
    twin: 'glide',
    edges: [
      [[-0.95, 0.06], [-0.86, 0.1], [-0.72, 0.07], [-0.54, 0.1], [-0.52, 0.2], [-0.6, 0.3], [-0.64, 0.4], [-0.62, 0.55], [-0.6, 0.72], [-0.57, 0.85, 1], [-0.42, 0.71], [-0.2, 0.7]],
      [[0.06, 0.65], [0.06, 0.4], [0.09, 0.27], [0.164, 0.148], [0.282, 0.052], [0.36, 0.016], [0.457, 0.003], [0.575, 0.039], [0.62, 0.12], [0.684, 0.428], [0.76, 0.52], [0.901, 0.6], [1, 0.609], [1.081, 0.579], [1.096, 0.5], [1.06, 0.37], [1, 0.2], [0.96, 0.09]],
    ],
  },
};
