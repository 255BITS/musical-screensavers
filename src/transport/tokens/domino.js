import { dot, glint } from '../seals.js';
import { fill, line } from '../vessels.js';

const count = 14;

// A closed ring of dominoes seen from above. A wave of falling runs round it
// for ever: each one stands up again just before the wave comes back.
export function domino(c, s, t, a, b, v, f) {
  c.save();
  c.rotate(0.05 * Math.sin(0.4 * t));
  dot(c, 0, 0, 27, '#170b0d', 0.66);
  const front = 0.21 * t;
  for (let i = 0; i < count; i++) {
    const turn = (i / count) * 2 * Math.PI;
    // 0 as the wave arrives, 1 just before it comes again.
    const u = (((front - i / count) % 1) + 1) % 1;
    const down = Math.min(1, u * 9) ** 1.6 * (1 - Math.min(1, Math.max(0, (u - 0.6) / 0.3)));
    const long = 4.5 + 13 * down;
    c.save();
    c.rotate(turn);
    c.translate(36.5 + 1.5 * v * (1 - down), 0);
    // Upright a domino is only its narrow top, fallen it shows its whole face.
    const plate = [-7.5, -2.2, 7.5, -2.2, 7.5, long - 2.2, -7.5, long - 2.2];
    line(c, [...plate, plate[0], plate[1]], '#170b0d', 4.5, 0.8);
    fill(c, down > 0.12 ? (i % 2 ? a : b) : '#fff4de', 0.95);
    line(c, [...plate, plate[0], plate[1]], '#fff0d2', 1.2, 0.9);
    if (down > 0.5) {
      const y = long / 2 - 2.2;
      line(c, [-4.5, y, 4.5, y], '#fff8e8', 1, 0.8);
      dot(c, -3, y - 4, 1.4, '#ffffff', 0.95);
      dot(c, 3, y - 4, 1.4, '#ffffff', 0.95);
      dot(c, 0, y + 4, 1.4, '#ffffff', 0.95);
    }
    c.restore();
  }
  const at = front * 2 * Math.PI;
  glint(c, 37 * Math.cos(at), 37 * Math.sin(at), 9 + 7 * v, '#fff6dc', 0.45 + 0.45 * f);
  c.restore();
}
