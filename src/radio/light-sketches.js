import { TAU, smooth, mix } from '../random.js';
import { circulation, waxDrop } from './wax.js';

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

export { agate } from './marbling.js';
export { julia } from './seahorse-paper.js';
export { iris } from './iris-paper.js';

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

// Lava reuses a small software buffer.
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

export { vitrail } from './vitrail-sketch.js';

// A tall ship for the postcard, seen from the side. The way goes from -1, bow
// to the left, to 1, bow to the right.
function rigger(c, x, y, size, turn, light, dark, way) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(size * (way < 0 ? -1 : 1) * Math.max(0.25, abs(way)), size);
  c.beginPath();
  c.moveTo(-60, -26);
  c.lineTo(-44, -26);
  c.lineTo(-40, -13);
  c.lineTo(40, -13);
  c.lineTo(66, -21);
  c.quadraticCurveTo(52, 10, 30, 12);
  c.lineTo(-40, 12);
  c.quadraticCurveTo(-56, 4, -60, -26);
  fill(c, dark, warm, 1.5);
  for (const [mast, tall] of [
    [-34, 0.78],
    [2, 1],
    [34, 0.88],
  ])
    for (let k = 0; k < 3; k++) {
      const foot = -20 - 34 * k * tall,
        head = foot - 30 * tall,
        wide = (17 - 3.4 * k) * tall;
      c.beginPath();
      c.moveTo(mast - wide, foot);
      c.quadraticCurveTo(mast - wide + 9, (foot + head) / 2, mast - wide * 0.8, head);
      c.lineTo(mast + wide * 0.8, head);
      c.quadraticCurveTo(mast + wide + 13, (foot + head) / 2, mast + wide, foot);
      fill(c, light, dark, 1);
    }
  c.restore();
}

// The ring of the planet comes down into the lake. The ship sails up it, goes
// round behind the planet and comes home over the water.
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
  gradient,
  colors,
}) {
  const x = w * 1.31,
    y = h * 1.39,
    shore = 61;
  const r = 150 + 9 * lightLevel[0],
    px = -90 + 14 * wash[1],
    py = -98,
    tilt = 0.16 + 0.03 * touch.swing(0);
  // The road of the ship: a turn round the ring, then a loop over the lake.
  const go = frac(t / 44 + 0.06),
    onRing = go > 0.2 && go < 0.72;
  const wheel = (angle, k) => {
    const ex = r * k * cos(angle),
      ey = r * k * 0.42 * sin(angle);
    return [px + ex * cos(tilt) - ey * sin(tilt), py + ex * sin(tilt) + ey * cos(tilt)];
  };
  const turn = PI * 0.4 - ((go - 0.2) / 0.52) * PI * 1.8;
  const behind = onRing && sin(turn) < 0;
  const tack = (v) => Math.max(-1, Math.min(1, 4 * v));
  const boat = () => {
    if (onRing) {
      const [sx, sy] = wheel(turn, 1.75);
      rigger(c, sx, sy, 0.66 + 0.26 * sin(turn), tilt + 0.1 * sin(3 * t), warm, '#43201a', tack(sin(turn)));
      return;
    }
    const q = go < 0.2 ? (go + 0.28) / 0.48 : (go - 0.72) / 0.48;
    const near = sin(PI * q),
      [ax, ay] = wheel(PI * 0.6, 1.75),
      [bx, by] = wheel(PI * 0.4, 1.75);
    const sx = ax + (bx - ax) * q + 330 * sin(TAU * q),
      sy = mix(ay + (by - ay) * q, 225, near ** 0.7);
    const size = 0.9 + 1.05 * near,
      way = tack(cos(TAU * q));
    c.globalAlpha = 0.3;
    c.save();
    c.translate(0, 2 * (sy + 11 * size));
    c.scale(1, -1);
    rigger(c, sx, sy, size, 0, colors[2], night, way);
    c.restore();
    c.globalAlpha = 1;
    rigger(c, sx, sy, size, 0.03 * sin(1.3 * t), warm, '#43201a', way);
  };
  rect(-x, -y, x * 2, y + shore, gradient(0, -y * 0.76, 0, 73, night, colors[1], colors[2], warm));
  for (let i = 0; i < 314; i++)
    oval(x * a[i][1], -y * abs(d[i][1]), 1.87 + 1.31 * m[i % 12], 1.82, '#ffffffad');
  oval(330, -205, 44, 44, gradient(290, -170, 370, -240, night, colors[0]));
  for (let j = 0; j < 2; j++) {
    c.beginPath();
    c.moveTo(-x, 83);
    for (let i = 0; i <= 164; i++) {
      const q = i / 82 - 1;
      const k = i + 161 * j;
      c.lineTo(
        q * x,
        51 - (42 + 84 * b[k][0] + 79 * (1 + sin(12 * q + j))) * abs(q) * (1 - j * 0.37) - 9 * m[i % 12],
      );
    }
    c.lineTo(x, 83);
    fill(c, j ? night : '#371f60');
  }
  spot(px, py, 290, warm + '85');
  const hoop = (from, to) => {
    c.save();
    c.translate(px, py);
    c.rotate(tilt);
    for (let i = 0; i < 14; i++) {
      const k = r * (1.36 + i * 0.058);
      oval(0, 0, k, k * 0.42, i === 9 ? night : i % 3 ? colors[0] : warm, 7 + 5 * m[i % 12], from, to);
    }
    c.restore();
  };
  hoop(PI, TAU);
  if (behind) boat();
  oval(px, py, r, r, gradient(px + r, py - r, px - r, py + r, warm, colors[2], colors[1], night));
  hoop(0, PI);
  rect(-x, shore, 2 * x, y, gradient(0, shore, 0, y, colors[1], '#131147', '#050728'));
  for (let i = 0; i < 420; i++) {
    const v = frac(t * 0.09 + i * 0.618);
    const at = (i % 3 ? px + 190 * b[i][2] : x * a[i][1]) + v * 60 * cos(9 * v + t + i);
    const width = 30 + 63 * abs(a[i][1]) + 43 * m[i % 12];
    const low = shore + (y + 42 * touch.part(0, v, b[i][2])) * v * v + (5 + 7 * punch[2]) * sin(35 * v);
    c.globalAlpha = (0.26 + 0.3 * d[i][3] + 0.26 * lightLevel[3]) * (1 - v);
    line(at - width, low, at + width, low, i % 2 ? warm : colors[i % 3 ? 2 : 0], 2.2 + v * 3.4);
  }
  c.globalAlpha = 1;
  if (!behind) boat();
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
