import { dot, stroke } from '../seals.js';
import { fill, line } from '../vessels.js';

const { sin, cos, PI } = Math;

// A weaver's shuttle, standing on one end between crossed threads, with the
// bobbin in its window. The thread runs out in a loop and comes back.
export function loom(c, s, t, a, b, v, f) {
  // Warp behind it: two sets of threads that change places.
  const shed = 7 * sin(1.5 * t);
  for (let i = -4; i <= 4; i++) {
    const way = i % 2 ? 1 : -1,
      y = 9.4 * i;
    c.beginPath();
    c.moveTo(-47, y);
    c.bezierCurveTo(-24, y, -22, y + way * shed, 0, y + way * shed);
    c.bezierCurveTo(22, y + way * shed, 24, y, 47, y);
    stroke(c, way > 0 ? a : b, 1.5 + 0.5 * v, 0.5 + 0.2 * f);
  }
  c.save();
  c.rotate(0.55 + 0.1 * sin(0.7 * t));
  c.beginPath();
  c.moveTo(0, -53);
  c.bezierCurveTo(8, -40, 19, -25, 19, 0);
  c.bezierCurveTo(19, 25, 8, 40, 0, 53);
  c.bezierCurveTo(-8, 40, -19, 25, -19, 0);
  c.bezierCurveTo(-19, -25, -8, -40, 0, -53);
  c.closePath();
  const wood = c.createLinearGradient(-19, 0, 19, 0);
  wood.addColorStop(0, '#2a120c');
  wood.addColorStop(0.38, '#8b4c2a');
  wood.addColorStop(1, '#1d0c0a');
  fill(c, wood, 0.97);
  stroke(c, a, 1.6, 0.9);
  // Metal tips.
  for (const k of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, 53 * k);
    c.bezierCurveTo(4, 46 * k, 7, 41 * k, 9.3, 36 * k);
    c.quadraticCurveTo(0, 32 * k, -9.3, 36 * k);
    c.bezierCurveTo(-7, 41 * k, -4, 46 * k, 0, 53 * k);
    fill(c, '#ffd98a', 0.92);
  }
  c.beginPath();
  c.ellipse(0, 0, 11.5, 27, 0, 0, 2 * PI);
  fill(c, '#070918', 0.94);
  stroke(c, b, 1.2, 0.8);
  // The bobbin turns: its windings climb.
  const climb = (6 * t) % 4;
  for (let y = -20 + climb; y < 20; y += 4) {
    const w = 8.6 * Math.sqrt(Math.max(0, 1 - (y / 24) ** 2));
    line(c, [-w, y + 1.4, w, y - 1.4], b, 2.7, 0.75 + 0.25 * f);
  }
  line(c, [0, -26, 0, -21], '#ffe7b5', 2, 0.9);
  line(c, [0, 21, 0, 26], '#ffe7b5', 2, 0.9);
  c.restore();
  // Its thread, with a bead of light on the way out.
  const at = (q) => [10 + 36 * sin(PI * q) + 3 * sin(2 * t + 5 * q), 4 - 44 * q + 9 * sin(2 * PI * q)];
  c.beginPath();
  for (let i = 0; i <= 18; i++) c.lineTo(...at(i / 18));
  stroke(c, b, 1.9 + v, 0.95);
  const q = 0.5 - 0.5 * cos(1.4 * t);
  dot(c, ...at(q), 2.4 + 1.4 * f, '#fff3d6', 0.95);
}
