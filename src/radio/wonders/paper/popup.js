import { clamp, mix, smooth, TAU } from '../../../random.js';
import { swing } from '../popup-play.js';

const { sin, cos, atan2, PI, max, min, floor, abs } = Math;
const pitch = 0.44,
  far = 11,
  half = [3.6, 2.4];

// A mountain, a tree, a star: outlines in the plane of a standing sheet.
const box = (x, y, w, h) => [
  [x - w, y],
  [x + w, y],
  [x + w, y + h],
  [x - w, y + h],
];
const disc = (x, y, r, n = 18, wide = 1) =>
  Array.from({ length: n }, (_, i) => [x + r * wide * cos((i / n) * TAU), y + r * sin((i / n) * TAU)]);
const pine = (x, s) => [
  [x - 0.06 * s, 0],
  [x + 0.06 * s, 0],
  [x + 0.06 * s, 0.2 * s],
  ...[0, 1, 2].flatMap((i) => [
    [x + (0.42 - 0.12 * i) * s, (0.2 + 0.36 * i) * s],
    [x + (0.14 - 0.03 * i) * s, (0.58 + 0.36 * i) * s],
  ]),
  [x, 1.5 * s],
  ...[2, 1, 0].flatMap((i) => [
    [x - (0.14 - 0.03 * i) * s, (0.58 + 0.36 * i) * s],
    [x - (0.42 - 0.12 * i) * s, (0.2 + 0.36 * i) * s],
  ]),
  [x - 0.06 * s, 0.2 * s],
];
const skyline = (wide, y) => {
  const line = Array.from({ length: 29 }, (_, i) => [wide * (i / 14 - 1), y(i / 28)]);
  return [[-wide, 0], ...line, [wide, 0]];
};
const mirrored = (points) => points.map(([x, y]) => [-x, y]);

function tower(x, y, w, tall, ink, roof, band) {
  return [
    { at: box(x, y, w, tall), ink },
    { at: box(x, y + tall, w * 1.2, 0.16), ink },
    {
      at: [
        [x - w * 1.25, y + tall + 0.16],
        [x + w * 1.25, y + tall + 0.16],
        [x, y + tall + 0.16 + 3.4 * w],
      ],
      ink: roof,
    },
    { at: [...box(x, y + 0.62 * tall, 0.3 * w, 0.2 * tall)], light: band },
  ];
}

// Each spread is a painted page and some sheets, from the back to the front.
// z: where a sheet crosses the spine; alpha: the angle at which it does.
const spreads = {
  castle: ({ clock }) => ({
    page: ['#3f7a35', '#8dbb4e'],
    sheets: [
      {
        z: -1.7,
        alpha: 100,
        cuts: [
          {
            at: skyline(2.7, (k) => 2.3 + 0.5 * sin(PI * k) + 0.09 * sin(34 * k)),
            ink: ['#6a2a6c', '#e8784e'],
          },
          { at: disc(1.75, 2.05, 0.4), light: 4 },
        ],
      },
      {
        z: -0.9,
        alpha: 108,
        cuts: [
          ...[-1.25, 1.25].flatMap((x, i) =>
            tower(x, 0, 0.27, 1.75 + 0.2 * i, ['#a8552c', '#e8a058'], '#2f4a9c', i),
          ),
          ...[-0.62, 0.62].flatMap((x, i) =>
            tower(x, 0, 0.24, 2.35 - 0.15 * i, ['#a8552c', '#eaa75f'], '#2f4a9c', 2 + i),
          ),
        ],
      },
      {
        z: 0.1,
        alpha: 116,
        cuts: [
          { at: box(0, 0, 1.9, 0.8), ink: ['#9a4524', '#d98a48'] },
          ...Array.from({ length: 10 }, (_, i) => ({
            at: box(-1.71 + 0.38 * i, 0.8, 0.1, 0.13),
            ink: ['#d98a48', '#e39a56'],
          })),
          ...[-1.9, 1.9].flatMap((x, i) => tower(x, 0, 0.26, 0.95, ['#9a4524', '#dc9150'], '#2f4a9c', 5 + i)),
          {
            at: [...box(0, 0, 0.32, 0.42).slice(0, 2), ...disc(0, 0.42, 0.32, 18).slice(0, 10)],
            ink: ['#2a1210', '#4a1f16'],
          },
          ...[-0.95, 0.95].map((x, i) => ({ at: box(x, 0.32, 0.09, 0.22), light: 7 + i })),
        ],
      },
      ...[-2.6, -1.2, 1.7, 2.7].map((x, i) => ({
        z: 1 + 0.25 * (i % 2),
        alone: x,
        cuts: [
          { at: pine(0, 0.55 + 0.1 * (i % 3)), ink: ['#1d5a34', '#4f9a4a'], sway: 0.03 * sin(clock + i) },
        ],
      })),
    ],
  }),
  sea: ({ t, clock, beat, lightBands }) => {
    const wave = (row) =>
      skyline(
        2.95 - 0.1 * row,
        (k) =>
          0.62 -
          0.12 * row +
          (0.1 + 0.12 * lightBands[row * 3]) * sin(26 * k + (row % 2 ? 1.6 : -1.6) * t + row),
      );
    const rock = 0.09 * sin(1.3 * t) + 0.04 * beat;
    const rolled = (points) =>
      points.map(([x, y]) => [0.5 + x * cos(rock) - y * sin(rock), 0.45 + x * sin(rock) + y * cos(rock)]);
    return {
      page: ['#0e3f7c', '#2f8fc0'],
      sheets: [
        {
          z: -1.7,
          alpha: 100,
          cuts: [
            { at: skyline(2.7, (k) => 2.2 + 0.7 * sin(PI * k)), ink: ['#d8583a', '#ffc87a'] },
            ...Array.from({ length: 12 }, (_, i) => {
              const u = (i / 12) * TAU + 0.12 * clock;
              return {
                at: [
                  [-1.1 + 0.5 * cos(u - 0.12), 1.4 + 0.5 * sin(u - 0.12)],
                  [-1.1 + 0.95 * cos(u), 1.4 + 0.95 * sin(u)],
                  [-1.1 + 0.5 * cos(u + 0.12), 1.4 + 0.5 * sin(u + 0.12)],
                ],
                light: i,
              };
            }),
            { at: disc(-1.1, 1.4, 0.46), light: 4 },
          ],
        },
        { z: -0.95, alpha: 105, cuts: [{ at: wave(0), ink: ['#0f5a78', '#3fa8b0'] }] },
        {
          z: -0.45,
          alpha: 108,
          cuts: [
            { at: rolled(box(0, 0.3, 0.03, 1.75)), ink: ['#5a2a16', '#7a3a1c'] },
            {
              at: rolled([
                [0.06, 0.65],
                [0.82, 0.62],
                [0.62, 1.2],
                [0.06, 1.9],
              ]),
              ink: ['#e8d8b8', '#fff6e2'],
            },
            {
              at: rolled([
                [-0.06, 0.65],
                [-0.68, 0.68],
                [-0.06, 1.8],
              ]),
              ink: ['#d6493c', '#f07a58'],
            },
            {
              at: rolled([
                [-0.95, 0.5],
                [-0.6, 0],
                [0.6, 0],
                [0.98, 0.56],
              ]),
              ink: ['#5a2614', '#a8552c'],
            },
            ...[-0.4, 0, 0.4].map((x, i) => ({ at: rolled(disc(x, 0.25, 0.07, 10)), light: i })),
          ],
        },
        { z: 0, alpha: 110, cuts: [{ at: wave(1), ink: ['#0f4a80', '#2f90b8'] }] },
        { z: 0.7, alpha: 113, cuts: [{ at: wave(2), ink: ['#0c3a70', '#2477a8'] }] },
      ],
    };
  },
  forest: ({ t, d, blink }) => ({
    page: ['#123f3c', '#2f7a58'],
    pond: true,
    sheets: [
      {
        z: -1.7,
        alpha: 100,
        cuts: [
          { at: skyline(2.75, (k) => 2.4 + 0.16 * abs(sin(19 * k))), ink: ['#0c1440', '#2f4a9c'] },
          ...Array.from({ length: 22 }, (_, i) => ({
            at: disc(2.5 * d[i][0], 1.7 + 0.6 * d[i][1], 0.025, 5),
            light: i,
          })),
        ],
      },
      {
        z: -1.0,
        alpha: 105,
        cuts: [-2.35, -1.6, -0.75, 0.7, 1.45, 2.3].map((x, i) => ({
          at: pine(x, 1.15 + 0.22 * ((i * 2) % 3)),
          ink: ['#2c3f80', '#7a94d8'],
        })),
      },
      {
        z: -0.35,
        alpha: 109,
        cuts: [-2.5, -1.75, 1.85, 2.55].flatMap((x, i) => [
          { at: pine(x, 0.95 + 0.15 * (i % 2)), ink: ['#17305c', '#3f6a9c'] },
          ...[-0.07, 0.07].map((e) => ({
            at: disc(x + e, 0.75, 0.04, 8, 1),
            light: 9,
            dim: 1 - blink * (i % 2),
          })),
        ]),
      },
      ...[-2.4, -1.6, -0.9, 0.6].map((x, i) => ({
        z: 0.75 + 0.3 * (i % 3),
        alone: x,
        cuts: [
          { at: box(0, 0, 0.05, 0.3), ink: ['#e8d8b8', '#fff0d8'], sway: 0.03 * sin(1.1 * t + i) },
          {
            at: [
              [-0.24, 0.27],
              [0.24, 0.27],
              [0.17, 0.45],
              [0, 0.52],
              [-0.17, 0.45],
            ],
            light: i,
            red: true,
          },
        ],
      })),
    ],
  }),
  dragon: ({ t, beat, look, blink }) => {
    const wing = [
      [0.5, 0.9],
      [1.3, 2.75],
      [2.0, 2.5],
      [3.05, 2.0],
      [2.5, 1.75],
      [2.35, 1.2],
      [1.9, 1.35],
      [1.55, 0.75],
      [1.2, 0.95],
    ].map(([x, y]) => [x, y + 0.12 * sin(1.4 * t) * (x - 0.5)]);
    const horn = [
        [0.32, 1.75],
        [0.6, 1.65],
        [0.78, 2.35],
        [0.6, 2.85],
        [0.52, 2.3],
      ],
      face = [
        [0, 0.35],
        [0.75, 0.5],
        [1.0, 1.0],
        [1.5, 1.5],
        [0.95, 1.6],
        [0.62, 1.95],
        [0, 1.6],
      ],
      jaw = 0.12 + 0.3 * beat;
    const pair = (points, style) => [points, mirrored(points)].map((at) => ({ at, ...style }));
    return {
      page: ['#5c1216', '#b8341e'],
      sheets: [
        {
          z: -1.7,
          alpha: 100,
          cuts: [{ at: skyline(2.5, (k) => 1.6 + 1.1 * sin(PI * k)), ink: ['#7a1a20', '#f0843a'] }],
        },
        { z: -1.1, alpha: 104, cuts: pair(wing, { ink: ['#b8283c', '#f0584c'] }) },
        {
          z: 0.1,
          alpha: 118,
          cuts: [
            ...pair(horn, { ink: ['#a88a58', '#f6e6bc'] }),
            { at: [...face, ...mirrored(face).reverse()], ink: ['#0f5a6a', '#3fb0a0'] },
            ...[-1, 1].flatMap((k) => [
              { at: disc(0.55 * k, 1.2, 0.29), light: 4, dim: 1.1 },
              { at: disc((0.55 + 0.1 * look * k) * k, 1.2, 0.25, 14, 0.36), ink: ['#120a10', '#120a10'] },
            ]),
            ...pair(
              [
                [0.12, 1.42 - 0.3 * blink],
                [0.95, 1.72 - 0.4 * blink],
                [0.9, 1.45 - 0.4 * blink],
                [0.14, 1.22 - 0.3 * blink],
              ],
              { ink: ['#0b4450', '#1f7a80'] },
            ),
          ],
        },
        {
          z: 1.0,
          alpha: 124,
          cuts: [
            {
              at: [
                [-0.62, 0.3 - jaw],
                [0.62, 0.3 - jaw],
                [0.5, 0.5],
                [-0.5, 0.5],
              ].map(([x, y]) => [x, max(0, y)]),
              light: 0,
              red: true,
            },
            {
              at: [
                [-0.72, 0.4 + jaw],
                [0.72, 0.4 + jaw],
                [0.5, 1.05 + jaw * 0.6],
                [0, 1.2 + jaw * 0.6],
                [-0.5, 1.05 + jaw * 0.6],
              ],
              ink: ['#14607a', '#46b8b0'],
            },
            ...[-0.55, -0.33, -0.11, 0.11, 0.33, 0.55].map((x) => ({
              at: [
                [x - 0.08, 0.42 + jaw],
                [x + 0.08, 0.42 + jaw],
                [x, 0.18 + jaw],
              ],
              ink: ['#fff6e2', '#fff6e2'],
            })),
            ...[-0.2, 0.2].map((x) => ({
              at: disc(x, 0.92 + jaw * 0.7, 0.06, 10),
              ink: ['#0a3038', '#0a3038'],
            })),
          ],
        },
      ],
    };
  },
};
const names = Object.keys(spreads);

// Keep the part of an outline on one side of the crease.
function halfOf(points, side) {
  const out = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    if (p[0] * side >= 0) out.push(p);
    if (p[0] * q[0] < 0) out.push([0, mix(p[1], q[1], p[0] / (p[0] - q[0]))]);
  });
  return out;
}

// The book of the full scene in few strokes. The sheets still rise because the
// pages open: the direction of a crease follows from the two page angles.
export function popup({
  c,
  t,
  clock,
  w,
  h,
  a,
  b,
  d,
  v,
  colors,
  punch,
  lightBands,
  cache,
  spot,
  rect,
  gradient,
  oval,
}) {
  const size = min(w / 4.7, 124 + 5 * v[6]);
  const project = ([x, y, z]) => {
    const f = far / (far - (z * cos(pitch) + y * sin(pitch)));
    return [x * f * size, 0.27 * h - (y * cos(pitch) - z * sin(pitch)) * f * size];
  };
  const trace = (points) => {
    c.beginPath();
    for (const p of points) c.lineTo(...project(p));
    c.closePath();
  };
  const paint = (points, ink, rim) => {
    trace(points);
    c.fillStyle = ink;
    c.fill();
    if (!rim) return;
    c.strokeStyle = rim;
    c.lineWidth = 1.7;
    c.stroke();
  };
  // The night-blue desk, its grain, and the pool of the lamp.
  rect(-w - 260, -h - 220, 2 * w + 520, 2 * h + 440, gradient(0, -h, 0, h, '#0b1238', '#18286a', '#0c1540'));
  c.strokeStyle = '#4a64b81f';
  c.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = -0.32 * h + 1.4 * h * (i / 26) ** 1.4;
    c.beginPath();
    for (let j = 0; j <= 12; j++) c.lineTo((w + 260) * (j / 6 - 1), y + 5 * a[(i * 13 + j) % 512][1]);
    c.stroke();
  }
  spot(0, 0.2 * h, 1.05 * max(w, h), '#4a6ae066');
  spot(0, 0.3 * h, 0.7 * max(w, h), '#ffb86a3d');

  const page = floor(clock / 11),
    p = clamp(((clock % 11) - 7.6) / 3.4);
  const start = (cache.popup ??= floor(2 + 1.99 * v[3]));
  const beat = clamp(punch[0]);
  const angle = max(swing(p), 0.03 + 0.05 * beat);
  const pose = {
    t,
    clock,
    d,
    lightBands,
    beat,
    look: sin(0.7 * t),
    blink: smooth(0.95, 1, sin(1.9 * t)),
  };

  // Cloth cover and the block of pages.
  const slab = (wide, deep, y) => [
    [-wide, y, -deep],
    [wide, y, -deep],
    [wide, y, deep],
    [-wide, y, deep],
  ];
  paint(slab(3.95, 2.65, -0.5), '#04081c99');
  paint(slab(3.8, 2.55, -0.4), '#7a1d2c', colors[1]);
  for (let i = 0; i < 7; i++) paint(slab(3.62, 2.42, -0.36 + 0.055 * i), i % 2 ? '#a88f68' : '#dcc8a0');

  const sheetOf = (spread, right, left) => {
    const middle = (left + right) / 2,
      open = (left - right) / 2;
    const up = [cos(middle), sin(middle)];
    const wide = (side) => (side > 0 ? [cos(right), sin(right)] : [cos(left), sin(left)]);
    const inks = spread.page;
    for (const side of [-1, 1]) {
      const [ux, uy] = wide(side);
      const flat = (x, z) => [x * ux, x * uy + 0.01, z];
      const corner = (x, z) => [flat(0, -z), flat(x, -z), flat(x, z), flat(0, z)];
      paint(corner(...half), '#efe2c6', '#fffaf0');
      trace(corner(half[0] - 0.2, half[1] - 0.17));
      c.save();
      c.clip();
      const [low, high] = [project(flat(1.8, half[1])), project(flat(1.8, -half[1]))];
      c.fillStyle = gradient(...low, ...high, inks[1], inks[0]);
      c.fill();
      // Watercolor dries where the field leaves its puddles.
      for (let i = 0; i < 12; i++) {
        const at = b[i * 29 + (side > 0 ? 7 : 0)];
        const [x, y] = project(flat(1.8 + 1.7 * at[0], 2.1 * at[1]));
        oval(
          x,
          y,
          (50 + 34 * at[2]) * max(0.05, abs(ux)),
          19 + 9 * at[3],
          i % 2 ? inks[0] + '55' : inks[1] + '55',
        );
      }
      if (spread.pond && side > 0) {
        const round = (r) => disc(1.75, 1.0, r, 26, 1.35).map(([x, z]) => flat(x, z));
        paint(round(0.72), '#123a74', '#9ad8b0');
        paint(round(0.36), '#ffe39a', '#fff6d8');
        // It was never the moon.
        const wake = max(smooth(0.02, 0.12, p), smooth(0.97, 1, sin(0.9 * clock)));
        if (wake > 0.02)
          paint(
            disc(1.75 + 0.1 * pose.look, 1.0, 0.33, 16, 0.36 * wake).map(([x, z]) => flat(x, z)),
            '#120a10',
          );
        const [x, y] = project(flat(1.75, 1));
        if (open > 1) spot(x, y, 150, '#ffd98055');
      }
      c.restore();
    }
    if (open < 0.12) return;
    for (const sheet of spread.sheets) {
      const lone = sheet.alone !== undefined;
      const alpha = ((lone ? 90 : sheet.alpha) * PI) / 180;
      const rise = lone ? open : atan2(-cos(alpha), sin(alpha) * cos(open));
      for (const side of lone ? [Math.sign(sheet.alone)] : [-1, 1]) {
        const [ux, uy] = wide(side);
        const base = [sin(alpha) * ux, sin(alpha) * uy, cos(alpha)];
        const crease = [sin(rise) * up[0], sin(rise) * up[1], cos(rise)];
        const stand = ([x, y]) => {
          if (lone) {
            const across = sheet.alone + x;
            return [
              abs(across) * ux + y * sin(rise) * up[0],
              abs(across) * uy + y * sin(rise) * up[1],
              sheet.z + y * cos(rise),
            ];
          }
          return [0, 1, 2].map((i) => abs(x) * base[i] + y * crease[i] + (i === 2 ? sheet.z : 0));
        };
        for (const { at, ink, light, dim = 1, red, sway = 0 } of sheet.cuts) {
          const cut = lone ? at.map(([x, y]) => [x + sway * y, y]) : halfOf(at, side);
          if (cut.length < 3) continue;
          const points = cut.map(stand);
          if (ink) {
            // Its shadow falls away from the lamp, on a page that lies flat.
            if (open > 1.35)
              paint(
                points.map(([x, y, z]) => [x + 0.32 * y, 0.02, z - 0.12 * y]),
                '#05081e2e',
              );
            const top = points.reduce((m, q) => (q[1] > m[1] ? q : m), points[0]);
            const foot = points.reduce((m, q) => (q[1] < m[1] ? q : m), points[0]);
            const [x0, y0] = project(foot),
              [x1, y1] = project(top);
            paint(
              points,
              typeof ink === 'string' ? ink : gradient(x0, y0, x1, y1 - 0.01, ink[0], ink[1]),
              '#fff2d8cc',
            );
            // The half that looks away from the lamp is darker.
            if (side > 0) paint(points, '#0a0c3028');
          } else {
            c.globalAlpha = clamp((0.45 + 0.75 * lightBands[light % 12]) * dim);
            paint(points, red ? '#ff6a4a' : '#ffd977', '#fff2c8');
            c.globalAlpha = 1;
          }
        }
      }
    }
  };
  const now = spreads[names[(start + page) % names.length]](pose),
    next = spreads[names[(start + page + 1) % names.length]](pose);
  // The page that rises has this world on its face and the next on its back.
  if (p === 0) sheetOf(now, angle, PI);
  else if (angle < PI / 2) {
    sheetOf(next, 0, angle);
    sheetOf(now, angle, PI);
  } else {
    sheetOf(now, angle, PI);
    sheetOf(next, 0, angle);
  }

  // Her page let her go: a folded bird circles the lamp.
  const u = 0.5 * t,
    flap = 0.5 * sin(8 * t);
  const o = [3.7 * cos(u), 2.5 + 0.4 * sin(1.7 * u), 1.6 * sin(u)];
  const face = sin(u) > 0 ? -1 : 1;
  const near = (x, y, z) => [o[0] + face * x, o[1] + y, o[2] + z];
  paint([near(-0.35, 0.02, 0), near(0, 0.1, 0), near(0.2, 0.55 * flap + 0.1, -0.7)], '#c8b8d8', '#ffffff');
  paint(
    [
      near(-0.6, 0.18, 0),
      near(0, -0.1, 0),
      near(0.32, 0.05, 0),
      near(0.55, 0.32, 0),
      near(0.8, 0.2, 0),
      near(0.55, 0.26, 0),
      near(0.25, -0.02, 0),
    ],
    '#f4ead8',
    '#ffffff',
  );
  paint(
    [near(-0.35, 0.02, 0), near(0.15, 0.08, 0), near(0.1, 0.55 * flap + 0.1, 0.75)],
    colors[0],
    '#ffffff',
  );
}
