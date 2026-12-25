import { curve, even } from './curve.js';
import { clamp, mix, smooth } from '../random.js';

export const M = 72;
// How high the top of its skull is, between the ears.
export const CROWN = 0.7;
const high = 0.2;
// From the forehead down to the chin.
const right = [
  0, 0.7, 0.14, 0.69, 0.27, 0.645, 0.38, 0.65, 0.6, 0.86, 0.95, 1.04, 0.95, 1.04, 0.91, 0.82, 0.83, 0.7, 0.83, 0.7,
  0.87, 0.62, 0.8, 0.42, 0.78, 0.26, 0.92, 0.12, 0.92, 0.12, 0.79, 0.06, 0.76, -0.04, 0.88, -0.2, 0.88, -0.2, 0.7,
  -0.2, 0.62, -0.3, 0.68, -0.48, 0.68, -0.48, 0.5, -0.42, 0.4, -0.52, 0.38, -0.7, 0.38, -0.7, 0.28, -0.7, 0.2,
  -0.86, 0.2, -0.86, 0.1, -0.83, 0, -0.9,
];
// How the slits of its eyes lean, and the middle of the right one.
export const LEAN = 0.36,
  EYE = 0.452;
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
export const HAIRS = 6000,
  PAW = 1800;
export function* coat(rng, data) {
  const line = contour();
  let n = 0;
  while (n < HAIRS) {
    const x = rng(),
      y = -0.86 + 1.9 * rng();
    if (!inside(line, x, y)) continue;
    // No fur on the eyes and the nose.
    const eye = Math.hypot((x - EYE) / 0.27, (y - LEAN * (x - EYE)) / 0.1),
      lips = Math.hypot(x / 0.42, (y + 0.52) / 0.1);
    if (eye < 1 || lips < 1 || Math.hypot(x / 0.1, (y + 0.33) / 0.06) < 1) continue;
    const cheek = smooth(0.2, 0.75, x) * smooth(0.35, -0.1, y),
      ear = smooth(0.5, 0.62, y) * smooth(0.34, 0.5, x);
    let dx = x + 0.02,
      dy = y + 0.2 - 0.5 * cheek;
    if (ear) {
      dx = mix(dx, 0.3 + 0.4 * (x - 0.55), ear);
      dy = mix(dy, 1, ear);
    }
    const muzzle = bump(Math.hypot(x / 0.27, (y + 0.42) / 0.17));
    if (y < -0.4) dy -= 0.3;
    // Round the eye the hair follows the lids.
    const near = bump((eye - 1) / 0.35);
    dx = mix(dx, 0.4 * Math.sign(x - 0.4), 0.5 * near);
    const way = Math.atan2(dy, dx) + 0.4 * (rng() - 0.5);
    const far = Math.hypot(x, y + 0.2);
    // A tabby: an M on the forehead and three stripes on each cheek.
    const brow = smooth(0.12, 0.3, y) * (1 - ear) * (0.5 + 0.5 * Math.cos(32 * x + 5 * (y - 0.3)));
    const stripe = smooth(0.6, 0.75, x) * (1 - ear) * (0.5 + 0.5 * Math.cos(38 * (y + 0.32 * x)));
    const cup = ear * bump((x - 0.62 - 0.35 * (y - 0.7)) / 0.12) * smooth(0.98, 0.8, y);
    // Lit from its own bones: brow, cheekbone, snout. Black sockets and cheeks.
    const over = y - LEAN * (x - EYE),
      ridge = bump((over - 0.2 - 0.1 * x) / 0.07) * smooth(0.9, 0.6, x) + bump((over + 0.2) / 0.06) * smooth(0.15, 0.3, x),
      snout = bump((x - 0.13 - 0.1 * smooth(-0.1, -0.45, y)) / 0.07) * smooth(0.1, -0.05, y),
      socket = bump(Math.max(0, eye - 0.9) / 0.5),
      hollow = bump(Math.hypot((x - 0.5) / 0.18, (y + 0.36) / 0.1));
    const light =
      (0.25 + 0.6 * rng()) *
      (1 - 0.85 * Math.max(brow, stripe)) *
      (1 - 0.8 * cup) *
      (1 - 0.92 * socket) *
      (1 - 0.8 * hollow) *
      (0.5 + 0.9 * Math.min(1.2, ridge + snout));
    const warm = clamp(0.3 * muzzle + 0.8 * near * smooth(0.25, 0.0, y));
    const long =
      (0.05 + 0.1 * smooth(0.25, 0.9, far) + 0.05 * cup) * (0.7 + 0.7 * rng()) * (1 - 0.45 * muzzle);
    const s = n % 2 ? 1 : -1;
    data.set([s * x, y, s > 0 ? way : Math.PI - way, long, light, warm, rng(), far], 8 * n);
    n++;
    if (n % 700 === 0) yield;
  }
  // The paw. Its hair runs down every bone toward the claws, thick at the edges.
  n = 0;
  while (n < PAW) {
    const x = 3.4 * (rng() - 0.5),
      y = -6 + 8 * rng(),
      chance = rng();
    const [d, tx, ty] = pawAt(x, y);
    if (d > -0.02 || chance > 0.35 + 0.65 * Math.exp(6 * d)) continue;
    const out = smooth(-0.3, 0, d) * (rng() - 0.5);
    data.set(
      [
        x,
        y,
        Math.atan2(ty, tx) + 1.3 * out + 0.3 * (rng() - 0.5),
        (0.14 + 0.16 * smooth(0.4, -1.5, y)) * (0.7 + 0.8 * rng()),
        (0.2 + 0.6 * rng()) * (0.3 + 0.9 * Math.exp(7 * d)),
        0.6 * smooth(0.5, 1.7, y),
        rng(),
        0,
      ],
      8 * (HAIRS + n),
    );
    n++;
  }
}
// The bones of the paw: from, to, and how thick at both ends. A bent forearm, a
// narrow wrist, a palm, four long fingers of two bones each, and a spur.
export const fingers = [
  [-0.36, 0.4, -0.84, 0.96, 0.2, 0.165],
  [-0.84, 0.96, -1.0, 1.34, 0.165, 0.1],
  [-0.16, 0.55, -0.34, 1.32, 0.2, 0.17],
  [-0.34, 1.32, -0.38, 1.74, 0.17, 0.1],
  [0.16, 0.55, 0.28, 1.38, 0.2, 0.17],
  [0.28, 1.38, 0.33, 1.8, 0.17, 0.1],
  [0.36, 0.4, 0.8, 1.06, 0.2, 0.165],
  [0.8, 1.06, 0.97, 1.44, 0.165, 0.1],
  [-0.3, 0.05, -0.68, 0.2, 0.16, 0.08],
];
export const arm = [
  [0.7, -6.2, 0.16, -2.5, 0.86, 0.62],
  [0.16, -2.5, 0, -0.35, 0.62, 0.36],
  [-0.05, 0.12, 0.06, 0.34, 0.45, 0.48],
];
// How far a place is from the hide, and which way the bone under it runs.
function pawAt(x, y) {
  let best = 9,
    tx = 0,
    ty = 1;
  for (const [ax, ay, bx, by, r0, r1] of [...arm, ...fingers]) {
    const dx = bx - ax,
      dy = by - ay,
      h = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)),
      d = Math.hypot(x - ax - h * dx, y - ay - h * dy) - mix(r0, r1, h);
    if (d < best) [best, tx, ty] = [d, dx, dy];
  }
  return [best, tx, ty];
}

// The face that fills the whole room, in units of the distance between the coils.
export function giantLines(span) {
  const k = span / 0.43;
  // Two slits that lean in toward the nose, under a heavy brow.
  const lid = (s, high) => [EYE + 0.25 * s, 0.004 + LEAN * 0.25 * s + high * (1 - s * s)];
  const slit = [-1, -1, -0.6, -0.2, 0.2, 0.6, 1, 1].flatMap((s) => lid(s, 0.075));
  const lids = [...slit, ...[0.6, 0.2, -0.2, -0.6, -1].flatMap((s) => lid(s, -0.07))];
  const both = [
    right,
    lids,
    [0.5, 0.64, 0.68, 0.8, 0.88, 0.95, 0.88, 0.95, 0.81, 0.7, 0.74, 0.44],
    [0.58, 0.5, 0.68, 0.6, 0.76, 0.7],
    // The nose is a hole.
    [0.015, -0.37, 0.05, -0.345, 0.1, -0.35, 0.1, -0.35, 0.11, -0.3, 0.07, -0.26],
    // The lip is drawn back and down.
    [0, -0.42, 0.04, -0.47, 0.14, -0.455, 0.24, -0.49, 0.3, -0.53, 0.36, -0.6],
    // Brow, cheekbone, and the wrinkles of a snarl.
    [0.06, -0.24, 0.1, -0.1, 0.17, 0.0, 0.32, 0.15, 0.52, 0.24, 0.76, 0.27],
    [0.14, -0.33, 0.28, -0.24, 0.46, -0.2, 0.64, -0.1, 0.75, 0.02],
    [0.03, -0.14, 0.09, -0.2, 0.2, -0.22, 0.3, -0.19],
  ];
  const strokes = both.flatMap((line) => [line, mirror(line)]);
  return strokes.map((line) => {
    const p = even(curve(line), M);
    return Array.from({ length: M }, (_, i) => [k * p[2 * i], high + 0.92 * k * p[2 * i + 1]]);
  });
}
