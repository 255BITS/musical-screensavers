// Alternate drawings for Canvas-only displays, with the same trained
// gestures, director and three particle fields as the WebGL pieces.
import { orbit } from './encounters.js';

const { sin, cos, PI, abs } = Math;

const frac = (x) => x - Math.floor(x);

function stroke(c, color, width) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

function fill(c, color) {
  c.fillStyle = color;
  c.fill();
}

function wave(c, n, point) {
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const [x, y] = point(i / n, i);
    c.lineTo(x, y);
  }
}

export function magnetar({
  stroke: touch,
  c,
  t,
  w,
  h,
  design,
  a,
  b,
  d,
  m,
  punch,
  mass,
  tideIn,
  oval,
  spot,
  gradient,
  bead,
}) {
  const system = orbit(design);
  c.save();
  c.rotate(system.angle + 0.087 * sin(0.115 * t));
  const zoom = 1 - 0.079 * system.distance;
  c.scale(system.side * zoom, zoom);
  const x = -131 * system.x,
    y = -159 * system.y;
  const r = 349 + 24 * mass[0] + 11 * tideIn[0];
  const fire = a[2][0] > 0;
  const steel = fire ? '#ff7041' : '#4fbffd',
    light = fire ? '#ffdf9e' : '#90f7ff';
  spot(x, y, r * 2.51, steel + '68');
  for (let i = 0; i < 204; i++) {
    const k = i % 12;
    const theta = k * 0.207 - 0.23 + system.tilt + 0.17 * a[k][0] + 0.064 * sin(t * 0.41 + k);
    const reach = 111 + 83 * sin(0.32 * t + k) + 69 * m[k] + 47 * b[i][1];
    wave(c, 34, (u) => {
      const s = sin(PI * u);
      const at =
        theta +
        s * (0.149 * touch.part(1, u, k / 12) + 0.086 * touch.part(2, u, k / 12) * sin(14 * u)) +
        (0.22 + 0.14 * a[i][1]) * cos(PI * u) +
        0.12 * s * sin(5 * u + k + 0.63 * t) +
        0.06 * d[i][0];
      const rr = r - 18 + (reach + 43 * touch.part(0, u, k / 12)) * s;
      return [x + rr * cos(at), y - rr * sin(at)];
    });
    stroke(c, i % 5 ? steel + '68' : light + 'a4', 1.14 + 0.93 * punch[2]);
  }
  c.save();
  c.translate(x, y);
  oval(0, 0, r, r, gradient(-r, r, r, -r, fire ? '#4b0a21' : '#131955', steel, light));
  c.clip();
  c.rotate(0.058 * t);
  for (let i = 0; i < 480; i++) {
    const px = r * (1.44 * a[i][3] + 0.18 * b[i][0]),
      py = r * (1.43 * d[i][6] + 0.12 * sin(t * 0.57 + i));
    oval(
      px,
      py,
      24 + 18 * abs(a[i][2]),
      12 + 7 * b[i][3],
      i % 3 ? light + '55' : steel + 'aa',
      2 + 0.94 * m[i % 12],
      0.44 * i,
      0.44 * i + 3.86
    );
  }
  c.restore();
  oval(x, y, r, r, light, 5);
  const moonX = Math.min(w * 0.68, 362) + 51 * cos(0.16 * t);
  const moonY = 54 * sin(t * 0.28) - h * 0.18;
  bead(moonX, moonY, 58, '#514460');
  oval(moonX + 6, moonY - 5, 56, 56, '#07091a');
  for (let i = 1; i < system.satellites; i++) {
    const dx = moonX + 66 * i + 32 * cos(0.13 * t + 2 * i);
    const dy = moonY + 112 * i + 19 * sin(0.2 * t + i);
    const r = i === 1 ? 19 : 9;
    oval(dx, dy, r, r, steel);
    oval(dx + 2, dy + 1, r, r, '#090a17');
  }
  c.restore();
}

export { koi } from './pond-paper.js';
export { nautilus } from './chamber-paper.js';

// A single small strip of polished beads per palette. Thousands of
// per-particle paths and transforms dominated this Canvas scene. Sample
// the strip smoothly across the wave instead of snapping between colors.
const charts = new WeakMap();

export { opal } from './opal-sketch.js';
export { vault } from './vault-paper.js';
