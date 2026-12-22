import { dot } from '../seals.js';
import { fill, line, ring } from '../vessels.js';

const { cos, sin, PI } = Math;
const tau = 2 * PI;

// The rings of the lens grow for ever, each a world of its own: stars, petals,
// streets, a helix. Two arms of the galaxy sweep out around it.
export function powers(c, s, t, a, b, v, f) {
  const turn = 0.16 * t;
  for (let side = 0; side < 2; side++) {
    const from = turn + side * PI;
    c.beginPath();
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      const r = 33 + 21 * u ** 1.4 + 2 * v;
      c.lineTo(r * cos(from + 2.5 * u), r * sin(from + 2.5 * u));
    }
    for (let i = 20; i >= 0; i--) {
      const u = i / 20;
      const r = 32 + 21 * u ** 1.4 - 10 * sin(PI * u ** 0.7);
      c.lineTo(r * cos(from + 2.5 * u), r * sin(from + 2.5 * u));
    }
    c.closePath();
    fill(c, side ? a : b, 0.62 + 0.2 * f);
    for (let i = 1; i < 9; i++) {
      const u = i / 8.5,
        r = 34 + 21 * u ** 1.4 + 3.4 * sin(7.3 * i);
      dot(c, r * cos(from + 2.5 * u), r * sin(from + 2.5 * u), 0.9 + (i % 3) * 0.5, i % 3 ? '#fff' : a, 0.85);
    }
  }
  const lens = c.createRadialGradient(0, 0, 4, 0, 0, 37);
  lens.addColorStop(0, '#050a1c');
  lens.addColorStop(0.8, '#0a1230');
  lens.addColorStop(1, '#1b2350');
  dot(c, 0, 0, 36, lens, 0.94);
  const depth = 0.3 * t,
    whole = Math.floor(depth),
    part = depth - whole;
  for (let k = 0; k < 4; k++) {
    const r = 36 * 0.62 ** (k + 1 - part);
    const kind = (((k - whole) % 4) + 4) % 4;
    const seen = Math.min(1, (36 - r) / 5, r / 6);
    if (seen <= 0) continue;
    const n = kind === 1 ? 9 : 12;
    if (kind === 1 || kind === 3)
      ring(c, 0, 0, r * 0.84, r * 0.84, 0, 0, tau, kind === 1 ? b : a, 1, 0.5 * seen);
    for (let j = 0; j < n; j++) {
      const u = (j * tau) / n - turn * (k % 2 ? 1 : -1),
        x = cos(u),
        y = sin(u);
      if (kind === 0) dot(c, r * x, r * y, r * (0.035 + 0.03 * (j % 3)), j % 2 ? '#fff' : b, seen);
      if (kind === 1) {
        c.beginPath();
        c.ellipse(r * 0.95 * x, r * 0.95 * y, r * 0.2, r * 0.1, u, 0, tau);
        fill(c, a, (0.65 + 0.25 * v) * seen);
      }
      if (kind === 2)
        line(c, [0.75 * r * x, 0.75 * r * y, r * x, r * y], j % 2 ? a : b, r * 0.05, 0.8 * seen);
      if (kind === 3)
        dot(
          c,
          r * (0.84 + 0.12 * sin(3 * u + 2 * t)) * x,
          r * (0.84 + 0.12 * sin(3 * u + 2 * t)) * y,
          r * 0.055,
          j % 2 ? b : a,
          0.9 * seen,
        );
    }
  }
  ring(c, 0, 0, 36, 36, 0, 0, tau, a, 1.6, 0.75 + 0.2 * f);
}
