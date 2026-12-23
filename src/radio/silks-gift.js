// A present, all of the ribbon that ties it: four walls, a lid, and a bow with six loops.
import { TAU, mix, smooth } from '../random.js';
import { figureOf } from './silks-dancer.js';
import { Path, add } from './silks-path.js';

const { sin, cos, abs, min, hypot } = Math;
const yaw = 0.62;
const turned = ([x, y, z]) => [x * cos(yaw) + z * sin(yaw), y, z * cos(yaw) - x * sin(yaw)];
// Round a square with soft corners.
const square = (a, r) => {
  const x = cos(a),
    y = sin(a),
    k = r / hypot(x ** 7, y ** 7) ** (1 / 7);
  return [x * k, y * k];
};
export function* gift() {
  const to = new Path(),
    half = 1.12,
    tall = 1.62,
    box = (r, low, high) => (v, a) => {
      const [x, z] = square(a, r),
        y = mix(low, high, v);
      return { p: turned([x, y, z]), c: turned([0, y, 0]) };
    };
  to.dyed(0.06, 0);
  to.coil(box(half, 0.04, tall), 6, 88, {
    cover: 0.68,
    phase: 0.8,
    dye: (v) => [0.02 + 0.16 * v, 0],
  });
  yield;
  // The lid stands over them.
  to.dyed(0.55, 0);
  to.coil(box(half + 0.09, tall - 0.14, tall + 0.34), 2, 88, { cover: 0.74, phase: 0.8 });
  const top = tall + 0.33;
  to.coil(
    (v, a) => {
      const [x, z] = square(a, (half + 0.09) * (1 - v));
      return { p: turned([x, top, z]), c: turned([x, top - 1, z]) };
    },
    6,
    72,
    { from: 0.05, till: 0.97, cover: 0.7, phase: 0.8 },
  );
  yield;
  // Twice round the box, crossed.
  to.dyed(0.98, 0);
  const r = half + 0.14,
    heart = [0, top + 0.03, 0];
  for (const side of [0, 1]) {
    const at = (x, y) => turned(side ? [0, y, x] : [x, y, 0]);
    to.hop(at(0, top + 0.03), []);
    const round = (s) => {
      // Over the top, down one wall, under and up the other.
      const line = [
        [0, top + 0.03],
        [r, top + 0.03],
        [r, 0.03],
        [-r, 0.03],
        [-r, top + 0.03],
        [0, top + 0.03],
      ];
      const long = line.map((p, i) => (i ? hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0));
      let k = s * long.reduce((a, b) => a + b);
      let i = 1;
      while (i < 5 && k > long[i]) k -= long[i++];
      const f = min(1, k / long[i]);
      return at(mix(line[i - 1][0], line[i][0], f), mix(line[i - 1][1], line[i][1], f));
    };
    const hem = turned(side ? [1, 0, 0] : [0, 0, 1]).map((x) => x * 0.17);
    const n = 120;
    for (let i = 0; i <= n; i++)
      to.push(
        round(i / n),
        hem.map((x) => -x),
        0,
      );
  }
  yield;
  // Loops like wings, wide at the mouth.
  const bow = add(heart, [0, 0.12, 0]);
  const loop = (way, long, broad, deep, tone, joint) => {
    const start = to.size,
      c = cos(way),
      d = sin(way),
      seat = (u, size, z) => {
        const q = 0.5 - 0.5 * cos(u),
          along = long * size * q,
          over = broad * size * sin(u) * (0.3 + 0.7 * q);
        return add(bow, [along * c - over * d, along * d + over * c, z * (0.15 + 0.85 * q)]);
      };
    to.dyed(tone, 0);
    to.band((s) => [seat(TAU * s, 0.68, -0.3 + deep), seat(TAU * s, 1, 0.22 + deep)], 64);
    to.tie(start, joint, bow, 0, 0.01);
  };
  loop(2.72, 1.35, 0.42, -0.25, 0.55, 2);
  loop(0.42, 1.35, 0.42, -0.25, 0.55, 1);
  loop(2.2, 1.75, 0.5, 0.0, 0.8, 2);
  loop(0.94, 1.75, 0.5, 0.0, 0.8, 1);
  loop(2.86, 1.62, 0.46, 0.3, 0.98, 2);
  loop(0.28, 1.62, 0.46, 0.3, 0.98, 1);
  yield;
  // The knot, one end over the edge, and the end that somebody pulls.
  to.coil(
    (v, a) => {
      const t = Math.PI * v;
      return {
        p: add(bow, [0.17 * cos(t), 0.2 * sin(t) * cos(a), 0.12 + 0.24 * sin(t) * sin(a)]),
        c: add(bow, [0.17 * cos(t), 0, 0.12]),
      };
    },
    3,
    36,
    { from: 0.1, till: 0.9, cover: 1 },
  );
  to.lay(
    (s) => {
      const q = 1 - abs(2 * s - 1);
      return add(bow, [-0.75 * q, 0.1 * sin(3 * q) - 0.9 * q * q * q, 0.45 + 0.95 * smooth(0, 0.7, q)]);
    },
    50,
    () => [0, 0.3, 1],
    (s) => 0.13 * smooth(0.02, 0.13, abs(s - 0.5)),
    (s) => 0.2 * (1 - abs(2 * s - 1)),
  );
  to.fly(
    [
      add(bow, [0.3, 0.12, 0.6]),
      add(bow, [0.75, 0.1, 1.15]),
      add(bow, [1.3, -0.35, 1.25]),
      add(bow, [2.0, -0.7, 0.9]),
      add(bow, [2.9, -0.2, 0.5]),
    ],
    90,
    { wide: 0.17, twists: 1, loose: (s) => 0.5 * s },
  );
  return { ...figureOf(to), radius: 2.05, high: 1.85, joints: [bow, bow] };
}
