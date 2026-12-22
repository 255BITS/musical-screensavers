import { clamp, mix, smooth } from '../random.js';
import { cut, egg, join, rod } from './sculpt.js';

// A woman's head, modeled as a solid for the ribbon to lie on: x to her left, y up, z ahead.
const { sin, cos, max, min, hypot, acos, abs, sign, PI } = Math;

function bust(x, y, z) {
  x = abs(x);
  let d = egg(x, y, z, 0, 0.4, -0.12, 0.68, 0.76, 0.84);
  // The oval of the face, narrow at the chin.
  d = join(d, egg(x, y, z, 0, 0.12, 0.14, 0.53, 0.8, 0.56), 0.16);
  d = join(d, rod(x, y, z, [0.41, -0.2, 0.0], [0.13, -0.58, 0.5], 0.15, 0.1), 0.2);
  d = join(d, egg(x, y, z, 0, -0.6, 0.56, 0.13, 0.12, 0.13), 0.14);
  d = join(d, egg(x, y, z, 0.35, -0.02, 0.44, 0.17, 0.14, 0.16), 0.16);
  // A long neck, its two tendons, and the slope of the shoulders.
  if (y < 0.1) {
    d = join(d, rod(x, y, z, [0, -0.4, -0.24], [0, -1.5, -0.2], 0.27, 0.28), 0.14);
    d = join(d, rod(x, y, z, [0.36, -0.2, -0.22], [0.07, -1.5, 0.1], 0.06, 0.06), 0.14);
    d = join(d, rod(x, y, z, [0.0, -1.95, -0.2], [1.0, -2.05, -0.22], 0.4, 0.26), 0.34);
  }
  if (z > 0.2 && y > -0.75 && y < 0.65) {
    d = cut(d, egg(x, y, z, 0.255, 0.19, 0.83, 0.17, 0.095, 0.2), 0.12);
    d = join(d, rod(x, y, z, [0.13, 0.36, 0.63], [0.4, 0.35, 0.47], 0.05, 0.03), 0.1);
    // Lids that are shut, a little fuller above.
    d = join(d, egg(x, y, z, 0.262, 0.165, 0.535, 0.135, 0.09, 0.125), 0.035);
    d = cut(d, rod(x, y, z, [0.13, 0.15, 0.69], [0.26, 0.1, 0.685], 0.012), 0.02);
    d = cut(d, rod(x, y, z, [0.26, 0.1, 0.685], [0.4, 0.165, 0.6], 0.012), 0.02);
    // The nose, straight and fine.
    d = join(d, rod(x, y, z, [0, 0.33, 0.64], [0, -0.05, 0.86], 0.042, 0.048), 0.12);
    d = join(d, egg(x, y, z, 0, -0.065, 0.865, 0.062, 0.052, 0.066), 0.05);
    d = join(d, egg(x, y, z, 0.068, -0.09, 0.785, 0.042, 0.038, 0.06), 0.035);
    // The mouth.
    d = join(d, egg(x, y, z, 0, -0.34, 0.54, 0.22, 0.2, 0.18), 0.12);
    d = join(d, rod(x, y, z, [0.03, -0.305, 0.735], [0.19, -0.34, 0.62], 0.05, 0.014), 0.03);
    d = join(d, rod(x, y, z, [0, -0.385, 0.725], [0.15, -0.365, 0.64], 0.064, 0.02), 0.03);
    d = cut(d, rod(x, y, z, [0, -0.345, 0.79], [0.18, -0.345, 0.665], 0.012), 0.02);
    d = cut(d, egg(x, y, z, 0, -0.475, 0.72, 0.12, 0.035, 0.05), 0.07);
  }
  return d;
}

// How far the skin is from a point inside, in one direction.
function skin(o, dx, dy, dz) {
  let r = 1.45;
  for (let i = 0; i < 26; i++) {
    const d = bust(o[0] + r * dx, o[1] + r * dy, o[2] + r * dz);
    r -= 0.8 * d;
    if (d < 0.0015 || r < 0.05) break;
  }
  return max(0.05, r);
}
// One turn round it, a little lower at the face.
export function ring(v, angle) {
  const c = cos(angle),
    s = sin(angle),
    y = mix(-1.5, 1.2, clamp(v)) - 0.07 * s,
    o = [0, y, -0.16 * smooth(0.1, -0.7, y)];
  const r = skin(o, c, 0, s);
  return { p: [r * c, y, o[2] + r * s], c: o };
}

export const heart = [0, 0.3, -0.12],
  knot = [0, 0.02, -1.13];
// From behind one ear over the temple and the forehead to the other, h -1 to 1.
export function hairline(h) {
  const side = abs(h),
    a = side * 2.02;
  return [sign(h) * sin(a) * 0.74, mix(0.86, -0.32, side ** 1.8), 0.72 * cos(a) - 0.02];
}
// Over the skull from there to the knot: s of the way, a little to the side, so far off it.
export function lift(from, s, over, high) {
  const way = (p) => {
    const d = p.map((x, j) => x - heart[j]),
      l = hypot(...d);
    return d.map((x) => x / l);
  };
  const p = way(from),
    q = way(knot),
    arc = acos(clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1)),
    n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
    l = hypot(...n) || 1;
  const e = arc * s,
    d = way(p.map((x, j) => heart[j] + (x * sin(arc - e) + q[j] * sin(e)) / sin(arc) + (n[j] / l) * over)),
    r = skin(heart, ...d) + high + 0.05 * sin(PI * min(1, 1.6 * s));
  return d.map((x, j) => heart[j] + r * x);
}
