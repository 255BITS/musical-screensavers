// The two halves of a picture, and the wings of the butterfly that is in them.
// Each half is a grid: s runs from the zip to the side of the frame and t from
// the bottom to the top, -1 to 1. Every point also knows its place on a wing.
export const neck = 0.12; // where the slider stops, in both
const along = 96,
  across = 48;

// A smooth line through some points, as `count` + 1 places at equal distances.
function trace(points, count) {
  const fine = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map(
      (k) => points[Math.max(0, Math.min(points.length - 1, k))],
    );
    for (let j = 0; j < 24; j++) {
      const u = j / 24;
      fine.push(
        [0, 1].map(
          (k) =>
            b[k] +
            0.5 *
              u *
              (c[k] -
                a[k] +
                u * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + u * (3 * (b[k] - c[k]) + d[k] - a[k]))),
        ),
      );
    }
  }
  fine.push(points.at(-1));
  const far = [0];
  for (let i = 1; i < fine.length; i++)
    far.push(far[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  let k = 1;
  return Array.from({ length: count + 1 }, (_, i) => {
    const want = (far.at(-1) * i) / count;
    while (k < far.length - 1 && far[k] < want) k++;
    const u = (want - far[k - 1]) / (far[k] - far[k - 1]);
    return [0, 1].map((c) => fine[k - 1][c] + u * (fine[k][c] - fine[k - 1][c]));
  });
}

function nearest(line, [x, y]) {
  let least = 9;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1],
      dx = line[i][0] - a,
      dy = line[i][1] - b;
    const u = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy + 1e-12)));
    least = Math.min(least, (x - a - u * dx) ** 2 + (y - b - u * dy) ** 2);
  }
  return Math.sqrt(least);
}

// The right wing. The teeth above the slider become its front edge.
const front = [
  [0, neck],
  [0.3, 0.5],
  [0.72, 0.84],
  [1.12, 1.0],
  [1.36, 1.0],
];
const upper = [
  [1.36, 1.0],
  [1.45, 0.9],
  [1.42, 0.72],
  [1.31, 0.48],
  [1.2, 0.26],
];
const outer = [
  [1.2, 0.26],
  [1.08, 0.08],
  [0.98, -0.04],
  [1.06, -0.16],
  [1.12, -0.36],
  [1.05, -0.58],
  [0.93, -0.72],
];
const lower = [
  [0.93, -0.72],
  [0.82, -0.84],
  [0.73, -0.97],
  [0.64, -1.03],
  [0.56, -0.95],
  [0.44, -0.83],
  [0.22, -0.69],
  [0, -0.6],
];

export function layout() {
  const row = across + 1,
    place = new Float64Array(row * (along + 1) * 2);
  const set = (i, j, p) => place.set(p, 2 * (j * row + i));
  const neckRow = Math.round(((neck + 1) / 2) * along);
  trace(front, along - neckRow).forEach((p, j) => set(0, neckRow + j, p));
  for (let j = 0; j < neckRow; j++) set(0, j, [0, -0.6 + ((neck + 0.6) * j) / neckRow]);
  trace(upper, across).forEach((p, i) => set(i, along, p));
  trace(outer, along).forEach((p, j) => set(across, along - j, p));
  trace(lower, across).forEach((p, i) => set(across - i, 0, p));
  // Between the edges it spreads out evenly, as a soap film does.
  for (let j = 1; j < along; j++)
    for (let i = 1; i < across; i++)
      for (let c = 0; c < 2; c++) {
        const at = 2 * (j * row + i) + c,
          u = i / across;
        place[at] = place[at - 2 * i] * (1 - u) + place[at + 2 * (across - i)] * u;
      }
  for (let n = 0; n < 80; n++)
    for (let j = 1; j < along; j++)
      for (let i = 1; i < across; i++)
        for (let c = 0; c < 2; c++) {
          const at = 2 * (j * row + i) + c;
          const mean =
            0.4 * (place[at - 2] + place[at + 2]) + 0.1 * (place[at - 2 * row] + place[at + 2 * row]);
          place[at] += 1.7 * (mean - place[at]);
        }
  const margin = [...trace(upper, 24), ...trace(outer, 36), ...trace(lower, 36)];
  const read = (i, j) => {
    const k = 2 * (Math.max(0, Math.min(along, j)) * row + Math.max(0, Math.min(across, i)));
    return [place[k], place[k + 1]];
  };
  // A point of the grid: its place, how that changes with s and t, and the
  // distance to the margin.
  return (i, j) => {
    const p = read(i, j),
      a = read(i - 1, j),
      b = read(i + 1, j),
      c = read(i, j - 1),
      d = read(i, j + 1);
    const di = (Math.min(across, i + 1) - Math.max(0, i - 1)) / across,
      dj = (2 * (Math.min(along, j + 1) - Math.max(0, j - 1))) / along;
    return {
      wing: p,
      slope: [(b[0] - a[0]) / di, (b[1] - a[1]) / di, (d[0] - c[0]) / dj, (d[1] - c[1]) / dj],
      rim: nearest(margin, p),
    };
  };
}

export function halves(T, point) {
  const data = { home: [], wing: [], slope: [], rim: [] },
    index = [];
  for (const side of [-1, 1]) {
    const first = data.rim.length;
    for (let j = 0; j <= along; j++)
      for (let i = 0; i <= across; i++) {
        const { wing, slope, rim } = point(i, j);
        data.home.push(side, i / across, (2 * j) / along - 1);
        data.wing.push(...wing);
        data.slope.push(...slope);
        data.rim.push(rim);
        if (i < across && j < along) {
          const a = first + j * (across + 1) + i,
            b = a + across + 1;
          index.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
  }
  const geometry = new T.BufferGeometry();
  for (const [key, values] of Object.entries(data))
    geometry.setAttribute(key, new T.Float32BufferAttribute(values, values.length / data.rim.length));
  geometry.setIndex(index);
  return geometry;
}

// A ball squared off: a rounded block of brass that keeps its smooth edges.
export function block(T, power = 0.45, round = 14) {
  const ball = new T.SphereGeometry(1, round, Math.round(round * 0.7));
  const { position, normal } = ball.attributes;
  for (let i = 0; i < position.count; i++) {
    const p = [position.getX(i), position.getY(i), position.getZ(i)];
    const n = p.map((v) => Math.sign(v) * Math.abs(v) ** (2 - power));
    const long = Math.hypot(...n);
    position.setXYZ(i, ...p.map((v) => Math.sign(v) * Math.abs(v) ** power));
    normal.setXYZ(i, ...n.map((v) => v / long));
  }
  return ball;
}

// Two rows of teeth on the inner edges, one step of the grid from each to the next.
export function teeth(T, point) {
  const one = block(T, 0.4, 12);
  const geometry = new T.InstancedBufferGeometry();
  geometry.index = one.index;
  geometry.setAttribute('position', one.attributes.position);
  geometry.setAttribute('normal', one.attributes.normal);
  const data = { home: [], wing: [], slope: [] };
  for (let j = 1; j < along; j++) {
    const { wing, slope } = point(0, j);
    data.home.push(j % 2 ? 1 : -1, 0, (2 * j) / along - 1);
    data.wing.push(...wing);
    data.slope.push(...slope);
  }
  for (const [key, size] of [
    ['home', 3],
    ['wing', 2],
    ['slope', 4],
  ])
    geometry.setAttribute(key, new T.InstancedBufferAttribute(new Float32Array(data[key]), size));
  geometry.instanceCount = along - 1;
  return geometry;
}
