import * as abstracts from './light-sketches.js';
import * as reef from './reef-sketches.js';
import { TAU, smooth } from '../random.js';

const { sin, cos, abs, PI } = Math;
const ivory = '#ffe8be',
  gold = '#ecac54',
  ink = '#0b1024';
const frac = (x) => x - Math.floor(x);
function orrery({ c, t, m, v, oval, line, spot, rect, bead, a, b, d, colors }) {
  const tilt = 0.38 + 0.13 * v[5];
  spot(0, 0, 467, '#54578d4f');
  oval(0, 202, 327, 119, '#2b253c');
  for (let i = 0; i < 3; i++) oval(0, 203 + i * 13, 318 - i * 68, 112 - i * 21, gold, 5);
  rect(-22, 0, 44, 213, '#ad763f');
  c.translate(0, -56);
  for (let i = 0; i < 9; i++) {
    const r = 129 + i * 68;
    const k = (t * 57) / r + i * 2.4 + 0.8 * a[i][0] + 0.036 * m[i];
    oval(0, 15, r, tilt * r, '#edbc7966', 2);
    line(0, 15, r * cos(k), 15 + r * tilt * sin(k), '#9d673e', 3);
    const h = -46 + 41 * b[i][2];
    line(r * cos(k), 15 + r * tilt * sin(k), r * cos(k), h + r * tilt * sin(k), gold, 2);
    bead(r * cos(k), h + r * tilt * sin(k), 25 + 11 * d[i][1], colors[i % 3]);
  }
  spot(0, 0, 182, '#ff8b36ac');
  bead(0, 0, 67, '#ffb626');
  for (let i = 0; i < 6; i++) oval(0, 0, 75, 4 + 69 * abs(sin(0.52 * t + (PI * i) / 6)), ivory, 1);
}
function pulsar({ c, t, m, v, oval, spot, gradient, a, b, d, colors }) {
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
      const r = 191 + 4.9 * i + 7 * a[i][0] + 4 * m[i % 12];
      const h = j === 0 ? 163 + 0.17 * r + 19 * b[i][1] : j === 1 ? 143 + 0.089 * r + 6 * b[i][2] : r * tilt;
      const width = j === 1 ? 146 + 0.31 * (r - 146) : r;
      const start = j === 0 ? PI : 0;
      const z = -t * (0.28 + 48 / r) + i * 2.41 + d[i][1];
      const f = (0.5 + 0.5 * cos(z)) * PI * 0.76 + start;
      const strength = (j === 1 ? 0.38 : 1) * (0.92 - 0.0058 * i);
      const glint = gradient(-width, 0, width, 0, colors[1], colors[j === 2 ? 0 : i % 3], ivory, colors[2]);
      c.globalAlpha = strength * 0.19;
      oval(0, 0, width, h, glint, 2.1, start, start + PI);
      c.globalAlpha = strength;
      oval(0, 0, width, h, glint, 1.87 + 2.43 * m[i % 12], f, f + 0.48 + 0.21 * d[i][2]);
    }
    c.globalAlpha = 1;
  }
}
function rings({ c, t, m, v, a, b, d, oval, spot, gradient, colors }) {
  c.rotate(-0.32 + 0.29 * v[7]);
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 143; i++) {
      const r = 342 + i * 2.4 + 1.3 * d[i][3] + 0.65 * m[i % 12];
      if (r > 491 && r < 524) continue;
      oval(0, 0, r, r * 0.214, i % 5 ? colors[i % 3] + 'b6' : ivory, 1.57, PI * (1 - j), PI * (2 - j));
    }
    if (j) break;
    spot(0, 0, 372, colors[0] + '86');
    c.save();
    oval(0, 0, 256, 256, colors[0]);
    c.clip();
    for (let i = 0; i < 94; i++) {
      const y = i * 5.5 - 266;
      oval(0, y - 81, 324, 111 + 6 * a[i][0], i % 2 ? colors[1] + 'b2' : ivory + '7a', 3.4, 0, PI);
      if (i % 3 === 0) oval(196 * sin(t * 0.16 + 1.93 * i), y, 33 + 19 * b[i][2], 3, colors[2] + '99');
    }
    oval(0, 0, 256, 256, gradient(-246, -98, 237, 74, '#ffdc9661', '#2b265338', '#070e2bf6'));
    c.restore();
  }
}
function stardust({ c, t, m, v, a, b, d, rect, spot, colors }) {
  c.rotate(0.36 * v[7]);
  c.scale(1, 0.69 + 0.16 * v[5]);
  c.rotate(0.067 * t + 0.4 * v[4]);
  c.globalCompositeOperation = 'lighter';
  const arms = 3 + Math.round(v[8]);
  for (let i = 0; i < 7232; i++) {
    const j = i & 511;
    const r = 705 * frac(i * 0.4787);
    const q = (TAU * (i % arms)) / arms + 0.0064 * r + 0.189 * a[j][0] + 0.073 * d[j][2];
    const s = 2.17 + 1.51 * b[j][0] + m[i % 12] * 1.63;
    rect(r * cos(q) + 62 * b[j][2], r * sin(q) + 57 * d[j][1], s, s, colors[i % 3] + 'b7');
  }
  spot(0, 0, 296, colors[2] + '99');
  spot(0, 0, 127, ivory);
}
function redshift({ c, t, m, v, a, b, d, line, oval, colors }) {
  c.translate(88 * sin(0.31 * t), 76 * cos(0.34 * t));
  c.rotate(0.32 * sin(0.28 * t) + 0.54 * v[4]);
  for (let i = 0; i < 24; i++) {
    const age = frac(i / 24 + t * 0.083);
    const r = 28 / (1.008 - age);
    const turn = 0.33 * sin(t * 0.19 + age * 5) + 0.11 * d[i][2];
    for (let j = 0; j < 12; j++) {
      const q = turn + (j * TAU) / 12;
      const p = q + TAU / 12;
      const r1 = r * (1 + 0.042 * a[i][0]);
      line(r1 * cos(q), r1 * sin(q), r1 * cos(p), r1 * sin(p), colors[j % 3], r * (0.011 + 0.026 * m[j]));
      line(
        r * cos(q),
        r * sin(q),
        r * 1.39 * cos(q),
        r * 1.39 * sin(q),
        colors[(j + 1) % 3] + '93',
        r * (0.004 + 0.002 * b[i][1])
      );
    }
  }
  oval(0, 0, 21, 21, '#111827');
}

function ocean({ w, h, rect, gradient, spot }) {
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#0a7d964a', '#09334c83', '#0109169a'));
  spot(0.48 * w, -h, 1.28 * h, '#06bdbb64');
}
function medusa(s) {
  ocean(s);
  const { c, t, a, b, d, spot, oval, m, colors } = s;
  for (let i = 8; i >= 0; i--) {
    const angle = i * 2.39 + 0.57 * t;
    const x = i ? (i % 2 ? 1 : -1) * (391 + 247 * abs(a[i][2])) : 0;
    c.save();
    c.translate(x + 48 * sin(angle), i ? 283 * b[i][2] : -93 + 39 * cos(angle));
    c.rotate(0.23 * sin(angle));
    const f = i ? 0.26 + 0.18 * d[i][1] : 1;
    c.scale(f, f);
    const r = 173 + 19 * sin(t * 2.4 + i) - 24 * m[i];
    spot(0, 0, 263, colors[1] + '5f');
    for (let j = 0; j < 22; j++) {
      const k = i * 22 + j;
      const q = (TAU * j) / 22;
      c.beginPath();
      for (let n = 0; n <= 21; n++) {
        const u = n / 21;
        c.lineTo(
          r * cos(q) * (1 - 0.31 * u) + u * (48 * sin(t * 2 + j - u * 6) + 49 * a[k][1]),
          29 * sin(q) + u * (319 + 94 * d[k][2])
        );
      }
      c.lineWidth = 2.7 + 1.6 * b[k][3];
      c.strokeStyle = colors[j % 3] + 'bd';
      c.stroke();
    }
    oval(0, 0, r, 155, colors[1] + '6f', 0, PI, TAU);
    for (let j = 0; j < 7; j++) oval(0, 0, (r * (j + 1)) / 7, 156, colors[0] + 'c1', 2, PI, TAU);
    oval(0, 0, r, 31, colors[2], 5);
    c.restore();
  }
}
function shoal(s) {
  ocean(s);
  const { t, c, m, a, b, d, colors } = s;
  for (let i = 0; i < 976; i++) {
    const j = i & 511;
    const angle = TAU * frac(i * 0.618034) + t * 0.32 + 0.43 * d[j][0];
    const dist = 493 + 126 * a[j][1] + 63 * b[j][2];
    const scale = 9 + 6 * cos(angle) + 4 * a[j][2] + 4 * m[i % 12];
    const y = 167 * sin(2 * angle + 0.34 * t) + 134 * b[j][0] + 54 * d[j][2];
    c.save();
    c.translate(dist * cos(angle) + 83 * sin(t * 0.29), y);
    c.rotate(Math.atan2(0.56 * cos(2 * angle + 0.34 * t), -sin(angle)) + 0.29 * a[j][3]);
    c.scale(scale, scale);
    c.beginPath();
    c.moveTo(0.81, 0);
    c.quadraticCurveTo(0.27, -0.61, -0.69, 0);
    c.lineTo(-1.29, -0.397);
    c.lineTo(-1.22, 0.36 + 0.14 * cos(8 * t + j));
    c.lineTo(-0.69, 0);
    c.quadraticCurveTo(0.27, 0.57, 0.81, 0);
    c.fillStyle = i % 11 ? colors[i % 2] : colors[2];
    c.fill();
    c.restore();
  }
}
function garden({ c, t, a, b, d, oval, spot, gradient, m, colors }) {
  spot(0, 0, 748, '#08776c9e');
  for (let i = 0; i < 46; i++) {
    const x = 850 * a[i][2],
      y = 540 * d[i][1];
    oval(x, y, 56 + 31 * b[i][3], 50, '#134342');
    oval(x, y, 56 + 31 * b[i][3], 50, '#3d9d79', 1);
  }
  c.rotate(t * 0.151);
  for (let k = 4; k >= 0; k--) {
    const radius = 117 + k * 68;
    for (let j = 0; j < 12; j++) {
      const i = k * 12 + j;
      const r = radius * (0.82 + 0.118 * sin(0.92 * t + a[i][1] - k * 0.54) + 0.14 * m[j]);
      const w = 53 + 17 * b[i][0] + 14 * k;
      c.save();
      c.rotate((j * TAU) / 12 + 2.39 * k + 0.056 * d[i][3]);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(w, r * -0.33, w, r * -0.86, 0, -r);
      c.bezierCurveTo(-w, -r * 0.86, -w, -r * 0.33, 0, 0);
      c.fillStyle = gradient(-w, 0, 0.3 * w, -r, '#130a24', colors[1], colors[2]);
      c.fill();
      c.lineWidth = 1.8;
      c.strokeStyle = ivory + 'ad';
      c.stroke();
      c.restore();
    }
  }
  spot(0, 0, 99, ivory);
  for (let j = 0; j < 120; j++) oval(67 * a[j][0], 67 * d[j][1], 3, 3, gold);
}
function murmuration({ c, w, h, t, m, a, b, d, gradient, oval, rect, line }) {
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, 206, '#622679', '#ec7063', '#ffda77'));
  oval(156, 38, 98, 98, ivory);
  const horizon = h * 0.52;
  rect(-2 * w, horizon, 4 * w, 2 * h, gradient(0, horizon, 0, h, '#cf5f52', '#1a153b'));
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
    c.fillStyle = ['#b4524b', '#753246', '#43213c', ink][i];
    c.fill();
  }
  for (let j = 0; j < 158; j++) {
    const y = frac(j * 0.13441);
    const x = 157 + sin(0.9 * t + 0.76 * j) * 61 + 46 * b[j][2];
    line(x - 61, horizon + 333 * y, x + 32, horizon + 333 * y, '#ffc85775', 3);
  }
  for (let i = 0; i < 2532; i++) {
    const j = i & 511,
      theta = frac(i * 0.3141) * TAU + t * 0.24;
    const x = 739 * cos(theta) + 119 * a[j][2];
    const y = -102 + 109 * sin(theta * 2 + t * 0.25) + 87 * b[j][0] + 43 * d[j][3];
    const flap = (3.5 + 2.5 * m[j % 12]) * sin(10 * t + i);
    line(x - 4.6, y + flap, x, y, ink, 1.96);
    line(x, y, x + 4.6, y + flap, ink, 1.96);
  }
}
function dunes({ c, w, h, t, m, rect, gradient, a, b, d, oval, line, spot }) {
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, 68, '#0a5882', '#96c0c2', '#ffe7a3'));
  spot(-0.5 * w, -111, 251, '#ffc469ba');
  oval(-0.5 * w, -111, 65, 65, '#fffbe6');
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.moveTo(-2 * w, 2 * h);
    for (let j = 0; j <= 161; j++) {
      const x = (j / 161 - 0.5) * 4 * w;
      const y =
        13 +
        i * 73 +
        74 * sin(0.0054 * x + i * 1.7 + 0.096 * t) +
        56 * cos(x * 0.009 + 2.2 * i) +
        8 * a[j][0];
      c.lineTo(x, y);
    }
    c.lineTo(2 * w, 2 * h);
    c.closePath();
    c.fillStyle = gradient(-w, 0, w, 0, '#ffc161', i % 2 ? '#ac3b25' : '#6a283b', '#f88323');
    c.fill();
  }
  for (let j = 7; j >= 0; j--) {
    c.save();
    c.translate(
      (j ? 763 * b[j][1] : 98) + 107 * sin(0.21 * t + j),
      -172 + 129 * d[j][2] + 41 * cos(t * 0.39 + j)
    );
    const r = j ? 0.21 + 0.16 * a[j][2] : 1;
    c.scale(r, r);
    for (const side of [-1, 1]) line(32 * side, 91, 18 * side, 162, ink, 3);
    rect(-19, 151, 38, 32, '#4f201e');
    for (let i = 0; i < 5; i++) oval(0, 0, 117 - 22 * i, 133, i % 2 ? '#eb4b34' : '#ffb630');
    spot(0, 92, 43 + 71 * m[j], '#ffff81de');
    c.restore();
  }
}
function keys({ t, c, m, a, b, d, rect, gradient, line, spot, colors }) {
  c.rotate(-0.08 + 0.043 * sin(t * 0.22));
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
      const col = colors[i % 3];
      line(x, -35, (i - 23.5) * 29, -313, col, 1 + 3 * y);
      rect(x - 9, -86 - y * 68, 18, 55 + y * 65, col);
      spot(x, -37, 42 + 14 * b[i][0], col + '7b');
      if (black)
        rect(x - 13, -23, 26, 181 + y * 14, gradient(x - 13, 0, x + 12, 0, '#07040f', '#24163b', '#070512'));
      else
        rect(x - 24, -28, 48, 326 + y * 21, gradient(x - 24, 0, x + 24, 0, '#d4b989', '#fff9e7', '#eadcbf'));
      if (y > 0.34) rect(x - 11, (black ? 134 : 273) + y * 19, 22, 5, col);
    }
  rect(-718, -38, 1436, 13, gold);
}
function pendulum({ t, c, m, a, b, d, line, oval, bead, spot, colors }) {
  c.rotate(-0.064);
  line(-775, -321, 775, -321, gold, 9);
  for (let i = 0; i < 24; i++) {
    const x = (i - 11.5) * 58;
    const f = 1.51 + (0.613 * i) / 24;
    const swing = (0.49 + 0.26 * m[i % 12]) * sin((t + 2.4) * f + 0.16 * a[i][0] + 0.15 * b[i][2]);
    const dx = 63 * sin(swing),
      y = -321 + (1414 * cos(swing)) / (f * f);
    const color = colors[Math.floor(i / 8)];
    for (const side of [-1, 1]) line(x + side * 19, -321, x + dx, y, ivory, 1.8);
    bead(x + dx, y, 25 + 2.3 * d[i][1], color);
    spot(x + dx, y, 74, color + '47');
    oval(x + dx * 0.5, 346, 38, 14, color + '70', 2);
  }
}
function turntable({ c, clock, t, m, a, b, d, rect, gradient, bead, line, oval, colors }) {
  rect(-617, -384, 1234, 768, '#874220');
  rect(-593, -363, 1186, 726, '#272138');
  c.save();
  c.translate(-184, 0);
  oval(0, 0, 337, 337, '#9ca4c6');
  oval(0, 0, 326, 326, gradient(-197, -219, 221, 239, '#020414', '#4e536f', '#070b16', '#343c52', '#040413'));
  for (let i = 0; i < 74; i++) oval(0, 0, 101 + i * 3, 101 + i * 3, '#04061690', 2);
  c.rotate(3.49066 * clock);
  oval(0, 0, 107, 107, colors[2]);
  c.clip();
  for (let i = 0; i < 16; i++) {
    const y = 69 - i * 11 + 15 * a[i][0];
    line(-114, y, 113, y + 34, colors[i % 3], 7);
  }
  bead(0, 0, 12, ivory);
  c.restore();
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 9; j++) {
      rect(
        217 + i * 29,
        238 - 26 * j,
        21,
        19,
        m[i] * 9 + 0.59 * b[i][1] + 0.19 * d[i][2] > j ? colors[(j / 3) | 0] : '#161525'
      );
    }
  bead(383, -231, 67, '#aba89b');
  const x = 43 + 79 * sin(0.163 * t);
  line(383, -231, 237, -36, ivory, 14);
  line(237, -36, x, 73, ivory, 14);
  rect(x - 26, 44, 61, 66, '#101324');
  rect(x - 20, 104, 21, 16, colors[2]);
}
function metropolis({ t, w, h, m, rect, gradient, a, b, d, line, oval, colors }) {
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#070423', '#582386', '#120d29'));
  oval(76, -172, 96, 96, ivory);
  for (const s of [-1, 1])
    for (let i = 24; i > 0; i--) {
      const z = frac(t * 0.048 + i / 24);
      const x = 52 / (1.023 - z);
      const j = i + (s === 1 ? 24 : 0);
      const y = x * (1.63 + 0.84 * a[j][2]);
      const hue = s === 1 ? colors[2] : colors[0];
      const width = x * 0.54;
      rect(x * s - (s === 1 ? 0 : width), -y, width, y + x * 0.411, ink);
      for (let n = 0; n < 14; n++) {
        const span = width * (0.51 + 0.16 * b[j + n][1] + 0.33 * m[n % 12]);
        rect((x + 0.044 * width) * s, -y * 0.913 + (n * y) / 13, s * span, y * 0.027, hue);
      }
      line(s * x, x * 0.372, s * (x + width), (x + width) * 0.372, hue, 1.1 + 0.031 * x);
      line(s * x * 0.53, x * 0.374, s * x * 0.586, x * 0.423, ivory, 1 + x * 0.013);
    }
  for (let i = 0; i < 498; i++) {
    const x = w * 1.27 * d[i][1],
      y = 2 * h * (frac(i * 0.619 + t * 0.71) - 0.5);
    line(x, y, x - 3, y + 13, '#98c5ff76');
  }
}
function marbles({ table, line, rect, oval, bead, spot, colors }) {
  rect(-654, -379, 1308, 758, '#9d5424');
  rect(-632, -354, 1264, 708, ink);
  table.posts.forEach(({ x, y, hit }, i) => {
    const r = colors[i % 3];
    spot(x * 108, y * 108, 97, r + '4c');
    bead(x * 108, y * 108, 43, r);
    oval(x * 108, y * 108, 46 + 66 * hit, 46 + 66 * hit, r, 2);
  });
  table.balls.forEach(({ x, y }, i) => {
    const color = colors[i % 3];
    for (let j = 0; j < 31; j++) {
      const p = (((table.head - j) & 31) * 16 + i) * 4;
      const q = (((table.head - j - 1) & 31) * 16 + i) * 4;
      line(
        table.path[p] * 108,
        table.path[p + 1] * 108,
        table.path[q] * 108,
        table.path[q + 1] * 108,
        color + '9c',
        7 - 0.21 * j
      );
    }
    bead(x * 108, y * 108, 22, color);
  });
}
function silks({ t, c, a, b, d, m, gradient, colors }) {
  const paint = gradient(-720, 0, 720, 0, ...colors);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 174; i++) {
    const j = i % 12,
      turn = (TAU * j) / 12;
    c.beginPath();
    for (let x = -1100; x < 1100; x += 12) {
      const q = 0.0062 * x + 0.54 * t + turn + 0.26 * a[j][1];
      const r = 129 + 57 * sin(0.0046 * x - 0.78 * t) + 63 * m[j] + 24 * b[j][3];
      const y = r * sin(q) + 59 * cos(0.008 * x - 0.44 * t) + d[i][1] * 83 * sin(1.63 * q + 0.61 * d[j][0]);
      c.lineTo(x, y);
    }
    c.strokeStyle = paint;
    c.globalAlpha = 0.16 + 0.11 * m[j];
    c.lineWidth = 1.39;
    c.stroke();
  }
}
function prism({ t, c, m, a, b, d, v, oval, gradient, colors, w, h }) {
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
      c.rotate((j * TAU) / order);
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
function ferro({ c, t, m, a, b, d, oval, gradient, bead, colors }) {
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
      const spikes = Math.pow(0.5 + 0.5 * cos(theta * 31 + 1.41 * t), 9);
      const r =
        (299 - 34 * i) *
        (1 +
          (0.18 + 0.21 * pulse) * spikes +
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
function helix({ t, c, meter, a, b, d, spot, line, bead, colors }) {
  c.rotate(0.26 * sin(0.27 * t));
  for (let i = 0; i < 116; i++) {
    const x = 14 * i - 811;
    const center = 64 * sin(x * 0.006 + t * 0.41) + 26 * b[i][1];
    const q = x * 0.013 + t * 0.84 + 0.061 * d[i][2];
    const h = meter.ago(i % 12, 2 * abs(i - 58));
    const amplitude = 143 + 22 * a[i][3] + 43 * h;
    const dy = cos(q) * amplitude;
    line(x, center + dy, x, center + dy * (1 - h - 0.1), colors[0], 4);
    line(x, center - dy, x, center - dy * (1 - h - 0.1), colors[2], 4);
    for (const s of [-1, 1]) {
      const r = colors[s + 1];
      spot(x, center + s * dy, 36, r + '7b');
      bead(x, center + s * dy, 9 + s * sin(q) * 4, r);
    }
  }
}
function terrain({ w, h, c, meter, t, a, b, d, rect, oval, gradient, colors }) {
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#010921', '#b22988', ink));
  c.save();
  oval(0, -162, 157, 157, gradient(0, -319, 0, 0, ivory, '#ff2371'));
  c.clip();
  for (let k = 0; k < 8; k++) rect(-159, -164 + 21 * k, 318, k + 2, '#ad2080');
  c.restore();
  for (let j = 63; j >= 0; j--) {
    const xScale = (1 - j / 95) * w;
    c.beginPath();
    c.moveTo(-xScale, 2 * h);
    for (let i = 0; i <= 88; i++) {
      const k = Math.floor(i / 8),
        u = smooth(0, 1, frac(i / 8));
      const q = meter.ago(k, 2 * j) * (1 - u) + meter.ago(Math.min(11, k + 1), 2 * j) * u;
      const x = (i / 44 - 1) * xScale;
      const y =
        434 -
        j * 6.34 -
        (1 - j / 102) *
          (q * 191 +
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
  ...reef,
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
