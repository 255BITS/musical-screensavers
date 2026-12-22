import { dot } from '../seals.js';
import { fill, line, ring } from '../vessels.js';

const { PI, sin, cos } = Math;

// One bough of the little tree, drawn from its foot with its forks.
function bough(c, x, y, angle, length, depth, sway, ends) {
  const u = x + length * cos(angle),
    v = y - length * sin(angle);
  c.moveTo(x, y);
  c.quadraticCurveTo(x + 0.55 * length * cos(angle + 0.18), y - 0.55 * length * sin(angle + 0.18), u, v);
  if (!depth) return ends.push(u, v);
  bough(c, u, v, angle + 0.52 + sway, 0.73 * length, depth - 1, sway, ends);
  bough(c, u, v, angle - 0.46 + sway, 0.79 * length, depth - 1, sway, ends);
}

// The tree and its reflection, as on a playing card: bare above the shore, in
// leaf below it. The button lies on the water between them. The card turns
// over now and then, as the scene does.
export function solstice(c, s, t, a, b, v, f) {
  const u = (t * 0.05 + s.n * 0.13) % 1;
  const turn = u > 0.86 ? (u - 0.86) / 0.14 : 0;
  c.save();
  c.rotate(PI * (turn * turn * (3 - 2 * turn) + Math.floor(t * 0.05 + s.n * 0.13)));
  for (const side of [1, -1]) {
    c.save();
    c.scale(1, side);
    const ink = side > 0 ? b : a,
      ends = [];
    c.beginPath();
    c.moveTo(-3.4, 0);
    c.lineTo(3.4, 0);
    c.lineTo(1.4, -13);
    c.lineTo(-1.4, -13);
    c.closePath();
    fill(c, ink, 0.9);
    c.beginPath();
    for (const lean of [0.62, 0, -0.62])
      bough(c, 0, -12, PI / 2 + lean, 13 - 2 * Math.abs(lean), 2, 0.05 * sin(t + side), ends);
    c.strokeStyle = ink;
    c.lineWidth = 1.5;
    c.globalAlpha = 0.9;
    c.stroke();
    for (let i = 0; i < ends.length; i += 2) {
      const pulse = 1 + 0.5 * v * sin(5 * t + i);
      if (side > 0) dot(c, ends[i], ends[i + 1], 1.1 * pulse, '#ffffff', 0.9);
      else dot(c, ends[i], ends[i + 1], 3.6 * pulse, i % 4 ? a : '#8fc452', 0.72 + 0.2 * f);
    }
    c.restore();
  }
  for (const k of [0, 1])
    ring(c, 0, 0, 26 + 10 * k + 5 * v * (1 - k), 4 + 2.4 * k, 0, 0, 2 * PI, k ? a : b, 1.1, 0.6 - 0.2 * k);
  line(c, [-46, 0, -16, 0], b, 1.6, 0.85);
  line(c, [16, 0, 46, 0], a, 1.6, 0.85);
  // One leaf falls upward and is snow above the line.
  const fall = 1 - ((0.23 * t) % 1),
    y = 74 * fall - 37;
  dot(c, 24 * sin(1.9 * t), y, y > 0 ? 2.3 : 1.6, y > 0 ? a : '#ffffff', 0.9);
  c.restore();
}
