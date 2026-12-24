import { dot } from '../seals.js';
import { fill, line, ring } from '../vessels.js';

const { sin, cos, PI } = Math;

// A lancet window of iron with a rose above it. Grains turn behind the bars, and
// loud music makes the stone around it glow in its joints.
export function reliquary(c, s, t, a, b, v, f) {
  const arch = (r, low) => {
    c.beginPath();
    c.moveTo(-r, low);
    c.lineTo(-r, -6);
    c.quadraticCurveTo(-r, -r - 13, 0, -r - 24);
    c.quadraticCurveTo(r, -r - 13, r, -6);
    c.lineTo(r, low);
    c.closePath();
  };
  arch(31, 45);
  const stone = c.createLinearGradient(-30, -50, 26, 45);
  stone.addColorStop(0, '#d8cdbb');
  stone.addColorStop(0.45, '#6f6660');
  stone.addColorStop(1, '#1b191d');
  fill(c, stone, 0.97);
  // The joints between the blocks.
  for (const y of [-14, 3, 20, 36])
    for (const k of [-1, 1]) line(c, [k * 23, y + 2, k * 31, y - 1], a, 1.3, 0.25 + 0.4 * v + 0.35 * f);
  arch(23, 41);
  const night = c.createRadialGradient(0, 4, 2, 0, 0, 46);
  night.addColorStop(0, '#3a1720');
  night.addColorStop(1, '#050409');
  fill(c, night, 1);
  c.save();
  arch(23, 41);
  c.clip();
  // A small galaxy turns in there.
  for (let i = 0; i < 54; i++) {
    const far = 3 + 0.52 * i,
      u = PI * (i % 2) + 0.17 * i - 0.5 * t + 0.35 * sin(i * 5.1);
    const x = far * cos(u),
      y = 3 + 0.62 * far * sin(u) + 0.2 * x;
    dot(c, x, y, 0.8 + 0.7 * ((i * 0.381) % 1) + 0.5 * f, i % 3 ? a : b, 0.85 - 0.013 * i + 0.1 * v);
  }
  dot(c, 0, 3, 3.2 + 1.4 * v, '#fff0d8', 0.9);
  c.restore();
  // Two bars and the rose, cut from the same iron.
  line(c, [0, -14, 0, 41], '#0d0b10', 3, 1);
  line(c, [-23, 14, 23, 14], '#0d0b10', 2.4, 1);
  ring(c, 0, -23, 9, 9, 0, 0, 2 * PI, '#0d0b10', 2.6, 1);
  arch(23, 41);
  c.strokeStyle = b;
  c.globalAlpha = 0.45 + 0.3 * f;
  c.lineWidth = 1.1;
  c.stroke();
}
