// Alternate drawings for Canvas-only displays, with the same trained
// gestures, director and three particle fields as the WebGL pieces.
import { watch, orbit } from './encounters.js';
import { clamp } from '../random.js';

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

export function polar({
  stroke: touch,
  c,
  t,
  design,
  oval,
  v,
  w,
  h,
  a,
  b,
  d,
  lightBands,
  mass,
  wash,
  tideOut,
  rect,
  gradient,
  spot,
  line,
}) {
  const horizon = 109 + 21 * v[5];
  spot(0, horizon, 692, '#454d9d77');
  const width = 1.31 * w;
  const moon = watch(design);
  const mx = moon.x * 977,
    my = horizon - 985 * moon.y,
    r = 978 * moon.radius;
  if (r) {
    spot(mx, my, 4 * r, '#78ccff52');
    oval(mx, my, r, r, '#fff2cb');
    c.save();
    c.clip();
    oval(mx + Math.sign(mx) * r * (0.77 + 0.58 * moon.phase), my + 0.26 * r, r, r, '#182656');
    c.restore();
  }
  // Soft folds with a sharp lower hem. Sample the same height again
  // in the broken reflection below the tree line.
  for (let z = 0; z < 3; z++) {
    const step = (2 * width) / 261;
    for (let j = 0; j < 261; j++) {
      const x = (j - 130) * step;
      const wavefront = j / 261,
        ray = 0.33 * z + 0.4 * wavefront;
      const q = 0.22 * touch.part(1, wavefront, ray) + x * 0.0051 * moon.spread + 0.26 * t + 0.86 * z;
      const u = lightBands[(j >> 4) % 12];
      const y =
        -85 -
        919 * moon.altitude -
        24 * touch.part(0, wavefront, ray) -
        69 * z +
        73 * sin(q) +
        53 * cos(1.56 * q + 0.94 * a[21][0]) +
        22 * tideOut[1] +
        12 * b[j][4];
      const length = 146 + 71 * u + 43 * mass[0] + 51 * a[j][1];
      const green = z === 1 ? '#49ccff' : '#4ffeca';
      const color = gradient(0, y, 0, y - length, green + '00', green + '81', '#596dff64', '#cc6aff00');
      c.globalAlpha =
        clamp(0.68 + 0.27 * a[j][3] + 0.11 * u) * (r ? 1 - 0.83 * Math.exp(-(((x - mx) / 178) ** 2)) : 1);
      rect(x, y - length, step + 1, length, color);
      line(
        x,
        y - 11,
        x + 8 * sin(q) + 23 * touch.part(2, wavefront, ray),
        y - length * 0.78,
        green + '37',
        1.4
      );
      c.globalAlpha = 1;
    }
  }
  for (let z = 0; z < 3; z++) {
    wave(c, 230, (u, i) => [
      (u - 0.5) * 2 * width,
      horizon -
        7 -
        (2 - z) * 47 +
        23 * b[i][2] +
        21 * cos(13 * u + z) +
        27 * sin(19 * u + 0.39 * z + 0.58 * v[6]),
    ]);
    c.lineTo(width, horizon + 44);
    c.lineTo(-width, horizon + 44);
    fill(c, ['#516a96', '#263a64', '#0d182d'][z]);
  }
  rect(
    -width,
    horizon,
    2 * width,
    h * 2,
    gradient(0, horizon, 0, horizon + h, '#0f1631', '#092434', '#081425')
  );
  for (let i = 0; i < 470; i++) {
    const r = frac(0.631 * i),
      x = width * a[i][0] + 83 * d[i][3] + 17 * sin(i + 0.91 * t);
    const y = horizon + 1.32 * h * r;
    const energy = sin(x * 0.0051 + t * 0.26 + 2.6 * r + 0.48 * wash[1]);
    if (moon.radius && i % 5 === 2) {
      const q = mx + (123 + 179 * r) * d[i][2];
      line(q, y, q + 6 + 22 * r, y, '#ffe8ad74', 1.3);
    }
    line(x, y, x + 7 + 51 * r + 13 * b[i][0], y, energy > 0 ? '#33eac044' : '#8071fb53', 1 + r * 2.1);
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
