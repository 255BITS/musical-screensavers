import { outlines, tiles } from '../../radio/wonders/tessera-tiles.js';
import { fill, line } from '../vessels.js';
import { dot, stroke } from '../seals.js';

const { sin, max } = Math;
let pair;

// A bird and a fish cut from one plate along the same line. They come apart
// a little, and close again.
export function tessera(c, s, t, a, b, v, f) {
  pair ??= outlines(tiles.bird).map((side) => side.flat());
  const size = 29,
    gap = 2.5 * max(0, sin(1.3 * t)) ** 3 + 2.4 * v;
  const at = (side) => (side ? [0.5, 0.4] : [-0.5, -0.4]);
  for (const side of [1, 0]) {
    const [x, y] = at(side),
      way = side ? 1 : -1;
    c.save();
    c.translate(size * x + gap * way, size * y + 0.8 * gap * way);
    c.beginPath();
    for (const [u, w] of pair[side]) c.lineTo(size * u, -size * w);
    c.closePath();
    fill(c, side ? '#0b1d44' : '#1c2333', 0.95);
    fill(c, side ? b : a, side ? 0.22 : 0.5 + 0.2 * f);
    stroke(c, side ? b : a, 1.9 + 0.8 * v, 0.96);
    if (side) {
      dot(c, 20, -3.5, 3, b, 0.95);
      line(c, [14, -9, 12, -3, 12, 3, 14, 10], b, 1.3, 0.75);
      for (let i = -1; i < 2; i++) line(c, [-18, i * 1.4, -27, i * 5], b, 1.1, 0.6);
    } else {
      dot(c, -23.5, -1.5, 1.7, '#ffffff', 0.95);
      for (const k of [-1, 1])
        for (let i = 0; i < 3; i++)
          line(c, [1 + 2 * i, k * (10 - 2 * i), 8 + 3.4 * i, k * (17 - 3.4 * i)], a, 1.1, 0.7);
      line(c, [18, 0, 27, 0], a, 1.1, 0.7);
    }
    c.restore();
  }
}
