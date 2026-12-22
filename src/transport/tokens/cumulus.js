import { dot } from '../seals.js';
import { line } from '../vessels.js';

const { PI, sin, cos, max } = Math;

// Twelve balls [x, y, r] each: a cloud and a sheep.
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
    [-24, 4, 11],
    [-16, -7, 12],
    [-3, -11, 13],
    [10, -8, 12],
    [18, 2, 11],
    [23, -8, 7],
    [-17, 11, 10],
    [-5, 14, 10],
    [6, 14, 10],
    [14, 10, 9],
    [-7, 2, 14],
    [6, 2, 14],
  ],
];

// A cloud that is a sheep half of the time, in front of the sun.
export function cumulus(c, s, t, a, b, v, f) {
  const u = (((0.17 * t + 0.31 * s.n) % 2) + 2) % 2,
    k = Math.floor(u),
    q = max(0, (u - k - 0.55) / 0.45),
    e = q * q * (3 - 2 * q);
  const from = shapes[k],
    to = shapes[1 - k];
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
  // Its legs and its face come and go with it.
  const tame = k ? 1 - e : e;
  for (const x of [-14, -7, 7, 14]) line(c, [x, 18, x, 20 + 13 * tame], '#2b2633', 3.4, tame);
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
  c.globalAlpha = tame;
  c.fillStyle = '#2b2633';
  c.beginPath();
  c.ellipse(34, -8, 11, 6.5, 0.45, 0, 2 * PI);
  c.ellipse(25, -9, 8, 3, 2.7, 0, 2 * PI);
  c.fill();
  dot(c, 34, -10.5, 1.5, '#ffffff', tame);
  c.globalAlpha = 1;
}
