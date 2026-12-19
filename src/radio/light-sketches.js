import { TAU, smooth } from '../random.js';
import { circulation, waxDrop } from './wax.js';
import { tracery, marble } from './encounters.js';
import { orbit, spiral, dive } from './infinity.js';

const { sin, cos, abs, PI } = Math;
const warm = '#ffe9bf',
  night = '#090524';
const hue = (h, l = 63, a = 1) => 'hsl(' + h + ' 92% ' + l + '% / ' + a + ')';
const frac = (x) => x - Math.floor(x);

function line(c, tint, width) {
  c.lineWidth = width;
  c.strokeStyle = tint;
  c.stroke();
}
function fill(c, tint, edge, width = 1.73) {
  c.closePath();
  c.fillStyle = tint;
  c.fill();
  if (edge) line(c, edge, width);
}

export function agate({
  stroke: touch,
  c,
  t,
  lightBands,
  a,
  b,
  d,
  colors,
  wash,
  lightLevel,
  inflect,
  gradient,
  w,
  h,
  design,
  tideIn,
  mass,
}) {
  const plan = marble(design);
  // Keep the whole slab quiet. A small change to an upstream
  // coordinate is magnified by every nested fold underneath.
  c.rotate(0.18 * sin(0.29 * t) + 0.16 * wash[1] + (plan.cut ? plan.slant : 0));
  if (plan.cut === 1) {
    const spin = t * 0.16 * plan.stroke;
    const step = Math.hypot(w, h) / 82;
    c.translate(172 * cos(spin) + 114 * tideIn[0], 129 * sin(spin) + 53 * wash[0]);
    const seam = gradient(-w, 0, w, 0, '#ff8133', warm, '#ffb749');
    for (let j = 119; j >= 1; j--) {
      const u = j * step,
        flute = j * 0.13,
        // Play the central vein first, then the seam and the rim.
        spinLag = abs(j - 19) / 72,
        band = lightBands[j % 12];
      c.beginPath();
      for (let k = 0; k < 144; k++) {
        const a0 = (k * TAU) / 144;
        const q = a0 + 0.072 * touch.part(1, spinLag, a0 / TAU) + flute * 0.15 + 0.046 * t;
        const ring =
          1 +
          0.015 * touch.part(0, j / 96, a0 / TAU) +
          0.011 * touch.part(2, j / 96, a0 / TAU) * sin(q * 7) +
          0.126 * cos(q * 3 + spin) +
          0.061 * sin(6 * q + flute + t * 0.17) +
          0.057 * sin(9 * q + 3 * plan.spacing) +
          0.018 * b[k][1];
        const radius = u * ring;
        c.lineTo(
          radius * cos(a0) + 53 * sin(flute * 0.56 + t * 0.12),
          radius * sin(a0) + 32 * cos(0.73 * flute + t * 0.14)
        );
      }
      const luma = 21 + 13 * cos(0.71 * j + 0.418 * t) + 11 * band + 6 * a[j][1];
      const hueAt = 202 + 42 * plan.stroke + 61 * sin(0.14 * j + spin) + 36 * mass[0] + 21 * plan.slant;
      const pigment = 'hsl(' + hueAt + ' 69% ' + luma + '%)';
      // A broad vein with a thinner mineral deposit along its edge.
      c.closePath();
      line(c, pigment, step * 1.87);
      line(
        c,
        j % 10 === 3 ? seam : hue(hueAt + 18 * d[j][1], luma + 17, 0.51),
        1.37 + 1.01 * lightLevel[j % 4]
      );
    }
    return;
  }
  const span = Math.max(w, h) * 1.61;
  const ink = gradient(-w, 0, w, 0, colors[0], colors[1], colors[2]);
  const swing = 63 + 54 * lightLevel[0] + 16 * d[33][1];
  const steps = plan.cut === 2 ? 229 : 128;
  const folds = Array.from({ length: steps }, (_, i) => {
    const x = ((2 * i) / steps - 1) * span;
    return [x, 0.71 * sin(0.0041 * x + t * 0.48) + 0.068 * b[i][0] + 0.42 * wash[0]];
  });
  for (let j = 0; j < 157; j++) {
    const k = j / 157;
    // The outer bands can be off screen. Start a middle note on a
    // visible fold. Adjacent groups of seven give alternate answers.
    const hinge = 1.77 * abs(k - 0.5);
    const side = k + 0.5 * Math.floor(j / 7);
    const y =
      (j / 78 - 1) * span +
      7 * touch.part(0, k, 2 * k) +
      4.2 * touch.part(1, hinge, side) * sin(0.19 * j) +
      3.2 * touch.part(2, k, 2 * k) * sin(0.43 * j);
    c.beginPath();
    for (const [x, z] of folds) {
      if (plan.cut === 2) {
        const phase = x * 0.021 * plan.spacing + 0.176 * t;
        const u = y + ((146 + 37 * wash[1]) * plan.stroke * cos(phase)) / (1 + 1.3 * sin(phase) ** 2);
        const p = x + 71 * sin(0.013 * u - 0.17 * t) + 32 * z;
        c.lineTo(p, u + swing * cos(0.023 * p + 0.11 * t + z) + 19 * sin(0.004 * y + 0.56 * t));
        continue;
      }
      const q = x + 0.16 * y + 213 * sin(0.006 * y + 0.54 * t) + 39 * z;
      const r = y + 0.28 * x + swing * cos(0.0091 * x + 0.004 * y + 0.54 * t + 0.092 * inflect[0]);
      const s = 3.2 / (1 + 0.000004 * (q * q + r * r)) + 0.69 * sin(y * 0.01 + 0.23 * t);
      c.lineTo(q * cos(s) - r * sin(s), q * sin(s) + r * cos(s));
    }
    const color = hue(
      (plan.cut ? 211 + plan.stroke * 76 + 78 * sin(11 * k + 0.37 * t) : 953 * k - 33 * t) +
        37 * a[j][1] +
        19 * wash[0] +
        21 * tideIn[0],
      (plan.cut ? 24 : 33) + 22 * sin(j * 0.24 + t) + 13 * lightBands[j % 12],
      0.77
    );
    line(c, color, 24 + 11 * sin(j * 0.34) + 9 * lightLevel[1]);
    line(c, j % 7 === 0 ? warm : ink, 1.67 + 3 * lightBands[j % 12]);
  }
}
export function iris({
  stroke: touch,
  c,
  t,
  lightBands,
  a,
  b,
  d,
  colors,
  wash,
  lightLevel,
  reverb,
  oval,
  spot,
  gradient,
}) {
  const r = 83 - 23 * touch.at(0, 0.26) + 47 * lightLevel[0] + 12 * sin(t * 1.27) + 21 * wash[2];
  c.rotate(0.23 * t + 0.41 * wash[1]);
  spot(0, 0, 582, colors[1] + '68');
  for (let i = 0; i < 12; i++) {
    c.rotate(TAU / 12);
    const k = 369 + 24 * a[i][2] + 54 * lightBands[i];
    const g = gradient(k, 0, k + 391, 91, colors[i % 3] + '78', colors[(i + 1) % 3] + '0c');
    for (let j = 0; j < 8; j++) {
      const open = 71 + 41 * touch.part(2, j / 8, i / 12) + 16 * j + 34 * sin(0.71 * t) + 51 * wash[3];
      c.beginPath();
      c.moveTo(k, 0);
      c.bezierCurveTo(k + 99, -open, k + 297, -open, k + 408, 91);
      c.bezierCurveTo(k + 301, open, k + 89, open, k, 0);
      fill(c, j === 0 ? g : '#00000000', colors[i % 3] + '8f', 2.1);
    }
    oval(k, 0, 41, 54, colors[i % 3], 6);
    oval(k, 0, 25, 33, colors[i % 3] + '7f', 3);
  }
  for (let i = 0; i < 432; i++) {
    const angle = (TAU * i) / 432;
    const radius = 288 + 37 * cos(12 * angle) + 21 * a[(i / 4) | 0][0] + 21 * lightBands[i % 12];
    const curl =
      38 * touch.part(1, 0.5 + 0.44 * cos(angle), angle / TAU) +
      57 * cos(t + 2 * angle) +
      27 * b[i][3] +
      52 * reverb[0];
    c.rotate(TAU / 432);
    c.beginPath();
    c.moveTo(r - 5, 0);
    c.bezierCurveTo(122, -curl, 211, curl, radius, 0);
    line(c, hue(24 * t + 137 * sin(angle * 4) + 23 * d[i][1], 61, 0.79), 3.61 + 2.29 * lightLevel[2]);
    oval(radius, 0, 2.13, 3.61, warm);
  }
  oval(0, 0, r, r, night);
  oval(0, 0, r, r, warm, 4.33);
  oval(-0.52 * r, -0.61 * r, 12, 9, '#aaf3ff70');
}
export function mosaic({
  stroke: touch,
  c,
  t,
  a,
  b,
  d,
  lightBands,
  wash,
  lightLevel,
  inflect,
  colors,
  oval,
  gradient,
  w,
  h,
}) {
  c.rotate(0.079 * t + 0.13 * wash[1]);
  const dx = 231 + 19 * sin(0.31 * t) + 21 * wash[2];
  const g = gradient(-112, 0, 114, 0, colors[0] + '8f', colors[1] + 'a2', colors[2] + 'a4');
  const path =
    MIDWINTER_QA && Number.isFinite(window.testPassage) ? window.testPassage : t * 0.172 + 0.45 * a[11][0];
  const scroll = Math.floor(path);
  const radius = Math.hypot(w, h) * 1.14 + dx;
  const n = Math.ceil(radius / (0.866 * dx)) + 1;
  for (let y = -n; y <= n; y++)
    for (let x = -n; x <= n; x++) {
      const k = abs((x + scroll) * 71 + y * 29) % 512;
      const cx = dx * (x + (y % 2) * 0.5 - frac(path)),
        cy = dx * 0.866 * y;
      if (cx * cx + cy * cy > radius * radius) continue;
      c.save();
      c.translate(cx, cy);
      const lag = Math.hypot(cx, cy) / radius;
      c.rotate(0.3 * sin(t * 0.58) + 0.045 * inflect[2] + 0.125 * touch.part(1, lag, k * 0.381) * cos(k));
      const color = hue(53 * k + 0.61 * cx + 0.21 * cy + 18 * t + 71 * d[k][1]);
      const close = touch.part(0, lag, k * 0.38);
      const r = 56 + 17 * lightBands[k % 12] + 4 * a[k][1];
      for (let j = 0; j < 6; j++) {
        c.rotate(PI / 3);
        const reach = r * (0.87 + 0.133 * close * cos(j * 2.094 + k));
        oval(reach, 0, r, r * 0.48, g);
        oval(reach, 0, r, r * 0.48, color, 2.32);
        oval(r * 1.14, 0, r * 0.48, r * 0.29, warm, 1.6 + 2 * lightLevel[2]);
        oval(r * 1.89, 13 * touch.part(2, lag, j / 6), 8 + 6 * abs(b[k][1]), 8, colors[j % 3], 2.32);
      }
      const dot = 17 + 3 * close + 23 * lightLevel[0];
      oval(0, 0, dot, dot, night);
      oval(0, 0, dot, dot, color, 5.1);
      oval(0, 0, dot * 0.5, dot * 0.5, warm);
      c.restore();
    }
}

// Julia and Lava each reuse a small software buffer. Allocate scene-specific
// data only in the scene that owns it.
const frames = new WeakMap();
function raster(id) {
  if (!frames.has(id)) {
    const canvas = document.createElement('canvas');
    canvas.width = 416;
    canvas.height = 234;
    const ctx = canvas.getContext('2d');
    frames.set(id, {
      canvas,
      ctx,
      image: ctx.createImageData(canvas.width, canvas.height),
    });
  }
  return frames.get(id);
}
export function julia({ stroke: touch, c, t, v, a, b, d, lightBands, lightLevel, wash, inflect, w, h }) {
  const state = raster(a);
  const { canvas, ctx, image } = state;
  const o = (state.orbit ??= orbit(spiral(v)));
  const { u, v: imag, k } = o,
    data = image.data;
  const phase =
    MIDWINTER_QA && Number.isFinite(window.testPassage)
      ? window.testPassage
      : frac(0.253 * t + 0.41 * d[0][1]);
  const angle = 0.035 * t + 0.16 * wash[1] + 0.43 * a[0][2] + 0.31 * v[8];
  const scale = 0.00039 * Math.exp(-0.135 * v[6] - 0.064 * wash[2]);
  const dx = scale * cos(angle),
    dy = scale * sin(angle);
  const cx = 21 * v[4] + 11 * cos(0.128 * t + b[33][0]);
  const cy = 17 * v[5] + 12 * sin(0.11 * t + inflect[0] * 0.33);
  // Interpolate the palette at fractional escape depth. Integer bands
  // would pop when a new set of orbit coordinates takes over.
  const lastDepth = 41;
  const palette = (state.palette ??= new Float32Array((lastDepth * 4 + 2) * 3));
  for (let i = 0; i < palette.length / 3; i++) {
    const z = i / 4;
    const hue = 0.47 * z - 0.38 * t + 0.56 * wash[0] + 0.32 * d[5][1];
    const energy =
      (0.48 +
        0.17 * cos(z * 0.93 - 0.67 * t) +
        0.22 * lightLevel[2] +
        0.17 * lightBands[5] +
        0.26 * lightLevel[0]) *
      (1 - 0.68 * smooth(27, 40, z));
    for (let j = 0; j < 3; j++) palette[3 * i + j] = 9 + (111 + 103 * cos(hue + 2.094 * j)) * energy;
  }
  const point = [0, 0];
  let j = 0;
  // Move only the orbit traps. Sample once per row, leaving the
  // recurrence and the seamless dive unchanged.
  for (let row = -117; row < 117; row++) {
    const u0 = (row + 117) / 234;
    const circle = 0.41 - 0.021 * touch.part(0, u0, 0.46 * u0);
    const trace = 0.018 * touch.part(1, u0, u0) + 0.021 * touch.part(2, u0, u0 * 2) * sin(11 * u0);
    for (let col = -208; col < 208; col++) {
      dive(o, phase, dx * (col + cx) - dy * (row + cy), dy * (col + cx) + dx * (row + cy), point);
      let x = point[0],
        y = point[1],
        depth = -k * phase,
        trap = 1,
        axis = 1,
        r = 0;
      for (let i = 0; i < 49; i++) {
        const p = x + 0.5 * u,
          q = y + 0.5 * imag;
        r = p * p + q * q;
        if (r > 64) break;
        const window = 0.39 * (1 - smooth(0, 4, depth) + smooth(32, 42, depth));
        trap = Math.min(trap, abs(r - circle) + window);
        axis = Math.min(axis, abs(q - trace) + window);
        const next = x * (u + x) - y * (imag + y);
        y = x * (imag + y) + y * (u + x);
        x = next;
        depth++;
      }
      const index =
        4 *
        Math.min(lastDepth, Math.max(0, depth + 1 - Math.log2(Math.max(1, 0.5 * Math.log(Math.max(1, r))))));
      const start = Math.floor(index),
        f = index - start;
      const filaments = (0.63 + 0.53 * lightLevel[1]) * Math.exp(-38 * trap),
        shine = Math.exp(-47 * axis);
      const i = 3 * start;
      data[j++] = palette[i] * (1 - f) + palette[i + 3] * f + 54 * filaments + 85 * shine;
      data[j++] = palette[i + 1] * (1 - f) + palette[i + 4] * f + 102 * filaments + 52 * shine;
      data[j++] = palette[i + 2] * (1 - f) + palette[i + 5] * f + 119 * filaments + 127 * shine;
      data[j++] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const unit = Math.max(w, (h * 16) / 9) * 1.26;
  c.drawImage(canvas, -unit, (-unit * 9) / 16, 2 * unit, (unit * 9) / 8);
}
export function eclipse({
  stroke: touch,
  t,
  c,
  oval,
  spot,
  a,
  b,
  d,
  lightBands,
  lightLevel,
  wash,
  punch,
  inflect,
  colors,
}) {
  const r = 246 + 24 * wash[2];
  spot(0, 0, 713, colors[2] + '99');
  c.rotate(0.081 * t);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) {
    c.rotate(TAU / 12);
    for (let j = 0; j < 23; j++) {
      const k = 23 * i + j;
      const x =
        327 +
        49 * touch.part(0, j / 23, i / 12) +
        176 * lightBands[i] +
        77 * cos(2.7 * i + 0.48 * t) +
        129 * a[k][1] +
        28 +
        57 * (i % 2 ? 1 : -1) * (punch[0] - 0.5);
      const y = 117 + 42 * touch.part(1, j / 23, i / 12) + 83 * b[k][0] + 31 * inflect[1];
      c.beginPath();
      c.moveTo(r * 0.73, -76);
      c.bezierCurveTo(x, -y, x + 119 * d[k][2], y + 51 * touch.part(2, j / 23, i / 12), r * 0.77, 71);
      line(c, colors[(j / 8) | 0] + '85', 0.91 + 1.38 * lightLevel[2]);
    }
  }
  c.globalCompositeOperation = 'source-over';
  spot(0, 0, r * 1.48, '#ffffa8dc');
  oval(0, 0, r, r, colors[2]);
  oval(0, 0, r, r, warm, 7.14);
  spot(r * cos(t * 0.17), r * sin(t * 0.17), 156, '#fffde3d8');
  oval(16 * cos(0.33 * t), 15 * sin(0.26 * t), r - 3, r - 3, '#040716');
}
export function vitrail({
  stroke: touch,
  c,
  t,
  lightBands,
  a,
  b,
  d,
  oval,
  colors,
  wash,
  lightLevel,
  inflect,
  w,
  h,
  design,
}) {
  const { petals, twist, tips } = tracery(design);
  const distance = Math.hypot(w, h) * 1.38;
  // Tie the ring index to the very same continuous zoom as its radius.
  const zoom = t * 0.37;
  for (let j = 12; j >= 0; j--) {
    const q = (j + frac(zoom)) / 13;
    const r = distance * Math.pow(q, 2.16);
    c.save();
    c.translate(98 * cos(0.24 * t + 2 * q), 64 * sin(0.36 * t + 3 * q));
    c.rotate(twist * (0.106 * t + q * (1.17 + 0.16 * wash[1])) + 0.21 * sin(12 * q + 0.075 * inflect[0]));
    c.globalAlpha = smooth(0, 0.147, q) * (1 - smooth(0.917, 1, q));
    for (let i = 0; i < 12; i++) {
      const k = i + 12 * ((j - Math.floor(zoom) + 1024) & 15);
      const seat = i / 12;
      // Start in the nearest complete window. The two sides of the
      // same flourish travel towards the rim and the vanishing point.
      const lag = 1.55 * abs(q - 0.355);
      const sweep = touch.part(1, lag, seat);
      const y = r * (0.144 + 0.017 * touch.part(2, q, seat) + 0.061 * lightBands[i] + 0.013 * d[k][0]);
      c.rotate(TAU / 12);
      c.beginPath();
      c.moveTo(1.13 * r, -r * 0.311);
      c.lineTo(1.13 * r, r * 0.311);
      c.quadraticCurveTo(
        (0.156 + 0.044 * touch.part(0, lag, seat)) * r,
        0.117 * r * sweep,
        1.13 * r,
        -0.311 * r
      );
      fill(c, colors[k % 3] + 'a0', night, 4);
      oval(r, 0, r * 0.22, y * 0.85, night);
      oval(r, 0, r * 0.216, y * 0.81, warm, 2);
      for (let l = 0; l < petals; l++) {
        const phi = (l * TAU) / petals + 0.34 * sweep + 0.27 * b[k][3] + 0.42 * wash[3];
        oval(
          r + 0.116 * r * cos(phi),
          y * 0.46 * sin(phi),
          r * (tips ? 0.041 : 0.053),
          y * (0.231 + 0.146 * lightLevel[0]),
          hue(45 * i + 21 * t + 81 * a[k][0])
        );
      }
      oval(r, 0, y * 0.286, y * 0.286, colors[2], 3 + 2 * lightLevel[2]);
    }
    c.restore();
  }
}
export function mirage({
  stroke: touch,
  c,
  t,
  w,
  h,
  rect,
  oval,
  line,
  spot,
  a,
  b,
  d,
  lightBands: m,
  lightLevel,
  wash,
  punch,
  inflect,
  gradient,
  colors,
}) {
  const x = w * 1.31,
    y = h * 1.39;
  const moon = -156 + 46 * sin(0.34 * t) + 61 * wash[1];
  const moonY = -164 + 27 * cos(0.19 * t);
  const r = 154 + 17 * lightLevel[0] + 14 * wash[2];
  rect(-x, -y, x * 2, y + 61, gradient(0, -y * 0.76, 0, 73, night, colors[1], colors[2], warm));
  for (let i = 0; i < 314; i++)
    oval(x * a[i][1], -y * abs(d[i][1]), 1.87 + 1.31 * m[i % 12], 1.82, '#ffffffad');
  spot(moon, moonY, 274, warm + '85');
  c.save();
  c.translate(moon, moonY);
  c.rotate(0.39 + 0.093 * wash[0] + 0.077 * touch.swing(0));
  oval(0, 0, r * 1.53, r * 0.286, colors[0], 14, PI, TAU);
  oval(0, 0, r, r, gradient(-r, r, r, -r, night, colors[1], warm));
  for (let i = 0; i < 12; i++)
    oval(0, 0, r * (1.23 + i * 0.031), r * (0.219 + 0.0061 * i), i % 3 ? colors[0] : warm, 2, 0, PI);
  c.restore();
  oval(281, -152, 62, 62, gradient(219, -113, 324, -197, night, colors[0]));
  for (let j = 0; j < 2; j++) {
    c.beginPath();
    c.moveTo(-x, 83);
    for (let i = 0; i <= 164; i++) {
      const q = i / 82 - 1;
      const k = i + 161 * j;
      c.lineTo(
        q * x,
        51 -
          (42 + 84 * b[k][0] + 79 * (1 + sin(12 * q + t * 0.17 + j))) * abs(q) * (1 - j * 0.37) -
          26 * m[i % 12]
      );
    }
    c.lineTo(x, 83);
    fill(c, j ? night : '#371f60');
  }
  rect(-x, 61, 2 * x, y, gradient(0, 61, 0, y, colors[1], '#131147', '#050728'));
  for (let i = 0; i < 482; i++) {
    const v = frac(t * 0.169 + i * 0.618);
    const px = moon + 57 * touch.part(1, v, b[i][2]) + 143 * b[i][2] + v * 112 * cos(47 * v + t + i);
    const width = 43 + 63 * abs(a[i][1]) + 43 * m[i % 12];
    const py =
      61 +
      (y + 42 * touch.part(0, v, b[i][2])) * v * v +
      (11 * touch.part(2, v, b[i][1]) + 7 * punch[2]) * sin(35 * v);
    c.globalAlpha = (0.31 + 0.36 * d[i][3] + 0.26 * lightLevel[3]) * (1 - v);
    line(px - width, py, px + width, py, i % 2 ? warm : colors[2], 2.57 + v * 3.71);
    const small = 312 + 91 * a[i][0] + inflect[0] * 64 * v;
    line(small - width * 0.4, py, small + width * 0.4, py, colors[0], 1.8 + v * 4.31);
  }
}
export function trefoil({ stroke: touch, c, t, a, b, d, m, oval, wash, punch, inflect, spot }) {
  const beads = [];
  const tilt = 0.38 * sin(0.21 * t) + 0.34 * wash[1];
  c.rotate(0.16 * t);
  spot(0, 0, 471, '#522bc953');
  for (let i = 0; i < 486; i++) {
    const u = (i * TAU) / 486,
      q = 3 * u + 0.21 * t;
    const lag = 0.5 - 0.5 * cos(u),
      loop = u / TAU;
    const r = 244 + (119 + 21 * touch.part(0, lag, loop) + 21 * wash[2]) * cos(q);
    const z = (118 + 26 * touch.part(1, lag, loop)) * sin(q) + 11 * d[i][0];
    const x = r * cos(2 * u),
      y = r * sin(2 * u);
    const size =
      53 + 7 * touch.part(2, lag, loop) + 9 * m[i % 12] + 7 * a[i][3] + 13 * punch[0] * cos(4 * u + t);
    beads.push({ x, y: y * cos(tilt) - z * sin(tilt), z: z * cos(tilt) + y * sin(tilt), size, i });
  }
  for (const { x, y, i, size } of beads.sort((q, r) => q.z - r.z)) {
    const hueAt = (360 * i) / 486 + 27 * t + 17 * b[i][1];
    oval(x, y, size, size, hue(hueAt, 34));
    oval(x - size * 0.17, y - size * 0.19, size * 0.72, size * 0.74, hue(hueAt + 43, 56));
    oval(x - size * 0.3, y - size * 0.31, size * 0.34, size * 0.42, hue(hueAt + 81, 76));
    if (i % 9 === 0) oval(x, y, size, size, warm, 2.91 + 1.73 * inflect[0]);
  }
}
export function harmonograph({ stroke: touch, c, t, a, b, d, colors, m, spot, meter, wash, punch, inflect }) {
  c.rotate(0.088 * t + 0.23 * wash[1]);
  spot(0, 0, 396, colors[1] + '42');
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) {
    const phase = (i - 6) * (0.131 + 0.041 * wash[3]) + 0.063 * a[i][1];
    for (let j = 0; j < 12; j++) {
      c.beginPath();
      for (let l = 0; l <= 24; l++) {
        const age = (j + l / 24) / 12;
        const q = t * 0.67 + phase - TAU * age + 0.043 * touch.part(1, age, i / 12);
        const r =
          232 - 25 * touch.part(0, age, i / 12) + 43 * sin(3 * q + 0.16 * t) + 21 * b[i][2] + 32 * punch[0];
        const y =
          128 + 23 * touch.part(2, age, i / 12) + 42 * d[i][3] + 41 * meter.ago(i, Math.floor(121 * age));
        const x = r * cos(q * 2) + y * cos(5 * q + 0.23 * t + phase + 0.26 * inflect[1]);
        const h = r * sin(q * 2) - y * sin(5 * q + 0.23 * t + phase);
        c.lineTo(x, h);
        if (!j && !l) spot(x, h, 33 + 21 * m[i], colors[i % 3] + '8c');
      }
      line(c, hue(i * 28 + 17 * t, 51, (12 - j) * 0.044), 2.21 + 3.71 * m[i]);
    }
  }
}
export function bloom({
  stroke: touch,
  c,
  t,
  a,
  b,
  d,
  lightBands,
  gradient,
  oval,
  spot,
  lightLevel,
  wash,
  inflect,
  colors,
}) {
  c.rotate(0.16 * t + 0.21 * wash[1]);
  spot(0, 0, 452, colors[1] + '5c');
  const start = Math.floor(t * 0.039 * 233);
  for (let i = 232; i >= 0; i--) {
    const j = (((i - start) % 233) + 233) % 233;
    const q = (i + frac(t * 0.039 * 233)) / 233;
    const k = Math.sqrt(q);
    const r = k * 281;
    const scale = smooth(0, 0.08, q) * (1 - smooth(0.856, 1, q));
    const petal = j * 0.382;
    const flex = 1 + 0.109 * touch.part(0, q, petal) * cos(6.28 * q);
    const extent = flex * (73 + k * 117 + 42 * lightBands[j % 12] + 21 * a[j][0]) * scale;
    const width =
      (scale / flex) *
      (29 + 7 * touch.part(2, q, petal) * sin(4 * j) + k * 41 + 13 * lightLevel[1] + 14 * b[j][0]);
    const angle = j * 2.39996 + 0.12 * sin(4.71 * q + t) + 0.077 * inflect[0] * k;
    const h = 149 * k + 15 * t + 36 * d[j][0] + 41 * wash[0];
    c.save();
    c.rotate(angle);
    c.translate(r, 0);
    c.rotate(0.134 * touch.part(1, q, petal) * sin(5.2 * q) + 0.41 * sin(12 * q - t) + 0.18 * lightLevel[0]);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(extent * 0.41, -width, extent * 0.7, -width, extent, 0);
    c.bezierCurveTo(extent * 0.71, width, extent * 0.42, width, 0, 0);
    fill(c, gradient(0, 0, extent, 0, night, hue(h, 42), hue(h + 32, 74)), hue(h, 79), 2.27);
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(0.81 * extent, width * 0.27, extent, 0);
    line(c, '#fffdbc70', 1.8);
    c.restore();
  }
  spot(0, 0, 87, colors[2] + 'df');
  for (let i = 0; i < 81; i++) oval(a[i][2] * 47, d[i][3] * 49, 4, 4, warm);
}
export function lava(frame) {
  const { c, t, w, h, design, v, a, b, d, lightBands, lightLevel, punch, wash } = frame;
  const plan = circulation(design);
  const state = raster(a);
  const { canvas, ctx, image } = state;
  const width = canvas.width,
    height = canvas.height;
  const grid = (state.grid ??= new Float32Array(width * height));
  grid.fill(0);
  for (let i = 0; i < 21; i++) {
    const field = i % 3 === 0 ? a : i % 3 === 1 ? b : d;
    const [u, q, z, breathe] = waxDrop(plan, t, field[i], i, v, frame, (state.drop ??= []), frame.stroke);
    const x = width * 0.5 + 339 * (u - 0.5);
    const y = height * 0.5 - 254 * (q - 0.5);
    const r =
      20 + 7 * lightBands[i % 12] + 2.8 * d[i][3] + 3.1 * lightLevel[i % 4] + 6.1 * breathe + 8.9 * (z - 0.5);
    // A squeezed drop widens across its waist. Each constituent
    // ellipse keeps its area even when the drops merge.
    const squeeze = 1 + 0.16 * punch[i % 4];
    const rx = r * squeeze,
      ry = r / squeeze;
    const xx = 1 / (rx * rx),
      yy = 1 / (ry * ry);
    for (let row = Math.max(1, Math.floor(y - 1.5 * ry)); row < Math.min(height - 1, y + 1.5 * ry); row++) {
      const dy = (row - y) ** 2 * yy;
      for (let j = Math.max(1, Math.floor(x - 1.5 * rx)); j < Math.min(width - 1, x + 1.5 * rx); j++) {
        const f = Math.max(0, 1 - 0.47 * ((x - j) ** 2 * xx + dy));
        grid[row * width + j] += f * f;
      }
    }
  }
  const data = image.data;
  for (let i = 0; i < grid.length; i++) {
    const g = grid[i];
    if (g < 0.183) {
      data[i * 4 + 3] = 0;
      continue;
    }
    const n = grid[i + 1] + grid[i + width] - grid[i - 1] - grid[i - width];
    const shade = 126 + 81 * Math.max(-1, Math.min(1, n * 12)) + 43 * Math.exp(-7 * (g - 0.18));
    for (let j = 0; j < 3; j++)
      data[4 * i + j] = shade * (0.66 + 0.49 * sin(j * 2.091 + 4.6 * g + 0.41 * t + 1.73 * wash[0]));
    data[i * 4 + 3] = Math.min(255, 2217 * (g - 0.183));
  }
  ctx.putImageData(image, 0, 0);
  const r = Math.min(w, (h * 16) / 9) * 1.16;
  c.drawImage(canvas, -r, (-r * 9) / 16, r * 2, (r * 9) / 8);
}
