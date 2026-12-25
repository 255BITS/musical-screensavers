import { mix, smooth } from '../random.js';

const { sin, cos, PI, max } = Math;
const rad = PI / 180;

// A ruin at night with its raven. They look to the right, as the others do.
export function raven(pen, { spread = 0, flap = 0, look = 0, call = 0 } = {}) {
  const s = smooth(0, 1, spread),
    lie = 22 * (1 - s);
  pen.at(0, 0.1, lie, 1, () => {
    if (s > 0.02)
      for (const far of [1, 0]) {
        const up = 46 * sin(flap - 0.25 * far) + 12;
        for (let i = 0; i < 7; i++) {
          const a = (118 - 6 * far + 11 * i) * rad,
            l = s * (0.86 - 0.055 * i),
            k = sin(up * rad);
          pen.limb(
            [
              [0.1 - 0.03 * i, 0.02],
              [0.1 - 0.03 * i + 0.55 * l * cos(a), 0.02 + 0.6 * l * k * sin(a) + 0.02],
              [0.1 - 0.03 * i + l * cos(a - 0.1), 0.02 + l * k * sin(a - 0.1)],
            ],
            [0.08, 0.075, 0.012],
            5,
          );
        }
      }
    pen.shape([
      [0.2, 0.06],
      [0.1, 0.085],
      [-0.1, 0.055],
      [-0.26, 0.0],
      [-0.44, -0.015, 1],
      [-0.4, -0.045],
      [-0.46, -0.075, 1],
      [-0.24, -0.06],
      [-0.02, -0.085],
      [0.13, -0.06],
    ]);
    if (s < 0.9)
      pen.shape([
        [0.12, 0.05],
        [-0.08, 0.04],
        [-0.33, -0.05, 1],
        [-0.1, -0.07],
        [0.08, -0.04],
      ]);
    pen.at(0.19, 0.04, -lie + 8 * look, 1, () => {
      pen.shape([
        [-0.06, 0.05],
        [0.03, 0.085],
        [0.1, 0.06],
        [0.17, 0.045],
        [0.245, 0.0, 1],
        [0.15, 0.012],
        [0.08, 0.0],
        [0.02, -0.04],
        [-0.06, -0.06],
      ]);
      pen.at(0.07, 0.005, -20 * call - 3, 1, () =>
        pen.card([
          [-0.03, 0.014],
          [0.13, 0.004],
          [0.02, -0.028],
        ]),
      );
      pen.hole(() =>
        pen.card([
          [0.052, 0.05],
          [0.074, 0.05],
          [0.066, 0.036],
        ]),
      );
    });
  });
  // Legs, let down only where it sits.
  for (const x of [-0.03, 0.04])
    pen.limb(
      [
        [x, 0.06],
        [x + 0.01, 0.06 - 0.12 * (1 - s)],
      ],
      [0.022, 0.014],
      2,
    );
}

function dead(pen, x, foot, t, tall) {
  const sway = 0.012 * sin(0.8 * t);
  const branch = (from, a, l, w, left) => {
    const bend = left % 2 ? 24 : -20;
    const mid = [from[0] + 0.55 * l * cos(a * rad), from[1] + 0.55 * l * sin(a * rad)],
      end = [mid[0] + 0.5 * l * cos((a + bend) * rad) + sway, mid[1] + 0.5 * l * sin((a + bend) * rad)];
    pen.limb([from, mid, end], [w, w * 0.72, max(0.005, w * 0.42)], 4);
    if (!left) return;
    branch(mid, a - 0.9 * bend - 22, l * 0.62, w * 0.55, left - 1);
    branch(end, a + 1.5 * bend, l * 0.66, w * 0.5, left - 1);
    if (left > 1) branch(end, a - bend, l * 0.6, w * 0.45, left - 2);
  };
  branch([x, foot], 96, 0.52 * tall, 0.1 * tall, 4);
}

// A crescent low over what is left of an abbey, a dead tree, and one raven.
export function ruin(pen, { t = 0, rise = 1, bird = true, look = 0, call = 0 } = {}) {
  const y = mix(-0.25, 0.72, smooth(0, 1, rise));
  pen.at(0.02, y, -24 + 1.2 * sin(0.3 * t), 0.72, () => {
    const n = 22;
    pen.card([
      ...Array.from({ length: n + 1 }, (_, i) => {
        const a = (112 - (224 * i) / n) * rad;
        return [0.44 * cos(a), 0.44 * sin(a)];
      }),
      ...Array.from({ length: n - 1 }, (_, i) => {
        const a = (-90 + (180 * (i + 1)) / n) * rad;
        return [-0.165 + 0.4 * cos(a), 0.408 * sin(a)];
      }),
    ]);
  });
  // The ground, with graves.
  pen.shape([
    [-1.2, -1.02, 1],
    [-1.0, -0.88],
    [-0.5, -0.84],
    [0, -0.8],
    [0.6, -0.86],
    [1.1, -0.9],
    [1.25, -1.02, 1],
  ]);
  for (const [x, a, k] of [
    [-0.16, -6, 1],
    [0.09, 9, 0.8],
    [0.98, 7, 1.05],
  ])
    pen.at(x, -0.84, a, k, () => {
      pen.card([
        [-0.022, -0.05],
        [-0.028, 0.24],
        [0.028, 0.24],
        [0.022, -0.05],
      ]);
      pen.card([
        [-0.085, 0.13],
        [-0.085, 0.178],
        [0.085, 0.178],
        [0.085, 0.13],
      ]);
    });
  // A gable that has lost one shoulder, its window still in it.
  pen.card([
    [0.24, -0.9],
    [0.25, -0.12],
    [0.29, -0.05],
    [0.33, -0.08],
    [0.42, 0.13],
    [0.55, 0.36],
    [0.575, 0.47],
    [0.6, 0.36],
    [0.66, 0.26],
    [0.68, 0.14],
    [0.75, 0.1],
    [0.78, -0.08],
    [0.84, -0.12],
    [0.85, -0.42],
    [0.91, -0.5],
    [0.92, -0.9],
  ]);
  pen.hole(() =>
    pen.shape([
      [0.4, -0.72, 1],
      [0.4, -0.3],
      [0.455, -0.1],
      [0.56, 0.1, 1],
      [0.665, -0.1],
      [0.72, -0.3],
      [0.72, -0.72, 1],
    ]),
  );
  for (const x of [0.507, 0.613])
    pen.limb(
      [
        [x, -0.74],
        [x, -0.3],
        [x + (x < 0.56 ? 0.06 : -0.06), -0.12],
      ],
      [0.024, 0.02, 0.016],
      5,
    );
  for (const x of [0.4535, 0.56, 0.6665])
    pen.limb(
      [
        [x - 0.053, -0.33],
        [x - 0.03, -0.25],
        [x, -0.21],
        [x + 0.03, -0.25],
        [x + 0.053, -0.33],
      ],
      [0.016, 0.016],
      4,
    );
  dead(pen, -0.62, -0.88, t, 1.05);
  if (bird) pen.at(-0.5, 0.2, 0, 1.05, () => raven(pen, { look, call }));
}
