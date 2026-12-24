import { clamp, smooth } from '../../random.js';

// One voyage lasts a minute and a half and ends where it began. A visit is often over
// after 45 seconds, so the best comes early: the giant and its ring before the nebula, a
// slow flight along the hull, the deep of the gas with the ghost in it; then the dust moon,
// and up through the stones of the ring again.
// Every column is a value that glides through its rows:
//   camera: turn round the ship and height in degrees, distance, lens, where the ship
//   stands in the picture (share of its height), which part of the ship it looks at;
//   height above the ring, above the moon; share of gas; nose up or down and roll in
//   degrees; thrust of the engines.
export const length = 90;
const rows = [
  //  t   turn  high  far  lens  left   up  along  ring  moon  gas  nose  roll thrust
  [0, 63, -5, 66, 28, -0.5, -0.12, 0, 30, 400, 0, 0, 3, 0.3],
  [5, 78, -3, 38, 29, -0.35, -0.08, -1, 23, 400, 0, 0, 2, 0.22],
  [10, 112, 4, 9, 38, -0.05, 0, -4, 14, 400, 0, 0, 0, 0.1],
  [13, 116, 6, 5.6, 43, 0, 0, -3.2, 11, 400, 0.02, 0, -2, 0.1],
  [19, 66, 4, 5.2, 43, 0, 0, 3.4, 8, 400, 0.25, 0, -3, 0.12],
  [22.5, 34, 5, 12, 42, 0, -0.05, 2.6, 6, 400, 0.72, 0, -5, 0.15],
  [27, -8, 9, 32, 42, 0.35, -0.3, 0, 0, 400, 0.96, 2, -8, 0.14],
  [33, -52, 4, 44, 44, 0.7, -0.52, 0, -20, 400, 1, 2, -3, 0.14],
  [39, -84, 2, 33, 44, -0.45, -0.58, 0, -40, 400, 1, 0, 6, 0.16],
  [44, -126, 8, 17, 44, -0.2, -0.32, 0, -50, 300, 0.94, -2, 4, 0.3],
  [48.5, -180, 11, 15, 42, 0.08, 0, 0, -55, 120, 0.6, -4, -2, 0.9],
  [53, -224, 7, 19, 38, 0.1, 0.06, 0, -56, 18, 0.12, -1, -4, 1],
  [58, -250, 5, 28, 35, -0.4, 0.14, 0, -52, 5.5, 0, 2, 0, 0.8],
  [63, -272, 4, 74, 31, 0.55, 0.3, 0, -40, 11, 0, 5, 3, 0.4],
  [69, -304, -8, 22, 36, 0.1, 0.05, 1, -15, 90, 0, 6, 6, 0.25],
  [75, -326, -6, 11, 40, 0.3, -0.05, 2.2, -3, 400, 0, 3, -5, 0.18],
  [82, -308, 3, 30, 32, -0.1, -0.08, 0, 13, 400, 0, 0, 2, 0.25],
  [90, -297, -5, 66, 28, -0.5, -0.12, 0, 30, 400, 0, 0, 3, 0.3],
];
const columns = [
  'turn',
  'high',
  'far',
  'lens',
  'left',
  'up',
  'along',
  'ring',
  'moon',
  'gas',
  'nose',
  'roll',
  'thrust',
];
// Nearing something looks even when every second takes the same share of the way.
for (const row of rows) row[3] = Math.log(row[3]);

// Cubic through the rows. A value that rests between two equal rows stays there, and
// none runs past the higher or the lower of its neighbours.
function slope(i, k) {
  const n = rows.length - 1;
  const at = (j) =>
    j < 0 ? rows[n + j][k] + (k === 1 ? 360 : 0) : j > n ? rows[j - n][k] - (k === 1 ? 360 : 0) : rows[j][k];
  const time = (j) => (j < 0 ? rows[n + j][0] - length : j > n ? rows[j - n][0] + length : rows[j][0]);
  const a = (at(i) - at(i - 1)) / (time(i) - time(i - 1)),
    b = (at(i + 1) - at(i)) / (time(i + 1) - time(i));
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
}
const slopes = rows.map((_, i) => columns.map((_, k) => slope(i, k + 1)));

export function stage(time, out = {}) {
  const t = ((time % length) + length) % length;
  let i = 0;
  while (rows[i + 1][0] <= t) i++;
  const from = rows[i],
    to = rows[i + 1],
    d = to[0] - from[0],
    x = (t - from[0]) / d;
  columns.forEach((name, k) => {
    const a = from[k + 1],
      b = to[k + 1];
    out[name] =
      a * (1 + 2 * x) * (1 - x) ** 2 +
      b * x * x * (3 - 2 * x) +
      d * x * (1 - x) * (slopes[i][k] * (1 - x) - slopes[i + 1][k] * x);
  });
  out.t = t;
  out.far = Math.exp(out.far);
  // The gas takes the shape of the ship, some time after the ship has come. It does not
  // thin away: it comes apart from the stern, while there is still gas to stream into.
  out.ghost = t < 56 ? smooth(27, 34, t) : 0;
  out.unravel = smooth(37.5, 46, t) + smooth(44.5, 54, t);
  // Stones only where the ring is.
  out.stones = clamp(1.25 - Math.abs(out.ring) / 22) * smooth(0.5, 0.1, out.gas);
  return out;
}
