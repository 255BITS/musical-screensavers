import { dot } from '../seals.js';
import { line } from '../vessels.js';

const { PI, sin, cos, max } = Math;

// Twelve balls [x, y, r] each: a cloud, a rabbit, a whale, a cat.
const shapes = [
  [
    [-32, 11, 10],
    [-20, 4, 14],
    [-7, -7, 17],
    [10, -12, 19],
    [24, -1, 14],
    [34, 10, 9],
    [-22, 14, 9],
    [-8, 14, 10],
    [8, 14, 10],
    [22, 14, 9],
    [0, 4, 18],
    [14, 4, 16],
  ],
  [
    [-30, 14, 9],
    [-14, 10, 21],
    [0, 8, 19],
    [12, -2, 14],
    [20, -10, 14],
    [28, -7, 9],
    [12, -24, 8],
    [7, -33, 8],
    [24, -25, 8],
    [26, -36, 8],
    [4, 22, 10],
    [19, 20, 9],
  ],
  [
    [22, 5, 17],
    [14, 3, 20],
    [2, 4, 19],
    [-10, 6, 16],
    [-21, 3, 12],
    [-30, -5, 9],
    [-36, -14, 8],
    [-43, -20, 7],
    [-28, -21, 7],
    [30, 8, 11],
    [2, 22, 9],
    [-6, 27, 7],
  ],
  [
    [-28, 9, 14],
    [-16, 1, 19],
    [0, 2, 19],
    [14, 8, 14],
    [25, 7, 14],
    [33, 9, 10],
    [15, -6, 8],
    [13, -13, 6],
    [32, -6, 8],
    [35, -13, 6],
    [-20, 20, 8],
    [2, 21, 8],
  ],
];

// A cloud that cannot decide what it is, in front of the sun.
export function cumulus(c, s, t, a, b, v, f) {
  const u = (((0.17 * t + 0.23 * s.n) % 4) + 4) % 4,
    k = Math.floor(u),
    q = max(0, (u - k - 0.55) / 0.45),
    e = q * q * (3 - 2 * q);
  const from = shapes[k],
    to = shapes[(k + 1) % 4];
  dot(c, 19, -21, 21 + 2 * v, b, 0.35 + 0.2 * f);
  dot(c, 19, -21, 14 + v, '#ffe9a8', 0.95);
  for (let i = 0; i < 10; i++) {
    const w = 0.63 * i + 0.12 * t,
      r = 25 + 2 * v + 2 * (i % 2);
    line(
      c,
      [19 + r * cos(w), -21 + r * sin(w), 19 + (r + 5) * cos(w), -21 + (r + 5) * sin(w)],
      '#ffe9a8',
      1.6,
      0.75,
    );
  }
  const ball = from.map(([x, y, r], i) => {
    const swell = 1 + 0.05 * v * sin(5 * t + i) + 0.25 * e * (1 - e);
    return [x + (to[i][0] - x) * e, y + (to[i][1] - y) * e, (r + (to[i][2] - r) * e) * swell];
  });
  const pass = (dx, dy, grow, ink, alpha) => {
    c.beginPath();
    for (const [x, y, r] of ball) {
      const g = max(0.5, r * grow);
      c.moveTo(x + dx * r + g, y + dy * r);
      c.arc(x + dx * r, y + dy * r, g, 0, 2 * PI);
    }
    c.fillStyle = ink;
    c.globalAlpha = alpha;
    c.fill();
  };
  pass(0, 0, 1.12, a, 0.5);
  pass(0, 0, 1, '#8fa9d6', 1);
  pass(0.07, -0.09, 0.88, '#dbe7fa', 1);
  pass(0.17, -0.21, 0.66, '#ffffff', 1);
}
