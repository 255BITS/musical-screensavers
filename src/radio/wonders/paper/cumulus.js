import { mix, smooth } from '../../../random.js';

const { sin, cos, abs, PI } = Math;

// Noon, golden hour, dusk: top, middle and foot of the sky, lit and shaded wool,
// hill, grass.
const hours = [
  ['#1652b8', '#4f9fe8', '#cfe9f8', '#ffffff', '#b3c3e0', '#6da53a', '#2f6d22'],
  ['#2b5aa6', '#93b4d4', '#ffd48a', '#fff0cf', '#c3a9b8', '#97962f', '#56631c'],
  ['#2a2f80', '#8a63b4', '#ff9a94', '#ffc9bf', '#8f78b8', '#5d6a50', '#2c3a3c'],
];
// The wool of a sheep, and the same balls as a cloud: x, y, radius.
const wool = [
    [-30, -3, 21],
    [-14, -14, 21],
    [6, -16, 21],
    [24, -9, 19],
    [30, 5, 17],
    [12, 9, 20],
    [-8, 10, 20],
    [-27, 9, 18],
    [0, -2, 24],
    [37, -10, 12],
  ],
  puff = [
    [-50, 6, 17],
    [-32, -7, 23],
    [-8, -22, 29],
    [18, -13, 26],
    [48, 5, 18],
    [25, 8, 20],
    [-4, 8, 21],
    [-29, 9, 19],
    [2, -5, 26],
    [64, 11, 11],
  ];

// Sheep on a hill. One after another they float off the grass and are clouds.
export function cumulus({ c, w, h, t, clock, a, d, m, design, gradient, rect, oval, spot, punch, colors }) {
  const hand = design[3] > 0 ? 1 : -1,
    hour = hours[Math.floor(clock / 45) % 3],
    crest = (x) => h * (0.24 + (0.17 * hand * x) / w) + 9 * sin(0.009 * x + 3 * design[5]);
  rect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h, gradient(0, -h, 0, 0.5 * h, ...hour.slice(0, 3)));
  const sx = 0.62 * w * hand,
    sy = -0.62 * h + (0.5 * h * (clock % 135)) / 135;
  spot(sx, sy, 330, hour[3] + 'a0');
  oval(sx, sy, 34 + 2 * m[0], 34 + 2 * m[0], '#fffdf0');

  const flock = Array.from({ length: 10 }, (_, i) => {
    // Up for a while, then down again to graze.
    const q = (((clock / 46 + i * 0.1 + 0.02 * design[i]) % 1) + 1) % 1,
      up = smooth(0.06, 0.2, q) * (1 - smooth(0.74, 0.9, q));
    const lane = ((i * 0.618 + 0.2) % 1) * 2 - 1,
      ground = 0.82 * w * lane,
      depth = (i * 0.382) % 1;
    const x = mix(ground, 0.86 * w * (((i * 0.7548 + 0.1) % 1) * 2 - 1), up) + 8 * a[i][0] * up,
      y = mix(crest(ground) + 26 + 0.24 * h * depth, h * (-0.74 + 0.62 * ((i * 0.4142) % 1)), up);
    return {
      i,
      x,
      y: y - 6 * punch[0] * up,
      k: smooth(0.15, 0.95, up),
      size: mix(0.8 + 0.5 * depth, 1.5, up),
      up,
    };
  });
  const draw = ({ i, x, y, k, size }) => {
    const side = i % 2 ? 1 : -1,
      black = i === 3,
      lit = black ? '#6d6f86' : hour[3],
      dim = black ? '#34364a' : hour[4];
    c.save();
    c.translate(x, y - 40 * size);
    c.scale(side * size, size);
    const solid = 1 - smooth(0.4, 0.8, k);
    if (solid > 0) {
      c.strokeStyle = '#2a2430';
      c.lineWidth = 7;
      c.lineCap = 'round';
      for (const [u, lag] of [
        [-22, 0],
        [-14, 2],
        [16, 1],
        [24, 3],
      ]) {
        const swing = 14 * smooth(0, 0.2, k) * sin(5 * t + lag);
        c.beginPath();
        c.moveTo(u, 14);
        c.lineTo(u + swing, 14 + 28 * solid);
        c.stroke();
      }
    }
    const balls = wool.map((p, j) => p.map((v, n) => mix(v, puff[j][n], k)));
    for (const [u, v, r] of balls) oval(u, v + 3, r + 2, r + 2, dim);
    for (const [u, v, r] of balls) oval(u, v, r, r, gradient(u + 4, v - r, u - 3, v + r, lit, lit, dim));
    if (solid > 0) {
      const low = (1 - smooth(0.02, 0.2, k)) * (0.5 + 0.5 * sin(0.7 * clock + i) > 0.35 ? 1 : 0);
      c.translate(47, mix(-18, 16, low));
      c.rotate(mix(0.25, 1.1, low));
      c.scale(solid, solid);
      oval(-2, 9, 13, 4.5, '#3a3038');
      oval(7, 3, 19, 11, '#2a2430');
      oval(-7, -8, 9, 7, lit);
      oval(6, -1, 2.4, 2.4, '#ffffff');
    }
    c.restore();
  };
  for (const one of flock) if (one.up > 0.35) draw(one);

  // The hill.
  c.beginPath();
  c.moveTo(-1.4 * w, 1.4 * h);
  for (let i = 0; i <= 48; i++) {
    const x = 1.4 * w * (i / 24 - 1);
    c.lineTo(x, crest(x));
  }
  c.lineTo(1.4 * w, 1.4 * h);
  c.closePath();
  c.fillStyle = gradient(0, 0.05 * h, 0, h, hour[5], hour[5], hour[6]);
  c.fill();
  flock.sort((p, q) => p.y - q.y);
  for (const one of flock) {
    if (one.up > 0.35) continue;
    // Its shadow stays behind on the grass.
    const foot = crest(one.x) + 26 + 0.24 * h * ((one.i * 0.382) % 1);
    c.globalAlpha = 0.3 * (1 - 1.8 * one.up);
    oval(one.x, foot + 2, 50 * one.size, 11 * one.size, '#12300f');
    c.globalAlpha = 1;
    draw(one);
  }

  // Grass that leans in from both sides, with flowers in it.
  c.strokeStyle = hour[6];
  for (let i = 0; i < 190; i++) {
    const x = 1.15 * w * (((i * 0.61803) % 1) * 2 - 1),
      side = smooth(0.3, 1, abs(x) / w);
    const tall = (30 + 50 * ((i * 0.7548) % 1) + 170 * side * ((i * 0.327) % 1)) * (1 + 0.1 * a[i][1]),
      lean = -0.25 * tall * (x / w) + 10 * sin(0.9 * t + x * 0.01) + 6 * d[i][1];
    c.lineWidth = 3 + 3 * ((i * 0.41) % 1);
    c.beginPath();
    c.moveTo(x, 1.15 * h);
    c.quadraticCurveTo(x, h - 0.6 * tall, x + lean, h - tall);
    c.stroke();
    if (i % 13) continue;
    const r = 11 + 5 * m[i % 12];
    if (i % 2) oval(x + lean, h - tall, r * 1.2, r, '#e8321f');
    else
      for (let k = 0; k < 9; k++) {
        const u = (k * 2 * PI) / 9;
        oval(x + lean + 0.7 * r * cos(u), h - tall + 0.6 * r * sin(u), 0.5 * r, 0.36 * r, '#fbfaff');
      }
    oval(x + lean, h - tall, 0.34 * r, 0.3 * r, i % 2 ? '#2a1420' : colors[2]);
  }
  // Our own shoes.
  for (const side of [-1, 1]) {
    const x = -0.24 * w * hand + 42 * side,
      y = h - 34 + 5 * punch[side > 0 ? 0 : 1];
    oval(x, y, 38, 52, '#c8241c');
    oval(x, y - 26, 34, 27, '#fbf4e6');
    c.strokeStyle = '#fbf4e6';
    c.lineWidth = 5;
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      c.moveTo(x - 15, y + 10 + 13 * k);
      c.lineTo(x + 15, y + 6 + 13 * k);
      c.stroke();
    }
  }
}
