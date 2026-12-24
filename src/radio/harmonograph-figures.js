import { TAU, clamp, mix } from '../random.js';
import { rig } from './horse-rig.js';
import { midline } from './locomotion.js';

// What the pen can draw: animals and other things as a few lines, each in the
// sixteen phases of its movement. A line is a list of points with the color
// that is washed into it later: 1 the coat, 2 what is darker, 3 a leg on the far
// side and 7 one on the near side, 4 an eye, 5 pale, 6 bright, 0 an open line.
// All look to the right. The ground is at y = 0 and a figure about 2 wide.
export const frames = 16,
  samples = 512;

const limb = (root, bones, bend) => {
  const at = [root];
  let [x, y] = root;
  bones.forEach((long, i) => {
    x += long * Math.sin(bend[i]);
    y -= long * Math.cos(bend[i]);
    at.push([x, y]);
  });
  return at;
};
const side = (joints, half, s, first = 0) =>
  joints.slice(first).map(([x, y], j) => {
    const i = j + first;
    const a = joints[Math.max(0, i - 1)],
      b = joints[Math.min(joints.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [x - (s * half[i] * (b[1] - a[1])) / l, y + (s * half[i] * (b[0] - a[0])) / l];
  });
const hoof = (joints, wide) => {
  const [x, y] = joints.at(-1),
    [px, py] = joints.at(-2);
  const l = Math.hypot(x - px, y - py),
    c = (x - px) / l,
    s = (y - py) / l;
  // Along the leg and across it, the toe to the front.
  const at = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  return [at(-0.01, -wide), at(0.085, -wide * 1.35), at(0.09, wide * 2.3), at(-0.005, wide)];
};
const leg = (joints, half, first) => {
  const h = hoof(joints, half.at(-1));
  return [
    ...side(joints, half, -1, first).slice(0, -1),
    h[0],
    h[1],
    h[2],
    h[3],
    ...side(joints, half, 1, first).reverse().slice(1),
  ];
};
const ring = (x, y, r, squash = 1, n = 8) =>
  Array.from({ length: n }, (_, i) => [
    x + r * Math.cos((TAU * i) / n),
    y + r * squash * Math.sin((TAU * i) / n),
  ]);

// Ground, shoulders and hips of the inked horse, for a recorded stride. The
// hoof is drawn on below the last joint, so the ground there is a little high.
export const trotter = {
  ground: -0.66,
  roots: [
    [0.4, 0],
    [0.42, 0],
    [-0.45, 0.04],
    [-0.43, 0.04],
  ],
  bones: [
    [0.27, 0.27],
    [0.27, 0.27],
    [0.28, 0.27],
    [0.28, 0.27],
  ],
};

// Without a stride (the paper version) it has the drawn gallop.
function horse(phase, stride) {
  const p = TAU * phase;
  const trot = stride && rig(stride, phase, trotter);
  const pitch = trot ? trot.pitch : 0.07 * Math.sin(p + 0.5),
    bob = trot ? trot.bob : 0.045 * Math.sin(p - 0.9);
  const fore = (q, x) => {
    const swing = 0.14 + 0.8 * Math.sin(q),
      fold = Math.max(0, Math.sin(q + 1.25)) ** 1.3;
    return limb([x, 0.0], [0.27, 0.27, 0.19], [swing, swing - 1.3 * fold, swing - 1.85 * fold - 0.05]);
  };
  const hind = (q, x) => {
    const swing = 0.02 + 0.68 * Math.sin(q),
      fold = Math.max(0, Math.sin(q + 1.1)) ** 1.3;
    return limb(
      [x, 0.04],
      [0.28, 0.27, 0.22],
      [swing + 0.34, swing - 0.62 - 0.55 * fold, swing + 0.04 - 0.85 * fold],
    );
  };
  const nod = trot ? -2 * trot.nod : 0.1 * Math.sin(p - 0.5),
    // Mane and tail stream; in a trot they also bounce, twice a stride.
    wave = (k, a = 0.05) => a * Math.sin((trot ? 2 : 1) * p - k);
  const head = ([x, y]) => {
    const far = clamp((x - 0.3) * 3) * clamp((y - 0.05) * 4);
    return [x + 0.5 * nod * far * (y - 0.2), y - nod * far * (x - 0.3)];
  };
  const lines = [
    // Trunk, neck and head in one go, from the root of the tail.
    [
      1,
      [
        [-0.67, 0.2],
        [-0.6, 0.31],
        [-0.44, 0.365],
        [-0.24, 0.32],
        [-0.02, 0.27],
        [0.16, 0.31],
        [0.3, 0.44],
        [0.41, 0.6],
        [0.53, 0.72],
        [0.6, 0.77],
        [0.61, 0.89],
        [0.67, 0.79],
        [0.75, 0.73],
        [0.86, 0.6],
        [0.985, 0.455],
        [1.0, 0.385],
        [0.95, 0.335],
        [0.89, 0.34],
        [0.83, 0.415],
        [0.74, 0.445],
        [0.66, 0.43],
        [0.61, 0.33],
        [0.585, 0.17],
        [0.56, 0.02],
        [0.47, -0.11],
        [0.3, -0.18],
        [0.05, -0.215],
        [-0.2, -0.16],
        [-0.42, -0.08],
        [-0.62, 0.02],
      ].map(head),
    ],
  ];
  const far = [
    [trot ? trot.legs[1] : fore(p - 0.75, 0.42), [0.09, 0.05, 0.03, 0.028]],
    [trot ? trot.legs[3] : hind(p + 2.05, -0.43), [0.13, 0.065, 0.033, 0.03]],
  ];
  const near = [
    [trot ? trot.legs[0] : fore(p, 0.4), [0.125, 0.056, 0.033, 0.03]],
    [trot ? trot.legs[2] : hind(p + 2.75, -0.45), [0.175, 0.075, 0.036, 0.032]],
  ];
  for (const [j, half] of near) lines.push([7, leg(j, half, 0)]);
  for (const [j, half] of far) lines.unshift([3, leg(j, half, 0)]);
  // Mane and tail fly behind.
  lines.push([
    2,
    [
      [0.66, 0.8],
      [0.52, 0.86 + wave(0.5, 0.02)],
      [0.36, 0.82 + wave(1)],
      [0.2, 0.86 + wave(1.8, 0.07)],
      [0.24, 0.74 + wave(1.5)],
      [0.06, 0.72 + wave(2.2, 0.07)],
      [0.13, 0.6 + wave(1.8)],
      [-0.05, 0.54 + wave(2.6, 0.07)],
      [0.08, 0.44 + wave(2, 0.03)],
      [0.14, 0.31],
      [0.29, 0.42],
      [0.42, 0.6],
      [0.55, 0.72],
    ].map(head),
  ]);
  lines.push([
    2,
    [
      [-0.61, 0.3],
      [-0.78, 0.42 + wave(1)],
      [-0.98, 0.42 + wave(2, 0.08)],
      [-1.2, 0.32 + wave(3, 0.11)],
      [-1.31, 0.33 + wave(3.4, 0.12)],
      [-1.19, 0.22 + wave(3, 0.11)],
      [-1.26, 0.14 + wave(3.3, 0.11)],
      [-1.06, 0.15 + wave(2.4, 0.09)],
      [-1.04, 0.05 + wave(2.4, 0.09)],
      [-0.86, 0.14 + wave(1.5)],
      [-0.67, 0.18],
    ],
  ]);
  lines.push([4, ring(0.735, 0.625, 0.026, 0.8).map(head)]);
  for (const line of [
    // Cheek, nostril and lips, the forelock, the shoulder and the thigh.
    [
      [0.67, 0.68],
      [0.63, 0.57],
      [0.68, 0.48],
      [0.76, 0.48],
    ],
    [
      [0.955, 0.42],
      [0.935, 0.445],
      [0.925, 0.415],
    ],
    [
      [0.965, 0.35],
      [0.91, 0.385],
      [0.885, 0.4],
    ],
    [
      [0.63, 0.8],
      [0.72, 0.76],
      [0.77, 0.67],
    ],
    [
      [0.29, 0.3],
      [0.4, 0.17],
      [0.36, 0.02],
      [0.27, -0.07],
    ],
    [
      [-0.27, 0.16],
      [-0.24, 0.0],
      [-0.3, -0.12],
    ],
  ])
    lines.push([0, line.map(head)]);
  // So that a hoof on the ground is at zero.
  const c = Math.cos(pitch),
    s = Math.sin(pitch);
  return lines.map(([kind, line]) => [
    kind,
    line.map(([x, y]) => [c * x - s * y, s * x + c * y + bob + 0.72]),
  ]);
}

function whale(phase, beat) {
  const p = TAU * phase;
  // A wave runs through him from the head to the flukes: a filmed tail beat
  // (w.gaits), upright as a whale's is, or without one a drawn wave.
  const swim = ([x, y]) => {
    if (beat) {
      const s = clamp((0.98 - x) / 2.3),
        lift = 2.3 * midline(beat, s, phase),
        slope = midline(beat, s + 0.04, phase) - midline(beat, s - 0.04, phase);
      // Cross sections stay square to the backbone.
      return [x + (slope / 0.08) * (y - 0.4), y + lift];
    }
    const back = clamp((0.45 - x) / 1.5) ** 1.5;
    return [
      x + 0.12 * back * Math.cos(p - 2.5 * back - 1.2) * (y - 0.3),
      y + 0.26 * back * Math.sin(p - 2.5 * back) + 0.03 * Math.sin(p + 1.2),
    ];
  };
  const lines = [
    [
      1,
      [
        [0.98, 0.42],
        [0.93, 0.62],
        [0.74, 0.77],
        [0.44, 0.83],
        [0.1, 0.79],
        [-0.06, 0.86],
        [-0.13, 0.72],
        [-0.4, 0.58],
        [-0.64, 0.5],
        [-0.8, 0.54],
        [-0.93, 0.7],
        [-1.12, 0.84],
        [-1.3, 0.83],
        [-1.18, 0.7],
        [-1.05, 0.59],
        [-1.2, 0.5],
        [-1.24, 0.36],
        [-1.05, 0.36],
        [-0.86, 0.38],
        [-0.7, 0.35],
        [-0.42, 0.2],
        [-0.05, 0.07],
        [0.35, 0.04],
        [0.7, 0.12],
        [0.92, 0.27],
      ],
    ],
    // The pale throat with its grooves.
    [
      5,
      [
        [0.97, 0.37],
        [0.72, 0.31],
        [0.5, 0.36],
        [0.36, 0.3],
        [0.1, 0.17],
        [-0.12, 0.09],
        [0.12, 0.05],
        [0.42, 0.045],
        [0.72, 0.13],
        [0.9, 0.25],
      ],
    ],
    [
      2,
      [
        [0.24, 0.29],
        [0.16, 0.07],
        [0.0, -0.12],
        [-0.22, -0.2],
        [-0.17, -0.04],
        [-0.02, 0.16],
        [0.08, 0.28],
      ],
    ],
    [4, ring(0.6, 0.45, 0.028)],
    [
      0,
      [
        [0.67, 0.5],
        [0.6, 0.53],
        [0.53, 0.49],
      ],
    ],
    ...[0.62, 0.42, 0.22].map((x, i) => [
      0,
      [
        [x + 0.2, 0.26 - 0.02 * i],
        [x, 0.18 - 0.02 * i],
        [x - 0.2, 0.13 - 0.02 * i],
      ],
    ]),
    [
      0,
      [
        [0.52, 0.72],
        [0.38, 0.75],
        [0.24, 0.72],
      ],
    ],
  ];
  return lines.map(([kind, line]) => [kind, line.map(swim)]);
}

// A crane: the wings beat, neck and legs are stretched out.
function crane(phase) {
  const p = TAU * phase;
  // The body is thrown up by the downstroke (p 0 to pi): lowest in its middle.
  const lift = -0.06 * Math.sin(p),
    beat = 0.12 + 0.95 * Math.cos(p);
  const wing = (x0, y0, size, late) => {
    const a = beat - late,
      tip = 0.12 + 0.95 * Math.cos(p - 0.9) - late;
    // Out along the arm, then along the hand, which follows later.
    const at = (u, v) => {
      const arm = Math.min(u, 0.45),
        hand = Math.max(0, u - 0.45);
      const h = mix(a, tip, 0.6);
      return [
        x0 + size * (-0.12 * u - v * 0.52 - 0.18 * hand),
        y0 +
          size * (arm * Math.sin(a) * 1.2 + hand * Math.sin(h) * 1.35 + arm * 0.06 - v * 0.1 * Math.cos(a)),
      ];
    };
    const edge = [at(0, -0.42), at(0.22, -0.52), at(0.45, -0.5), at(0.72, -0.4), at(1, -0.12)];
    // Long dark fingers at the tip, then the soft edge of the arm.
    for (let i = 0; i < 5; i++) {
      const u = 1 - 0.115 * i;
      edge.push(at(u + 0.03, 0.12 + 0.09 * i), at(u - 0.07, 0.02 + 0.06 * i));
    }
    for (let i = 0; i < 3; i++) edge.push(at(0.42 - 0.14 * i, 0.55), at(0.35 - 0.14 * i, 0.44));
    edge.push(at(0, 0.38));
    const feathers = [0.86, 0.68, 0.5, 0.33, 0.18].map((u) => [
      0,
      [at(u, -0.2), at(u - 0.02, 0.05), at(u - 0.06, 0.24)],
    ]);
    const dark = [at(0.52, 0.0), at(0.78, -0.05), at(1, -0.12)];
    for (let i = 0; i < 5; i++) {
      const u = 1 - 0.115 * i;
      dark.push(at(u + 0.03, 0.12 + 0.09 * i), at(u - 0.07, 0.02 + 0.06 * i));
    }
    return [[1, edge], [2, dark], ...feathers];
  };
  const lines = [
    ...wing(0.24, 0.66, 0.8, -0.1).slice(0, 2),
    [
      1,
      [
        [-0.42, 0.62],
        [-0.2, 0.71],
        [0.06, 0.74],
        [0.3, 0.69],
        [0.48, 0.7],
        [0.68, 0.79],
        [0.84, 0.83],
        [0.93, 0.8],
        [1.16, 0.75],
        [0.93, 0.745],
        [0.84, 0.755],
        [0.68, 0.71],
        [0.5, 0.61],
        [0.32, 0.55],
        [0.1, 0.49],
        [-0.14, 0.5],
        [-0.34, 0.56],
      ],
    ],
    [
      2,
      [
        [-0.32, 0.65],
        [-0.55, 0.68],
        [-0.76, 0.62],
        [-0.6, 0.62],
        [-0.74, 0.54],
        [-0.52, 0.56],
        [-0.34, 0.55],
      ],
    ],
    [
      6,
      [
        [0.78, 0.825],
        [0.85, 0.845],
        [0.92, 0.81],
        [0.85, 0.805],
      ],
    ],
    [4, ring(0.875, 0.79, 0.014, 1, 6)],
    [
      0,
      [
        [-0.2, 0.52],
        [-0.6, 0.47],
        [-1.0, 0.48],
        [-1.22, 0.44],
      ],
    ],
    [
      0,
      [
        [-0.16, 0.5],
        [-0.6, 0.42],
        [-0.98, 0.42],
        [-1.2, 0.36],
      ],
    ],
    ...wing(0.02, 0.64, 1, 0),
  ];
  return lines.map(([kind, line]) => [kind, line.map(([x, y]) => [x, y + lift])]);
}

function ship(phase) {
  const p = TAU * phase;
  const roll = 0.07 * Math.sin(p);
  const fill = 0.03 * Math.sin(p + 1);
  // A square sail that bellies forward.
  const sail = (x, low, high, half, belly) => [
    [x - half * 0.86, high],
    [x, high + 0.015],
    [x + half * 0.86, high],
    [x + half * 0.98 + belly * 0.8, mix(low, high, 0.55)],
    [x + half + belly * 0.2, low],
    [x + belly * 0.5, low + 0.07],
    [x - half, low],
    [x - half * 0.8 + belly, mix(low, high, 0.5)],
  ];
  const b = 0.13 + fill;
  const flag = (x, y, s) => [
    [x, y],
    [x - 0.1 * s, y + 0.03 + 0.02 * Math.sin(p)],
    [x - 0.24 * s, y - 0.01 + 0.03 * Math.sin(p - 1.2)],
    [x - 0.1 * s, y - 0.045 + 0.02 * Math.sin(p)],
    [x, y - 0.07],
  ];
  const line = (...points) => [0, points];
  const lines = [
    line([-0.42, 0.42], [-0.42, 1.36]),
    line([0.12, 0.42], [0.12, 1.62]),
    line([0.55, 0.42], [0.55, 1.32]),
    [
      2,
      [
        [-0.95, 0.72],
        [-0.72, 0.68],
        [-0.68, 0.52],
        [-0.3, 0.46],
        [0.25, 0.44],
        [0.6, 0.5],
        [0.92, 0.6],
        [0.84, 0.36],
        [0.68, 0.14],
        [0.35, 0.04],
        [-0.3, 0.04],
        [-0.68, 0.12],
        [-0.84, 0.38],
      ],
    ],
    line([0.9, 0.58], [1.28, 0.8]),
    line([-0.8, 0.42], [-0.3, 0.32], [0.3, 0.31], [0.8, 0.44]),
    [1, sail(-0.42, 0.58, 0.88, 0.22, b)],
    [1, sail(-0.42, 0.93, 1.18, 0.17, b * 0.8)],
    [1, sail(0.12, 0.56, 0.95, 0.27, b)],
    [1, sail(0.12, 1.0, 1.28, 0.21, b * 0.85)],
    [1, sail(0.12, 1.32, 1.5, 0.15, b * 0.6)],
    [1, sail(0.55, 0.58, 0.86, 0.2, b)],
    [1, sail(0.55, 0.91, 1.14, 0.155, b * 0.8)],
    [
      1,
      [
        [1.24, 0.79],
        [0.66, 1.14],
        [0.84, 0.82],
        [0.92, 0.64],
      ],
    ],
    [6, flag(0.12, 1.69, 1.2)],
    [6, flag(-0.42, 1.42, 0.9)],
    [6, flag(0.55, 1.38, 0.9)],
    ...[-0.5, -0.24, 0.02, 0.28, 0.52].map((x) => [5, ring(x, 0.22 + 0.06 * x * x, 0.035, 1, 6)]),
  ];
  const c = Math.cos(roll),
    s = Math.sin(roll);
  return lines.map(([kind, l]) => [
    kind,
    l.map(([x, y]) => [c * x - s * y, s * x + c * (y - 0.1) + 0.1 + 0.02 * Math.cos(p)]),
  ]);
}

// The coach. Its wheels are two of the flowers.
export const axles = [
  [-0.52, 0.36, 0.36],
  [0.52, 0.28, 0.28],
];
function coach(phase) {
  const p = TAU * phase;
  const sway = 0.02 * Math.sin(p);
  const rim = ([x, y, r]) => [0, [...ring(x, y, r * 1.04, 1, 14), [x + r * 1.04, y]]];
  const lines = [
    // Springs like the necks of swans.
    [
      0,
      [
        [-0.98, 0.72],
        [-0.86, 0.5],
        [-0.52, 0.36],
        [-0.1, 0.33],
        [0.3, 0.33],
        [0.52, 0.28],
        [0.8, 0.42],
        [0.95, 0.68],
        [0.86, 0.84],
        [0.78, 0.76],
      ],
    ],
    ...axles.map(rim),
    [
      1,
      [
        [-0.42, 0.46],
        [-0.72, 0.62],
        [-0.86, 0.94],
        [-0.76, 1.26],
        [-0.42, 1.44],
        [0, 1.48],
        [0.38, 1.4],
        [0.6, 1.18],
        [0.62, 0.9],
        [0.48, 0.62],
        [0.22, 0.46],
        [-0.1, 0.42],
      ],
    ],
    [
      5,
      [
        [-0.3, 1.02],
        [-0.3, 1.24],
        [-0.12, 1.34],
        [0.08, 1.24],
        [0.08, 1.02],
        [-0.12, 0.98],
      ],
    ],
    [
      5,
      [
        [-0.66, 1.0],
        [-0.6, 1.2],
        [-0.42, 1.28],
        [-0.4, 1.0],
      ],
    ],
    [
      5,
      [
        [0.18, 1.0],
        [0.18, 1.26],
        [0.4, 1.18],
        [0.5, 1.0],
      ],
    ],
    [
      0,
      [
        [-0.36, 0.48],
        [-0.38, 0.9],
        [-0.36, 1.3],
        [-0.12, 1.42],
        [0.13, 1.32],
        [0.15, 0.9],
        [0.12, 0.45],
      ],
    ],
    [
      0,
      [
        [-0.8, 0.86],
        [-0.4, 0.83],
        [0.1, 0.83],
        [0.6, 0.86],
      ],
    ],
    // A crown on the roof, a lantern, and the driver.
    [
      6,
      [
        [-0.24, 1.46],
        [-0.3, 1.64],
        [-0.18, 1.56],
        [-0.12, 1.72],
        [-0.05, 1.56],
        [0.08, 1.64],
        [0.02, 1.47],
      ],
    ],
    [
      6,
      [
        [0.66, 1.16],
        [0.76, 1.16],
        [0.79, 1.0],
        [0.71, 0.94],
        [0.63, 1.0],
      ],
    ],
    [
      2,
      [
        [0.74, 0.78],
        [0.68, 1.06],
        [0.76, 1.24],
        [0.92, 1.24],
        [1.0, 1.06],
        [1.18, 1.02],
        [1.16, 0.95],
        [0.98, 0.96],
        [1.02, 0.8],
      ],
    ],
    [5, ring(0.86, 1.34, 0.085, 1.05, 8)],
    [4, ring(0.9, 1.355, 0.013, 1, 6)],
    [
      0,
      [
        [0.865, 1.305],
        [0.895, 1.293],
        [0.925, 1.31],
      ],
    ],
    // Who rides in it: a cat.
    [
      2,
      [
        [-0.25, 1.01],
        [-0.22, 1.1],
        [-0.215, 1.17],
        [-0.215, 1.26],
        [-0.155, 1.22],
        [-0.08, 1.22],
        [-0.02, 1.26],
        [-0.02, 1.17],
        [-0.02, 1.1],
        [0.02, 1.01],
      ],
    ],
    [
      2,
      [
        [0.72, 1.4],
        [0.78, 1.42],
        [0.78, 1.62],
        [0.95, 1.62],
        [0.95, 1.42],
        [1.01, 1.4],
      ],
    ],
  ];
  return lines.map(([kind, l], i) => [
    kind,
    i ? l.map(([x, y]) => [x + sway * (y - 0.4), y + 0.6 * sway]) : l,
  ]);
}

export const cast = { horse, whale, crane, ship, coach };
export const names = Object.keys(cast);
const open = new Set([0]);

// A smooth line through the points of n steps, of even speed.
function smooth(points, closed, n, out, to, bare) {
  const m = points.length,
    count = closed ? m : m - 1;
  const at = (i) => (closed ? points[(i + m) % m] : points[clamp(i, 0, m - 1)]);
  const fine = [];
  for (let i = 0; i < count; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // Centripetal, so that sharp corners make no loops.
    const k = [a, b, c].map((p, j) =>
      Math.max(1e-3, Math.sqrt(Math.hypot([b, c, d][j][0] - p[0], [b, c, d][j][1] - p[1]))),
    );
    for (let s = 0; s < 10; s++) {
      const t = s / 10,
        q = [0, 1].map((j) => {
          const m1 = k[1] * ((b[j] - a[j]) / k[0] - (c[j] - a[j]) / (k[0] + k[1]) + (c[j] - b[j]) / k[1]),
            m2 = k[1] * ((c[j] - b[j]) / k[1] - (d[j] - b[j]) / (k[1] + k[2]) + (d[j] - c[j]) / k[2]);
          return (
            (2 * t ** 3 - 3 * t * t + 1) * b[j] +
            (t ** 3 - 2 * t * t + t) * m1 +
            (3 * t * t - 2 * t ** 3) * c[j] +
            (t ** 3 - t * t) * m2
          );
        });
      fine.push(q);
    }
  }
  fine.push(at(closed ? 0 : m - 1));
  const way = [0];
  for (let i = 1; i < fine.length; i++)
    way.push(way[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = (way.at(-1) * i) / (n - 1);
    while (j < fine.length - 2 && way[j + 1] < s) j++;
    const f = clamp((s - way[j]) / (way[j + 1] - way[j] || 1));
    out[to + 4 * i] = mix(fine[j][0], fine[j + 1][0], f);
    out[to + 4 * i + 1] = mix(fine[j][1], fine[j + 1][1], f);
    // A leg grows out of the trunk: no line where they meet.
    const u = i / (n - 1);
    out[to + 4 * i + 2] = i && (!bare || (u > 0.17 && u < 0.86)) ? 1 : 0;
    out[to + 4 * i + 3] = s;
  }
}
const lengthOf = (line) =>
  line.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0);

// All of it for the shader. A row holds one figure in one phase, a point is x,
// y and whether the pen is down on the way to it. Yields after every figure.
// paint(figure, frame, kind, points) is called for what is filled in.
// moves: what w.gaits painted for the figures that have it, {horse: a stride,
// whale: a tail beat}.
export function* sketchbook(paint, moves = {}) {
  const data = new Float32Array(samples * frames * names.length * 4);
  for (const [f, name] of names.entries()) {
    const first = cast[name](0, moves[name]);
    // Longer lines get more points, the same number in every phase.
    const long = first.map(([kind, l]) => 0.12 + lengthOf(open.has(kind) ? l : [...l, l[0]])),
      sum = long.reduce((a, b) => a + b);
    const share = long.map((l) => Math.max(6, Math.floor(((samples - 6 * long.length) * l) / sum) + 5));
    share[share.indexOf(Math.max(...share))] += samples - share.reduce((a, b) => a + b);
    for (let k = 0; k < frames; k++) {
      let to = samples * 4 * (f * frames + k);
      cast[name](k / frames, moves[name]).forEach(([kind, line], i) => {
        smooth(line, !open.has(kind), share[i], data, to, kind === 3 || kind === 7);
        if (kind && paint) paint(f, k, kind, data.subarray(to, to + 4 * share[i]));
        to += 4 * share[i];
      });
    }
    yield;
  }
  return data;
}
