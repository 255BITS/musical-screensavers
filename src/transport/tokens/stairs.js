import { dot, glint } from '../seals.js';
import { fill, line } from '../vessels.js';

const third = (2 * Math.PI) / 3;

// The point at distance p from side i of the triangle and q from side j.
function meet(i, p, j, q) {
  const [a, b] = [i * third, j * third];
  const f = Math.sin(b - a);
  return [(p * Math.sin(b) - q * Math.sin(a)) / f, (q * Math.cos(a) - p * Math.cos(b)) / f];
}

// The impossible triangle: three bars, each in front of the next one. A lamp
// rolls round it and always goes uphill.
export function stairs(c, s, t, a, b, v, f) {
  c.save();
  c.rotate(Math.PI / 6 + 0.07 * Math.sin(0.5 * t));
  dot(c, 0, 0, 24, '#0b1030', 0.72);
  const [low, mid, top] = [9.5, 18, 26.5 + v];
  const faces = ['#fff0d2', a, b];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3,
      k = (i + 2) % 3;
    const bar = [
      meet(i, top, j, mid),
      meet(i, top, k, mid),
      meet(i, mid, k, top),
      meet(i, mid, j, low),
      meet(j, low, k, low),
      meet(j, mid, k, low),
    ].flat();
    const edge = [...bar, bar[0], bar[1]];
    line(c, edge, '#0b1030', 5, 0.8);
    fill(c, '#0b1030', 1);
    fill(c, faces[i], 0.62 + 0.2 * f);
    line(c, edge, '#fff4dc', 1.3, 0.85);
    // The joints between the blocks.
    for (let n = 1; n < 5; n++) {
      const [x, y] = meet(i, top, k, mid - n * 9);
      const [p, q] = meet(i, mid, k, mid - n * 9 + 4);
      line(c, [x, y, p, q], '#0b1030', 1, 0.45);
    }
  }
  const corner = [0, 1, 2].map((i) => meet(i, mid, (i + 1) % 3, mid));
  for (let n = 5; n >= 0; n--) {
    const u = (((0.42 * t - 0.035 * n) % 3) + 3) % 3;
    const i = Math.floor(u);
    const [x, y] = corner[i],
      [p, q] = corner[(i + 1) % 3];
    const at = [x + (p - x) * (u - i), y + (q - y) * (u - i)];
    if (n) dot(c, ...at, 4.6 - 0.6 * n, '#ffd27a', 0.5 - 0.07 * n);
    else {
      dot(c, ...at, 9 + 2 * v, '#ffb84d', 0.3);
      dot(c, ...at, 5.4 + v, '#fff3cf', 1);
      glint(c, ...at, 11 + 4 * v, '#ffffff', 0.5 + 0.4 * f);
    }
  }
  c.restore();
}
