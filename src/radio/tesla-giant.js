import { curve, even } from './curve.js';
import { clamp, mix, smooth } from '../random.js';

export const M = 72;
const high = 0.2;
// From the forehead down to the chin.
const right = [
  0, 0.5, 0.2, 0.47, 0.34, 0.5, 0.44, 0.66, 0.62, 0.88, 0.78, 0.98, 0.78, 0.98, 0.82, 0.74, 0.86, 0.46, 0.84,
  0.26, 0.88, 0.12, 0.88, 0.12, 0.83, 0.08, 0.98, -0.06, 0.98, -0.06, 0.84, -0.06, 0.93, -0.22, 0.93, -0.22,
  0.76, -0.2, 0.8, -0.36, 0.8, -0.36, 0.62, -0.31, 0.6, -0.46, 0.6, -0.46, 0.42, -0.44, 0.22, -0.52, 0, -0.55,
];
const mirror = (line) => line.map((v, i) => (i % 2 ? v : -v));
// Where a point of the face is in the room.
export const place = (span, x, y) => [(span / 0.43) * x, high + ((0.92 * span) / 0.43) * y];

// Half of the outline, for the dark fur under the lines.
export const contour = () => curve(right);

const inside = (line, x, y) => {
  let odd = false;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [ax, ay] = line[i],
      [bx, by] = line[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};
const bump = (x) => Math.exp(-x * x);

// The coat of the great cat, hair by hair. Eight numbers each: x, y, way, length,
// how light, how warm, chance, and how far from the mouth.
export const HAIRS = 5600,
  PAW = 1900;
export function* coat(rng, data) {
  const line = contour();
  let n = 0;
  while (n < HAIRS) {
    const x = rng(),
      y = -0.55 + 1.53 * rng();
    if (!inside(line, x, y)) continue;
    // No fur on the eyes and the nose.
    const eye = Math.hypot((x - 0.44) / 0.27, (y - 0.01) / 0.165);
    if (eye < 1 || Math.hypot(x / 0.1, (y + 0.2) / 0.06) < 1) continue;
    const cheek = smooth(0.2, 0.75, x) * smooth(0.35, -0.1, y),
      ear = smooth(0.5, 0.62, y);
    let dx = x + 0.02,
      dy = y + 0.2 - 0.5 * cheek;
    if (ear) {
      dx = mix(dx, 0.3 + 0.4 * (x - 0.55), ear);
      dy = mix(dy, 1, ear);
    }
    const muzzle = bump(Math.hypot(x / 0.27, (y + 0.33) / 0.17));
    if (y < -0.24 && x < 0.3) dy -= 0.15;
    // Round the eye the hair follows the lids.
    const near = bump((eye - 1) / 0.35);
    dx = mix(dx, 0.4 * Math.sign(x - 0.4), 0.5 * near);
    const way = Math.atan2(dy, dx) + 0.4 * (rng() - 0.5);
    const far = Math.hypot(x, y + 0.2);
    // A tabby: an M on the forehead and three stripes on each cheek.
    const brow = smooth(0.12, 0.3, y) * (1 - ear) * (0.5 + 0.5 * Math.cos(32 * x + 5 * (y - 0.3)));
    const stripe = smooth(0.6, 0.75, x) * (1 - ear) * (0.5 + 0.5 * Math.cos(38 * (y + 0.32 * x)));
    const cup = ear * bump((x - 0.62 - 0.35 * (y - 0.7)) / 0.12) * smooth(0.98, 0.8, y);
    const light = (0.3 + 0.7 * rng()) * (1 - 0.85 * Math.max(brow, stripe)) * (1 - 0.7 * cup) + 0.5 * muzzle;
    const warm = clamp(0.95 * muzzle + 0.55 * near * smooth(0.2, 0.05, y) + 0.8 * cup);
    const long =
      (0.05 + 0.07 * smooth(0.25, 0.9, far) + 0.05 * cup) * (0.7 + 0.7 * rng()) * (1 - 0.45 * muzzle);
    const s = n % 2 ? 1 : -1;
    data.set([s * x, y, s > 0 ? way : Math.PI - way, long, light, warm, rng(), far], 8 * n);
    n++;
    if (n % 700 === 0) yield;
  }
  // A paw, seen from behind: an arm, a broad hand and four toes.
  n = 0;
  while (n < PAW) {
    const x = 2.4 * (rng() - 0.5),
      y = -6 + 8 * rng();
    const d = pawAt(x, y);
    if (d > -0.03) continue;
    const toe = smooth(0.9, 1.3, y);
    const way = Math.PI / 2 - x * (0.35 + 0.5 * toe) + 0.35 * (rng() - 0.5);
    const band = smooth(0.2, -0.4, y) * (0.5 + 0.5 * Math.cos(5.5 * y + 1.6 * x * x));
    data.set(
      [
        x,
        y,
        way,
        0.26 * (0.7 + 0.7 * rng()),
        (0.3 + 0.7 * rng()) * (1 - 0.85 * band),
        0.75 * smooth(0.1, 1.2, y),
        rng(),
        0,
      ],
      8 * (HAIRS + n),
    );
    n++;
  }
}
export const toes = [
  [-0.66, 1.02, 0.31],
  [-0.24, 1.34, 0.34],
  [0.24, 1.34, 0.34],
  [0.66, 1.02, 0.31],
];
export function pawAt(x, y) {
  const arm = Math.abs(x) - (0.56 + 0.05 * Math.max(0, -y)),
    hand = Math.hypot(x / 0.95, (y - 0.62) / 0.82) - 1;
  let d = Math.max(arm, y - 0.5);
  d = Math.min(d, 0.85 * hand);
  for (const [u, v, r] of toes) d = Math.min(d, Math.hypot(x - u, y - v) - r);
  return d;
}

// The face that fills the whole room, in units of the distance between the coils.
export function giantLines(span) {
  const k = span / 0.43;
  const lids = [
    0.2, -0.075, 0.2, -0.075, 0.27, 0.07, 0.4, 0.145, 0.54, 0.13, 0.68, 0.02, 0.68, 0.02, 0.6, -0.08, 0.46,
    -0.135, 0.32, -0.12, 0.2, -0.075,
  ];
  const both = [
    right,
    lids,
    [0.5, 0.6, 0.62, 0.77, 0.73, 0.86, 0.73, 0.86, 0.755, 0.68, 0.76, 0.5],
    [0.56, 0.54, 0.66, 0.66],
    [0, -0.24, 0.06, -0.245, 0.085, -0.2, 0.05, -0.17, 0, -0.17],
    [0, -0.24, 0.01, -0.32, 0.08, -0.38, 0.18, -0.36, 0.24, -0.29],
    [0.2, -0.24, 0.5, -0.2, 0.86, -0.13, 1.25, -0.02],
    [0.2, -0.27, 0.52, -0.27, 0.88, -0.26, 1.28, -0.2],
    [0.2, -0.3, 0.5, -0.345, 0.84, -0.4, 1.2, -0.42],
  ];
  const strokes = both.flatMap((line) => [line, mirror(line)]);
  return strokes.map((line) => {
    const p = even(curve(line), M);
    return Array.from({ length: M }, (_, i) => [k * p[2 * i], high + 0.92 * k * p[2 * i + 1]]);
  });
}
