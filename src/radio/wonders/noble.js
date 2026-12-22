import { horse } from './carving.js';
import { rest } from '../steed.js';

// The horse of the carving seen from nearby: cheeks, nostrils and lips, ears
// like leaves, a forelock, and a mane in heavy locks, as on a painted horse of
// a carousel.
const mix = (a, b, q) => a.map((x, i) => x + (b[i] - x) * q);

// Points of the head: along the face from the brow, and up from the line of it.
function profile(rods) {
  const [, brow] = rods[6],
    nose = rods[7][1];
  const l = Math.hypot(nose[0] - brow[0], nose[1] - brow[1]);
  const x = (nose[0] - brow[0]) / l,
    y = (nose[1] - brow[1]) / l;
  return { l, face: (u, v, z = 0) => [brow[0] + x * u - y * v, brow[1] + y * u + x * v, z] };
}

export function noble(t) {
  const rods = horse(t);
  const { l, face } = profile(rods);
  const poll = rods[6][0];
  // A leaner head than the small ones need.
  rods[6][2] = rods[6][3] = 0.045;
  rods[7][2] = 0.04;
  rods[7][3] = 0.024;
  const add = (a, b, r, s, tint) => rods.push([a, b, r, s, tint]);
  for (const side of [-1, 1]) {
    add(face(-0.025, -0.035, 0.016 * side), face(0.03, -0.034, 0.016 * side), 0.03, 0.014);
    add(face(l - 0.006, 0.004, 0.013 * side), face(l + 0.008, 0, 0.014 * side), 0.009, 0.008);
    const ear = [poll[0] - 0.008, poll[1] + 0.03, 0.03 * side],
      mid = [ear[0] - 0.012, ear[1] + 0.09, 0.046 * side];
    add(ear, mid, 0.008, 0.014);
    add(mid, [ear[0] + 0.012, ear[1] + 0.185, 0.05 * side], 0.014, 0.001);
  }
  add(face(l * 0.6, -0.024), face(l - 0.002, -0.026), 0.01, 0.008);
  add([poll[0] + 0.02, poll[1] + 0.03, 0], face(0.035, 0.046), 0.012, 0.004, 1);
  // The mane falls to both sides, the longest locks at the withers.
  const crest = rods[4][0],
    top = [poll[0] - 0.025, poll[1] + 0.02, 0];
  for (let i = 0; i < 9; i++) {
    const q = i / 8,
      side = i % 2 ? 1 : -1;
    const root = mix(top, [crest[0] - 0.02, crest[1] + 0.1, 0], q);
    const sweep = 0.004 * Math.sin(2 * Math.PI * (t - 0.12 * i));
    const bend = [root[0] - 0.055, root[1] - 0.01 + sweep, side * (0.05 + 0.03 * q)];
    add([root[0], root[1], side * 0.018], bend, 0.026, 0.022, 1);
    add(
      bend,
      [bend[0] - 0.05, bend[1] - 0.06 - 0.03 * q + sweep, side * (0.068 + 0.045 * q)],
      0.022,
      0.005,
      1,
    );
  }
  return rods;
}

// Where the face is painted, on the horse at rest, for a shader.
const { l, face } = profile(horse(rest));
const spot = (u, v) =>
  face(u, v)
    .slice(0, 2)
    .map((x) => x.toFixed(4))
    .join();
export const eye = spot(0.012, 0.012);
export const nostril = spot(l + 0.006, 0.006);
export const lips = [spot(l + 0.03, -0.022), spot(l - 0.035, -0.022)];
