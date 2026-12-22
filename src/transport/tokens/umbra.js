import { dot, stroke } from '../seals.js';
import { fill, ring } from '../vessels.js';

const { PI, cos, sin, abs } = Math;

// Splinters tumble about a dark lens. Now and then they all line up for the
// lamp, and the heap of junk is one perfect ring.
export function umbra(c, s, t, a, b, v, f) {
  const n = 13;
  const true_ = (0.5 + 0.5 * sin(0.62 * t)) ** 3 * (1 - 0.35 * v);
  // The shadow is always whole, whatever the splinters do.
  ring(c, 5, 7, 41, 41, 0, 0, 2 * PI, '#03040c', 9, 0.5);
  dot(c, 0, 0, 33, '#0b0a18', 0.93);
  ring(c, 0, 0, 33, 33, 0, 0, 2 * PI, b, 1.2, 0.4 + 0.4 * f);
  for (let i = 0; i < n; i++) {
    const wild = 1 - true_;
    const u = (i / n) * 2 * PI + 0.16 * t + 0.16 * wild * sin(i * 7.3);
    const r = 41 + wild * (5 * sin(i * 4.1 + 0.7 * t) + 2 * v);
    const long = 10 - wild * 2.4 * sin(i * 2.7),
      thin = 2.4 + wild * 2.2 * abs(sin(i * 1.9 + 0.8 * t));
    c.save();
    c.translate(r * cos(u), r * sin(u));
    c.rotate(u + PI / 2 + wild * 1.25 * sin(i * 5.7 + 0.45 * t));
    c.beginPath();
    c.moveTo(-long, -thin * 0.4);
    c.lineTo(-long * 0.3, -thin);
    c.lineTo(long, -thin * 0.5);
    c.lineTo(long * 0.7, thin * 0.8);
    c.lineTo(-long * 0.8, thin);
    c.closePath();
    fill(c, i % 4 === 1 ? b : i % 4 === 3 ? '#fff0cf' : a, 0.62 + 0.3 * abs(cos(u + 0.9)));
    stroke(c, '#fff6df', 0.7, 0.5);
    c.restore();
  }
}
