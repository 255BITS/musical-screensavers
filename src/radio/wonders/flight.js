import { smooth } from '../../random.js';
import { horses } from './carving.js';

// The way of the winged horse, in seconds, as seen from the camera: to the side
// it starts from, towards us, and height. Once round behind the lamp, then
// straight at us and close over our shoulder, and home the other way round.
const way = [
  [0, 0, horses.radius, horses.floor],
  [1, 0.95, 2.7, 1.45],
  [2.2, 3.2, 1.1, 2.5],
  [3.5, 3.3, -2.5, 3.5],
  [4.8, 0.1, -4.4, 3.8],
  [6, -3.2, -2.9, 3.3],
  [7.1, -4, 0.6, 2.5],
  [8.1, -2.4, 4.2, 2.1],
  [9.1, -0.7, 6.3, 1.7],
  [10, 0.35, 7.9, 1.8],
  [10.7, 1.7, 9.9, 3],
  [11.4, 4.9, 10.6, 3.9],
  [12.4, 5.6, 6, 3.6],
  [13.5, 3.6, 0.6, 3.3],
  [14.7, 0.3, -3.4, 3],
  [15.8, -2.7, -1.3, 2.3],
  [16.7, -2, 1.9, 1.2],
  [17.4, 0, horses.radius, horses.floor],
];
export const flight = way.at(-1)[0];

// How much the camera looks at it. When it has passed we look back at the drum.
export function looked(t) {
  return (
    0.34 * smooth(0.6, 3, t) * (1 - smooth(9.6, 10.9, t)) +
    0.42 * smooth(6.4, 8.2, t) * (1 - smooth(9.4, 10.7, t))
  );
}

const spot = [0, 0, 0];
function along(t) {
  let i = 1;
  while (i < way.length - 1 && way[i][0] < t) i++;
  const a = way[i - 1],
    b = way[i],
    z = way[i - 2],
    c = way[i + 1];
  const h = b[0] - a[0],
    q = (t - a[0]) / h;
  for (let k = 0; k < 3; k++) {
    // It leaves its place, and comes back to it, along the ring.
    const rest = k === 0 ? 0.5 : 0;
    const from = z ? (b[k + 1] - z[k + 1]) / (b[0] - z[0]) : rest;
    const to = c ? (c[k + 1] - a[k + 1]) / (c[0] - a[0]) : rest;
    const q2 = q * q,
      q3 = q2 * q;
    spot[k] =
      (2 * q3 - 3 * q2 + 1) * a[k + 1] +
      (q3 - 2 * q2 + q) * h * from +
      (3 * q2 - 2 * q3) * b[k + 1] +
      (q3 - q2) * h * to;
  }
  return spot;
}

// Where it is, seconds after the leap, if its place in the ring is at the angle
// `seat`. Returns 0 on the ground and 1 in full flight.
export function course(t, seat, hand, at) {
  const x = Math.min(flight, Math.max(0, t));
  const [side, near, high] = along(x);
  const free = smooth(0.2, 2.6, x) * (1 - smooth(flight - 2.8, flight - 0.2, x));
  const a = (seat - Math.PI / 2) * (1 - free),
    c = Math.cos(a),
    s = Math.sin(a);
  at.set(-hand * side * c - near * s, high + 0.07 * free * Math.sin(1.7 * x), near * c - hand * side * s);
  return smooth(0.1, 3, x) * (1 - smooth(flight - 2.6, flight - 0.3, x));
}
