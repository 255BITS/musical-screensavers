import { dot, stroke } from '../seals.js';
import { fill, line } from '../vessels.js';

const { sin, cos, abs } = Math;
const cream = '#fff1d4';

function sheet(c, points, ink, alpha = 1) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  fill(c, ink, alpha);
  stroke(c, cream, 1.1, 0.9);
}

// A little open book. Its pages breathe, and with them a castle rises and sinks
// behind the button; loud music opens the book wide.
export function popup(c, s, t, a, b, v, f) {
  const open = 0.72 + 0.14 * sin(0.9 * t) + 0.14 * v;
  const lift = 9 * (1 - open);
  // The castle, farthest towers first. Roof by roof it follows the pages.
  for (const [x, wide, tall, ink] of [
    [27, 5, 30, b],
    [15, 5.5, 41, a],
    [0, 7, 50, b],
  ])
    for (const k of x ? [-1, 1] : [1]) {
      const top = -4 - (tall - 14) * open,
        m = k * x * (0.8 + 0.2 * open);
      sheet(c, [m - wide, 4, m - wide, top, m + wide, top, m + wide, 4], '#1a2452');
      sheet(c, [m - wide - 2, top, m + wide + 2, top, m, top - 15 * open], ink);
      dot(c, m, top + 6, 1.9, '#ffd977', 0.65 + 0.35 * abs(sin(1.3 * t + x + k)));
    }
  // A flag on the keep.
  const peak = -4 - 51 * open;
  line(c, [0, peak, 0, peak - 7], cream, 1.2, 0.9);
  sheet(c, [0, peak - 7, 9, peak - 5 + 1.5 * sin(4 * t), 0, peak - 2.5], a);
  // Two pages, their edges below, and the ribbon.
  for (const k of [-1, 1]) {
    for (const deep of [6, 3])
      sheet(
        c,
        [0, 34 + deep, k * 24, 27 + deep, k * 46, 29 + deep - lift, k * 46, 24 - lift, 0, 28],
        deep === 6 ? b : '#cdb78e',
      );
    c.beginPath();
    c.moveTo(0, -12);
    c.quadraticCurveTo(k * 22, -23, k * 45, -15 - lift);
    c.lineTo(k * 46, 29 - lift);
    c.quadraticCurveTo(k * 22, 22, 0, 34);
    c.closePath();
    fill(c, '#101a44', 0.95);
    stroke(c, cream, 2.6, 0.95);
  }
  line(c, [0, -12, 0, 34], a, 1, 0.35 + 0.4 * f);
  line(c, [4, 36, 5 + 1.5 * sin(t), 42, 3 + 2 * sin(t + 0.6), 47], a, 3, 0.9);
  // Stars printed in the corners catch the beat.
  for (const k of [-1, 1]) dot(c, k * 36, 15 - lift, 1.6 + 1.5 * f, k > 0 ? a : b, 0.7 + 0.3 * cos(t + k));
}
