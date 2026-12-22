import { garden } from './calyx-paper.js';
import * as wonders from './wonders/paper/index.js';
import * as afterimages from './afterimages-sketches.js';
import * as abstracts from './light-sketches.js';
import { tesla } from './tesla-paper.js';
import { cymatics } from './cymatics-paper.js';
import { eclipse } from './eclipse-paper.js';
import * as reef from './reef-sketches.js';
import { medusa } from './medusa-paper.js';
import {
  concourse,
  roost,
  chimes,
  shoaling,
  chimePitch,
  valley,
  winding,
  caravan,
  satellites,
  transit,
} from './encounters.js';
import { silks } from './silks-sketch.js';
import { TAU, smooth, clamp, mix } from '../random.js';

const { sin, cos, abs, PI } = Math;
const ivory = '#ffe8be',
  gold = '#ecac54',
  ink = '#0b1024';
const frac = (x) => x - Math.floor(x);
function orrery({ stroke: touch, c, t, m, v, oval, line, spot, rect, bead, a, b, d, colors }) {
  const tilt = 0.38 + 0.13 * v[5];
  spot(0, 0, 467, '#54578d4f');
  oval(0, 202, 327, 119, '#2b253c');
  for (let i = 0; i < 3; i++) oval(0, 203 + i * 13, 318 - i * 68, 112 - i * 21, gold, 5);
  rect(-22, 0, 44, 213, '#ad763f');
  c.translate(0, -56);
  for (let i = 0; i < 9; i++) {
    const r = 129 + i * 68;
    const k = (t * 57) / r + i * 2.4 + 0.8 * a[i][0] + 0.036 * m[i] + 0.085 * touch.part(1, i / 9, i * 0.38);
    // The orbit, brass arm and planet tip together. Let a high
    // note run from the inner orbits to the outer rings.
    const lag = i / 9;
    const plane = tilt + 0.078 * touch.part(2, lag, k / TAU) + 0.024 * touch.at(2, lag, 1);
    const y = plane * r * sin(k);
    oval(0, 15, r, plane * r, '#edbc7966', 2);
    line(0, 15, r * cos(k), 15 + y, '#9d673e', 3);
    const h = -46 + 41 * b[i][2] - 29 * touch.part(i % 3, i / 9, k / TAU);
    line(r * cos(k), 15 + y, r * cos(k), h + y, gold, 2);
    bead(r * cos(k), h + y, 25 + 11 * d[i][1], colors[i % 3]);
  }
  spot(0, 0, 182, '#ff8b36ac');
  bead(0, 0, 67, '#ffb626');
  for (let i = 0; i < 6; i++)
    oval(0, 0, 75, 4 + 69 * abs(sin(0.52 * t + (PI * i) / 6 + 0.48 * touch.at(i % 3, i / 6))), ivory, 1);
}
function pulsar({ stroke: touch, c, t, m, v, oval, spot, strip, cache, a, b, d, colors }) {
  // The three images of the disk carry the same three spectra. Fit
  // one to each orbit after the music has moved it. The margin beyond
  // either end keeps the round line caps clear of the repeat seam.
  const gas = (cache.gas ??= colors.map((color) => strip(960, colors[1], color, ivory, colors[2])));
  c.imageSmoothingEnabled = false;
  c.rotate(0.38 * v[5]);
  spot(0, 0, 526, colors[0] + '42');
  const tilt = 0.193 + 0.062 * v[4] + 0.039 * sin(t * 0.19);
  // Far face, inverted underside, then the direct view of approaching
  // and receding gas. Only the two distant images fall behind the shadow.
  for (let j = 0; j < 3; j++) {
    if (j === 2) {
      spot(0, 0, 211, colors[2] + '96');
      oval(0, 0, 146, 146, '#010310');
      oval(0, 0, 147, 147, ivory, 2.3);
      oval(0, 0, 152, 152, colors[1] + '81', 4);
    }
    for (let i = 0; i < 126; i++) {
      const r = 191 + 4.9 * i - 11 * touch.part(0, 1 - i / 126, i / 28) + 7 * a[i][0] + 4 * m[i % 12];
      const h = j === 0 ? 163 + 0.17 * r + 19 * b[i][1] : j === 1 ? 143 + 0.089 * r + 6 * b[i][2] : r * tilt;
      const width = j === 1 ? 146 + 0.31 * (r - 146) : r;
      const start = j === 0 ? PI : 0;
      const z =
        0.19 * touch.part(1, 1 - i / 126, i / 31) +
        0.147 * touch.part(2, i / 126, i / 12) -
        t * (0.28 + 48 / r) +
        i * 2.41 +
        d[i][1];
      const f = (0.5 + 0.5 * cos(z)) * PI * 0.76 + start;
      const strength = (j === 1 ? 0.38 : 1) * (0.92 - 0.0058 * i);
      const glint = gas[j === 2 ? 0 : i % 3](width);
      c.globalAlpha = strength * 0.19;
      oval(0, 0, width, h, glint, 2.1, start, start + PI);
      c.globalAlpha = strength;
      oval(0, 0, width, h, glint, 1.87 + 2.43 * m[i % 12], f, f + 0.48 + 0.21 * d[i][2]);
    }
    c.globalAlpha = 1;
  }
}
function rings({ stroke: touch, c, t, m, v, a, b, d, oval, spot, gradient, colors, design }) {
  const route = satellites(design);
  function moon(small, near) {
    const [x0, y0, z, r0] = transit(route, t, small);
    if (!r0 || near !== z > 0) return;
    const scale = 116 / (1 - 0.047 * z);
    const x = x0 * scale,
      y = (route.side * 0.214 * z - y0 * 0.976) * scale,
      r = r0 * scale;
    c.save();
    oval(
      x,
      y,
      r,
      r,
      gradient(x - r, y - r, x + 0.87 * r, y + 0.18 * r, '#fff7d6', '#a39284', '#252345', '#080d24')
    );
    c.clip();
    for (let i = 0; i < 33; i++) {
      const h = x + r * 0.931 * cos(i * 1.781) * frac(i * 0.791),
        k = y + r * 0.86 * sin(i * 4.387);
      const size = r * (0.015 + 0.133 * frac(i * 0.469));
      oval(h, k, size, size, '#24142475');
      oval(h, k, size, size, '#ffdfaf70', 0.7 + 0.63 * m[i % 12], 0.1, 1.84);
    }
    c.restore();
  }
  c.rotate(-0.32 + 0.29 * v[7]);
  moon(false, false);
  moon(true, false);
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 143; i++) {
      const r =
        342 +
        i * 2.4 +
        8 * touch.part(0, i / 143, i / 43) +
        5 * touch.part(2, i / 143, i / 16) +
        1.3 * d[i][3] +
        0.65 * m[i % 12];
      if (r > 491 && r < 524) continue;
      const half = route.side > 0 ? 1 - j : j;
      oval(0, 0, r, r * 0.214, i % 5 ? colors[i % 3] + 'b6' : ivory, 1.57, PI * half, PI * (1 + half));
    }
    if (j) break;
    spot(0, 0, 372, colors[0] + '86');
    c.save();
    oval(0, 0, 256, 256, colors[0]);
    c.clip();
    for (let i = 0; i < 94; i++) {
      const y = i * 5.5 - 266 + 12 * touch.part(1, i / 94, i / 31);
      oval(0, y - 81, 324, 111 + 6 * a[i][0], i % 2 ? colors[1] + 'b2' : ivory + '7a', 3.4, 0, PI);
      if (i % 3 === 0) oval(196 * sin(t * 0.16 + 1.93 * i), y, 33 + 19 * b[i][2], 3, colors[2] + '99');
    }
    const phase = route.longitude + 0.137 * t;
    const width = route.width * 257;
    const h = -route.latitude * 256;
    const x = -Math.sqrt(256 ** 2 - h * h) * sin(phase);
    if (cos(phase) > 0) {
      c.save();
      c.translate(x, h);
      c.scale(1.7 * cos(phase), 1);
      c.globalAlpha = smooth(0, 0.31, cos(phase));
      for (let j = 13; j >= 1; j--) {
        const r = width * (0.072 * j + 0.023 * d[j][2]);
        const cloud = j === 10 || j === 7 ? ivory : j < 8 ? '#ba543c' : colors[j % 3] + '9c';
        oval(0, 0, r, r, cloud);
      }
      for (let i = 0; i < 106; i++) {
        const q = i / 106,
          u = q * width,
          angle = route.circulation * (23 * q + t * 0.17);
        oval(u * cos(angle), u * sin(angle), 2.41 + 2 * a[i][0], 1.69, ivory + '9a');
      }
      c.restore();
    }
    oval(
      0,
      0,
      256,
      256,
      gradient(-246, -98 * route.side, 237, 74 * route.side, '#ffdc9661', '#2b265338', '#070e2bf6')
    );
    c.restore();
  }
  moon(true, true);
  moon(false, true);
}
function stardust({ stroke: touch, c, t, m, v, a, b, d, rect, spot, colors }) {
  c.rotate(0.36 * v[7]);
  c.scale(1, 0.69 + 0.16 * v[5]);
  c.rotate(0.067 * t + 0.4 * v[4]);
  c.globalCompositeOperation = 'lighter';
  const arms = 3 + Math.round(v[8]);
  for (let i = 0; i < 7232; i++) {
    const j = i & 511;
    const seat = (i % arms) / arms,
      f = frac(i * 0.4787);
    const r = 705 * f * (1 - 0.06 * touch.part(0, f, seat));
    const q =
      (TAU * (i % arms)) / arms +
      0.0064 * r +
      0.074 * touch.part(1, f, seat) +
      0.034 * touch.part(2, f, seat) * d[j][1] +
      0.189 * a[j][0] +
      0.073 * d[j][2];
    const s = 2.17 + 1.51 * b[j][0] + m[i % 12] * 1.63;
    rect(r * cos(q) + 62 * b[j][2], r * sin(q) + 57 * d[j][1], s, s, colors[i % 3] + 'b7');
  }
  spot(0, 0, 296, colors[2] + '99');
  spot(0, 0, 127, ivory);
}
function redshift({
  stroke: touch,
  c,
  w,
  t,
  m,
  v,
  a,
  b,
  d,
  design,
  punch,
  tideOut,
  line,
  oval,
  spot,
  colors,
}) {
  const { hall, twist, fold, tilt, side, speed } = concourse(design);
  if (hall === 1) {
    c.save();
    const x = side * w * (0.92 + 0.11 * sin(0.14 * t));
    const y = -410 * tilt - 135 * cos(0.17 * t);
    const r = Math.min(466, w * 0.54);
    spot(x, y, r * 1.41, colors[0] + 'b7');
    const g = c.createRadialGradient(x - side * r * 0.58, y - r * 0.78, 0, x, y, r);
    g.addColorStop(0, colors[2]);
    g.addColorStop(0.42, colors[1]);
    g.addColorStop(0.974, '#150d35');
    g.addColorStop(1, colors[0]);
    oval(x, y, r, r, g);
    c.translate(x, y);
    c.rotate(-0.25 * side);
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.clip();
    for (let i = 0; i < 73; i++) {
      const h = (i / 36 - 1) * r;
      oval(0, h, 1.29 * r, 0.19 * r, colors[2] + '30', 1.1 + 2.3 * (1 + d[i][0]), 0.03, PI);
    }
    c.restore();
    spot(-x * 0.67, -y * 0.67, 104, colors[2] + '66');
    oval(-x * 0.67, -y * 0.67, 68, 68, '#0c0d26');
    oval(-x * 0.67, -y * 0.67, 68, 68, colors[2], 3.2);
  }
  c.translate(89 * sin(0.31 * t), 68 * cos(0.34 * t));
  c.rotate(0.32 * sin(0.28 * t) + 0.54 * v[4]);
  const rail = t * speed * 0.33;
  const rim = (k, j) => {
    const depth = (k - frac(rail)) / 24;
    const id = (k + Math.floor(rail)) % d.length;
    const z = depth * 115;
    const turn = side * twist * sin(0.19 * t - z * 0.056) + fold * 2.33 * sin(0.29 * t - 0.097 * z);
    const theta = turn + (j * TAU) / 12 + 0.052 * touch.part(1, depth, j / 12);
    const r =
      (61 / (0.005 + depth)) *
      (1 + 0.043 * a[id][0]) *
      (1 -
        0.074 * touch.part(0, depth, j / 12) +
        (j % 2 ? -1 : 1) * (fold + 0.053 * touch.part(2, depth, j / 12)));
    return [r * cos(theta), r * sin(theta)];
  };
  spot(0, 0, 139, colors[1] + '80');
  c.save();
  for (let k = 24; k > 0; k--) {
    const depth = (k - frac(rail)) / 24;
    const r = 61 / (0.005 + depth);
    c.globalAlpha = 1 - smooth(0.41, 0.99, depth);
    const id = (k + Math.floor(rail)) % a.length;
    for (let j = 0; j < 12; j++) {
      const [x, y] = rim(k, j);
      const [u, v] = rim(k, j + 1);
      const [p, q] = rim(k + 1, j);
      const hue = colors[(j + Math.floor(2.5 + 1.8 * b[id][0])) % 3];
      const hit = punch[j % 3];
      line(x, y, p, q, '#142745', r * 0.062);
      line(x, y, p, q, hue + 'c4', r * (0.006 + 0.008 * hit));
      line(x, y, u, v, '#101838', r * 0.071);
      line(x, y, u, v, hue + 'aa', r * (0.006 + 0.012 * m[j]));
      const inset = 0.16 + 0.1 * a[(j + id) % a.length][1];
      line(
        x + (u - x) * inset,
        y + (v - y) * inset,
        x * 0.59 + u * 0.41,
        y * 0.59 + v * 0.41,
        hue,
        r * (0.023 + 0.015 * hit)
      );
      if (hall === 2) {
        const gain = 0.12 + 0.04 * tideOut[j % 4];
        line(x, y, (x + u) * (0.5 + gain), (y + v) * (0.5 + gain), colors[2] + 'a8', r * 0.006);
        line(u, v, (x + u) * (0.5 + gain), (y + v) * (0.5 + gain), colors[2] + 'a8', r * 0.006);
      }
    }
  }
  c.restore();
}

function ocean({ w, h, rect, gradient, spot }) {
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#0a7d964a', '#09334c83', '#0109169a'));
  spot(0.48 * w, -h, 1.28 * h, '#06bdbb64');
}
function shoal(s) {
  ocean(s);
  const { t, c, m, a, b, d, colors, oval, punch, wash, mass } = s;
  const { course, hand, space, tilt, below } = shoaling(s.design);
  c.save();
  c.rotate(tilt);
  c.scale(hand, 1);
  if (course === 1) {
    for (let j = 0; j < 176; j++) {
      const u = frac(0.73317 * j + 0.078 * t + 0.041 * b[j][1]);
      const y = 480 - 960 * u;
      const x =
        (47 + 22 * a[j][0] + 0.048 * abs(y)) * cos(2.31 * j + 0.012 * y - 0.84 * t) +
        36 * sin(0.008 * y + 0.33 * t) +
        16 * d[j][2];
      const r = (2.1 + 6 * frac(0.417 * j) ** 4) * (1 + 0.21 * punch[2]);
      c.globalAlpha = 0.41 * sin(PI * u);
      oval(x, y, r, r * 0.86, '#a6faff', 1.2);
      oval(x + 0.27 * r, y - 0.46 * r, 0.25 * r, 0.21 * r, '#ffffff');
    }
    c.globalAlpha = 1;
  }
  for (let i = 0; i < 976; i++) {
    const j = i & 511;
    const angle = TAU * frac(i * 0.618034) + t * (course ? 0.36 : 0.32) + 0.43 * d[j][0];
    const swim = s.stroke,
      path = 0.5 + 0.49 * cos(angle);
    const dist = 493 + 19 * swim.part(0, path, angle / TAU) + 126 * a[j][1] + 63 * b[j][2];
    const side = i % 2 ? 1 : -1;
    const layer = 0.61 * b[j][0] + 0.59 * d[j][2];
    const ca = cos(angle),
      sa = sin(angle);
    const scale = Math.max(2, 9 + 5.4 * sa + 4 * a[j][2] + 2.6 * m[i % 12] + 1.4 * mass[1]);
    let x, y, dx, dy;
    if (course === 1) {
      const rise = 2 * angle + 1.87 * layer - 0.43 * t;
      const h = 2.24 * layer + 0.66 * sin(rise);
      const radius = dist * 0.61 + 58 * h + 16 * h * h + 70 * space;
      const slope = (58 + 32 * h) * 1.32 * cos(rise);
      const pitch = below ? 0.42 : -0.45;
      x = radius * ca;
      y = radius * sa * pitch - 92 * h;
      dx = slope * ca - radius * sa;
      dy = pitch * (slope * sa + radius * ca) - 121.44 * cos(rise);
    } else if (course === 2) {
      x = side * (273 + space * 106 + dist * 0.52 * ca);
      y = 112 * layer + 94 * sin(2 * angle + 0.24 * t) + 75 * side * sin(0.31 * t + 1.12);
      dx = -side * dist * 0.52 * sa;
      dy = 188 * cos(2 * angle + 0.24 * t);
    } else {
      x = dist * ca + 83 * sin(t * 0.29);
      y = 167 * sin(2 * angle + 0.34 * t) + 151 * layer;
      dx = -dist * sa;
      dy = 334 * cos(2 * angle + 0.34 * t);
    }
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(dy, dx) + 0.29 * a[j][3] + 0.56 * swim.part(1, path, angle / TAU));
    c.scale(scale, scale);
    const flick =
      (0.42 * swim.part(2, path, angle / TAU) + 0.12 + 0.09 * punch[1] + 0.07 * wash[0]) * sin(10 * t + j);
    c.beginPath();
    c.moveTo(0.81, 0);
    c.quadraticCurveTo(0.27, -0.61, -0.69, 0);
    c.lineTo(-1.29, -0.37 + flick);
    c.lineTo(-1.09, flick);
    c.lineTo(-1.29, 0.37 + flick);
    c.lineTo(-0.69, 0);
    c.quadraticCurveTo(0.27, 0.57, 0.81, 0);
    c.fillStyle = !(i % 11) || (course === 2 && side < 0 && i % 6) ? colors[2] : colors[(i >> 1) % 2];
    c.fill();
    if (scale > 12) oval(0.41, -0.05, 0.065, 0.065, '#11233d');
    c.restore();
  }
  c.restore();
}
function murmuration({
  stroke: touch,
  c,
  w,
  h,
  t,
  m,
  a,
  b,
  d,
  gradient,
  oval,
  rect,
  line,
  spot,
  design,
  punch,
  mass,
  tideOut,
}) {
  const { light, flock, sun, lighthouse, speed, season } = roost(design);
  const night = light === 2;
  const sky = night
    ? ['#0a113c', '#584888', '#6dcdcc']
    : light === 1
      ? ['#477eb0', '#e88db4', '#ffebae']
      : ['#622679', '#ec7063', '#ffda77'];
  const sx = sun * 1740,
    sy = night ? -147 : 38;
  const horizon = h * 0.52;
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, horizon, ...sky));
  if (night)
    for (let i = 0; i < 414; i++) {
      const x = (frac(i * 0.7721 + 0.39 * a[i][3]) - 0.5) * 3 * w;
      const y = -h * 1.41 * frac(i * 0.381 + 0.37 * b[i][1]);
      oval(x, y, 1.3, 1.3, '#cbcde9a9');
    }
  spot(sx, sy, 275, night ? '#cffaff51' : '#ffd963ab');
  oval(sx, sy, night ? 69 : 98, night ? 69 : 98, night ? '#c5efff' : ivory);
  if (night && season < 0.35) oval(sx - 44 - 29 * season, sy + 11, 63, 62, '#374673');
  rect(-2 * w, horizon, 4 * w, 2 * h, gradient(0, horizon, 0, h, night ? '#252b59' : '#cf5f52', '#0d1134'));
  const hills = night ? ['#24365f', '#182649', '#101b38', ink] : ['#b4524b', '#753246', '#43213c', ink];
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(-2 * w, horizon);
    for (let j = 0; j < 181; j++) {
      const x = (j / 180 - 0.5) * 4 * w;
      const y = 54 * sin(x * 0.018 + 0.61 * i) + 32 * cos(0.026 * x) + 31 * a[j][1];
      c.lineTo(x, horizon - (127 + y) * (1 - i * 0.239));
    }
    c.lineTo(2 * w, horizon);
    c.closePath();
    c.fillStyle = hills[i];
    c.fill();
  }
  const x0 = lighthouse * 1580;
  if (light > 0) {
    c.save();
    c.translate(x0, horizon);
    c.beginPath();
    c.moveTo(-29, 0);
    c.lineTo(-12, -155);
    c.lineTo(12, -155);
    c.lineTo(29, 0);
    c.fillStyle = ink;
    c.fill();
    oval(0, 0, 126, 33, ink);
    rect(-21, -155, 42, 5, ink);
    rect(-12, -173, 24, 19, ink);
    line(-17, -173, 0, -188, ink, 6);
    line(17, -173, 0, -188, ink, 6);
    const beam = 432 * sin(0.49 * t + 0.43 * season + 0.09 * tideOut[3]);
    c.fillStyle = gradient(0, 0, beam || 1, 0, '#ffc9806e', '#ffc98000');
    c.beginPath();
    c.moveTo(0, -164);
    c.lineTo(beam, -132);
    c.lineTo(beam, -196);
    c.fill();
    spot(0, -164, 51, '#ffd992cf');
    rect(-9, -170, 18, 12, ivory);
    c.restore();
  }
  for (let j = 0; j < 184; j++) {
    const y = frac(j * 0.13441);
    const x = sx + sin(0.91 * t + 0.76 * j) * 61 + 46 * b[j][2];
    line(x - 61, horizon + 333 * y, x + 32, horizon + 333 * y, night ? '#9ac8fc89' : '#ffc85775', 3);
    if (light > 0) {
      const tx = x0 + 31 * sin(0.86 * t + 0.53 * j) + 34 * a[j][3];
      line(tx - 17, horizon + 234 * y, tx + 14, horizon + 234 * y, '#ffbe6155', 1.72);
    }
  }
  const phase = t * speed * 0.32;
  for (let i = 0; i < 2532; i++) {
    const j = i & 511;
    const g = frac(i * 0.618033);
    const q = (g - 0.5) * 6.7 + 0.59 * a[j][1];
    const wing = i % 2 ? 1 : -1;
    const turn = wing * 0.81 * q + phase + 0.31 * tideOut[0];
    const angle = g * TAU + 0.93 * phase + 0.19 * a[j][1];
    const swell = 1 + 0.17 * sin(3 * angle - 0.74 * phase) + 0.12 * tideOut[1];
    let x = 1.78 * q + 1.1 * sin(turn),
      y = 0.61;
    if (flock === 2) {
      x = 3.74 * cos(angle) * swell;
      y += 1.94 * sin(angle) * swell + 0.53 * cos(2 * angle + phase);
    } else if (flock === 1) y += wing * (0.64 + 0.54 * sin(phase * 0.51)) + 0.97 * sin(turn);
    else y += 1.07 * sin(phase + 0.58 * q) + 0.62 * cos(0.92 * phase + q);
    const spread = 91 + 31 * touch.part(0, g, g) + 44 * m[j % 12] + 41 * cos(q + 0.31 * t) + 20 * mass[0];
    x = x * 126 + spread * a[j][2] + 59 * b[j][1];
    y = -126 * y - 29 * touch.part(1, g, g) * wing + spread * b[j][0] + 43 * d[j][3];
    const flap =
      (3.51 + 2.47 * m[j % 12] + 0.86 * punch[j % 3]) * sin(10 * t + i + 2.24 * touch.part(2, g, g));
    line(x - 4.6, y + flap, x, y, ink, 1.96);
    line(x, y, x + 4.6, y + flap, ink, 1.96);
  }
}
function dunes({
  stroke: touch,
  c,
  w,
  h,
  t,
  m,
  rect,
  gradient,
  a,
  b,
  d,
  oval,
  line,
  spot,
  design,
  wash,
  punch,
}) {
  const plan = caravan(design),
    night = plan.hour === 1,
    dusk = plan.hour === 2;
  const sky = night
    ? ['#030821', '#27285a', '#ae96ab']
    : dusk
      ? ['#291549', '#de464f', '#ffbd68']
      : ['#0a5882', '#96c0c2', '#ffe7a3'];
  const colors = night
    ? ['#101238', '#342c5c', '#6c8fc2']
    : dusk
      ? ['#491339', '#b33027', '#ff842a']
      : ['#6a283b', '#bc4d24', '#ffc161'];
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, 68, ...sky));
  if (night)
    for (let i = 0; i < 272; i++) {
      const x = w * 1.25 * sin(i * 39.51 + a[i][0]),
        y = (-h * (i + 1)) / 237;
      const r = 1.32 + 0.82 * b[i][1] + 0.36 * cos(t * 0.81 + i);
      oval(x, y, r, r, i % 5 ? '#c7c9ffac' : '#ffe4b4cd');
    }
  const x = -plan.side * w * 0.49,
    y = -174 - plan.rise * 81,
    radius = dusk ? 107 : 67;
  spot(x, y, night ? 151 : 312, night ? '#889ff7ad' : '#ffc469ba');
  oval(x, y, radius, radius, night ? '#fff5bc' : '#fffbe6');
  if (night) oval(x + plan.side * 25, y - 14, 59, 59, '#242457');
  if (plan.hour) {
    for (let j = 2; j >= 0; j--) {
      const left = plan.side * (j === 0 ? -0.26 : j === 1 ? -0.63 : 0.06) * w;
      const size = [216, 139, 123][j];
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(left, 69 - size);
        c.lineTo(left + side * size * 1.16, 69);
        c.lineTo(left + 0.33 * plan.side * size, 69);
        c.closePath();
        c.fillStyle = gradient(0, 69 - size, 0, 69, colors[side === plan.side ? 0 : 1], sky[2]);
        c.fill();
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    c.moveTo(-2 * w, 2 * h);
    for (let j = 0; j <= 201; j++) {
      const x = (j / 201 - 0.5) * 4 * w;
      const y =
        69 +
        i * 65 +
        64 * sin(0.0054 * x + i * 1.7 + 0.096 * t) +
        47 * cos(x * 0.009 + 2.2 * i) +
        5 * a[j][0] +
        11 * wash[1];
      // Low notes raise the dunes in succession. The much finer
      // ripples run downwind with the higher voice.
      const u = 0.5 + (0.44 * plan.side * x) / w;
      const gust =
        23 * touch.part(0, i / 7, u + 0.11 * i) + 11 * touch.part(2, u, 0.38 * i) * sin(0.048 * x + i);
      c.lineTo(x, y - gust);
    }
    c.lineTo(2 * w, 2 * h);
    c.closePath();
    c.fillStyle = gradient(
      -w * plan.side,
      0,
      w * plan.side,
      0,
      colors[2],
      i % 2 ? colors[1] : colors[0],
      colors[2]
    );
    c.fill();
    c.strokeStyle = night ? '#a0e7ff77' : '#ffd39c77';
    c.lineWidth = 1.9 + 1.24 * punch[2];
    c.stroke();
  }
  for (let j = 7; j >= 0; j--) {
    c.save();
    const near = !j || (j === 1 && plan.two);
    const cx = near ? (j ? -246 : plan.two ? 192 : 115) * plan.side : 804 * b[j][1];
    c.translate(
      cx + 79 * sin(0.136 * t + j),
      near ? -161 + 26 * sin(t * 0.36 + j) - 42 * plan.rise : -145 + 94 * d[j][2] + 32 * cos(t * 0.39 + j)
    );
    const scale = j === 0 ? 1 : near ? 0.83 : 0.239 + 0.114 * a[j][2];
    c.scale(scale, scale);
    for (const side of [-1, 1]) line(32 * side, 91, 18 * side, 162, ink, 3);
    rect(-19, 151, 38, 32, '#4f201e');
    rect(-22, 149, 44, 6, '#b9793c');
    const trim = night ? '#670e3d' : dusk ? '#381134' : '#c32625',
      glow = night ? '#eb6642' : dusk ? '#b74a2b' : '#fba536';
    c.save();
    c.beginPath();
    c.translate(0, 100);
    c.rotate(0.094 * touch.part(1, j / 8, j * 0.382));
    c.scale(1 + 0.094 * touch.part(0, j / 8, j * 0.382), 1 + 0.035 * touch.part(2, j / 8, j * 0.382));
    c.translate(0, -100);
    c.ellipse(0, 0, 117, 133, 0, 0, TAU);
    c.clip();
    for (let i = 0; i < 5; i++) oval(0, 0, 117 - 22 * i, 133, i % 2 ? trim : glow);
    if (plan.weave === 2) {
      for (const offset of [-1, 0, 1])
        for (let i = -3; i <= 3; i++) {
          c.save();
          c.translate(44 * i, 51 * offset);
          c.rotate(PI / 4);
          rect(-12, -12, 24, 24, ink);
          rect(-7, -7, 14, 14, '#ffdc65');
          c.restore();
        }
    } else {
      for (const y of [-22, 17]) {
        c.beginPath();
        for (let i = -5; i <= 5; i++) c.lineTo(i * 24, y + (i % 2 === 0 ? 0 : plan.weave === 1 ? 19 : 4));
        c.strokeStyle = '#ffeb95';
        c.lineWidth = 7;
        c.stroke();
      }
    }
    rect(
      -119,
      -143,
      238,
      288,
      gradient(-117 * plan.side, 0, 117 * plan.side, 0, '#fff7c256', '#fff67800', '#220c38c4')
    );
    spot(0, 86, (night ? 121 : 57) + 63 * m[j], '#ffe073d0');
    c.restore();
    line(0, 125, 0, 144, '#fff2af', 7 + 6 * punch[0]);
    c.restore();
  }
}
// The black keys stand up and are penguins, who dance on the white ones. Later
// the white ones are ice, and the strings run on as northern lights.
function keys({ stroke: touch, t, c, m, a, b, d, rect, gradient, line, oval, bead, spot, colors, wash, reverb }) {
  c.rotate(-0.08 + 0.043 * sin(t * 0.22));
  const hour = t % 40;
  const dance = smooth(2, 4.5, hour) * (1 - smooth(36, 38.5, hour));
  const frost = smooth(16, 20, hour) * (1 - smooth(33, 36, hour));
  if (frost > 0.01)
    for (let i = 0; i < 48; i++) {
      const x = (i - 23.5) * 29,
        sway = 40 * sin(0.21 * i + 0.6 * t);
      const high = -470 - 60 * sin(0.33 * i - 0.5 * t) - 90 * m[i % 12];
      c.globalAlpha = frost;
      c.fillStyle = gradient(0, -340, 0, high, colors[0] + 'b0', colors[1] + '60', colors[1] + '00');
      c.beginPath();
      c.moveTo(x - 14, -340);
      c.lineTo(x + 14, -340);
      c.lineTo(1.35 * x + sway + 20, high);
      c.lineTo(1.35 * x + sway - 20, high);
      c.fill();
      c.globalAlpha = 1;
    }
  rect(-746, -351, 1492, 702, '#49231c');
  rect(-715, -324, 1430, 648, ink);
  const offsets = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6];
  for (const black of [false, true])
    for (let i = 0; i < 48; i++) {
      const j = i % 12,
        k = offsets[j];
      if (Boolean(k % 1) !== black) continue;
      const x = 50 * (((i / 12) | 0) * 7 + k - 13.5);
      const y = m[j] * (0.63 + 0.39 * a[i][0]) + 0.12 * sin(3 * t + d[i][0] + i);
      const lane = Math.floor(i / 16);
      const voice = touch.part(lane, (i % 16) / 19, j / 12);
      const press = voice * voice;
      const col = colors[i % 3];
      const top = (i - 23.5) * 29;
      const bend = voice * 17 * sin(j + 4.7 * t);
      line(x, -35, 0.5 * (x + top) + bend, -174, col, 1 + 3 * y);
      line(0.5 * (x + top) + bend, -174, top, -313, col, 1 + 3 * y);
      rect(x - 9, -86 - y * 68 - 39 * press, 18, 55 + y * 65, col);
      spot(x, -37, 42 + 14 * b[i][0], col + '7b');
      if (black && dance > 0.01) continue;
      if (black)
        rect(
          x - 13,
          -23,
          26,
          181 + y * 14 - 23 * press,
          gradient(x - 13, 0, x + 12, 0, '#07040f', '#24163b', '#070512')
        );
      else
        rect(
          x - 24,
          -28,
          48,
          326 + y * 21 - 26 * press,
          gradient(x - 24, 0, x + 24, 0, '#d4b989', '#fff9e7', '#eadcbf')
        );
      if (!black && frost > 0.01) {
        c.globalAlpha = frost;
        rect(x - 24, -28, 48, 326 + y * 21 - 26 * press, gradient(0, -28, 0, 300, '#e9f6ff', '#a9dcee', '#4fa6c8'));
        c.globalAlpha = 1;
      }
      const echo = 79 + wash[3] * 32 + reverb[2] * 21 + sin(0.007 * x + t) * 20;
      const reach = black ? 13 : 24;
      rect(
        x - reach,
        echo - 34,
        reach * 2,
        68,
        gradient(0, echo - 34, 0, echo + 34, col + '00', col + '39', col + '00')
      );
      if (y > 0.34) rect(x - 11, (black ? 134 : 273) + y * 19 - 23 * press, 22, 5, col);
    }
  rect(-718, -38, 1436, 13, gold);
  if (dance < 0.01) return;
  for (let i = 0; i < 20; i++) {
    const row = i % 2,
      way = row ? -1 : 1;
    const note = 12 * Math.floor(i / 5) + [1, 3, 6, 8, 10][i % 5];
    const x = 50 * (Math.floor(note / 12) * 7 + offsets[note % 12] - 13.5);
    const step = sin(6 * t + 2 * i);
    c.save();
    c.translate(
      x + dance * way * 60 * sin(0.7 * t),
      mix(158, 178 + 76 * row, dance) - dance * (26 * m[note % 12] + 5 * Math.abs(step))
    );
    c.rotate(0.11 * step * dance);
    if (dance < 0.5) rect(-13 - 20 * dance, -181 + 60 * dance, 26 + 40 * dance, 181 - 60 * dance, '#0b0714');
    else {
      const flap = 12 + 46 * m[note % 12];
      for (const s of [-1, 1]) {
        oval(13 * s, 0, 13, 6, '#f08a2c');
        line(24 * s, -84, (30 + 0.6 * flap) * s, -46 - 0.6 * flap, '#11131c', 11);
      }
      oval(0, -56, 33, 55, '#11131c');
      oval(0, -48, 23, 43, ivory);
      oval(0, -112, 21, 23, '#11131c');
      for (const s of [-1, 1]) {
        oval(16 * s, -103, 5, 10, '#ffbe3c');
        bead(8 * s, -118, 5, '#ffffff');
        oval(8 * s, -118, 2.4, 2.8, '#050508');
      }
      line(0, -111, 5 * way, -101, '#f08a2c', 8);
      if (i % 3 === 0) {
        line(-9, -88, 9, -80, colors[1], 6);
        line(-9, -80, 9, -88, colors[1], 6);
      }
    }
    c.restore();
  }
}
function pendulum({
  stroke: touch,
  t,
  c,
  m,
  a,
  b,
  d,
  line,
  oval,
  bead,
  spot,
  colors,
  design,
  tideOut,
  mass,
  punch,
  inflect,
}) {
  const tuning = chimes(design);
  c.rotate(-0.064);
  line(-775, -321, 775, -321, gold, 9);
  for (let i = 0; i < 24; i++) {
    const x = (i - 11.5) * 58;
    const f = 1.57 + 0.543 * chimePitch(tuning, i);
    const phase = (t * 0.86 + tuning.lead) * f + 0.16 * a[i][0] + 0.15 * b[i][2];
    const pluck = touch.part(i % 3, i / 24, chimePitch(tuning, i));
    const swing =
      (0.49 + 0.143 * pluck + 0.105 * m[i % 12] + 0.116 * mass[i % 3] + 0.052 * tideOut[1]) * sin(phase);
    const age = frac(phase / PI);
    const dx = 63 * sin(swing),
      y = -321 + (1414 * cos(swing)) / (f * f);
    const color = colors[Math.floor(i / 8)];
    for (const side of [-1, 1]) line(x + side * 19, -321, x + dx, y, ivory, 1.8);
    bead(x + dx, y, 25 + 2.3 * d[i][1], color);
    spot(x + dx, y, 68 + 24 * punch[i % 3], color + '47');
    oval(x + dx * 0.5, 346, 38 + 7 * inflect[1], 14 + 3 * inflect[0], color + '55', 2);
    const r = 5 + 133 * age + 24 * pluck;
    c.globalAlpha = smooth(0, 0.11, age) * (1 - smooth(0.22, 0.97, age));
    oval(x, 346, r, 0.262 * r, color + 'b3', 2.1);
    oval(x, 346, 0.81 * r, 0.208 * r, color + '71', 1.3);
    c.globalAlpha = 1;
  }
}
// The label of a record climbs its spindle and opens as the roof of a
// merry-go-round, with horses that rise from the grooves. The tonearm is a swan.
function turntable({ stroke: touch, c, t, m, b, rect, gradient, bead, line, oval, colors, punch }) {
  const up = smooth(1.5, 5, t) * (1 - smooth(0.94, 1, sin(t * 0.26 - 2.6)));
  const flat = 0.95 - 0.5 * up;
  rect(-700, -384 + 250 * up, 1400, 768 - 250 * up, '#874220');
  rect(-676, -363 + 250 * up, 1352, 726 - 262 * up, '#272138');
  c.save();
  c.translate(-150, 120 * up);
  oval(0, 9, 366, 366 * flat, '#9ca4c6');
  oval(0, 0, 354, 354 * flat, gradient(-197, -219, 221, 239, '#020414', '#4e536f', '#070b16', '#343c52', '#040413'));
  for (let i = 0; i < 62; i++) {
    const r = 121 + i * 3.6 + 5 * touch.part(0, i / 62, i / 32);
    oval(0, 0, r, r * flat, '#04061690', 2);
    const a = t * 0.43 + i * 0.052 + 0.42 * touch.part(1, i / 62, i / 41);
    oval(0, 0, r, r * flat, colors[0] + '4d', 1.9, a, a + 0.5);
  }
  const top = -372 * up;
  if (up > 0.01) rect(-24 * up, top, 48 * up, -top, gold);
  // Those behind first, then the ones in front of the pole.
  const riders = Array.from({ length: 8 }, (_, i) => TAU * (i / 8) + 0.55 * t).sort((p, q) => sin(p) - sin(q));
  for (const a of up > 0.01 ? riders : []) {
    const i = Math.round(((((a - 0.55 * t) / TAU) * 8 + 8) % 8) + 8) % 8;
    const x = 262 * cos(a),
      y = 262 * flat * sin(a),
      far = 0.8 + 0.2 * sin(a),
      way = sin(a) > 0 ? -1 : 1;
    const rise = up * (76 + 16 * sin(2.2 * t + 2 * i) + 10 * punch[i % 3]);
    line(x, y, x, y + (top + 22) * up, gold, 5 * far);
    c.save();
    c.translate(x, y - rise);
    c.scale(way * far * up, far * up);
    const coat = i % 2 ? colors[i % 3] : '#5d6480';
    oval(0, 0, 46, 21, coat);
    line(34, -8, 58, -45, coat, 19);
    line(56, -47, 82, -33, coat, 14);
    line(30, -24, 48, -56, gold, 7);
    line(-42, -6, -76, 8, gold, 9);
    for (const [u, k] of [
      [-32, -24],
      [-24, 12],
      [26, -6],
      [34, 30],
    ]) {
      line(u, 8, u + k * 0.6, 32, coat, 9);
      line(u + k * 0.6, 32, u + k * 0.6 - 10, 54, coat, 7);
    }
    rect(-15, -23, 28, 19, i % 2 ? ivory : colors[1]);
    c.restore();
  }
  // The label, or the striped roof.
  const wide = 122 + 236 * smooth(0.4, 1, up),
    high = wide * flat * (1 - 0.55 * up);
  const spin = t * (3.49 - 2.9 * up);
  c.save();
  c.translate(0, top);
  for (let i = 0; i < 16; i++) {
    const a = spin + (TAU * i) / 16,
      e = a + TAU / 16;
    c.fillStyle = i % 2 ? colors[1] : up > 0.4 ? ivory : colors[2];
    c.beginPath();
    c.moveTo(0, -116 * up);
    for (let k = 0; k <= 6; k++) c.lineTo(wide * cos(mix(a, e, k / 6)), high * sin(mix(a, e, k / 6)));
    c.fill();
    if (up > 0.6) {
      const u = wide * cos(a),
        v = high * sin(a);
      if (sin(a) > -0.2) bead(u, v + 4, 6 + 5 * m[i % 12], '#ffd48a');
    }
  }
  bead(0, -116 * up, 11, ivory);
  c.restore();
  c.restore();
  // Continuous meter tips. A rising level travels across a cell
  // before taking the next one, even on a very short attack.
  for (let i = 0; i < 12; i++) {
    const height = m[i] * 6 + 0.59 * b[i][1];
    for (let j = 0; j < 6; j++) {
      const part = clamp(height - j),
        x = 306 + i * 28,
        y = 300 - 24 * j;
      rect(x, y, 20, 17, '#161525');
      if (part) rect(x, y + 17 * (1 - part), 20, 17 * part, colors[(j / 2) | 0]);
    }
  }
  // Now and then the arm lifts its head and looks about.
  const awake = smooth(0.5, 0.8, sin(0.23 * t - 0.9));
  bead(520, -40, 62, '#aba89b');
  const x = mix(222, 420 + 24 * sin(t), awake),
    y = mix(150, -258, awake);
  c.strokeStyle = ivory;
  c.lineWidth = 15 + 12 * awake;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(520, -40);
  c.bezierCurveTo(mix(400, 640, awake), mix(20, -100, awake), mix(330, 500, awake), mix(120, -290, awake), x, y);
  c.stroke();
  line(x + 4, y, x - 46, y + 10, awake > 0.3 ? '#f0702a' : '#101324', 24);
  if (awake > 0.3) {
    bead(x - 2, y - 14, 15, '#ffffff');
    oval(x - 7, y - 14, 6, 7, '#090a10');
    for (let i = -3; i < 4; i++) line(560, -40, 660, -92 + 24 * i, ivory, 13);
  }
}
// The windows of a town across the water are the dots of an owl's face. It
// blinks, looks about and, now and then, lifts its wings of tall houses.
function metropolis({ stroke: touch, t, w, h, m, lightBands, rect, gradient, a, line, oval, colors, punch }) {
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#070423', '#38206b', '#120d29'));
  oval(520, -250, 62, 62, ivory);
  const quay = 190,
    dx = 15,
    dy = 14;
  const lift = smooth(0.55, 0.9, sin(t * 0.21)) * (0.8 + 0.2 * sin(2.6 * t));
  const shut = smooth(0.965, 1, sin(t * 1.3)) + 1 - smooth(1, 2, t);
  const look = 16 * Math.round(1.4 * sin(t * 0.7));
  // The houses on both sides are feathers.
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const tall = 250 - 9 * i + 60 * a[i + (s > 0 ? 9 : 0)][0];
      const lean = lift * (0.12 + 0.15 * i) * s;
      const x = s * (252 + 58 * i * (1 - 0.72 * lift)),
        y = quay - lift * (110 + 9 * i);
      const at = (u, v) => [
        x + u * cos(lean) + v * sin(lean),
        y + u * sin(lean) - v * cos(lean),
      ];
      line(...at(0, 0), ...at(0, tall), ink, 48);
      for (let j = 1; j < tall / 16; j++) {
        const bar = lift > 0.3 && (j + i) % 4 < 2;
        if (!bar && frac(j * 0.618 + i * 0.37 + s * 0.2) > 0.3 + 0.4 * lightBands[j % 12]) continue;
        line(...at(-18, j * 16), ...at(18, j * 16), bar ? colors[0] : colors[2] + 'a8', 8);
      }
    }
  rect(-222, quay - 400, 444, 400, ink);
  for (const s of [-1, 1])
    for (let j = 0; j < 9; j++) line(s * (214 - 4 * j), quay - 400 - j * 11, s * (142 + 4 * j), quay - 400 - j * 11, colors[0], 7);
  for (let j = 0; j < 28; j++)
    for (let i = -14; i < 15; i++) {
      const x = i * dx,
        y = quay - 14 - j * dy;
      const ex = abs(x) - 102,
        ey = y + 60;
      const r = Math.hypot(ex, ey);
      const beak = ey > 6 && ey < 104 && abs(x) < 36 - 0.32 * ey;
      if (abs(x) < 30 && j < 6) continue;
      let hue = colors[1];
      let on = 0.35 + 0.3 * frac(0.618 * i + 0.37 * j * j);
      if (r < 78) {
        const lid = ey < -76 + 130 * shut;
        const pupil = Math.hypot(ex * Math.sign(x) - look, ey) < 24 + 14 * punch[0];
        hue = lid ? colors[0] : colors[2];
        on = lid ? 0.4 : pupil || r > 70 ? 0 : 1;
      } else if (r < 132) {
        hue = r > 116 ? ivory : colors[0];
        on = r > 116 ? 0.95 : 0.5 + 0.3 * touch.part(1, r / 132, i / 14);
      }
      if (beak) [hue, on] = [colors[2], 0.95];
      if (on) rect(x - 5, y - 5, 10, 9, hue + Math.round(255 * Math.min(1, on)).toString(16).padStart(2, '0'));
    }
  rect(-2 * w, quay, 4 * w, 2 * h, '#0a0a26');
  for (let i = 0; i < 70; i++) {
    const x = (i - 34.5) * 24,
      y = quay + 8 + 74 * frac(i * 0.618);
    const width = 16 + 40 * m[i % 12];
    line(x - width / 2 + 9 * sin(2 * t + i), y, x + width / 2, y, colors[abs(x) < 220 ? 0 : i % 3] + '78', 3);
  }
  // Cars on the causeway.
  rect(-2 * w, quay + 92, 4 * w, 74, '#15131f');
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1;
    const x = s * ((((i * 211 + t * 95) % 1700) + 1700) % 1700) - s * 850,
      y = quay + (s > 0 ? 142 : 116);
    line(x - 42, y, x + 42, y, colors[i % 3], 15);
    line(x - 17, y - 11, x + 15, y - 11, '#9fb6d8', 10);
    for (const u of [-26, 26]) oval(x + u, y + 8, 7, 7, '#05050a');
    line(x + 43 * s, y, x + 47 * s, y, ivory, 7);
    line(x - 43 * s, y, x - 47 * s, y, '#ff3322', 7);
  }
}
function marbles({
  stroke: touch,
  table,
  t,
  c,
  punch,
  inflect,
  lightLevel,
  line,
  rect,
  oval,
  bead,
  spot,
  colors,
}) {
  rect(-654, -379, 1308, 758, '#9d5424');
  rect(-632, -354, 1264, 708, ink);
  table.posts.forEach(({ x, y, hit }, i) => {
    const r = colors[i % 3];
    const { angle, reach, note } = table.rim(i, t, punch, inflect);
    spot(x * 108, y * 108, 92 + 19 * note, r + '4c');
    // Two little counterweights slide on the rim. Mids turn the
    // assembly. High notes open its jaws without moving the bumper.
    const slide = touch.part(2, i / 12, 0.38 * i);
    const arc = 0.47 + 0.45 * note + 0.61 * slide;
    const kick = 0.93 * touch.part(1, i / 12, 0.38 * i);
    const path = 108 * reach + 13 * slide;
    for (const a of [angle + kick, angle + kick + PI]) {
      c.strokeStyle = r;
      c.lineWidth = 3.1 + 1.6 * lightLevel[i % 3];
      c.beginPath();
      c.arc(x * 108, y * 108, path, a - arc, a + arc);
      c.stroke();
      for (const end of [a - arc, a + arc]) {
        oval(x * 108 + path * cos(end), y * 108 + path * sin(end), 6.7, 6.7, r);
      }
    }
    bead(x * 108, y * 108, 43, r);
    const ring = 46 + 66 * hit + 27 * touch.part(0, i / 12, i * 0.382);
    oval(x * 108, y * 108, ring, ring, r, 2);
  });
  table.balls.forEach(({ x, y }, i) => {
    const color = colors[i % 3];
    let px = x * 108,
      py = y * 108;
    for (let j = 0; j < 31; j++) {
      const p = (((table.head - j) & 31) * 16 + i) * 4;
      const q = (((table.head - j - 1) & 31) * 16 + i) * 4;
      const age = (j + 1) / 31;
      const dx = table.path[p] - table.path[q],
        dy = table.path[p + 1] - table.path[q + 1];
      const curl =
        (sin(PI * age) *
          (35 * touch.part(1, age, i / 16) + 23 * touch.part(2, age, i / 16) * sin(13 * age))) /
        Math.max(0.01, Math.hypot(dx, dy));
      const qx = table.path[q] * 108 + dy * curl,
        qy = table.path[q + 1] * 108 - dx * curl;
      line(px, py, qx, qy, color + '9c', (6 + 4 * punch[i % 3]) * (1 - j / 32));
      px = qx;
      py = qy;
    }
    bead(x * 108, y * 108, 22, color);
  });
}
function prism({ stroke: touch, t, c, m, a, b, d, v, oval, gradient, colors, w, h }) {
  const order = 10;
  c.rotate(0.14 * t + 0.31 * v[7]);
  const outer = Math.max(8, Math.ceil(Math.log((2.1 * Math.hypot(w, h)) / 51) / Math.log(1.457)));
  const tilt = (i) => 0.31 + 0.127 * sin(t * 0.531 + i + b[i][2]);
  // Additional layers at the edges must never rotate the original center.
  for (let i = outer; i > 8; i--) c.rotate(-tilt(i));
  for (let i = outer; i >= 0; i--) {
    const size = 51 * Math.pow(1.457, i) * (1 + 0.065 * m[i % 12] + 0.061 * a[i][1]);
    c.rotate(tilt(i));
    for (let j = 0; j < order; j++) {
      c.save();
      const lag = i / 8,
        sector = j / order;
      c.rotate((j * TAU) / order + (i % 2 ? 1 : -1) * 0.043 * touch.part(1, lag, sector));
      c.scale(1 + 0.081 * touch.part(2, lag, sector), 1 - 0.045 * touch.part(0, lag, sector));
      const k = i * order + j;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(-0.302 * size, 0.64 * size);
      c.lineTo(0, size);
      c.lineTo(0.302 * size, 0.64 * size);
      c.closePath();
      c.fillStyle = gradient(
        -0.33 * size,
        0,
        0.29 * size,
        size,
        ink,
        colors[i % 3],
        colors[(i + 1) % 3],
        ink
      );
      c.fill();
      c.strokeStyle = ivory + 'bd';
      c.lineWidth = 3;
      c.stroke();
      const radius = 0.063 * size * (1 + 0.62 * m[j] + 0.21 * d[k][1]);
      oval(0, size * 0.79, radius, radius, ivory, 1.58);
      c.restore();
    }
  }
}
function ferro({ stroke: touch, c, t, m, a, b, d, oval, gradient, bead, colors }) {
  c.rotate(0.123 * t);
  c.scale(1.24, 1);
  for (let j = 0; j < 92; j++) {
    const u = TAU * frac(j * 0.61803);
    const r = 414 + 96 * a[j][2] + 91 * d[j][1];
    bead(r * sin(u), r * cos(u), 13 + 11 * b[j][1], colors[j % 3]);
  }
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    for (let j = 0; j <= 384; j++) {
      const index = j % 384,
        theta = (TAU * j) / 384;
      const pulse = m[Math.floor(index / 32)];
      const k = index % 12;
      const lag = i / 8,
        sector = theta / TAU;
      const spikes = Math.pow(0.5 + 0.5 * cos(0.83 * touch.part(1, lag, sector) + theta * 31 + 1.41 * t), 9);
      const r =
        (299 - 34 * i) *
        (1 +
          (0.18 + 0.117 * touch.part(2, lag, sector) + 0.21 * pulse) * spikes +
          0.074 * touch.part(0, lag, sector) * sin(theta * 3) +
          0.16 * sin(theta * 3 + 1.21 * t + i * 0.689) +
          0.083 * cos(7 * theta + i - 0.37 * t) +
          0.013 * d[k][1]);
      c.lineTo(r * cos(theta), r * sin(theta));
    }
    c.closePath();
    c.fillStyle = gradient(
      -181 + i * 23,
      -263 + i * 28,
      104,
      261 - i * 27,
      colors[i % 3],
      ink,
      ivory,
      ink,
      colors[(i + 1) % 3]
    );
    c.fill();
    c.lineWidth = 2.3;
    c.strokeStyle = '#c6e5ff';
    c.stroke();
  }
  oval(0, 0, 16, 16, ivory);
}
// A ring meets at 0 and 1. The most recent row lives at the centre,
// with the same split into bass and treble as the WebGL helix. A fast
// change of pitch cannot rewrite the history of the entire coil.
export function coilEcho(meter, seat, blend) {
  const s = 2 * seat - 1;
  const column = 5.5 + 4.67 * sin(PI * s);
  const where = 110 * abs(s) + 1 - clamp(blend);
  const k = Math.floor(column);
  const i = Math.floor(where);
  const f = smooth(0, 1, column - k);
  const row = (j) => mix(meter.ago(k, j), meter.ago(k + 1, j), f);
  const a = row(i),
    b = row(i + 1),
    c = row(i + 2),
    d = row(i + 3);
  return mix(0.47 * a + 0.35 * b + 0.18 * c, 0.47 * b + 0.35 * c + 0.18 * d, where - i);
}

function helix({
  stroke: touch,
  historyBlend,
  t,
  c,
  meter,
  a,
  b,
  d,
  spot,
  line,
  bead,
  colors,
  design,
  wash,
  reverb,
  mass,
  tideIn,
  punch,
}) {
  const plan = winding(design);
  if (plan.knot) {
    c.rotate(plan.tilt + 0.061 * sin(0.19 * t) + 0.112 * reverb[0]);
    const ring = plan.knot === 1,
      count = 168;
    const strands = [[], []];
    for (let i = 0; i < count; i++) {
      const u = (i * TAU) / count,
        phi = u + (ring ? 0.16 * t : 0);
      const seat = i / count,
        age = 0.5 - 0.5 * cos(u);
      const h = coilEcho(meter, seat, historyBlend);
      const high = touch.part(2, age, seat);
      const pick = high - 0.73 * touch.part(2, 0.46 + 0.54 * age, seat);
      const depth = ring ? 0.41 * sin(phi) + 0.12 * cos(3 * phi) : 0.39 * cos(u);
      const scale = 1 + 0.27 * depth;
      const cx = scale * (ring ? 419 * cos(phi) : 464 * sin(u));
      const cy = scale * (ring ? (229 + 17 * plan.depth) * sin(phi) : 194 * sin(2 * u));
      const nx = ring ? -229 * cos(phi) : -388 * cos(2 * u),
        ny = ring ? -419 * sin(phi) : 464 * cos(u);
      const phase =
        0.43 * touch.part(1, age, seat) +
        0.17 * high * sin(4 * u) +
        u * plan.turns +
        0.69 * t +
        0.17 * a[i][0] +
        0.14 * d[i][1] +
        0.43 * wash[1] +
        0.28 * tideIn[2];
      const r =
        (scale * (69 + 27 * touch.part(0, age, seat) + 7 * b[i][1] + 14 * h + 9 * mass[1]) * cos(phase)) /
        Math.hypot(nx, ny);
      const dx = nx * r,
        dy = ny * r;
      for (let j = 0; j < 2; j++) {
        const s = j * 2 - 1,
          color = colors[2 * j];
        const x = cx + s * dx,
          y = cy + s * dy;
        strands[j].push([x, y, (6 + s * 2 * sin(phase) + 2 * h) * scale]);
        if (i % 2 === 0) {
          // Bow the end of the short crossbar, keeping the bead fixed.
          line(
            x,
            y,
            x - s * dx * (h + 0.13) - 0.35 * dy * pick,
            y - s * dy * (h + 0.13) + 0.35 * dx * pick,
            color + 'bf',
            2.9 + 1.9 * punch[j]
          );
        }
      }
    }
    for (let j = 0; j < 2; j++) {
      const color = colors[2 * j],
        strand = strands[j];
      for (let i = 0; i < count; i++) {
        const [x, y, r] = strand[i],
          [u, v] = strand[(i + 1) % count];
        line(x, y, u, v, color, 3.3);
        spot(x, y, 3.6 * r, color + '6b');
        if (i % 2 === 0) bead(x, y, r, color);
      }
    }
    return;
  }
  c.rotate(0.26 * sin(0.27 * t));
  for (let i = 0; i < 116; i++) {
    const x = 14 * i - 811;
    const arc = i / 116;
    const high = touch.part(2, arc, arc);
    const center = 21 * high + 64 * sin(x * 0.006 + t * 0.41) + 26 * b[i][1];
    const q = 0.32 * touch.part(1, arc, arc) + x * 0.013 + t * 0.84 + 0.061 * d[i][2];
    const h = coilEcho(meter, arc, historyBlend);
    const amplitude = 143 + 34 * touch.part(0, arc, arc) + 22 * a[i][3] + 43 * h;
    const dy = cos(q) * amplitude;
    const pick = 27 * (high - 0.73 * touch.part(2, 0.46 + 0.54 * arc, arc));
    line(x, center + dy, x + pick, center + dy * (1 - h - 0.1), colors[0], 4);
    line(x, center - dy, x + pick, center - dy * (1 - h - 0.1), colors[2], 4);
    for (const s of [-1, 1]) {
      const r = colors[s + 1];
      spot(x, center + s * dy, 36, r + '7b');
      bead(x, center + s * dy, 9 + s * sin(q) * 4, r);
    }
  }
}
function terrain({ stroke: touch, w, h, c, meter, t, a, b, d, rect, oval, gradient, colors, design, m }) {
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#010921', '#b22988', ink));
  c.save();
  const land = valley(design);
  c.translate(land.longitude * 958, -land.altitude * 879);
  const zoom = 1 + land.radius * 6.4;
  c.translate(0, -158);
  c.scale(zoom, zoom);
  c.translate(0, 162);
  c.save();
  oval(0, -162, 157, 157, gradient(0, -319, 0, 0, ivory, colors[2]));
  c.clip();
  for (let k = 0; k < 8; k++) rect(-159, -164 + 21 * k, 318, k + 2, '#ad2080');
  c.restore();
  if (land.moon) {
    const x = 157 * land.side * (1.09 + 0.47 * cos(0.141 * t)),
      y = -189 - 53 * sin(0.21 * t);
    oval(x, y, 84, 84, gradient(x, y - 88, x, y + 84, '#080632', '#39104f'));
    oval(x, y, 84, 84, colors[0], 2.1);
  }
  c.restore();
  if (land.city)
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < Math.min(500, Math.ceil(w / 9) + 3); i++) {
        const k = i + j * 147;
        const top = -12 + 28 * j - 47 * d[k % 512][0] - 62 * abs(d[k % 512][2]) ** 4;
        const x = (i - Math.ceil(w / 9) * 0.5) * 18 + 5 * sin(0.23 * t + 0.2 * j);
        rect(x, top, 16, 281, j ? ink : '#461763');
        for (let n = 0; n < 9; n++)
          if (b[(i + 47 * n) % 512][2] > 0.09)
            rect(x + 4, top + 4 + n * 6, 7, 2, colors[k % 3] + (m[k % 12] > 0.37 ? 'aa' : '54'));
      }
  for (let j = 63; j >= 0; j--) {
    const xScale = (1 - j / 95) * w;
    c.beginPath();
    c.moveTo(-xScale, 2 * h);
    for (let i = 0; i <= 88; i++) {
      const k = Math.floor(i / 8),
        u = smooth(0, 1, frac(i / 8));
      const q = meter.ago(k, 2 * j) * (1 - u) + meter.ago(Math.min(11, k + 1), 2 * j) * u;
      const pass = j / 78,
        seat = i / 88;
      const x = (i / 44 - 1) * xScale + 22 * touch.part(1, pass, seat);
      const y =
        434 -
        j * 6.34 -
        (1 - j / 102) *
          (q * 191 +
            33 * touch.part(0, pass, seat) +
            13 * touch.part(2, pass, seat) * sin(0.44 * i) +
            28 * a[i][0] +
            21 * b[i][2] +
            47 * cos(t + i * 0.083 - j * 0.29 + 0.16 * d[i][0]) +
            124 * (i / 44 - 1) ** 2);
      c.lineTo(x, y);
    }
    c.lineTo(xScale, 2 * h);
    c.fillStyle = '#11112b';
    c.fill();
    c.strokeStyle = colors[Math.floor(j / 22)];
    c.lineWidth = 1.6;
    c.stroke();
  }
}
export const sketches = {
  ...wonders,
  ...reef,
  ...afterimages,
  tesla,
  cymatics,
  eclipse,
  ...abstracts,
  orrery,
  pulsar,
  rings,
  stardust,
  redshift,
  medusa,
  shoal,
  garden,
  murmuration,
  dunes,
  keys,
  pendulum,
  turntable,
  metropolis,
  marbles,
  silks,
  prism,
  ferro,
  helix,
  terrain,
};
