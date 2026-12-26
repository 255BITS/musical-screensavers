// The black hole and its dragon in ink. The streams of the disc break up into scales,
// they wind off into a dragon, it lies around the shadow with its tail in its mouth, and
// turns to light again.
import { clamp, mix, smooth, TAU } from '../random.js';

const { abs, cos, hypot, PI, sin } = Math;
const ivory = '#ffe8be';
const dress = [
  ['#8c1410', '#f0a02c', '#ffd98a'],
  ['#0d6b52', '#e8b440', '#f4ecb4'],
  ['#1c4fc0', '#8fd8ff', '#eaf8ff'],
];
const cycle = 38;
function hunt(clock, design) {
  const n = Math.floor(clock / cycle),
    s = clock - n * cycle;
  const k = smooth(4, 17, s),
    ring = smooth(15, 20, s);
  return {
    left: Math.max(1 - 0.75 * k, smooth(30, 36, s)),
    ring,
    scaled: smooth(0.8, 3, s) * smooth(17, 12, s),
    // How much of it has come out of the dark, and gone again.
    show: clamp((s - 3) / 4) * smooth(36, 32, s),
    at: 1.1 + 0.62 * s,
    fire: k * smooth(36, 31, s),
    side: (n + (design[7] > 0 ? 1 : 0)) % 2 ? 1 : -1,
    ink: dress[(((n + Math.floor(1.5 + 1.4 * design[2])) % 3) + 3) % 3],
  };
}
// One half lies behind the hole, the other half in front of it.
function beast({ c, stroke: touch, m, spot }, { show, ring, at, fire, ink }, front) {
  if (show <= 0) return;
  const count = 150,
    span = mix(4.4, TAU * 0.955, ring) * show,
    wide = mix(560, 318, ring),
    high = mix(190, 318, ring);
  const point = (i) => {
    const u = i / count,
      f = at - span * u;
    return [wide * cos(f), high * sin(f) + 7 * (1 - ring) * sin(9 * f + at), sin(f) > 0, f];
  };
  const thick = (u) => (24 + 9 * smooth(0, 0.2, u)) * (1 - 0.93 * smooth(0.4, 1, u));
  // First the crest and the hide, then the scales on it.
  for (let k = 2 * count + 1; k >= 0; k--) {
    const i = k % (count + 1),
      hide = k > count,
      [x, y, near] = point(i);
    if (near !== front) continue;
    const u = i / count,
      [x2, y2] = point(i - 1),
      l = hypot(x2 - x, y2 - y) || 1,
      nx = -(y2 - y) / l,
      ny = (x2 - x) / l,
      r = thick(u),
      // The crest is on the outside.
      out = nx * x + ny * y > 0 ? 1 : -1;
    c.fillStyle = ink[1];
    if (hide && i % 3 === 0) {
      c.beginPath();
      c.moveTo(x + out * nx * r * 0.7 + (x2 - x) * 2, y + out * ny * r * 0.7 + (y2 - y) * 2);
      c.lineTo(x + out * nx * r * 1.75 - (x2 - x) * 2, y + out * ny * r * 1.75 - (y2 - y) * 2);
      c.lineTo(x + out * nx * r * 0.7 - (x2 - x), y + out * ny * r * 0.7 - (y2 - y));
      c.fill();
    }
    if (hide) {
      c.lineWidth = 2 * r;
      c.strokeStyle = ink[0];
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x2, y2);
      c.stroke();
      continue;
    }
    const glow = 0.5 + 0.5 * sin(u * 40 - at * 7);
    // A row of scales, brighter with what it has eaten.
    c.fillStyle = i % 2 ? ink[1] : ink[2];
    for (let j = -2; j <= 2; j++) {
      const w = (j + (i % 2) * 0.5) * 0.36 * r;
      c.globalAlpha = clamp(0.3 + 0.75 * fire * glow + 0.5 * m[i % 12] + 0.3 * touch.part(0, u, 0.3));
      c.beginPath();
      c.arc(x + nx * w, y + ny * w, r * 0.17, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  const [x, y, near, f] = point(0);
  if (near !== front) return;
  c.save();
  c.translate(x, y);
  c.rotate(Math.atan2(high * cos(f), -wide * sin(f)));
  // Its back is on the outside of the ring.
  c.scale(1.2, -1.2);
  const jaw = 0.12 + (0.3 + 0.3 * m[1]) * (1 - ring) + 0.1 * abs(sin(at * 4)) * (1 - ring);
  for (let i = 0; i < 17; i++) {
    const a = PI + (i - 8) * 0.13,
      l = 92 + 22 * sin(i * 2.4 + at * 3);
    c.beginPath();
    c.moveTo(12, (i - 8) * -3.4);
    c.quadraticCurveTo(0.5 * l * cos(a), 0.7 * l * sin(a), l * cos(a), l * sin(a) + 6 * sin(at * 5 + i));
    c.lineTo(8, (i - 8) * -3.4 + 7);
    c.fillStyle = i % 2 ? ink[1] : ink[0];
    c.fill();
  }
  const shape = (points, tint) => {
    c.beginPath();
    points.forEach(([px, py], i) =>
      i % 2 ? null : i ? c.quadraticCurveTo(...points[i - 1], px, py) : c.moveTo(px, py),
    );
    c.closePath();
    c.fillStyle = tint;
    c.fill();
  };
  c.save();
  c.rotate(-jaw);
  shape(
    [
      [8, -6],
      [60, -8],
      [102, -4],
      [104, -20],
      [82, -24],
      [30, -34],
      [4, -26],
    ],
    ink[1],
  );
  c.fillStyle = '#fff4d8';
  for (const k of [50, 66, 82, 96])
    shape(
      [
        [k, -7],
        [k + 4, 4],
        [k + 4, 6 + k * 0.05],
        [k + 6, 0],
        [k + 9, -7],
      ],
      '#fff4d8',
    );
  c.restore();
  shape(
    [
      [0, -10],
      [50, -12],
      [106, -2],
      [122, 4],
      [114, 22],
      [98, 28],
      [86, 16],
      [62, 30],
      [40, 38],
      [10, 44],
      [-8, 24],
    ],
    ink[0],
  );
  shape(
    [
      [20, 30],
      [40, 44],
      [66, 27],
      [50, 26],
      [30, 24],
    ],
    ink[1],
  );
  for (const k of [54, 72, 90, 106])
    shape(
      [
        [k, -5],
        [k + 4, -14],
        [k + 4, -18],
        [k + 7, -10],
        [k + 9, -3],
      ],
      '#fff4d8',
    );
  for (const k of [0, 1]) {
    c.beginPath();
    c.moveTo(8 - 6 * k, 38);
    c.quadraticCurveTo(-22, 66, -66 - 8 * k, 62 + 12 * k);
    c.moveTo(-24, 58);
    c.lineTo(-20, 84);
    c.strokeStyle = '#f6e4bd';
    c.lineWidth = 6 - 2 * k;
    c.stroke();
  }
  c.beginPath();
  c.moveTo(104, 14);
  c.bezierCurveTo(140, 40, 60, 52 + 10 * sin(at * 4), -60, 30 + 14 * sin(at * 3));
  c.strokeStyle = ink[2];
  c.lineWidth = 3;
  c.stroke();
  c.beginPath();
  c.arc(44, 20, 9, 0, TAU);
  c.fillStyle = '#ffd23c';
  c.fill();
  c.beginPath();
  c.ellipse(46, 20, 2.6, 7.6, 0, 0, TAU);
  c.fillStyle = '#120404';
  c.fill();
  c.restore();
  spot(x, y, 170 * fire, ink[1] + '55');
}
export function pulsar(pad) {
  const { stroke: touch, c, musicalTime: t, m, v, oval, spot, strip, cache, a, b, d, colors, design } = pad;
  const act = hunt(t, design);
  // The three images of the disk carry the same three spectra. Fit
  // one to each orbit after the music has moved it. The margin beyond
  // either end keeps the round line caps clear of the repeat seam.
  const gas = (cache.gas ??= colors.map((color) => strip(960, colors[1], color, ivory, colors[2])));
  c.imageSmoothingEnabled = false;
  c.rotate(0.28 * v[5]);
  c.scale(0.92 * act.side, 0.92);
  spot(0, 0, 526, colors[0] + '42');
  const tilt = 0.193 + 0.062 * v[4] + 0.039 * sin(t * 0.19);
  // Far face, inverted underside, then the direct view of approaching
  // and receding gas. Only the two distant images fall behind the shadow.
  for (let j = 0; j < 3; j++) {
    if (j === 2) {
      beast(pad, act, false);
      spot(0, 0, 211, colors[2] + '96');
      oval(0, 0, 146, 146, '#010310');
      oval(0, 0, 147, 147, ivory, 2.3);
      oval(0, 0, 152, 152, colors[1] + '81', 4);
    }
    // The dragon has eaten the outer rings first.
    for (let i = 0; i < 126 * act.left; i++) {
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
      const strength = (j === 1 ? 0.38 : 1) * (0.92 - 0.0058 * i) * (0.36 + 0.64 * act.left);
      const glint = gas[j === 2 ? 0 : i % 3](width);
      c.globalAlpha = strength * 0.19;
      oval(0, 0, width, h, glint, 2.1, start, start + PI);
      c.globalAlpha = strength;
      if (act.scaled > 0) {
        // Every other row is half a scale further on.
        c.setLineDash([mix(60, 13, act.scaled), 7 * act.scaled]);
        c.lineDashOffset = (i % 2) * 10 - 26 * t;
      }
      oval(0, 0, width, h, glint, 1.87 + 2.43 * m[i % 12], f, f + 0.48 + 0.21 * d[i][2]);
      c.setLineDash([]);
    }
    c.globalAlpha = 1;
  }
  beast(pad, act, true);
}
