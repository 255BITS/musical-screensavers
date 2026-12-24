import { dot } from '../seals.js';
import { ring } from '../vessels.js';

const { PI, cos, sin, abs, floor } = Math;

// Down the nave: rings of black arches with panes between them come out of the dark and
// go by. Each ring has a rib more than the one behind it.
export function fractal(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 40, '#05040a', 0.95);
  const go = 0.16 * t;
  for (let k = 5; k >= 0; k--) {
    const depth = k - (go - floor(go)),
      order = 5 + ((((floor(go) + k) % 4) + 4) % 4),
      near = Math.exp(-0.55 * depth),
      r = 38 * near;
    if (r > 46) continue;
    const show = Math.min(1, 5 - depth, (46 - r) / 6);
    if (show <= 0) continue;
    for (let i = 0; i < order; i++) {
      const u = (2 * PI * i) / order + 0.05 * t * (k % 2 ? 1 : -1),
        wide = (PI / order) * 0.86,
        tip = r * (1.02 + 0.05 * v);
      c.beginPath();
      c.moveTo(0.66 * r * cos(u - wide), 0.66 * r * sin(u - wide));
      c.quadraticCurveTo(r * cos(u - wide), r * sin(u - wide), tip * cos(u), tip * sin(u));
      c.quadraticCurveTo(
        r * cos(u + wide),
        r * sin(u + wide),
        0.66 * r * cos(u + wide),
        0.66 * r * sin(u + wide),
      );
      c.quadraticCurveTo(
        0.8 * r * cos(u),
        0.8 * r * sin(u),
        0.66 * r * cos(u - wide),
        0.66 * r * sin(u - wide),
      );
      c.fillStyle = (i + k) % 2 ? a : b;
      c.globalAlpha = show * (0.35 + 0.4 * abs(sin(0.4 * t + 1.7 * i + k)) + 0.2 * f);
      c.fill();
      c.strokeStyle = '#05040a';
      c.lineWidth = 0.6 + 1.6 * near;
      c.globalAlpha = show;
      c.stroke();
    }
    ring(c, 0, 0, 0.64 * r, 0.64 * r, 0, 0, 2 * PI, b, 0.8, 0.5 * show);
  }
  dot(c, 0, 0, 2.2 + 1.5 * v, '#fff0d8', 0.8);
  c.globalAlpha = 1;
}
