import { clamp, mix, smooth } from '../random.js';

const { sin, cos, PI, abs, min, hypot } = Math;
const rad = PI / 180;

// A body is a list of angles in degrees: 0 hangs straight down, 90 points ahead.
// [lean, head, upper arm, forearm, hand (near), the same (far), thigh, shin, foot (near), the same (far)]
const parts = { thigh: 0.42, shin: 0.41, torso: 0.47, neck: 0.1, arm: 0.285, fore: 0.25, hand: 0.05 };

function joints(pose, yaw) {
  const [lean, nod, a1, a2, a3, b1, b2, b3, l1, l2, l3, r1, r2, r3] = pose;
  const step = ([x, y], angle, long, side = 0) => [
    x + long * sin(angle * rad) * yaw + side,
    y - long * cos(angle * rad),
  ];
  const hip = [0, 0],
    neck = step(hip, 180 - lean, parts.torso),
    chin = step(neck, 180 - lean - 0.5 * nod, parts.neck);
  const wide = 0.095 * (1 - abs(yaw)) + 0.02;
  const arm = (side, p, q, r) => {
    const s = [neck[0] + side * wide, neck[1] - 0.05],
      e = step(s, p, parts.arm, side * 0.05 * (1 - abs(yaw)));
    const h = step(e, q, parts.fore);
    return { s, e, h, turn: r };
  };
  const leg = (side, p, q, r) => {
    const s = [side * 0.55 * wide, -0.01],
      k = step(s, p, parts.thigh),
      a = step(k, q, parts.shin);
    return { s, k, a, turn: r };
  };
  return {
    hip,
    neck,
    chin,
    near: arm(1, a1, a2, a3),
    far: arm(-1, b1, b2, b3),
    left: leg(1, l1, l2, l3),
    right: leg(-1, r1, r2, r3),
    lean,
    nod,
  };
}

// Set the lowest foot on the floor, and draw.
function standing(pen, body, toe, up, draw) {
  const low = min(body.left.a[1] - toe(body.left), body.right.a[1] - toe(body.right));
  pen.at(-body.hip[0], -1 - low + up, 0, 1, draw);
}

function hand(pen, { e, h }, spread = 0, size = 1, way = 1) {
  const angle = Math.atan2(h[1] - e[1], h[0] - e[0]) / rad;
  pen.at(h[0], h[1], angle, [size, size * way], () => {
    pen.limb(
      [
        [-0.02, 0],
        [0.035, 0],
      ],
      [0.036, 0.046],
    );
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * (0.1 + 0.16 * spread) - 0.1 * spread;
      pen.limb(
        [
          [0.03, 0.017 - 0.0115 * i],
          [0.03 + 0.045 * cos(a), 0.017 - 0.0115 * i - 0.045 * sin(a)],
          [0.03 + (0.082 - 0.006 * abs(i - 1.2)) * cos(a * 1.25), 0.017 - 0.0115 * i - 0.085 * sin(a * 1.4)],
        ],
        [0.017, 0.014, 0.008],
      );
    }
    pen.limb(
      [
        [0, 0.012],
        [0.028, 0.034 + 0.012 * spread],
        [0.055, 0.042 + 0.02 * spread],
      ],
      [0.022, 0.017, 0.009],
    );
  });
}

// A gentleman in tails with a top hat and a cane.
export const gentleman = {
  stroll: [2, 0, 24, 62, 0, -14, 18, 0, 6, 2, 0, -9, -14, 0],
  lean: [-4, 3, 30, 50, 0, -38, 42, 0, 3, 1, 0, 26, -24, -34],
  offer: [7, 6, 68, 88, 0, -30, 10, 0, 22, -4, 0, -10, -20, 0],
  doff: [12, 10, 66, 150, 0, -24, -4, 0, 12, 0, 0, -10, -22, 0],
  step: [-6, -4, 74, 104, 0, -70, -100, 0, 0, 0, 0, 60, 20, 10],
  spin: [0, 0, 60, 120, 0, -62, -118, 0, 0, 0, 0, 46, -34, -40],
  reach: [10, 14, 98, 112, 0, -52, -34, 0, 26, -6, 0, -22, -36, -26],
};

function topHat(pen) {
  pen.shape([
    [-0.155, -0.008],
    [-0.1, -0.024],
    [0, -0.03],
    [0.1, -0.024],
    [0.165, 0.002],
    [0.17, 0.018],
    [0.1, 0.004],
    [-0.1, 0.004],
    [-0.16, 0.012],
  ]);
  pen.shape([
    [-0.088, -0.01, 1],
    [-0.096, 0.09],
    [-0.112, 0.185, 1],
    [0, 0.198],
    [0.116, 0.185, 1],
    [0.1, 0.09],
    [0.092, -0.01, 1],
  ]);
  pen.hole(() =>
    pen.card([
      [-0.094, 0.036],
      [0.096, 0.036],
      [0.097, 0.029],
      [-0.093, 0.029],
    ]),
  );
}

export function he(
  pen,
  { t = 0, pose = gentleman.stroll, yaw = 1, up = 0, doff = 0, twirl = 0, cane = 1, rose = 0 } = {},
) {
  const facing = yaw < 0 ? -1 : 1,
    front = abs(yaw);
  const b = joints(pose, yaw);
  const toe = ({ turn }) => 0.062 + 0.1 * clamp(-turn / 60);
  standing(pen, b, toe, up, () => {
    const { hip, neck, chin, near, far, left, right } = b;
    const flying = 0.04 * sin(2.4 * t) + 0.02 * sin(4.1 * t);
    const leg = ({ s, k, a, turn }) => {
      pen.limb([s, k, a], [0.165, 0.108, 0.072], 9);
      pen.at(a[0], a[1], -turn * facing, [facing * mix(0.6, 1, front), 1], () => {
        pen.shape([
          [-0.033, 0.1],
          [0.033, 0.1],
          [0.045, 0.0],
          [0.05, -0.028, 1],
          [-0.047, -0.034, 1],
          [-0.042, 0.02],
        ]);
        pen.shape([
          [-0.045, 0.0],
          [0.03, 0.0],
          [0.075, -0.022],
          [0.135, -0.034],
          [0.15, -0.055],
          [0.12, -0.061],
          [0.02, -0.052],
          [-0.018, -0.062, 1],
          [-0.05, -0.062, 1],
        ]);
      });
    };
    leg(right);
    const sleeve = (arm, spread) => {
      pen.limb([arm.s, arm.e, arm.h], [0.112, 0.082, 0.056], 9);
      // A white cuff between the sleeve and the glove.
      const k = 1 - 0.022 / hypot(arm.h[0] - arm.e[0], arm.h[1] - arm.e[1]);
      const c = [mix(arm.e[0], arm.h[0], k), mix(arm.e[1], arm.h[1], k)];
      hand(pen, { e: arm.e, h: [2 * arm.h[0] - c[0], 2 * arm.h[1] - c[1]] }, spread, 1, facing);
    };
    sleeve(far, 0.5);
    // Two tails that swing behind him.
    for (const k of [0, 1])
      pen.shape([
        [hip[0] - 0.1 * facing * front - 0.04, 0.12],
        [hip[0] + 0.05, 0.1],
        [hip[0] + (0.02 - 0.03 * k) * facing, -0.12],
        [hip[0] - (0.12 + 0.05 * k + 0.6 * flying) * facing, -0.33],
        [hip[0] - (0.19 + 0.09 * k + flying) * facing, -0.47 + 0.03 * k, 1],
        [hip[0] - (0.17 + 0.05 * k + 0.5 * flying) * facing, -0.2],
      ]);
    const across = mix(0.155, 0.115, front);
    const mid = [mix(hip[0], neck[0], 0.45), mix(hip[1], neck[1], 0.45)];
    pen.shape([
      [neck[0] - across, neck[1] - 0.05],
      [neck[0] - 0.05, neck[1] + 0.015],
      [neck[0] + 0.05, neck[1] + 0.015],
      [neck[0] + across, neck[1] - 0.05],
      [neck[0] + across + 0.022 * facing, neck[1] - 0.15],
      [mid[0] + 0.095, mid[1]],
      [hip[0] + 0.105, 0.02],
      [hip[0] + 0.095, -0.07],
      [hip[0] - 0.105, -0.07],
      [hip[0] - 0.105, 0.03],
      [mid[0] - 0.095, mid[1]],
      [neck[0] - across + 0.022 * facing, neck[1] - 0.15],
    ]);
    leg(left);
    pen.limb([neck, chin], [0.085, 0.078]);
    pen.at(chin[0], chin[1], -b.lean * yaw - b.nod * yaw, [facing * mix(0.86, 1, front), 1], () => {
      // Chin, lips, nose, brow, and hair to the nape.
      pen.shape([
        [-0.04, -0.035],
        [-0.066, 0.02],
        [-0.09, 0.07],
        [-0.09, 0.145],
        [-0.05, 0.205],
        [0.02, 0.222],
        [0.075, 0.2],
        [0.093, 0.15],
        [0.09, 0.122],
        [0.128, 0.083, 1],
        [0.102, 0.074],
        [0.108, 0.057],
        [0.098, 0.049],
        [0.104, 0.036],
        [0.094, 0.022],
        [0.092, -0.004],
        [0.062, -0.022],
        [0.02, -0.008],
      ]);
      // A collar with a bow tie.
      pen.shape([
        [0.018, -0.06],
        [0.082, -0.03],
        [0.076, -0.062],
        [0.086, -0.096],
      ]);
      const off = smooth(0, 1, doff);
      if (off < 0.5) pen.at(0.004, 0.168, 4, 1, () => topHat(pen));
    });
    sleeve(near, 0.25);
    const { e, h } = near,
      angle = Math.atan2(h[1] - e[1], h[0] - e[0]) / rad;
    if (doff >= 0.5)
      pen.at(
        h[0] + 0.05 * cos(angle * rad),
        h[1] + 0.05 * sin(angle * rad),
        angle - 90 + 30 * facing,
        1,
        () => pen.at(0, -0.01, 0, 1, () => topHat(pen)),
      );
    if (cane) {
      const from = far.h,
        a = Math.atan2(from[1] - far.e[1], from[0] - far.e[0]);
      const at = [from[0] + 0.05 * cos(a), from[1] + 0.05 * sin(a)];
      // The tip rests on the floor unless the cane spins.
      pen.at(at[0], at[1], twirl * 360 + 7 * facing * -1, 1, () => {
        pen.line(
          [
            [0, 0.05],
            [0, -0.66],
          ],
          0.019,
        );
        pen.disc(0, 0.065, 0.027);
      });
    }
    if (rose > 0)
      pen.at(h[0] + 0.06 * cos(angle * rad), h[1] + 0.06 * sin(angle * rad), 20, 1, () => flower(pen));
  });
}

// The petals are red glass, the only color in the picture.
export function flower(pen, size = 1) {
  pen.at(0, 0, 0, size, () => {
    pen.limb(
      [
        [0, -0.17],
        [0.012, -0.06],
        [0, 0.04],
      ],
      [0.011, 0.011, 0.012],
    );
    pen.shape([
      [0.008, -0.08],
      [0.05, -0.05],
      [0.078, -0.055, 1],
      [0.045, -0.085],
    ]);
    pen.with(
      1,
      () => {
        pen.shape([
          [0, 0.02],
          [0.05, 0.045],
          [0.062, 0.1],
          [0.03, 0.095],
          [0.012, 0.118],
          [-0.018, 0.1],
          [-0.056, 0.108],
          [-0.052, 0.05],
        ]);
      },
      1,
    );
  });
}

// Romantic tulle: layers of gauze with folds in them, dense at the waist.
function tulle(pen, t, lean, spin, flare) {
  const n = 22;
  const sway = (k) => 0.018 * sin(2.1 * t + 5 * k) + 0.012 * sin(3.7 * t + 9 * k);
  pen.at(0, 0.075, -lean, 1, () => {
    for (const [ink, wide, long] of [
      [0.38, 1, 0.56],
      [0.55, 0.86, 0.47],
      [0.78, 0.66, 0.34],
    ]) {
      const w = (0.36 + 0.24 * flare) * wide,
        d = long * (1 - 0.32 * flare);
      const hem = Array.from({ length: n + 1 }, (_, i) => {
        const k = 1 - (2 * i) / n;
        const lace = i % 2 ? 0.022 : 0;
        return [
          k * w + sway(k + spin),
          -d * (1 - 0.2 * k * k * (0.5 + flare)) - lace - 0.6 * sway(1.7 * k + spin),
        ];
      });
      // Its sides are bells, not cones.
      const side = (k) => [
        [k * (0.09 + 0.06 * flare), -0.05],
        [k * (0.2 + 0.17 * flare) * wide, -0.15 * (1 - 0.4 * flare)],
        [k * (0.3 + 0.24 * flare) * wide, -0.3 * (1 - 0.32 * flare) * (long / 0.56)],
      ];
      pen.with(ink, () => pen.card([[0.06, 0], ...side(1), ...hem, ...side(-1).reverse(), [-0.06, 0]]));
    }
    for (let i = 0; i < 9; i++) {
      const k = sin((i / 9) * PI * 2 + 5 * spin) * (0.92 - 0.1 * (i % 3)),
        w = 0.36 + 0.24 * flare;
      pen.with(0.72, () =>
        pen.limb(
          [
            [0.05 * k, -0.02],
            [(0.2 + 0.15 * flare) * k, -0.17 * (1 - 0.35 * flare)],
            [w * k + sway(k + spin), -(0.5 - 0.08 * (i % 2)) * (1 - 0.32 * flare)],
          ],
          [0.012, 0.016, 0.004],
        ),
      );
    }
  });
}

export const ballerina = {
  // Both arms overhead, one foot at the knee.
  crown: [0, 4, 150, 196, 0, -150, -196, 0, 74, -58, -70, 0, 0, -78],
  arabesque: [24, -18, 104, 98, 0, -84, -92, 0, 2, 2, -78, -88, -94, -80],
  attitude: [8, -8, 158, 202, 0, -82, -98, 0, 1, 1, -78, -76, -150, -76],
  fourth: [-4, 8, 64, 104, 0, -60, -96, 0, 16, 6, -66, -18, -30, -74],
  curtsey: [16, 22, 62, 78, 0, -62, -80, 0, 34, -18, -8, -30, -78, -64],
  reach: [10, -12, 118, 122, 0, -64, -78, 0, 0, 0, -78, -36, -48, -78],
};

export function she(
  pen,
  { t = 0, pose = ballerina.fourth, yaw = 1, up = 0, spin = 0, flare = 0, rose = 0 } = {},
) {
  const facing = yaw < 0 ? -1 : 1,
    front = abs(yaw);
  const b = joints(pose, yaw);
  const toe = ({ turn }) => 0.045 + 0.105 * smooth(10, 70, -turn);
  standing(pen, b, toe, up, () => {
    const { hip, neck, chin, near, far, left, right } = b;
    const leg = ({ s, k, a, turn }) => {
      const calf = [mix(k[0], a[0], 0.35) - 0.012 * facing, mix(k[1], a[1], 0.35)];
      pen.limb([s, k, calf, a], [0.135, 0.078, 0.082, 0.042], 8);
      // On the point of the shoe: the foot goes on where the shin ends.
      const down = Math.atan2(a[1] - k[1], a[0] - k[0]) / rad;
      const point = smooth(20, 70, -turn);
      const flat = facing > 0 ? 0 : 180;
      const way = point > 0.5 ? down : flat - 30 * point * facing;
      pen.at(a[0], a[1], way, [1, facing], () =>
        pen.shape([
          [-0.02, 0.019],
          [0.04, 0.026],
          [0.1, 0.018],
          [0.152, 0.009],
          [0.152, -0.009],
          [0.09, -0.017],
          [0.01, -0.024],
          [-0.028, -0.015],
        ]),
      );
    };
    const arm = (o, k) => {
      pen.limb([o.s, o.e, o.h], [0.062, 0.05, 0.032], 10);
      hand(pen, o, 0.12, 0.84, k);
    };
    leg(right);
    arm(far, -facing);
    leg(left);
    tulle(pen, t, b.lean * yaw * 0.55, spin, flare);
    const w = mix(0.112, 0.082, front);
    const mid = [mix(hip[0], neck[0], 0.42), mix(hip[1], neck[1], 0.42)];
    pen.shape([
      [neck[0] - w, neck[1] - 0.055],
      [neck[0] - 0.03, neck[1] - 0.005],
      [neck[0] + 0.03, neck[1] - 0.005],
      [neck[0] + w, neck[1] - 0.055],
      [neck[0] + w + 0.035 * facing * front - 0.008, neck[1] - 0.17],
      [mid[0] + 0.062, mid[1] - 0.05],
      [hip[0] + 0.095, 0.02],
      [hip[0], -0.03],
      [hip[0] - 0.095, 0.02],
      [mid[0] - 0.062, mid[1] - 0.05],
      [neck[0] - w + 0.02 * facing * front, neck[1] - 0.17],
    ]);
    pen.limb([[neck[0], neck[1] - 0.03], chin], [0.07, 0.05]);
    pen.at(chin[0], chin[1], (-b.lean - b.nod) * yaw, [facing * mix(0.8, 1, front), 1], () => {
      pen.shape([
        [-0.025, -0.03],
        [-0.06, 0.03],
        [-0.085, 0.09],
        [-0.075, 0.155],
        [-0.025, 0.196],
        [0.04, 0.188],
        [0.077, 0.145],
        [0.078, 0.112],
        [0.112, 0.08, 1],
        [0.088, 0.071],
        [0.094, 0.056],
        [0.084, 0.048],
        [0.089, 0.037],
        [0.077, 0.022],
        [0.07, -0.002],
        [0.04, -0.014],
        [0.01, -0.006],
      ]);
      // Hair in a knot, with a small crown.
      pen.disc(-0.088, 0.17, 0.052, 0.046, 30);
      pen.limb(
        [
          [-0.045, 0.1],
          [-0.08, 0.13],
        ],
        [0.07, 0.06],
      );
      for (let i = 0; i < 4; i++)
        pen.card([
          [-0.03 + 0.024 * i, 0.185],
          [-0.026 + 0.026 * i, 0.218 - 0.006 * abs(i - 1.3)],
          [-0.006 + 0.024 * i, 0.185],
        ]);
    });
    arm(near, facing);
    if (rose > 0) {
      const { e, h } = near,
        a = Math.atan2(h[1] - e[1], h[0] - e[0]);
      pen.at(h[0] + 0.05 * cos(a), h[1] + 0.05 * sin(a), 12, rose, () => flower(pen));
    }
  });
}

// A cat that sits. look turns the head from ahead (0) to straight up (1),
// swipe lifts a paw, perched says how much something weighs on its head.
export function cat(pen, { t = 0, look = 0, swipe = 0, blink = 0, swish = 1, crouch = 0 } = {}) {
  const c = smooth(0, 1, crouch);
  const lash = (k) => swish * (0.1 * sin(1.7 * t - 1.3 * k) + 0.04 * sin(3.9 * t - 2 * k));
  pen.limb(
    [
      [-0.22, -0.92],
      [-0.52, -0.95],
      [-0.78, -0.88 + 0.3 * lash(0)],
      [-0.93 + 0.4 * lash(1), -0.62 + 0.4 * lash(1)],
      [-0.86 + lash(2), -0.34],
      [-0.95 + 1.6 * lash(3), -0.1],
      [-1.02 + 1.9 * lash(3.6), 0.02],
    ],
    [0.1, 0.12, 0.115, 0.105, 0.1, 0.095, 0.05],
    8,
  );
  const drop = 0.24 * c;
  const y = (v) => v - drop * smooth(-1, 0.4, v);
  const breath = 0.008 * sin(1.4 * t);
  // Far foreleg, body, haunch.
  pen.limb(
    [
      [0.18, y(-0.3)],
      [0.2, -0.65],
      [0.19, -0.93],
    ],
    [0.15, 0.1, 0.075],
    7,
  );
  pen.shape([
    [0.13, -0.9],
    [0.25, -0.9],
    [0.31, -0.955],
    [0.3, -1],
    [0.12, -1],
  ]);
  pen.shape([
    [-0.28, -1],
    [-0.43, -0.93],
    [-0.5, -0.74],
    [-0.47, y(-0.5)],
    [-0.38, y(-0.26)],
    [-0.25, y(-0.02)],
    [-0.13, y(0.18)],
    [-0.04, y(0.36)],
    [0.18, y(0.34)],
    [0.25 + breath, y(0.12)],
    [0.29 + breath, y(-0.1)],
    [0.25, y(-0.32)],
    [0.14, -0.55],
    [0.1, -0.78],
    [0.1, -1],
  ]);
  pen.shape([
    [-0.12, -0.52],
    [0.04, -0.62],
    [0.1, -0.79],
    [0.16, -0.92],
    [0.17, -1, 1],
    [-0.3, -1],
    [-0.36, -0.7],
  ]);
  const s = smooth(0, 1, swipe);
  const paw = [mix(0.27, 0.72, s), mix(-0.945, y(0.12), s)];
  pen.limb([[0.2, y(-0.18)], [mix(0.25, 0.42, s), mix(-0.55, y(-0.26), s)], paw], [0.19, 0.105, 0.09], 8);
  pen.at(...paw, 70 * s, 1, () => {
    pen.shape([
      [-0.05, 0.05],
      [0.04, 0.05],
      [0.1, 0.0],
      [0.105, -0.045],
      [0.08, -0.058],
      [-0.05, -0.058],
    ]);
    if (s > 0.3)
      for (let i = 0; i < 3; i++)
        pen.card([
          [0.075 - 0.012 * i, 0.012 - 0.024 * i],
          [0.135 - 0.008 * i, 0.002 - 0.03 * i],
          [0.08, -0.008 - 0.022 * i],
        ]);
  });
  // The head, turned a little towards us.
  const nod = mix(0, 30, look) + 1.5 * sin(0.9 * t);
  pen.at(0.085 + 0.03 * c, y(0.5), nod, 1.04, () => {
    pen.shape([
      [-0.17, -0.12],
      [-0.225, 0.0],
      [-0.195, 0.12],
      [-0.09, 0.19],
      [0.04, 0.185],
      [0.135, 0.12],
      [0.175, 0.045],
      [0.235, -0.005],
      [0.258, -0.04],
      [0.235, -0.085],
      [0.17, -0.125],
      [0.06, -0.165],
      [-0.07, -0.17],
    ]);
    const twitch = 7 * sin(7 * t) * clamp(5 * sin(0.83 * t) - 4);
    pen.at(-0.135, 0.12, 14 + twitch, 1, () =>
      pen.shape([
        [-0.085, -0.07],
        [-0.066, 0.08],
        [-0.03, 0.215, 1],
        [0.06, 0.12],
        [0.105, 0.03],
      ]),
    );
    pen.at(0.075, 0.13, -12 - 0.5 * twitch, 1, () =>
      pen.shape([
        [-0.09, 0.03],
        [-0.035, 0.12],
        [0.045, 0.205, 1],
        [0.075, 0.08],
        [0.075, -0.05],
      ]),
    );
    pen.hole(() => {
      const open = 1 - 0.88 * blink;
      for (const [x, w] of [
        [-0.02, 1],
        [0.13, 0.8],
      ])
        pen.shape([
          [x - 0.046 * w, 0.015],
          [x, 0.015 + 0.036 * open],
          [x + 0.046 * w, 0.026],
          [x, 0.015 - 0.026 * open],
        ]);
    });
    if (blink < 0.5)
      for (const [x, w] of [
        [0.0, 1],
        [0.145, 0.8],
      ])
        pen.disc(x + 0.01 * look, 0.021 + 0.006 * look, 0.0085 * w, 0.028);
    for (let i = 0; i < 3; i++) {
      const droop = 0.03 * (i - 1) + 0.008 * sin(2 * t + i);
      pen.limb(
        [
          [0.2, -0.05 - 0.018 * i],
          [0.33, -0.03 - 0.045 * i],
          [0.44, -0.035 - 0.075 * i - droop],
        ],
        [0.011, 0.009, 0.005],
      );
      pen.limb(
        [
          [-0.13, -0.06 - 0.018 * i],
          [-0.26, -0.03 - 0.045 * i],
          [-0.38, -0.035 - 0.075 * i - droop],
        ],
        [0.011, 0.009, 0.005],
      );
    }
  });
}

// Runs to the right. step counts strides, by the ground covered. A paw is down for `down` of a
// stride and goes back just as far as the mouse goes on; bound (0 to 1) brings the two hind paws
// and then the two fore paws together. reach is how far a paw swings either way.
export const reach = 0.065;
export function mouse(pen, { step = 0, sit = 0, t = 0, down = 0.55, bound = 0, moving = 0 } = {}) {
  const wave = (k) => 0.03 * sin(step * 4.4 + 3 * t - k);
  pen.limb(
    [
      [-0.12, 0.05],
      [-0.22, 0.03 + wave(0)],
      [-0.32, 0.05 + wave(1.2)],
      [-0.41, 0.03 + wave(2.4)],
    ],
    [0.025, 0.017, 0.012, 0.004],
    7,
  );
  if (sit < 0.5)
    for (const [x, trot, leap] of [
      [-0.09, 0, 0],
      [-0.06, 0.5, 0.07],
      [0.07, 0.5, 0.5],
      [0.1, 0, 0.57],
    ]) {
      const u = (step + (bound > 0.5 ? leap : trot)) % 1,
        s = clamp((u - down) / (1 - down)),
        swing = u < down ? 1 - (2 * u) / down : -1 + 2 * s * s * (3 - 2 * s);
      pen.limb(
        [
          [x, 0.035],
          [x + reach * swing * moving, -0.002 + 0.03 * sin(PI * s) * moving],
        ],
        [0.032, 0.02],
      );
    }
  // The body is thrown up between its hind paws and its fore paws, nose first.
  const hop = bound * moving * sin(2 * PI * (step - 0.1));
  pen.at(-0.09, 0.01 + 0.035 * Math.max(0, hop) + 0.006 * moving, 34 * sit + 9 * hop, 1, () => {
    pen.shape([
      [-0.06, 0.0],
      [-0.055, 0.06],
      [0.0, 0.115],
      [0.08, 0.115],
      [0.15, 0.09],
      [0.22, 0.055],
      [0.262, 0.03],
      [0.25, 0.012],
      [0.18, 0.0],
      [0.05, -0.012],
    ]);
    pen.disc(0.125, 0.135, 0.044, 0.048, 20);
    pen.disc(0.085, 0.13, 0.036, 0.042, 30);
    pen.hole(() => pen.disc(0.19, 0.062, 0.0095));
    for (const a of [0.02, -0.02])
      pen.limb(
        [
          [0.23, 0.03],
          [0.29, 0.03 + a],
        ],
        [0.006, 0.004],
      );
  });
}

// A tall clock with openings for the dial and the pendulum. time in turns of
// the long hand, swing -1..1.
export function clock(pen, { swing = 0, time = 0.1, chime = 0 } = {}) {
  const both = (points) => [
    ...points.map(([x, y, c]) => [x, y, c]),
    ...points.map(([x, y, c]) => [-x, y, c]).reverse(),
  ];
  // Foot, base, trunk, hood.
  pen.shape(
    both([
      [0.0, -0.93, 1],
      [0.2, -0.93, 1],
      [0.22, -1, 1],
      [0.315, -1, 1],
      [0.32, -0.93],
      [0.295, -0.88, 1],
      [0.27, -0.86, 1],
      [0.27, -0.5, 1],
      [0.3, -0.485, 1],
      [0.3, -0.455, 1],
      [0.24, -0.42],
      [0.195, -0.36, 1],
      [0.195, 0.2, 1],
      [0.235, 0.25],
      [0.3, 0.27, 1],
      [0.3, 0.3, 1],
      [0.275, 0.31, 1],
      [0.275, 0.74, 1],
      [0.325, 0.765, 1],
      [0.325, 0.795, 1],
      [0, 0.795, 1],
    ]),
    4,
  );
  // Broken pediment with a ball between the scrolls.
  for (const k of [-1, 1])
    pen.shape([
      [0.32 * k, 0.785, 1],
      [0.27 * k, 0.83],
      [0.17 * k, 0.9],
      [0.09 * k, 0.97],
      [0.045 * k, 0.945],
      [0.05 * k, 0.9],
      [0.075 * k, 0.86],
      [0.05 * k, 0.785, 1],
    ]);
  for (const x of [-0.285, 0, 0.285]) {
    const y = x ? 0.79 : 0.8;
    pen.card([
      [x - 0.022, y],
      [x + 0.022, y],
      [x + 0.014, y + 0.05],
      [x - 0.014, y + 0.05],
    ]);
    pen.disc(x, y + 0.075, 0.032);
    pen.limb(
      [
        [x, y + 0.09],
        [x, y + 0.155],
      ],
      [0.022, 0.004],
    );
  }
  pen.hole(() => {
    pen.disc(0, 0.53, 0.2);
    pen.shape([
      [-0.125, -0.3, 1],
      [-0.125, 0.06, 1],
      [-0.09, 0.135],
      [0, 0.17],
      [0.09, 0.135],
      [0.125, 0.06, 1],
      [0.125, -0.3, 1],
    ]);
    // A fretted diamond in the base, and spandrels beside the dial.
    pen.card([
      [0, -0.57],
      [0.13, -0.68],
      [0, -0.79],
      [-0.13, -0.68],
    ]);
    for (const [a, b] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ])
      pen.shape([
        [0.235 * a, 0.53 + 0.185 * b, 1],
        [0.16 * a, 0.53 + 0.185 * b],
        [0.2 * a, 0.53 + 0.15 * b],
        [0.235 * a, 0.53 + 0.11 * b],
      ]);
  });
  pen.card([
    [0, -0.625],
    [0.06, -0.68],
    [0, -0.735],
    [-0.06, -0.68],
  ]);
  const shake = 0.012 * chime;
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6,
      w = i % 3 ? 0.011 : 0.02;
    pen.limb(
      [
        [0.185 * sin(a), 0.53 + 0.185 * cos(a)],
        [0.152 * sin(a), 0.53 + 0.152 * cos(a)],
      ],
      [w, w],
      1,
    );
  }
  const hands = (turn, long, wide) =>
    pen.at(0, 0.53, -360 * turn, 1, () =>
      pen.card([
        [-0.008, -0.035],
        [-wide, long * 0.62],
        [0, long],
        [wide, long * 0.62],
        [0.008, -0.035],
      ]),
    );
  hands(time, 0.155, 0.013);
  hands(time / 12 + 0.8, 0.1, 0.018);
  pen.disc(0, 0.53, 0.018);
  pen.at(shake, 0.3, 11 * swing, 1, () => {
    pen.line(
      [
        [0, -0.1],
        [0, -0.44],
      ],
      0.013,
    );
    pen.disc(0, -0.475, 0.062);
    pen.hole(() => pen.disc(0, -0.475, 0.026));
  });
}
