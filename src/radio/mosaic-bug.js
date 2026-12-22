import { curve, lay, limb, stride } from './mosaic-lay.js';

// A ladybird in stone. x is to its right, y ahead, z up. Its seven spots are
// pictures, set in rings of gold.
const { sin, cos, hypot, sqrt, max, min, abs, floor, round, PI } = Math;
export const shell = [3.4, 3.7, 2.6];
export const inner = 0.72;
export const spotSize = 0.88;
export const parts = { body: 0, left: 1, right: 2, head: 3 };
const [ink, cream, gold, amber, rust, rose, sea, sky, teal, leaf, white, plum] = Array.from({
  length: 12,
}).keys();
// The stones of the coat come after those of the pictures.
export const coat = 12;
export const night = 16;

const unit = (v) => {
  const l = hypot(...v) || 1;
  return v.map((x) => x / l);
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const settle = (p, axes) => {
  const k = 1 / hypot(p[0] / axes[0], p[1] / axes[1], p[2] / axes[2]);
  return p.map((x) => x * k);
};
const normal = (p, axes) => unit(p.map((x, i) => x / axes[i] ** 2));

const onShell = (x, y) => [x, y, shell[2] * sqrt(max(0, 1 - (x / shell[0]) ** 2 - (y / shell[1]) ** 2))];
export const spots = [
  [0, 1.62],
  [1.76, 0.68],
  [1.56, -1.2],
  [0.98, -2.82],
  [-0.98, -2.82],
  [-1.56, -1.2],
  [-1.76, 0.68],
].map(([x, y]) => {
  const at = onShell(x, y),
    n = normal(at, shell),
    X = unit(cross([0, 1, 0], n)),
    Y = cross(n, X);
  return { at, X, Y, n };
});

// One stone in 20 numbers: place 3, along 3, normal 3, size 2, tone, light, part,
// spot 3 (which, and where in it), key, spare 2.
export const width = 20;
export class Stones {
  constructor() {
    this.data = [];
  }
  add(p, along, n, l, w, tone, light, part, spot = [-1, 0, 0]) {
    this.data.push(
      ...p,
      ...along,
      ...n,
      l,
      w,
      tone,
      light,
      part,
      ...spot,
      (this.data.length * 0.0317) % 1,
      0,
      0,
    );
  }
}

// Round a spot outward: rows at equal distance, until another spot is nearer.
export function* carapace(rng) {
  const out = new Stones(),
    size = 0.066,
    taken = new Map(),
    key = (p) => floor(p[0] / size) * 40000 + floor(p[1] / size) * 200 + floor(p[2] / size);
  const free = (p, r) => {
    const a = p.map((x) => floor(x / size));
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (let k = -1; k < 2; k++)
          for (const q of taken.get((a[0] + i) * 40000 + (a[1] + j) * 200 + a[2] + k) ?? [])
            if (hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < r) return false;
    return true;
  };
  const put = (p, along, l, w, tone, light, spot, gap = 0.84) => {
    if (!free(p, gap * min(l, w))) return false;
    const k = key(p);
    if (!taken.has(k)) taken.set(k, []);
    taken.get(k).push(p);
    out.add(p, along, normal(p, shell), l, w, tone, light, p[0] < 0 ? parts.left : parts.right, spot);
    return true;
  };
  // Where the two halves meet, and the hem.
  for (const side of [-1, 1])
    for (let a = 0.52; a < 2.9; a += size / 3) {
      const p = settle([side * 0.045, 3.7 * cos(a), 2.6 * sin(a)], shell);
      if (hypot(...p.map((x, i) => x - spots[0].at[i])) < spotSize - 0.02) continue;
      put(p, [0, -sin(a), cos(a)], size, size, ink, 1);
    }
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 1400; i++) {
      const a = (i * PI * 2) / 1400,
        p = settle([3.4 * cos(a), 3.7 * sin(a), 0.06 + row * size], shell);
      put(p, unit([-3.4 * sin(a), 3.7 * cos(a), 0]), size, size, [ink, gold, coat][row], 1);
    }
  yield;
  // The pictures lie on a ground of night, in rings from the rim to the middle.
  for (const [i, s] of spots.entries()) {
    const at = (r, a) => {
      const x = r * cos(a),
        y = r * sin(a);
      return [
        settle(
          s.at.map((c, j) => c + x * s.X[j] + y * s.Y[j]),
          shell,
        ),
        unit(s.X.map((c, j) => -sin(a) * c + cos(a) * s.Y[j])),
        [i, x, y],
      ];
    };
    const g = 0.05;
    for (let r = inner - g / 2; r > 0; r -= g) {
      const many = max(1, round((2 * PI * r) / g)),
        a0 = rng();
      for (let k = 0; k < many; k++) {
        const [p, along, spot] = at(r, ((k + a0) / many) * 2 * PI);
        const star = rng() < 0.025 ? gold : night + floor(3 * rng());
        out.add(p, along, normal(p, shell), (2 * PI * r) / many, g, star, 1, p[0] < 0 ? 1 : 2, spot);
      }
    }
    for (const [r, l, w, a, b] of [
      [inner + 0.02, 0.05, 0.04, gold, gold],
      [inner + 0.072, 0.07, 0.06, ink, cream],
      [inner + 0.128, 0.05, 0.05, gold, gold],
    ]) {
      const many = 2 * round((PI * r) / l);
      for (let k = 0; k < many; k++) {
        const [p, along] = at(r, ((k + 0.5) / many) * 2 * PI);
        out.add(p, along, normal(p, shell), (2 * PI * r) / many, w, k % 2 ? a : b, 1.1, p[0] < 0 ? 1 : 2);
      }
    }
    yield;
  }
  for (const [i, s] of spots.entries()) {
    const rays = 720,
      paths = [];
    for (let k = 0; k < rays; k++) {
      const a = (k / rays) * 2 * PI;
      let way = s.X.map((c, j) => cos(a) * c + sin(a) * s.Y[j]),
        p = settle(
          s.at.map((c, j) => c + (spotSize + size / 2) * way[j]),
          shell,
        );
      const path = [];
      for (let row = 0; row < 50; row++) {
        const n = normal(p, shell),
          d = dot(way, n);
        way = unit(way.map((c, j) => c - d * n[j]));
        const own = hypot(...p.map((x, j) => x - s.at[j]));
        if (
          p[2] < 0.24 ||
          (row && spots.some((q, j) => j !== i && hypot(...p.map((x, m) => x - q.at[m])) < own - 0.02))
        )
          break;
        path.push([p, cross(n, way)]);
        p = settle(
          p.map((c, j) => c + size * way[j]),
          shell,
        );
      }
      paths.push(path);
    }
    for (let row = 0; row < 50; row++) {
      let last = [9, 9, 9],
        any = false;
      for (const path of paths) {
        if (!path[row]) continue;
        any = true;
        const [p, along] = path[row];
        if (abs(p[0]) < 0.09) continue;
        if (hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) < 0.97 * size) continue;
        const tone = row === 0 ? coat + 3 : coat + (row === 1 ? 2 : floor(2.7 * rng()));
        if (put(p, along, size, size, tone, 0.9 + 0.2 * rng())) last = p;
      }
      if (!any) break;
    }
    yield;
  }
  // Small pieces for the gaps where rows from two sides meet.
  for (let a = 0.06; a < PI / 2; a += 0.011) {
    const many = round((2 * PI * 3.5 * cos(a)) / 0.035);
    for (let k = 0; k < many; k++) {
      const b = ((k + ((a * 400) % 1)) / many) * 2 * PI,
        p = settle([3.4 * cos(a) * cos(b), 3.7 * cos(a) * sin(b), 2.6 * sin(a)], shell);
      if (abs(p[0]) < 0.09 || !free(p, 0.056)) continue;
      if (spots.some((s) => hypot(...p.map((x, i) => x - s.at[i])) < spotSize + 0.02)) continue;
      put(p, unit([-sin(b), cos(b), 0]), 0.05, 0.05, coat + floor(2.7 * rng()), 1, undefined, 1);
    }
    if (floor(a / 0.011) % 20 === 0) yield;
  }
  return Float32Array.from(out.data);
}

// Rings of stones on an egg shape. paint(p) names the stone, or nothing.
function egg(out, at, axes, forward, size, part, paint) {
  const f = unit(forward),
    side = unit(cross(f, [0, 0, 1])),
    up = cross(side, f);
  const many = round((PI * (axes[0] + axes[1])) / 2 / size);
  for (let i = 0; i <= many; i++) {
    const a = (PI * (i + 0.5)) / (many + 1),
      r = axes[0] * sin(a),
      round_ = max(1, round((PI * (r + axes[2] * sin(a))) / size));
    for (let k = 0; k < round_; k++) {
      const b = ((k + 0.5 * (i % 2)) / round_) * 2 * PI,
        q = [axes[0] * sin(a) * cos(b), axes[1] * cos(a), axes[2] * sin(a) * sin(b)],
        n = unit([q[0] / axes[0] ** 2, q[1] / axes[1] ** 2, q[2] / axes[2] ** 2]),
        t = unit([-axes[0] * sin(b), 0, axes[2] * cos(b)]),
        turn = (v) => [0, 1, 2].map((j) => v[0] * side[j] + v[1] * f[j] + v[2] * up[j]);
      const p = turn(q).map((x, j) => x + at[j]);
      const tone = paint(p, turn(n), q);
      if (tone === undefined) continue;
      const l = (2 * PI * hypot(axes[0] * sin(a) * sin(b), axes[2] * sin(a) * cos(b))) / round_;
      out.add(p, turn(t), turn(n), max(0.5 * size, l), size, tone, 1, part);
    }
  }
}
export const eyes = [-1, 1].map((side) => [side * 0.72, 4.18, 0.92]);
export const bodies = [
  // Eggs of mortar under the stones: middle, half axes, part.
  { at: [0, 2.72, 0.5], axes: [2.05, 1.1, 1.3], part: parts.body },
  { at: [0, 3.75, 0.35], axes: [1.2, 0.8, 0.86], part: parts.head },
  ...eyes.map((at) => ({ at, axes: [0.43, 0.43, 0.43], part: parts.head })),
  { at: [0, -0.3, 0.1], axes: [3.0, 3.35, 1.75], part: parts.body },
];
export function* front() {
  const out = new Stones(),
    [neck, head, eyeA, eyeB, belly] = bodies;
  const about = (e, size, paint) => egg(out, e.at, e.axes, [0, 1, 0], size, e.part, paint);
  about(neck, 0.068, (p) => {
    if (p[2] < -0.1 || (p[1] < 2.4 && p[2] < 1)) return;
    const x = abs(p[0]),
      d = hypot((x - 1.32) / 0.46, (p[1] - 3.05) / 0.62);
    if (d < 1 && p[2] > 0.1) return d < 0.72 ? white : cream;
    if (d < 1.2 && p[2] > 0.05) return gold;
    return (x * 37 + p[1] * 91) % 1 < 0.1 ? plum : ink;
  });
  yield;
  about(head, 0.062, (p, n) => {
    const x = abs(p[0]);
    if (p[2] < -0.45) return;
    // A smile and rosy cheeks, for those who meet it face to face.
    if (abs(p[2] - (0.04 + 0.45 * x * x)) < 0.075 && x < 0.6 && n[1] > 0) return gold;
    if (hypot(x - 0.78, p[2] - 0.32) < 0.17 && n[1] > 0) return rose;
    if (hypot(x * 1.2, p[1] - 4, p[2] - 0.95) < 0.3) return cream;
    return (x * 53 + p[2] * 77) % 1 < 0.12 ? plum : ink;
  });
  for (const e of [eyeA, eyeB]) {
    const f = unit([0.28 * Math.sign(e.at[0]), 0.86, 0.5]);
    egg(out, e.at, e.axes, f, 0.062, parts.head, (p, n) => {
      const a = Math.acos(min(1, dot(n, f)));
      const g = hypot(n[0] - f[0] + 0.24, n[1] - f[1], n[2] - f[2] - 0.32);
      if (g < 0.17) return white;
      return a < 0.62 ? ink : a < 0.86 ? gold : a < 1 ? amber : a < 2 ? white : undefined;
    });
  }
  yield;
  // What the wing cases hide.
  about(belly, 0.13, (p) => {
    if (p[2] < 0.5) return;
    return floor(p[1] * 1.5 + 40) % 2 ? ((p[0] * 3 + p[1] * 7) % 1 < 0.3 ? amber : rust) : plum;
  });
  return Float32Array.from(out.data);
}

// Six legs and two feelers: along (0 to 1), around, tone.
export const limbs = 8;
export function sticks() {
  const out = [];
  for (let i = 0; i < limbs; i++) {
    const feeler = i > 5,
      rows = feeler ? 26 : 44;
    for (let k = 0; k < rows; k++) {
      const s = (k + 0.5) / rows,
        many = feeler ? (s > 0.86 ? 9 : 5) : s > 0.94 ? 6 : 9;
      const tone = feeler
        ? s > 0.86
          ? gold
          : k % 4
            ? amber
            : cream
        : [0.36, 0.64, 0.93].some((x) => abs(s - x) < 0.024)
          ? gold
          : s > 0.93
            ? amber
            : k % 2
              ? ink
              : plum;
      for (let j = 0; j < many; j++)
        out.push(i, s, ((j + 0.5 * (k % 2)) / many) * 2 * PI, tone, 1 / rows, 1 / many);
    }
  }
  return Float32Array.from(out);
}

// One hind wing of colored glass, drawn flat: root at 0, tip at x = 6.
export function* pane(rng) {
  const vein = (points) => ({ line: curve(points, false, 0.05), tone: gold, width: 0.07 });
  const shapes = [
    vein([
      [0.1, 0.05],
      [1.8, 0.75],
      [3.6, 0.85],
      [5.7, 0.25],
    ]),
    vein([
      [0.1, 0],
      [2, 0.1],
      [4, -0.1],
      [5.7, -0.35],
    ]),
    vein([
      [0.1, -0.05],
      [1.6, -0.6],
      [3.2, -1.1],
      [4.7, -1.35],
    ]),
    vein([
      [0.1, -0.1],
      [0.9, -0.95],
      [1.9, -1.6],
      [2.9, -1.85],
    ]),
    {
      edge: limb(
        [
          [0, 0],
          [0.8, -0.05],
          [2.4, -0.35],
          [4.2, -0.45],
          [6, -0.3],
        ],
        [0.1, 0.6, 1.4, 1.25, 0.1],
        0.1,
      ),
      tones: [gold, sky, sky, teal, sky, rose, sky],
    },
  ];
  const s = yield* lay(shapes, 0.15, rng),
    out = [];
  for (let i = 0; i < s.length; i += stride) out.push(s[i], s[i + 1], s[i + 2], s[i + 3], s[i + 4], s[i + 5]);
  return Float32Array.from(out);
}
