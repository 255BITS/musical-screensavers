import { TAU, clamp, mix, random, smooth } from '../../random.js';
import { finish } from '../../gradual.js';

// The pictures that lie hidden on the faces of the dominoes. One domino is one
// pixel, so they are painted large and simple, with shapes that still read when
// a whole eye is five dominoes wide. All are drawn in units of one domino.
export const COLS = 120;
export const ROWS = 68;
const FINE = 8;
const { sin, cos, PI, hypot, abs, atan2, sqrt } = Math;

const sheets = {};
export function sheet(fine = FINE) {
  sheets[fine] ??= Object.assign(document.createElement('canvas'), {
    width: COLS * fine,
    height: ROWS * fine,
  });
  const c = sheets[fine].getContext('2d', { willReadFrequently: true });
  c.setTransform(fine, 0, 0, fine, 0, 0);
  c.globalAlpha = 1;
  c.lineCap = c.lineJoin = 'round';
  c.fillStyle = '#000';
  c.fillRect(0, 0, COLS, ROWS);
  return c;
}

// A smooth curve through the points.
function trace(c, p, closed = true) {
  const n = p.length,
    at = (i) => (closed ? p[(i + n) % n] : p[clamp(i, 0, n - 1)]);
  c.beginPath();
  c.moveTo(...p[0]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    c.bezierCurveTo(
      b[0] + (d[0] - a[0]) / 6,
      b[1] + (d[1] - a[1]) / 6,
      d[0] - (e[0] - b[0]) / 6,
      d[1] - (e[1] - b[1]) / 6,
      d[0],
      d[1],
    );
  }
  if (closed) c.closePath();
}
export const blob = (c, paint, p) => {
  trace(c, p);
  c.fillStyle = paint;
  c.fill();
};
export const line = (c, paint, width, p) => {
  trace(c, p, false);
  c.strokeStyle = paint;
  c.lineWidth = width;
  c.stroke();
};
export const oval = (c, paint, x, y, rx, ry = rx, turn = 0) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, TAU);
  c.fillStyle = paint;
  c.fill();
};
export const wash = (c, stops, x0, y0, x1, y1) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
};
export const glow = (c, stops, x, y, r, from = 0) => {
  const g = c.createRadialGradient(x, y, from, x, y, r);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
};
const both = (c, middle, draw) => {
  draw(1);
  c.save();
  c.translate(2 * middle, 0);
  c.scale(-1, 1);
  draw(-1);
  c.restore();
};
// A long pointed mark: a stripe, a leaf, a lock of hair.
export const wedge = (c, paint, p, width) => {
  const left = [],
    right = [];
  p.forEach(([x, y], i) => {
    const a = p[Math.max(0, i - 1)],
      b = p[Math.min(p.length - 1, i + 1)];
    const l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = 0.5 * width * sin(PI * Math.pow((i + 0.02) / (p.length - 0.96), 0.7));
    left.push([x - ((b[1] - a[1]) / l) * w, y + ((b[0] - a[0]) / l) * w]);
    right.unshift([x + ((b[1] - a[1]) / l) * w, y - ((b[0] - a[0]) / l) * w]);
  });
  blob(c, paint, [...left, ...right]);
};
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
const blend = (list, x) => {
  const k = clamp(x) * (list.length - 1),
    i = Math.min(list.length - 2, Math.floor(k));
  return rgb(...[0, 1, 2].map((j) => mix(list[i][j], list[i + 1][j], k - i)));
};

function tiger(c, rng) {
  c.fillStyle = glow(c, ['#1c7f86', '#0d4b62', '#07213c'], 60, 26, 72);
  c.fillRect(0, 0, COLS, ROWS);
  // Night leaves close in from both sides.
  for (let i = 0; i < 64; i++) {
    const side = i % 2 ? 1 : -1,
      far = i / 64;
    const x = 60 + side * mix(66, 34 + 12 * rng(), 0.35 + 0.65 * rng()),
      y = -4 + 78 * rng();
    const a = (side > 0 ? PI : 0) + side * (0.9 * rng() - 0.55),
      l = 12 + 16 * rng();
    const tone = blend(
      [
        [6, 48, 66],
        [14, 104, 98],
        [44, 158, 112],
        [150, 206, 96],
      ],
      0.15 + 0.65 * far * rng() + 0.2 * rng(),
    );
    wedge(
      c,
      tone,
      [0, 0.25, 0.5, 0.75, 1].map((u) => [
        x + cos(a) * l * u - sin(a) * 2.5 * sin(PI * u),
        y + sin(a) * l * u + cos(a) * 2.5 * sin(PI * u),
      ]),
      4.6,
    );
  }
  // Shoulders in the dark below the head.
  blob(c, '#8a3410', [
    [22, 74],
    [28, 62],
    [42, 55],
    [78, 55],
    [92, 62],
    [98, 74],
  ]);
  const fur = glow(c, ['#ffbb3d', '#ff9320', '#ee6310', '#b8390c'], 60, 32, 42);
  both(c, 60, () => {
    oval(c, '#c4450d', 84, 11, 9.4, 9, 0.5);
    oval(c, '#2a0e12', 84.4, 11.6, 6.2, 6, 0.5);
    oval(c, '#ffe9c4', 83.6, 13, 3, 3.4, 0.6);
    // Ruff.
    blob(c, '#f7dfb8', [
      [60, 30],
      [90, 28],
      [97, 36],
      [92, 40],
      [99, 48],
      [91, 51],
      [93, 60],
      [84, 60],
      [82, 66],
      [72, 65],
      [60, 67],
    ]);
  });
  blob(c, fur, [
    [60, 4.5],
    [73, 6],
    [84, 13],
    [90, 25],
    [91, 37],
    [88, 49],
    [79, 58],
    [66, 63],
    [54, 63],
    [41, 58],
    [32, 49],
    [29, 37],
    [30, 25],
    [36, 13],
    [47, 6],
  ]);
  both(c, 60, () => {
    // White above the eye, on the cheek and around the mouth.
    blob(c, '#fff3d8', [
      [66, 25],
      [73, 19.5],
      [81, 22],
      [83, 28],
      [75, 26],
    ]);
    blob(c, '#fff0d2', [
      [62, 49],
      [74, 43],
      [85, 41],
      [88, 47],
      [81, 57],
      [70, 64],
      [60, 65],
    ]);
  });
  // The bridge of the nose.
  blob(c, wash(c, ['#ffb23a', '#ffc85e', '#f08a2a'], 60, 14, 60, 44), [
    [55.5, 20],
    [64.5, 20],
    [66, 32],
    [67.5, 42],
    [60, 46],
    [52.5, 42],
    [54, 32],
  ]);
  both(c, 60, () => {
    oval(c, '#fffaf0', 67.4, 50, 8.6, 6.6, 0.12);
    const ink = '#1a0a10';
    // Stripes: they run in from the outline and point at the eyes.
    const stripe = (w, ...p) => wedge(c, ink, p, w);
    stripe(3, [60, 5], [61.2, 9], [60.6, 13], [60.2, 17]);
    stripe(3, [63, 6], [68, 9], [70, 13], [68.4, 17]);
    stripe(2.6, [62, 12], [65, 15], [65, 18], [63.4, 21]);
    stripe(3.4, [71, 6.5], [76, 11], [78, 15], [76, 18]);
    stripe(3.6, [90, 23], [86, 21], [83.6, 23], [84, 27]);
    stripe(3.8, [92, 32], [87, 30], [84, 32], [83.4, 36]);
    stripe(4, [92, 42], [86, 38], [81, 38.5], [77, 41]);
    stripe(3.6, [89, 51], [84, 46.5], [80, 46], [76.4, 47.4]);
    stripe(3.2, [82, 59], [80, 54], [77.5, 52.5], [75.4, 53]);
    // The eye.
    blob(c, ink, [
      [64.6, 36.4],
      [68, 30.5],
      [75, 27.6],
      [81.6, 29.4],
      [79, 35],
      [73, 37.6],
      [68, 37],
      [65.4, 41.4],
    ]);
    oval(c, glow(c, ['#f7ff9a', '#c8ee3a', '#3fae4e'], 73.4, 32.4, 4.4), 73.6, 32.6, 4.3, 3.9);
    oval(c, '#04060c', 73.2, 32.6, 1.75, 2.3);
    oval(c, '#ffffff', 74.8, 31, 1.05);
    line(c, ink, 1.3, [
      [60, 46],
      [60, 51.6],
      [64, 55.4],
      [70, 54.6],
    ]);
    for (const [x, y] of [
      [66, 49],
      [69.6, 48],
      [70, 51.4],
    ])
      oval(c, '#8a6a5c', x, y, 0.6);
    for (let i = 0; i < 3; i++)
      line(c, 'rgba(255,255,255,.9)', 0.55, [
        [70, 48.5 + 2 * i],
        [82, 45.5 + 4 * i],
        [97, 43.5 + 7.5 * i],
      ]);
  });
  blob(c, wash(c, ['#ff9d96', '#d14a58', '#7c1c34'], 60, 40, 60, 47), [
    [54.4, 41],
    [60, 40],
    [65.6, 41],
    [64, 45],
    [60, 47.4],
    [56, 45],
  ]);
  oval(c, '#fff6e2', 60, 60, 6, 3.4);
}

function wave(c, rng) {
  c.fillStyle = wash(c, ['#e8b66a', '#f6d9a0', '#fbecc6'], 0, 0, 0, 50);
  c.fillRect(0, 0, COLS, ROWS);
  oval(c, glow(c, ['#ff7a4a', '#f2512f'], 92, 17, 9), 92, 17, 8.4);
  for (const [x, y, l] of [
    [96, 21, 30],
    [82, 12, 24],
    [104, 9, 22],
  ])
    line(c, '#fbe8c0', 1.5, [
      [x - l / 2, y],
      [x, y - 0.8],
      [x + l / 2, y + 0.3],
    ]);
  // The mountain, small and far away.
  blob(c, wash(c, ['#31598c', '#7ba0b4'], 0, 38, 0, 54), [
    [63, 54],
    [72, 48],
    [77.5, 40],
    [80, 38.4],
    [83, 40.4],
    [90, 49],
    [100, 54],
  ]);
  blob(c, '#ffffff', [
    [74.6, 45],
    [77.5, 40],
    [80, 38.4],
    [83, 40.4],
    [86, 45],
    [83.6, 44],
    [81.6, 46.6],
    [79.6, 44],
    [77, 46.4],
  ]);
  const deep = '#0c2f63',
    mid = '#1a5b9c',
    pale = '#5fb1cf',
    foam = '#fffdf2';
  // Outer edge of the breaker, from the sea up and over, then its hollow.
  const back = [
    [-6, 40],
    [2, 26],
    [12, 14],
    [25, 6.5],
    [40, 4],
    [54, 7],
    [65, 14],
    [71, 23],
  ];
  const hollow = [
    [66, 23],
    [58, 19],
    [48, 20],
    [40, 26],
    [36, 35],
    [38, 45],
    [46, 53],
    [58, 57],
    [74, 56],
    [92, 50],
    [106, 49],
    [128, 55],
  ];
  blob(c, wash(c, [mid, deep, '#071d44'], 0, 5, 0, 66), [...back, ...hollow, [128, 80], [-10, 80]]);
  // Water drawn up the wall in ribs.
  c.save();
  trace(c, [...back, ...hollow, [128, 80], [-10, 80]]);
  c.clip();
  for (let i = 0; i < 9; i++) {
    const u = i / 9;
    const p = [
      [mix(63, 26, u), mix(20, 7, u)],
      [mix(48, 14, u), mix(17.4, 16, u)],
      [mix(37, 2, u), mix(26, 34, u)],
      [mix(33, -6, u), mix(37, 54, u)],
      [mix(37, 2, u), mix(49, 74, u)],
      [mix(50, 20, u), mix(59, 86, u)],
      [mix(72, 48, u), mix(62, 92, u)],
      [mix(98, 90, u), mix(57, 90, u)],
      [126, mix(60, 96, u)],
    ];
    line(c, i % 2 ? pale : '#2f7fbb', i % 2 ? 1.5 : 2.4, p);
  }
  c.restore();
  // Foam along the lip, with its claws.
  const lip = (u) => {
    const k = u * 6.999,
      i = Math.floor(k),
      a = back[i],
      b = back[Math.min(7, i + 1)];
    return [mix(a[0], b[0], k - i), mix(a[1], b[1], k - i)];
  };
  for (let i = 0; i < 34; i++) {
    const [x, y] = lip(0.24 + (0.76 * i) / 33);
    oval(c, foam, x + 0.6 * (rng() - 0.5), y + 0.7 + 0.8 * rng(), 1.7 + 1.2 * rng());
  }
  for (let i = 0; i < 17; i++) {
    const u = i / 16;
    const [x, y] = lip(0.4 + 0.6 * u);
    const down = 1.1 - 1.1 * u,
      l = 5.6 + 3.4 * sin(u * 9 + 1) + 3 * u;
    const a = mix(2, 0.6, u) + 0.25 * sin(i * 2.3);
    const tip = [x + cos(a) * l, y + sin(a) * l + down];
    line(c, foam, 2.1, [[x, y], [mix(x, tip[0], 0.6) + 1.1, mix(y, tip[1], 0.5)], tip]);
    line(c, foam, 1.1, [tip, [tip[0] - 0.4, tip[1] + 1.9], [tip[0] - 2, tip[1] + 2.5]]);
    oval(c, mid, tip[0] - 1.5, tip[1] - 0.4, 0.8);
  }
  for (let i = 0; i < 46; i++)
    oval(c, foam, 58 + 32 * sqrt(rng()) * rng() + 8, 14 + 30 * rng(), 0.5 + 0.35 * rng());
  // The wave in front.
  blob(c, wash(c, ['#2c77b5', deep], 0, 48, 0, 68), [
    [-6, 68],
    [2, 60],
    [12, 52],
    [20, 48.5],
    [27, 53],
    [36, 61],
    [48, 66],
    [48, 80],
    [-6, 80],
  ]);
  line(c, foam, 2.4, [
    [0, 61],
    [10, 53],
    [19, 48.6],
    [27, 53],
    [35, 60],
  ]);
  line(c, pale, 1.3, [
    [2, 67],
    [12, 58],
    [20, 54.5],
    [27, 60],
  ]);
  for (let i = 0; i < 9; i++) oval(c, foam, 12 + 2.2 * i, 51 + abs(i - 3) * 1.3 + 1.4 * rng(), 1.5);
  // Two boats ride it out.
  for (const [x, y, a, s] of [
    [84, 55, -0.2, 1],
    [106, 57, 0.16, 0.8],
  ]) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(s, s);
    blob(c, '#f4c777', [
      [-12, -2.6],
      [-6, 0.4],
      [2, 0.6],
      [13, -3.4],
      [5, 3],
      [-5, 3],
    ]);
    line(c, '#6d3b1c', 0.8, [
      [-9, 0.4],
      [0, 2.6],
      [9, 0],
    ]);
    for (let i = 0; i < 6; i++) oval(c, '#20304c', -5 + 2 * i, -0.4, 1.05);
    c.restore();
  }
}

function peacock(c) {
  c.fillStyle = glow(c, ['#14624f', '#0b3350', '#0a1238'], 60, 48, 76);
  c.fillRect(0, 0, COLS, ROWS);
  const root = [60, 62];
  const rows = [
    [57, 21, 1.0],
    [47.5, 19, 0.94],
    [38, 16, 0.84],
    [29, 13, 0.72],
    [21, 10, 0.6],
  ];
  rows.forEach(([r, n, s], row) => {
    for (let i = 0; i < n; i++) {
      const a = -PI / 2 + ((i + 0.5) / n - 0.5) * 3.5;
      const x = root[0] + cos(a) * r * 1.12,
        y = root[1] + sin(a) * r;
      line(c, row % 2 ? '#2f9a62' : '#1f7d70', 2.6 * s, [
        root,
        [mix(root[0], x, 0.5), mix(root[1], y, 0.5)],
        [x, y],
      ]);
      c.save();
      c.translate(x, y);
      c.rotate(a + PI / 2);
      c.scale(s, s);
      blob(c, '#59b04a', [
        [0, -7.4],
        [5.2, -3],
        [4.2, 4],
        [0, 9],
        [-4.2, 4],
        [-5.2, -3],
      ]);
      oval(c, '#e9c43c', 0, -1.4, 4.2, 4.8);
      oval(c, '#c56a1c', 0, -1, 3.3, 3.8);
      oval(c, '#25d0cf', 0, -0.6, 2.4, 2.8);
      oval(c, '#1b1fa0', 0, 0.2, 1.45, 1.8);
      c.restore();
    }
  });
  // Neck and breast.
  blob(c, wash(c, ['#1fb4e8', '#1560d8', '#1b1a8e'], 60, 18, 60, 68), [
    [57.4, 21],
    [63, 21.4],
    [64.6, 30],
    [66.4, 40],
    [73, 52],
    [75, 72],
    [45, 72],
    [47, 52],
    [53.6, 40],
    [56, 30],
  ]);
  for (let row = 0; row < 6; row++)
    for (let i = 0; i < 4 + row; i++) {
      const y = 41 + 5 * row,
        x = 60 + (i - (3 + row) / 2) * 3.7;
      oval(c, row % 2 ? '#2fd6d8' : '#3c8cf4', x, y, 1.35, 1.6);
    }
  oval(c, '#1f9cf0', 61, 20, 5.6, 4.9);
  blob(c, '#ffe9a8', [
    [65.4, 18],
    [72.6, 21.4],
    [65.4, 22.6],
  ]);
  oval(c, '#ffffff', 62.6, 18.8, 2.7, 1.7);
  oval(c, '#ffffff', 62, 22.6, 2.3, 1);
  oval(c, '#05030f', 63, 19, 1.25);
  for (let i = -2; i <= 2; i++) {
    const x = 60 + 4 * i,
      y = 8.6 + 0.7 * i * i;
    line(c, '#9fe8ff', 0.7, [
      [60, 16],
      [60 + 1.6 * i, 12],
      [x, y],
    ]);
    oval(c, '#36e0ff', x, y, 1.6);
  }
}

// Short strokes of paint laid along a stream. This is where the scene's own
// networks hold the brush: they bend the stream and load the color.
function strokes(c, rng, list, { n, length, width, flow, tone, inside = () => true }) {
  for (let i = 0; i < n; i++) {
    let x = COLS * rng(),
      y = ROWS * rng();
    if (!inside(x, y)) continue;
    const p = [[x, y]];
    for (let k = 0; k < 4; k++) {
      const [u, v] = flow(x, y);
      const l = hypot(u, v) || 1;
      x += ((u / l) * length) / 4;
      y += ((v / l) * length) / 4;
      p.push([x, y]);
    }
    line(c, blend(list, tone(p[0][0], p[0][1]) + 0.26 * (rng() - 0.5)), width * (0.7 + 0.6 * rng()), p);
  }
}

function starry(c, rng, brush) {
  c.fillStyle = '#14328a';
  c.fillRect(0, 0, COLS, ROWS);
  const eyes = [
    [47, 24, 13, 1],
    [72, 30, 9.5, -1],
  ];
  const stars = [
    [30, 9, 3.2],
    [10, 13, 2.5],
    [63, 8, 2.9],
    [86, 13, 2.7],
    [33, 36, 2.6],
    [91, 34, 2.9],
    [112, 36, 2.3],
    [79, 6, 1.9],
    [18, 30, 2],
  ];
  const moon = [106, 14, 6];
  const ringed = [...stars, moon];
  const flow = (x, y) => {
    let u = 1,
      v = 0.34 * sin(0.09 * x + 0.8 * brush[0]) + 0.16 * brush[1];
    for (const [a, b, r, turn] of eyes) {
      const dx = x - a,
        dy = y - b,
        d = hypot(dx, dy);
      const k = 5 * Math.exp(-((d / (1.15 * r)) ** 2));
      u += k * ((-turn * dy) / (d + 0.5) - (0.24 * dx) / (d + 0.5));
      v += k * ((turn * dx) / (d + 0.5) - (0.24 * dy) / (d + 0.5));
    }
    for (const [a, b, r] of ringed) {
      const dx = x - a,
        dy = y - b,
        d = hypot(dx, dy);
      const k = 9 * Math.exp(-((d / (2.5 * r)) ** 2));
      u += (-k * dy) / (d + 0.3);
      v += (k * dx) / (d + 0.3);
    }
    return [u, v];
  };
  const tone = (x, y) => {
    let q = 0.3 + 0.17 * sin(0.42 * y + 1.6 * sin(0.07 * x) + brush[2]) + 0.1 * sin(0.21 * x + 0.3 * y);
    for (const [a, b, r, turn] of eyes) {
      const d = hypot(x - a, y - b),
        w = Math.exp(-((d / (1.25 * r)) ** 4));
      const arm = 0.5 + 0.5 * sin(2 * atan2(y - b, x - a) - turn * d * 0.62);
      q = mix(q, 0.3 + 0.55 * arm, w);
    }
    for (const [a, b, r] of ringed) {
      const d = hypot(x - a, y - b);
      q = Math.max(
        q,
        1.16 * Math.exp(-((d / (1.7 * r)) ** 2)),
        (0.72 + 0.1 * sin(3 * d)) * (d < 2.35 * r ? 1 : 0),
      );
    }
    return q;
  };
  const night = [
    [10, 22, 84],
    [22, 58, 158],
    [48, 116, 206],
    [122, 190, 226],
    [214, 232, 188],
    [255, 226, 92],
  ];
  strokes(c, rng, night, { n: 5200, length: 5.4, width: 1.25, flow, tone });
  for (const [x, y, r] of stars) oval(c, glow(c, ['#ffffff', '#ffe66a', '#ffc21f'], x, y, r), x, y, 0.72 * r);
  oval(c, '#ffb81f', 106, 14, 6);
  oval(c, '#ffe98a', 106.6, 14, 4.8);
  oval(c, '#f0a020', 109, 12.4, 4);
  // Hills, the village and the dark flame of the cypress.
  const hill = (x) => 49 - 7 * smooth(40, 118, x) + 2 * sin(0.13 * x);
  strokes(
    c,
    rng,
    [
      [10, 26, 62],
      [20, 60, 122],
      [44, 104, 164],
      [92, 156, 176],
    ],
    {
      n: 3000,
      length: 6,
      width: 1.5,
      flow: (x, y) => [1, 0.3 * sin(0.12 * x + 0.2 * y)],
      tone: (x, y) => 0.4 + 0.4 * sin(0.8 * (y - hill(x))) - 0.006 * (y - 48),
      inside: (x, y) => y > hill(x),
    },
  );
  for (let i = 0; i < 15; i++) {
    const x = 37 + 5.4 * i + 2 * rng(),
      y = 58 + 6 * rng(),
      w = 3 + 1.6 * rng();
    c.fillStyle = blend(
      [
        [24, 44, 96],
        [70, 96, 140],
      ],
      rng(),
    );
    c.fillRect(x, y, w, 4);
    blob(c, i % 3 ? '#0d1a44' : '#a4502c', [
      [x - 0.6, y + 0.2],
      [x + w / 2, y - 2.4],
      [x + w + 0.6, y + 0.2],
    ]);
    c.fillStyle = '#ffd84a';
    c.fillRect(x + 0.9, y + 1.2, 1.3, 1.4);
  }
  blob(c, '#0d1a44', [
    [70, 60],
    [71.6, 50],
    [72.3, 41],
    [73, 50],
    [74.6, 60],
  ]);
  const flame = [
    [6, 74],
    [8, 58],
    [6.4, 46],
    [11, 34],
    [11.4, 22],
    [15, 12],
    [16.4, 2],
    [18.6, 13],
    [20.6, 24],
    [23, 36],
    [24, 48],
    [28, 60],
    [29, 74],
  ];
  blob(c, '#0c1c1f', flame);
  c.save();
  trace(c, flame);
  c.clip();
  for (let i = 0; i < 15; i++) {
    const x = 7 + 1.5 * i;
    line(c, ['#214a34', '#3f6b35', '#0a1518', '#6e5a2c'][i % 4], 1.1, [
      [x, 70],
      [x + 2 * sin(i), 48],
      [mix(x, 16, 0.5) + sin(2 * i), 28],
      [16.4, 4],
    ]);
  }
  c.restore();
}

function dreamer(c, rng, brush, dye) {
  // A sleeping face. Her hair is the wind, dyed in the colors of the visit.
  const hair = [[38, 10, 52], ...dye.slice(0, 2).map((d) => d.map((v) => 0.72 * v)), dye[2], [255, 226, 160]];
  c.fillStyle = '#1a0a36';
  c.fillRect(0, 0, COLS, ROWS);
  const face = [60, 36];
  const flow = (x, y) => {
    const dx = (x - face[0]) / 1.05,
      dy = y - 26,
      d = hypot(dx, dy);
    const side = dx < 0 ? -1 : 1;
    const wave = 0.75 * sin(0.17 * d - 0.5 * side + 0.8 * brush[0]) + 0.3 * brush[1];
    const a = atan2(dy, dx) + side * (0.95 - 0.012 * d + wave);
    return [cos(a), sin(a)];
  };
  strokes(c, rng, hair, {
    n: 5200,
    length: 13,
    width: 1.25,
    flow,
    tone: (x, y) => {
      const d = hypot((x - face[0]) / 1.05, y - 26),
        a = atan2(y - 26, x - face[0]);
      const side = x < face[0] ? -1 : 1;
      const lock = a * side - 0.03 * d - 0.3 * sin(0.17 * d);
      return 0.46 + 0.3 * sin(9 * lock + brush[2]) + 0.14 * sin(23 * lock);
    },
  });
  // Neck and shoulder.
  blob(c, wash(c, ['#c8785e', '#f2b48e'], 0, 56, 0, 70), [
    [52, 52],
    [68, 52],
    [69, 62],
    [82, 70],
    [38, 70],
    [51, 62],
  ]);
  blob(c, glow(c, ['#ffe2c0', '#fbc79c', '#e58f70'], 55, 32, 30), [
    [60, 12],
    [70, 14],
    [76.6, 23],
    [77, 34],
    [74, 46],
    [67, 56],
    [60, 60],
    [53, 56],
    [46, 46],
    [43, 34],
    [43.4, 23],
    [50, 14],
  ]);
  both(c, 60, () => {
    oval(c, 'rgba(238,96,92,.42)', 70, 44, 4.8, 3.6);
    // Brow, lid and lashes.
    line(c, '#59203a', 1.35, [
      [64.4, 26.6],
      [69, 24],
      [74, 26],
    ]);
    blob(c, dye ? `rgba(${dye[0].map((v) => v | 0)},.55)` : '#639', [
      [64, 34.6],
      [66.6, 30.6],
      [71.4, 30],
      [75, 33.4],
      [70, 36],
    ]);
    line(c, '#2a0b26', 1.7, [
      [63.8, 34],
      [67, 36.4],
      [71.4, 36.2],
      [75.4, 32.8],
    ]);
    for (const [x, y, u, v] of [
      [66.6, 36.4, 65.8, 38.8],
      [70, 36.8, 70.2, 39.4],
      [73.2, 35.4, 74.8, 37.8],
    ])
      line(c, '#2a0b26', 0.95, [
        [x, y],
        [u, v],
      ]);
    line(c, '#c06a58', 1, [
      [62.8, 44.4],
      [63.6, 45.8],
      [61, 46.4],
    ]);
    blob(c, '#d21f42', [
      [60, 50],
      [62.2, 48.9],
      [66.4, 51],
      [62, 53.6],
      [60, 53.8],
    ]);
    line(c, '#7c0c2c', 0.8, [
      [60, 51.2],
      [63, 51],
      [66.4, 51],
    ]);
  });
  line(c, 'rgba(255,244,222,.75)', 1.6, [
    [59.6, 30],
    [59.4, 38],
    [59.6, 43.6],
  ]);
  oval(c, 'rgba(255,220,220,.8)', 60.6, 52.7, 1.6, 0.5);
  // Locks fall over her brow, and flowers and stars are caught in them.
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1,
      x = 60 + s * (1 + 1.5 * i);
    wedge(
      c,
      blend(hair, 0.25 + 0.6 * rng()),
      [
        [60 + s, 9],
        [mix(60, x, 0.7), 12],
        [x + s * 5, 19 + i],
        [60 + s * (17 + 0.4 * i), 34 + 2.4 * i],
        [60 + s * (17 - 0.2 * i), 50 + 2 * i],
      ],
      3.2,
    );
  }
  const flower = (x, y, r, petal, heart) => {
    for (let i = 0; i < 6; i++) {
      const a = (TAU * i) / 6 + x;
      oval(c, petal, x + 0.72 * r * cos(a), y + 0.72 * r * sin(a), 0.6 * r, 0.42 * r, a);
    }
    oval(c, heart, x, y, 0.38 * r);
  };
  for (const [x, y, r] of [
    [40, 18, 5.6],
    [46.5, 9.5, 4.6],
    [35.6, 27, 4],
  ])
    flower(x, y, r, '#fff4ea', '#ffbe2e');
  flower(78, 14, 5, '#ffd9ec', '#ff5a86');
  for (let i = 0; i < 26; i++) {
    const a = TAU * rng(),
      r = 34 + 30 * rng();
    oval(c, '#fff6cc', 60 + 1.2 * r * cos(a), 32 + 0.8 * r * sin(a), 0.6 + 0.6 * rng());
  }
}

function koi(c, rng, brush) {
  c.fillStyle = glow(c, ['#1ba4a4', '#0c5a80', '#081f4e'], 60, 34, 74);
  c.fillRect(0, 0, COLS, ROWS);
  for (let i = 0; i < 5; i++) {
    c.strokeStyle = `rgba(140,240,226,${0.34 - 0.05 * i})`;
    c.lineWidth = 0.9;
    c.beginPath();
    c.ellipse(60, 34, 13 + 11 * i, 8 + 7.4 * i, 0, 0, TAU);
    c.stroke();
  }
  // Pads and blossom in the corners.
  for (const [x, y, r] of [
    [9, 10, 11],
    [27, 3, 7],
    [111, 58, 12],
    [94, 66, 8],
    [113, 8, 7],
    [5, 62, 8],
  ]) {
    c.beginPath();
    const a = 6 * rng();
    c.moveTo(x, y);
    c.arc(x, y, r, a, a + 5.7);
    c.closePath();
    c.fillStyle = glow(c, ['#a9dc5c', '#3f9d50', '#17685a'], x, y, r);
    c.fill();
    for (let i = 1; i < 8; i++)
      line(c, 'rgba(12,72,66,.6)', 0.6, [
        [x, y],
        [x + 0.9 * r * cos(a + 0.8 * i), y + 0.9 * r * sin(a + 0.8 * i)],
      ]);
  }
  for (const [x, y] of [
    [15, 14],
    [105, 55],
  ])
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < 8; i++) {
        const a = (TAU * i) / 8 + 0.4 * k,
          r = 4 - 1.7 * k;
        oval(c, k ? '#fff0f4' : '#ff8fb4', x + r * cos(a), y + r * sin(a), 2.8 - 0.6 * k, 1.3, a);
      }
  // Two fish chase each other around the middle.
  const fish = (turn, body, mark, fin) => {
    const spine = (u) => {
      const a = turn + 0.2 - 2.9 * u,
        r = 1 + 0.12 * sin(5 * u + brush[0]);
      return [60 + 33 * r * cos(a), 34 + 20.5 * r * sin(a)];
    };
    const side = (u, w) => {
      const p = spine(u),
        q = spine(u + 0.01),
        l = hypot(q[0] - p[0], q[1] - p[1]);
      return [p[0] - ((q[1] - p[1]) / l) * w, p[1] + ((q[0] - p[0]) / l) * w];
    };
    for (const s of [-1, 1]) {
      blob(c, fin, [side(0.2, 3 * s), side(0.28, 14 * s), side(0.4, 15 * s), side(0.36, 4 * s)]);
      blob(c, fin, [side(0.52, 3 * s), side(0.6, 9 * s), side(0.68, 8.4 * s), side(0.62, 2 * s)]);
      blob(c, fin, [side(0.78, 0), side(0.92, 5 * s), side(1.1, 9 * s), side(1.06, 3 * s), side(0.92, 0)]);
    }
    const wide = (u) => 7.4 * Math.pow(sin(PI * clamp(0.06 + 0.9 * u) ** 0.62), 0.85) + 0.7;
    const us = Array.from({ length: 13 }, (_, i) => i / 14.5);
    const shape = [...us.map((u) => side(u, wide(u))), ...us.map((u) => side(u, -wide(u))).reverse()];
    blob(c, body, shape);
    c.save();
    trace(c, shape);
    c.clip();
    for (const [u, w, r] of mark[1]) {
      const p = side(u, w);
      oval(c, mark[0], p[0], p[1], r, 0.8 * r, 3 * u);
    }
    for (let i = 0; i < 9; i++) {
      const p = side(0.24 + 0.065 * i, 0);
      oval(c, 'rgba(20,20,50,.4)', p[0], p[1], 0.9);
    }
    c.restore();
    for (const s of [-1, 1]) oval(c, '#0b0a1c', ...side(0.07, 3.4 * s), 1.2);
  };
  fish(
    PI * 0.98,
    '#fff8ea',
    [
      '#ff3f1c',
      [
        [0.05, 0, 4.4],
        [0.27, 2.6, 6.6],
        [0.55, -2, 6],
        [0.75, 1, 3.4],
      ],
    ],
    '#ffe0d2',
  );
  fish(
    -0.02 * PI,
    '#ffae1e',
    [
      '#1c1636',
      [
        [0.16, 3, 4.6],
        [0.38, -3, 5],
        [0.6, 2, 4.4],
      ],
    ],
    '#ffcf70',
  );
}

const book = { tiger, wave, peacock, starry, dreamer, koi };
export const titles = Object.keys(book);

// One picture as COLS x ROWS bytes of sRGB. The last channel is the brightness
// a domino sets in pips: an old game, portraits made of whole sets.
export function* painting(name, seed, brush, dye) {
  const c = sheet();
  book[name](c, random(seed), brush, dye);
  return yield* weigh(c, FINE);
}
export const paint = (...picture) => finish(painting(...picture));
export const grain = (c, scale) => finish(weigh(c, scale));

function* weigh(c, scale) {
  const fine = c.getImageData(0, 0, COLS * scale, ROWS * scale).data;
  const soft = new Float32Array(COLS * ROWS * 3);
  for (let y = 0; y < ROWS * scale; y++) {
    if (y % 68 === 0) yield;
    for (let x = 0; x < COLS * scale; x++) {
      const k = 3 * (((y / scale) | 0) * COLS + ((x / scale) | 0)),
        i = 4 * (y * COLS * scale + x);
      for (let j = 0; j < 3; j++) soft[k + j] += fine[i + j] / (scale * scale);
    }
  }
  yield;
  // A little more bite at the edges, as each pixel is a separate thing.
  const out = new Uint8Array(COLS * ROWS * 4);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const at = (u, v, j) => soft[3 * (clamp(v, 0, ROWS - 1) * COLS + clamp(u, 0, COLS - 1)) + j];
      const o = 4 * (y * COLS + x);
      for (let j = 0; j < 3; j++) {
        const around = (at(x - 1, y, j) + at(x + 1, y, j) + at(x, y - 1, j) + at(x, y + 1, j)) / 4;
        out[o + j] = clamp(at(x, y, j) + 0.42 * (at(x, y, j) - around), 0, 255);
      }
      out[o + 3] = 0.3 * out[o] + 0.59 * out[o + 1] + 0.11 * out[o + 2];
    }
  return out;
}
