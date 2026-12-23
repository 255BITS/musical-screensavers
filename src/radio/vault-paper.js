// Dent-de-lion, cut from paper: a dandelion, a lion, a clock, a sneeze, and a litter of cubs.
import { clamp, mix, smooth, TAU } from '../random.js';

const evenings = [
  ['#ffc070', '#7d8fc0', '#7d8a2c', '#ffc02e', '#ee7a0c'],
  ['#ff9c6a', '#5c5aa6', '#6f7a30', '#ffc83c', '#f08410'],
  ['#ffdc8c', '#6fb4c0', '#849634', '#ffae2a', '#e6620e'],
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
function face(c, k, { lid, jaw, look, squint }) {
  c.save();
  c.scale(k, k);
  for (const s of [1, -1]) {
    dot(c, 0.24 * s, -0.27, 0.1, 0.1, '#9a5a22');
    dot(c, 0.24 * s, -0.26, 0.062, 0.066, '#f2b99a');
  }
  dot(c, 0, 0.0, 0.3, 0.35, '#eba648');
  // The long nose, and the brow over the eyes.
  dot(c, 0, -0.03, 0.075, 0.2, '#f8cf82');
  for (const s of [1, -1]) dot(c, 0.15 * s, -0.135, 0.105, 0.036, '#f8cf82', -0.3 * s);
  dot(c, 0, 0.2 + 0.09 * jaw, 0.12, 0.09, '#f6e2c0');
  if (jaw > 0.03) dot(c, 0, 0.19 + 0.04 * jaw, 0.085, 0.09 * jaw, '#6e1c1e');
  for (const s of [1, -1]) {
    dot(c, 0.085 * s, 0.15, 0.115, 0.095, '#fbeed6');
    dot(c, 0.145 * s, -0.05, 0.066, 0.054, '#2a1408');
    dot(c, 0.145 * s + 0.018 * look, -0.05, 0.054, 0.043, '#f0a828');
    dot(c, 0.145 * s + 0.026 * look, -0.05, 0.026, 0.03, '#120806');
    dot(c, 0.145 * s - 0.018, -0.075, 0.014, 0.014, '#fff');
    const shut = 1 - lid * (1 - 0.7 * squint);
    c.save();
    c.beginPath();
    c.rect(0.05 * s - 0.2, -0.11, 0.5, 0.12 * shut);
    c.clip();
    dot(c, 0.145 * s, -0.05, 0.07, 0.058, '#d98f36');
    c.restore();
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      c.moveTo(0.14 * s, 0.11 + 0.025 * i);
      c.quadraticCurveTo(0.32 * s, 0.05 + 0.05 * i, 0.46 * s, 0.05 + 0.08 * i);
    }
    c.strokeStyle = '#fff6e6';
    c.stroke();
  }
  c.beginPath();
  c.moveTo(-0.1, 0.05);
  c.quadraticCurveTo(0, 0.02, 0.1, 0.05);
  c.quadraticCurveTo(0.05, 0.115, 0, 0.135);
  c.quadraticCurveTo(-0.05, 0.115, -0.1, 0.05);
  c.fillStyle = '#7a2f28';
  c.fill();
  c.restore();
}

export function vault({ stroke: touch, c, t, a, m, design, w, h }) {
  const time = t / 30 + 0.05 * a[9][0],
    lap = Math.floor(time),
    k = time - lap;
  const [low, high, grass, ray, root] = evenings[(((lap + Math.round(3 * design[3])) % 3) + 3) % 3];
  const u = Math.min(h, 0.62 * w) * 1.02;
  const sky = c.createLinearGradient(0, -h, 0, 0.7 * h);
  sky.addColorStop(0, high);
  sky.addColorStop(1, low);
  c.fillStyle = sky;
  c.fillRect(-1.6 * w, -1.6 * h, 3.2 * w, 3.2 * h);
  dot(c, 0.55 * w, -0.45 * h, 0.13 * u, 0.13 * u, '#fff4d2');

  const beat = touch.part(0, 0.5, 0),
    wind = sin(0.9 * t);
  const wakes = smooth(0.14, 0.2, k) * (1 - smooth(0.42, 0.46, k)) + smooth(0.5, 0.55, k),
    grey = smooth(0.46, 0.5, k),
    open = smooth(-0.02, 0.07, k) * (1 - smooth(0.42, 0.46, k)),
    itch = smooth(0.64, 0.7, k) * (1 - smooth(0.705, 0.71, k)),
    blow = Math.max(0, k - 0.705) * 30,
    lid = smooth(0.18, 0.21, k) * (1 - smooth(0.4, 0.43, k)) + smooth(0.54, 0.57, k);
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
  c.beginPath();
  c.moveTo(0.16, 1.6 * (h / u));
  c.quadraticCurveTo(0.14, 0.5, 0, 0.1);
  c.lineWidth = 0.055;
  c.strokeStyle = '#7d8a3a';
  c.stroke();
  c.translate(0.02 * wind, -0.05 - 0.02 * beat);
  c.rotate(0.05 * wind - 0.18 * itch);
  c.lineWidth = 0.006;
  // The rays open to the rim when the head comes out. What they grow on is behind it.
  dot(c, 0, 0, 0.34 * open, 0.34 * open, root);
  if (grey < 1)
    for (let i = 109; i >= 0; i--) {
      const q = (i + 0.5) / 110,
        b = i * golden,
        away = wakes * smooth(0.0, 0.5, wakes * 1.5 - 0.5 * q);
      const from = mix(0.34 * Math.sqrt(q), 0.17, away) * mix(0.4, 1, open),
        long = mix(0.2 + 0.4 * q, 0.56 + 0.16 * q, away) * mix(0.35, 1, open) * (1 - grey);
      const s = 1 + 0.12 * beat * sin(9 * b);
      petal(
        c,
        (from + 0.5 * long) * cos(b),
        (from + 0.5 * long) * sin(b),
        long * s,
        0.05,
        sin(i * 7.3) > -0.5 ? ray : root,
        b,
      );
    }
  if (grey > 0)
    for (let i = 0; i < 90; i++) {
      const b = i * golden,
        q = (i * 0.618) % 1,
        go = Math.max(0, blow - 0.8 * q);
      if (i === 0 && k > 0.7) {
        seed(c, 0.02, -0.3, 0.13, 0.15 * wind, '#fffef6');
        continue;
      }
      const r = 0.3 + 0.1 * grey;
      seed(
        c,
        r * cos(b) + go * (0.22 + 0.2 * q),
        r * sin(b) - go * (0.12 + 0.12 * ((i * 0.754) % 1)),
        0.3 * grey,
        mix(b + PI / 2, 0.4 * sin(t + i), smooth(0, 1.2, go)),
        '#fffef6',
      );
    }
  if (wakes > 0.01)
    face(c, 0.95 * wakes, {
      lid,
      jaw: clamp(Math.max(0.5 * m[5] * lid, itch, k > 0.7 && k < 0.73 ? 1 : 0)),
      look: k > 0.57 && k < 0.7 ? -0.5 : sin(0.7 * t),
      squint: itch,
    });
  c.restore();
  // Where the seeds came down, small ones come up.
  for (const [i, x, y, r] of [
    [0, -0.62, 0.42, 0.42],
    [1, 0.66, 0.34, 0.46],
    [2, 0.12, 0.6, 0.36],
    [3, -1.12, 0.3, 0.4],
    [4, 1.18, 0.5, 0.38],
  ]) {
    const up = smooth(0.78 + 0.02 * i, 0.82 + 0.02 * i, k) * (1 - smooth(0.975, 1, k));
    if (up < 0.01) continue;
    c.save();
    c.translate(x * u, (y + 1.1 * (1 - up)) * u);
    c.rotate(0.06 * sin(2 * t + 2 * i));
    c.scale(r * u, r * u);
    for (let j = 0; j < 44; j++) {
      const b = j * golden,
        far = 0.4 + 0.07 * (j % 3);
      petal(c, far * cos(b), far * sin(b), 0.42, 0.045, j % 3 ? ray : root, b);
    }
    c.lineWidth = 0.008;
    face(c, 0.95, { lid: smooth(0.83 + 0.02 * i, 0.85 + 0.02 * i, k), jaw: 0.5 * m[5], look: -x, squint: 0 });
    c.restore();
  }
  field(0.92 * h, 48, 0.26);
}
