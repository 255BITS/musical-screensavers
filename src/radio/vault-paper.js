// The same golden-angle flower and seed clock in flat ink.
import { mix, smooth, TAU } from '../random.js';

const evenings = [
  ['#ffc070', '#30276a', '#384436', '#ffc02e', '#ee7a0c'],
  ['#ff9c6a', '#32205d', '#484635', '#ffc83c', '#f08410'],
  ['#ffdc8c', '#194974', '#404e37', '#ffae2a', '#e6620e'],
];
const { sin, cos, PI } = Math;
const golden = 2.399963;

function dot(c, x, y, rx, ry, tint, turn = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, TAU);
  c.fillStyle = tint;
  c.fill();
}
// A petal, broad near its root and sharp at its end.
function petal(c, x, y, long, wide, tint, turn) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  c.moveTo(-0.5 * long, 0);
  c.quadraticCurveTo(-0.2 * long, -1.7 * wide, 0.5 * long, 0);
  c.quadraticCurveTo(-0.2 * long, 1.7 * wide, -0.5 * long, 0);
  c.fillStyle = tint;
  c.fill();
  c.restore();
}
function seed(c, x, y, long, turn, tint) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, -long);
  for (let i = -3; i <= 3; i++) {
    c.moveTo(0, -long);
    c.lineTo(0.42 * long * sin(0.42 * i), -long - 0.3 * long * cos(0.42 * i));
  }
  c.strokeStyle = tint;
  c.stroke();
  dot(c, 0, 0.02, 0.008, 0.022, '#6b4526');
  c.restore();
}

export function vault({ stroke: touch, c, musicalTime: t, a, design, w, h }) {
  const k = t % 35,
    [low, high, grass, ray, root] = evenings[Math.floor(Math.abs(3 * design[3] + a[9][0])) % 3];
  const u = Math.min(h, 0.62 * w) * 1.02;
  const sky = c.createLinearGradient(0, -h, 0, 0.7 * h);
  sky.addColorStop(0, high);
  sky.addColorStop(1, low);
  c.fillStyle = sky;
  c.fillRect(-1.6 * w, -1.6 * h, 3.2 * w, 3.2 * h);
  dot(c, 0.55 * w, -0.45 * h, 0.13 * u, 0.13 * u, '#fff4d2');

  const beat = touch.part(0, 0.5, 0),
    wind = sin(0.9 * t);
  const grey = smooth(9, 13, k) * (1 - smooth(26, 30, k)),
    open = 1 - smooth(6, 10, k) + smooth(27, 33, k),
    blow = Math.max(0, k - 18),
    gust = smooth(0, 1.2, blow) * (1 - smooth(1.2, 4, blow));
  const field = (y, n, size) => {
    c.beginPath();
    c.moveTo(-1.6 * w, 1.6 * h);
    for (let i = 0; i <= n; i++) {
      const x = mix(-1.6 * w, 1.6 * w, i / n);
      c.lineTo(x, y + 0.02 * u * sin(5 * x));
      c.lineTo(
        x + ((1.6 * w) / n) * (1 + 0.8 * wind + sin(7 * i)),
        y - size * u * (0.7 + 0.3 * sin(i * 2.4) + 0.4 * beat * sin(i)),
      );
    }
    c.lineTo(1.6 * w, 1.6 * h);
    c.fillStyle = grass;
    c.fill();
  };
  // The others stand further off.
  for (let i = 0; i < 9; i++) {
    const x = (((i * 0.618 + 0.09) % 1) * 2 - 1) * w,
      y = 0.36 * h + 0.1 * u * sin(3 * i),
      r = 0.13 * u;
    if (Math.abs(x) < 0.62 * u) continue;
    c.lineWidth = 0.02 * u;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, 1.6 * h);
    c.strokeStyle = grass;
    c.stroke();
    for (let j = 0; j < 16; j++) {
      const b = (TAU * j) / 16;
      dot(c, x + 0.6 * r * cos(b), y + 0.6 * r * sin(b), 0.45 * r, 0.12 * r, i % 2 ? ray : '#fffdf4', b);
    }
    dot(c, x, y, 0.4 * r, 0.4 * r, i % 2 ? root : '#efe8d8');
  }
  field(0.68 * h, 74, 0.2);

  c.save();
  c.scale(u, u);
  const x = 0.034 * wind + 0.11 * gust,
    y = -0.05 - 0.02 * beat + 0.03 * gust;
  c.beginPath();
  c.moveTo(0.16, 1.6 * (h / u));
  c.quadraticCurveTo(0.14, 0.5, x, y);
  c.lineWidth = 0.055;
  c.strokeStyle = '#72813d';
  c.stroke();
  c.translate(x, y);
  c.rotate(0.05 * wind + 0.07 * gust);
  c.lineWidth = 0.004;
  dot(c, 0, 0, 0.148, 0.148, '#88562d');
  if (open > 0)
    for (let i = 149; i >= 0; i--) {
      const q = Math.sqrt((i + 0.5) / 150),
        b = i * golden,
        from = 0.19 * q * open,
        long = (0.13 + 0.42 * q) * open * (1 + 0.07 * beat * sin(9 * b) + 0.07 * a[i][0]);
      petal(
        c,
        (from + 0.5 * long) * cos(b),
        (from + 0.5 * long) * sin(b),
        long,
        0.052 * open,
        i % 5 === 2 ? '#fff1a6' : i % 3 ? ray : root,
        b,
      );
    }
  if (grey > 0)
    for (let i = 0; i < 144; i++) {
      const b = i * golden,
        q = (i * 0.75488) % 1,
        span = 0.17 + 0.31 * Math.sqrt((i + 0.5) / 144),
        go = Math.max(0, blow - 4.9 * q),
        drift = go * smooth(0, 0.94, go);
      seed(
        c,
        0.13 * cos(b) + drift * (0.23 + 0.15 * q),
        0.13 * sin(b) - drift * (0.14 + 0.09 * a[i][1]) + 0.042 * sin(1.7 * go),
        span * grey,
        mix(b + PI / 2, 0.38 * sin(t + i), smooth(0, 1.4, go)),
        '#fffef6',
      );
    }
  c.restore();
  field(0.92 * h, 48, 0.26);
}
