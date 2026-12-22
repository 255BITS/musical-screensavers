import { dot, stroke } from '../seals.js';
import { fill, line, ring } from '../vessels.js';

const { PI, cos, sin, max, exp } = Math;

// A firefly seen from above with its wings half open. Its lantern beats with
// the scene, the button lies on its back, and two friends blink around it.
export function lampyris(c, s, t, a, b, v, f) {
  const turn = (0.5 * t + s.n * 0.37) % 1;
  const lit = max(0.12, exp(-3.4 * turn) + 0.5 * v);
  const open = 0.34 + 0.06 * sin(1.3 * t) + 0.16 * v;
  c.save();
  c.rotate(0.05 * sin(0.6 * t));
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    line(c, [6, -31, 13, -39, 24, -43 + 1.5 * sin(2.1 * t + side)], b, 1.5, 0.9);
    for (let k = 0; k < 3; k++)
      line(c, [16, -13 + 13 * k, 33, -20 + 16 * k, 41, -12 + 17 * k + sin(1.7 * t + k)], b, 1.4, 0.65);
    c.translate(7, -20);
    // The thin wing below, then its case.
    c.rotate(-open - 0.42);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(27, 8, 27, 45, 9, 58);
    c.bezierCurveTo(-3, 44, -6, 18, 0, 0);
    fill(c, a, 0.2 + 0.16 * lit);
    stroke(c, a, 0.9, 0.65);
    line(c, [2, 6, 11, 28, 9, 52], a, 0.7, 0.5);
    c.rotate(0.42);
    c.beginPath();
    c.moveTo(-2, 0);
    c.bezierCurveTo(19, 2, 21, 36, 4, 51);
    c.bezierCurveTo(-4, 34, -7, 14, -2, 0);
    fill(c, '#1a1722', 0.94);
    stroke(c, b, 1.3, 0.85);
    c.restore();
  }
  // The lantern: three bands under a pointed tail.
  dot(c, 0, 27, 25, a, 0.12 * lit);
  dot(c, 0, 29, 17, a, 0.2 * lit);
  c.beginPath();
  c.moveTo(-12, 12);
  c.bezierCurveTo(-13, 32, -6, 43, 0, 45);
  c.bezierCurveTo(6, 43, 13, 32, 12, 12);
  c.closePath();
  fill(c, a, 0.5 + 0.5 * lit);
  fill(c, '#fffbd8', 0.75 * lit);
  for (const y of [23, 30.5, 37])
    line(c, [-11 + 0.3 * (y - 22), y, 11 - 0.3 * (y - 22), y], '#2a2410', 1.1, 0.6);
  // The shield of the neck, red and black, and the head before it.
  dot(c, 0, -34, 6.5, '#14121c', 1);
  c.beginPath();
  c.ellipse(0, -26, 15, 9.5, 0, 0, 2 * PI);
  fill(c, '#e0633f', 0.95);
  stroke(c, b, 1.1, 0.7);
  dot(c, 0, -27, 5, '#1c1018', 0.9);
  dot(c, 0, 0, 23, '#0a0d1a', 0.93);
  ring(c, 0, 0, 23, 23, 0, 0, 2 * PI, b, 1.3, 0.55 + 0.4 * f);
  ring(c, 0, 0, 20.5, 20.5, 0, 0.3, 0.3 + 1.9 * PI * turn, a, 1.1, 0.35 + 0.5 * lit);
  c.restore();
  for (const k of [0, 1]) {
    const u = 0.43 * t + k * 2.7,
      blink = exp(-4 * ((0.5 * t + 0.13 * (k + 1)) % 1));
    const x = 45 * cos(u),
      y = 27 * sin(1.6 * u) + 6;
    dot(c, x, y, 5, a, 0.26 * blink);
    dot(c, x, y, 1.6, '#fffbd8', 0.3 + 0.7 * blink);
  }
}
