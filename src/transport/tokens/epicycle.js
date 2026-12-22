import { dot } from '../seals.js';
import { fill, line, ring } from '../vessels.js';

const { cos, sin, hypot, atan2, PI, floor } = Math;
const tau = 2 * PI;
// The circles of a star with five points: turns a lap, and radius. The last two
// are what makes its tips sharp.
const arms = [
  [1, 21],
  [-4, 9.6],
  [6, 4.6],
  [-9, 2.7],
];
const from = [0, 0];

function tip(s, n = arms.length) {
  let [x, y] = from;
  for (let i = 0; i < n; i++) {
    const a = arms[i][0] * s - PI / 2;
    x += arms[i][1] * cos(a);
    y += arms[i][1] * sin(a);
  }
  return [x, y];
}

function wheel(c, x, y, r, turn, ink, w) {
  const teeth = floor(r * 1.1) + 7;
  c.beginPath();
  for (let i = 0; i < teeth * 4; i++) {
    const a = turn + ((i + 0.5) / (teeth * 4)) * tau;
    const q = r + (i % 4 < 2 ? 1.7 : -0.5);
    c.lineTo(x + q * cos(a), y + q * sin(a));
  }
  c.closePath();
  c.strokeStyle = ink;
  c.lineWidth = w;
  c.globalAlpha = 0.95;
  c.stroke();
}

// A drawing machine: three toothed wheels, each on the rim of the last, and the
// star that the point of light at their end can not help drawing.
export function epicycle(c, s, t, a, b, v, f) {
  const s0 = 0.75 * t;
  const grow = 1 + 0.05 * v;
  c.save();
  c.scale(grow, grow);
  dot(c, 0, 0, 37, '#070d24', 0.9);
  // The star, brightest where the pen has just been.
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i <= 120; i++) c.lineTo(...tip((i / 120) * tau));
  c.closePath();
  fill(c, b, 0.26 + 0.2 * f);
  for (let k = 0; k < 12; k++) {
    const pts = [];
    for (let i = 0; i <= 12; i++) pts.push(...tip(s0 - ((k + i / 12) / 12) * tau));
    line(c, pts, k < 2 ? '#fff6dc' : b, 2.6 - 0.09 * k, 1 - 0.055 * k);
  }
  wheel(c, 0, 0, arms[0][1], 0.2 * s0, a, 2.4);
  let [x, y] = from;
  for (let n = 1; n <= 3; n++) {
    const [u, w] = tip(s0, n);
    line(c, [x, y, u, w], '#f8e2ae', 3 - 0.6 * n, 0.95);
    if (n < 3) wheel(c, u, w, arms[n][1], atan2(w - y, u - x), n % 2 ? '#f8e2ae' : a, 1.7);
    dot(c, x, y, 3.6 - 0.6 * n, a, 1);
    [x, y] = [u, w];
  }
  const [px, py] = tip(s0);
  const glow = c.createRadialGradient(px, py, 0, px, py, 11);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.25, '#ffe9b0');
  glow.addColorStop(1, 'transparent');
  dot(c, px, py, 8 + 3 * f + 2 * v, glow, 1);
  // Degrees around the edge; the pen's own angle is lit.
  const at = atan2(py, px);
  for (let i = 0; i < 48; i++) {
    const u = (i / 48) * tau,
      near = hypot(cos(u) - cos(at), sin(u) - sin(at)) < 0.32;
    const r = i % 4 ? 41.5 : 39.5;
    line(
      c,
      [r * cos(u), r * sin(u), 44 * cos(u), 44 * sin(u)],
      near ? '#fff6dc' : a,
      i % 4 ? 0.9 : 1.6,
      near ? 1 : 0.75,
    );
  }
  ring(c, 0, 0, 45.5, 45.5, 0, 0, tau, a, 1.7, 0.9);
  c.restore();
}
