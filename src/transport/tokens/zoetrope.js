import { dot, stroke } from '../seals.js';
import { fill, line, ring } from '../vessels.js';

const { PI, sin, cos, abs } = Math;

// A slotted drum on a turned stand, about 45 units in radius. A runner shows
// through the slots: each slot has the next phase of its stride.
export function zoetrope(c, s, t, a, b, v, f) {
  const wood = c.createLinearGradient(-34, 0, 34, 0);
  wood.addColorStop(0, '#24110f');
  wood.addColorStop(0.45, '#8a4a28');
  wood.addColorStop(1, '#2a1210');
  // Foot and stem.
  c.beginPath();
  c.moveTo(-5, 14);
  c.bezierCurveTo(-3, 27, -10, 29, -7, 34);
  c.bezierCurveTo(-12, 39, -27, 38, -29, 45);
  c.lineTo(29, 45);
  c.bezierCurveTo(27, 38, 12, 39, 7, 34);
  c.bezierCurveTo(10, 29, 3, 27, 5, 14);
  c.closePath();
  fill(c, wood, 0.97);
  stroke(c, a, 1.3, 0.85);
  ring(c, 0, 34, 7, 2, 0, 0, 2 * PI, b, 1.4, 0.9);
  // The far wall of the drum, inside.
  c.beginPath();
  c.ellipse(0, -31, 42, 11, 0, 0, 2 * PI);
  fill(c, '#070a18', 0.96);
  for (let i = 0; i < 12; i++) {
    const u = (i / 12) * 2 * PI + 0.9 * t;
    if (sin(u) > 0) continue;
    const x = 40 * cos(u),
      y = -31 + 10 * sin(u);
    line(c, [x, y + 2, x, y + 9], b, 2.4 * abs(sin(u)), 0.55);
  }
  // The near wall.
  c.beginPath();
  c.ellipse(0, -31, 42, 11, 0, PI, 0, true);
  c.lineTo(40, 6);
  c.ellipse(0, 6, 40, 11, 0, 0, PI);
  c.closePath();
  const wall = c.createLinearGradient(-42, 0, 42, 0);
  wall.addColorStop(0, '#0c1022');
  wall.addColorStop(0.4, '#2b2348');
  wall.addColorStop(1, '#0a0d1c');
  fill(c, wall, 0.95);
  stroke(c, a, 1.5, 0.92);
  ring(c, 0, -31, 42, 11, 0, 0, 2 * PI, a, 2 + 0.6 * f, 0.95);
  ring(c, 0, 5, 40, 11, 0, 0.05, PI - 0.05, b, 1.6, 0.85);
  const pulse = Math.floor(7 * t);
  for (let i = 0; i < 12; i++) {
    const u = ((i + 0.5) / 12) * 2 * PI + ((0.9 * t) % (PI / 6));
    const near = sin(u);
    if (near < 0.12) continue;
    const x = 41 * cos(u),
      y = -31 + 11 * near;
    line(c, [x, y + 4, x, y + 12], b, 3.6 * near, 0.5 + 0.35 * f);
    // The runner below each slot.
    const q = (2 * PI * ((i + pulse) % 6)) / 6,
      w = 4.6 * near;
    const h = y + 25 - 1.4 * abs(sin(q)) - 1.6 * v;
    dot(c, x + 0.35 * w, h - 5.4, 1.75, a, 0.95);
    line(c, [x + 0.2 * w, h - 3, x - 0.1 * w, h + 1.4], a, 2, 0.95);
    line(c, [x + w * cos(q), h + 6 - 1.5 * abs(cos(q)), x, h + 1.4, x - w * cos(q), h + 6], a, 1.5, 0.95);
    line(c, [x - 0.8 * w * cos(q), h, x + 0.1 * w, h - 2.4, x + 0.8 * w * cos(q), h], a, 1.2, 0.9);
  }
}
