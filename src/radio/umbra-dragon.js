import { clamp, mix, smooth } from '../random.js';

const { sin, cos, min, PI, atan2, hypot } = Math;
const deg = 180 / PI;

// One long dragon for both walls. x runs along the left wall, round the
// corner (0) and on along the right one. The body follows its own head.
const path = (x, t) => 0.08 + 0.46 * sin(1.32 * x + 0.35 * t + 0.6) + 0.1 * sin(2.7 * x - 0.5 * t);
const long = 6.9,
  parts = 72;

export function spine(head, t) {
  const points = [[head, path(head, t)]];
  const step = long / parts;
  for (let i = 1; i <= parts; i++) {
    const [x, y] = points[i - 1];
    // Even steps along the curve, so that the body keeps its length.
    const slope = (path(x + 0.01, t) - path(x - 0.01, t)) / 0.02;
    const dx = step / hypot(1, slope);
    points.push([x - dx, i > 3 ? path(x - dx, t) : mix(y, path(x - dx, t), 0.9)]);
  }
  return points;
}

const girth = (k) =>
  0.36 * smooth(0, 0.05, k + 0.03) * (1 - 0.18 * smooth(0.05, 0.2, k)) * (1 - smooth(0.45, 1, k) * 0.9);

function claw(pen, [x, y], angle, reach, near) {
  pen.at(x, y, angle, 1.25, () => {
    const s = 0.09 * sin(reach);
    pen.limb(
      [
        [0, 0],
        [-0.13 + s, -0.16],
        [0.03 + s, -0.33],
        [0.06 + 1.5 * s, -0.38],
      ],
      [0.17, 0.12, 0.065, 0.06],
      7,
    );
    pen.fur(
      [
        [-0.1 + s, -0.1],
        [-0.15 + s, -0.17],
        [-0.05 + s, -0.27],
      ],
      4,
      0.07,
      -0.5,
    );
    pen.at(0.06 + 1.5 * s, -0.38, near ? -10 : 5, 1, () => {
      for (let i = 0; i < 4; i++) {
        const a = -20 - 42 * i;
        pen.at(0, 0, a, 1, () =>
          pen.shape([
            [-0.01, 0.024],
            [0.07, 0.03],
            [0.135, -0.015, 1],
            [0.07, -0.008],
            [-0.01, -0.024],
          ]),
        );
      }
    });
  });
}

function flame(pen, t, k) {
  // Red glass: tongues that curl away from the mouth.
  pen.with(
    1,
    () => {
      for (let i = 0; i < 9; i++) {
        const age = (0.8 * t + i / 9) % 1,
          out = (0.16 + 1.15 * age) * k,
          // Each burns away before it starts again at the mouth.
          size = (0.08 + 0.2 * age) * k * (1 - 0.65 * age * age) * min(1, (1 - age) * 3.5),
          up = 0.17 * age * sin(i * 2.4) + 0.1 * age * sin(5 * t + 7 * age);
        pen.at(out, up, 30 * sin(i * 4.1 + 4 * t), size, () =>
          pen.shape(
            [
              [-1.1, 0],
              [-0.3, 0.5],
              [0.4, 0.42],
              [1.5, 0.75, 1],
              [0.85, 0.1],
              [1.7, -0.1, 1],
              [0.6, -0.3],
              [0.9, -0.85, 1],
              [-0.2, -0.5],
            ],
            4,
          ),
        );
      }
    },
    1,
  );
}

function head(pen, t, roar, fire) {
  const wave = (k) => sin(2.6 * t - k);
  // Mane, horns, ear.
  for (let i = 0; i < 9; i++) {
    const a = 100 + 19 * i,
      n = 0.4 - 0.022 * Math.abs(i - 3);
    pen.at(-0.08, 0.02, a + 5 * wave(i * 0.7), 1, () =>
      pen.shape([
        [0, 0.075],
        [n * 0.55, 0.055 + 0.03 * wave(i)],
        [n * 1.15, 0.03 * wave(i + 1), 1],
        [n * 0.6, -0.035 + 0.03 * wave(i)],
        [0, -0.075],
      ]),
    );
  }
  for (const [x, a, k] of [
    [0.03, 0, 0.92],
    [-0.03, 10, 1],
  ])
    pen.at(x, 0.13, a, k, () => {
      pen.limb(
        [
          [0, 0],
          [-0.1, 0.14],
          [-0.25, 0.21],
          [-0.41, 0.2],
        ],
        [0.05, 0.042, 0.032, 0.006],
        8,
      );
      pen.limb(
        [
          [-0.11, 0.145],
          [-0.13, 0.25],
          [-0.2, 0.31],
        ],
        [0.034, 0.022, 0.005],
        6,
      );
      pen.limb(
        [
          [-0.23, 0.205],
          [-0.3, 0.28],
        ],
        [0.026, 0.005],
        6,
      );
    });
  const open = 8 + 26 * roar;
  pen.at(0.02, -0.03, -open, 1, () => {
    pen.shape([
      [-0.1, 0.03],
      [0.1, 0.01],
      [0.24, 0.0],
      [0.34, 0.03],
      [0.4, 0.015],
      [0.37, -0.045],
      [0.24, -0.07],
      [0.06, -0.12],
      [-0.12, -0.13],
    ]);
    for (const x of [0.17, 0.23, 0.29, 0.345])
      pen.card([
        [x - 0.014, 0.005],
        [x + 0.005, 0.062],
        [x + 0.016, 0.005],
      ]);
    pen.fur(
      [
        [0.22, -0.055],
        [0.1, -0.1],
        [-0.02, -0.13],
      ],
      4,
      -0.15,
      -0.35,
    );
  });
  pen.shape([
    [-0.17, -0.1],
    [-0.19, 0.06],
    [-0.1, 0.15],
    [0.02, 0.165],
    [0.09, 0.19, 1],
    [0.13, 0.13],
    [0.24, 0.105],
    [0.34, 0.12],
    [0.405, 0.165],
    [0.46, 0.145],
    [0.48, 0.085],
    [0.45, 0.04],
    [0.34, 0.03],
    [0.2, 0.01],
    [0.08, -0.03],
  ]);
  for (const x of [0.19, 0.26, 0.33, 0.41])
    pen.card([
      [x - 0.016, 0.03],
      [x + 0.004, x > 0.4 ? -0.05 : -0.026],
      [x + 0.016, 0.035],
    ]);
  pen.hole(() => {
    pen.shape([
      [0.06, 0.095],
      [0.095, 0.13],
      [0.15, 0.108],
      [0.105, 0.082],
    ]);
    pen.disc(0.425, 0.115, 0.016, 0.011, 30);
  });
  pen.disc(0.107, 0.107, 0.011, 0.018);
  // Two long whiskers.
  for (const k of [1, -0.6])
    pen.limb(
      [
        [0.42, 0.13],
        [0.56, 0.13 + 0.17 * k],
        [0.62 + 0.05 * wave(1), 0.1 + 0.34 * k + 0.05 * wave(2)],
        [0.52 + 0.07 * wave(2), 0.12 + 0.5 * k + 0.06 * wave(3)],
        [0.36 + 0.08 * wave(3), 0.12 + 0.56 * k],
      ],
      [0.026, 0.019, 0.015, 0.011, 0.004],
      8,
    );
  if (fire > 0.02) pen.at(0.36, -0.03 - 0.03 * roar, -0.4 * open, 1, () => flame(pen, t, fire));
}

// shift moves the picture of this wall: its middle lies `shift` away from the corner.
export function dragon(pen, { t = 0, at = 3, shift = 0, roar = 0, fire = 0 } = {}) {
  const p = spine(at, t).map(([x, y]) => [x - shift, y]);
  const seen = (i) => Math.abs(p[i][0]) < 3.6;
  const heading = (i) => {
    const a = p[Math.min(parts, i + 1)],
      b = p[Math.max(0, i - 1)];
    return atan2(b[1] - a[1], b[0] - a[0]);
  };
  // Far claws, body, crest, near claws.
  for (const [i, k] of [
    [13, 1.4],
    [42, 0.3],
  ])
    if (seen(i)) claw(pen, p[i], heading(i) * deg * 0.7, 1.7 * t + k, false);
  for (let i = 0; i < parts; i++) {
    if (!seen(i)) continue;
    const a = heading(i),
      b = heading(i + 1),
      u = girth(i / parts) / 2,
      v = girth((i + 1) / parts) / 2;
    const side = (q, h, w) => [q[0] - w * sin(h), q[1] + w * cos(h)];
    const [q, r] = [p[i], p[i + 1]];
    pen.card([side(q, a, u), side(r, b, v), side(r, b, -v), side(q, a, -u)]);
    const s = 0.075 * (1 - 0.55 * (i / parts)) + 0.02;
    if (i > 2)
      pen.card([
        side(q, a, u - 0.015),
        side(q, a, u + s).map((x, j) => x + (j ? sin(a) : cos(a)) * -0.055),
        side(r, b, v - 0.015),
      ]);
    // Slits of light between the plates of the belly.
    if (i > 5 && i < 60)
      pen.hole(() =>
        pen.limb(
          [side(q, a, -u * 0.98), side([q[0] - 0.012 * cos(a), q[1] - 0.012 * sin(a)], a, -u * 0.5)],
          [0.013, 0.004],
          1,
        ),
      );
  }
  if (seen(parts)) {
    const a = heading(parts) * deg;
    for (let i = 0; i < 7; i++) {
      const w = 6 * sin(2.3 * t - i);
      pen.at(...p[parts], a + 180 + 13 * (i - 3) + w, 1, () =>
        pen.shape([
          [-0.06, 0.03],
          [0.14, 0.04],
          [0.42 - 0.04 * Math.abs(i - 3), 0.02 * sin(3 * t + i), 1],
          [0.14, -0.03],
          [-0.06, -0.03],
        ]),
      );
    }
  }
  for (const [i, k] of [
    [10, 0],
    [39, 2],
  ])
    if (seen(i)) claw(pen, p[i], heading(i) * deg * 0.7, 1.7 * t + k, true);
  if (seen(0))
    pen.at(p[0][0], p[0][1] + 0.02, clamp(heading(1) * deg * 0.45, -22, 22), 1.38, () =>
      head(pen, t, roar, fire),
    );
}
