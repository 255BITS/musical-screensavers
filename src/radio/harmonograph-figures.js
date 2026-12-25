import { TAU, clamp, mix } from '../random.js';
import { rig } from './horse-rig.js';
import { midline } from './locomotion.js';

// What the pen can draw: plates from an old anatomist's book, each in the sixteen
// phases of its movement. A line is [what it is, points, how]. What: 1 black
// flesh or timber, 7 the same for a near leg and 3 for a far one, 2 what is
// dyed red, 4 a hollow, 5 bone, 9 dirty
// canvas, 6 what glows, 8 a hole right through, 0 an open
// line. How: {w: its weight, etch: it is not drawn by the pen but bites in with
// the tone, as 1 ink, 2 scraped pale, 3 red, sharp: straight between points}.
// All look to the right. The ground is at y = 0 and a figure about 2 wide.
export const frames = 16,
  samples = 1792;

const ink = (w, ...points) => [0, points, { w, etch: 1 }];
const pale = (w, ...points) => [0, points, { w, etch: 2 }];
const red = (w, ...points) => [0, points, { w, etch: 3 }];
const sharp = { sharp: true };
// A long bone with its two heads.
const bone = ([ax, ay], [bx, by], a, b = a, how) => {
  const l = Math.hypot(bx - ax, by - ay) || 1,
    c = (bx - ax) / l,
    s = (by - ay) / l;
  const at = (u, v) => [ax + u * l * c - v * s, ay + u * l * s + v * c];
  return [
    5,
    [
      at(0, -a),
      at(0.12, -a * 0.8),
      at(0.26, -a * 0.42),
      at(0.72, -b * 0.42),
      at(0.88, -b * 0.85),
      at(1, -b),
      at(1.03, 0),
      at(1, b),
      at(0.88, b * 0.85),
      at(0.72, b * 0.42),
      at(0.26, a * 0.42),
      at(0.12, a * 0.8),
      at(0, a),
      at(-0.04, 0),
    ],
    how,
  ];
};
// A lock of hair from its root to a point, hanging through by sag.
const lock = ([ax, ay], [bx, by], wide, sag, kind = 2) => {
  const l = Math.hypot(bx - ax, by - ay) || 1,
    nx = -(by - ay) / l,
    ny = (bx - ax) / l;
  const at = (u, v) => {
    const s = sag * Math.sin(Math.PI * u) - 0.35 * sag * Math.sin(TAU * u);
    return [ax + (bx - ax) * u + nx * v, ay + (by - ay) * u + ny * v - s];
  };
  return [
    kind,
    [at(0, -wide), at(0.3, -wide * 0.95), at(0.65, -wide * 0.5), at(1, 0), at(0.62, wide * 0.25), at(0.3, wide * 0.75), at(0, wide)],
    { w: 0.45, etch: kind === 3 ? 1 : 0 },
  ];
};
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
  const farLegs = [
    [trot ? trot.legs[1] : fore(p - 0.75, 0.42), [0.07, 0.036, 0.022, 0.024]],
    [trot ? trot.legs[3] : hind(p + 2.05, -0.43), [0.1, 0.046, 0.024, 0.025]],
  ];
  const nearLegs = [
    [trot ? trot.legs[0] : fore(p, 0.4), [0.095, 0.042, 0.025, 0.026]],
    [trot ? trot.legs[2] : hind(p + 2.75, -0.45), [0.14, 0.054, 0.027, 0.027]],
  ];
  const lines = [];
  for (const [j, half] of farLegs) {
    lines.push([3, leg(j, half, 0), { w: 0.8 }]);
    for (let i = 0; i < 3; i++) lines.push(pale(1.5, j[i], j[i + 1]));
  }
  // The tail is a hank of long hair, lock over lock, streaming from the dock.
  for (let i = 0; i < 9; i++) {
    const u = i / 8,
      long = 0.46 + 0.19 * Math.abs(Math.sin(2.7 * i + 1)),
      a = 2.72 + 0.86 * ((i * 5) % 9) / 8;
    lines.push(
      lock(
        [-0.63 - 0.02 * Math.sin(5 * i), 0.29 - 0.075 * u],
        [-0.63 + long * Math.cos(a), 0.36 + 0.75 * long * Math.sin(a) + wave(3 + 0.4 * Math.sin(3 * i), 0.1)],
        0.034,
        0.1 + 0.05 * Math.sin(4 * i) + wave(1.7 + 0.2 * i, 0.03),
        i < 4 ? 3 : 2,
      ),
    );
  }
  // A starved trunk and neck. The skull is laid on it.
  lines.push([
    1,
    [
      [-0.66, 0.2],
      [-0.6, 0.31],
      [-0.46, 0.385],
      [-0.34, 0.31],
      [-0.16, 0.265],
      [0.04, 0.28],
      [0.19, 0.36],
      [0.29, 0.42],
      [0.4, 0.57],
      [0.51, 0.71],
      [0.6, 0.79],
      [0.69, 0.76],
      [0.7, 0.6],
      [0.63, 0.5],
      [0.58, 0.34],
      [0.56, 0.17],
      [0.55, 0.03],
      [0.46, -0.12],
      [0.28, -0.17],
      [0.04, -0.12],
      [-0.18, 0.0],
      [-0.34, 0.06],
      [-0.52, 0.02],
      [-0.63, 0.08],
    ].map(head),
    { w: 1.5 },
  ]);
  // The mane, thin and matted, in locks torn back by the wind.
  for (let i = 0; i < 13; i++) {
    const u = ((i * 5) % 13) / 12,
      long = 0.24 + 0.13 * Math.abs(Math.sin(2.1 * i + 0.6)),
      root = [mix(0.64, 0.24, u), mix(0.8, 0.4, u ** 0.9)],
      a = 2.92 + 0.3 * u + (0.12 + 0.2 * u) * Math.sin(3.3 * i);
    lines.push(
      lock(
        head(root),
        head([root[0] + long * Math.cos(a), root[1] + 0.03 + long * Math.sin(a) + wave(1 + 1.6 * u, 0.05)]),
        0.026,
        0.05 + 0.035 * Math.sin(5 * i) + wave(0.6 + u, 0.015),
        i < 5 ? 3 : 2,
      ),
    );
  }
  // The cage of the ribs, the spines of the back over it, and the breastbone.
  for (let i = 0; i < 12; i++) {
    const x = 0.27 - 0.052 * i,
      top = 0.3 - 0.05 * Math.sin((Math.PI * i) / 11),
      low = -0.115 + 0.012 * i + (i > 6 ? 0.017 * (i - 6) : 0);
    lines.push(pale(2.5 - 0.07 * i, [x, top], [x - 0.055, mix(top, low, 0.33)], [x - 0.045, mix(top, low, 0.7)], [x + 0.03, low]));
    lines.push(pale(1.9, [x, top + 0.005], [x - 0.012, top + 0.045 + 0.03 * Math.max(0, 1 - i / 5)]));
  }
  lines.push(pale(1.8, [0.47, -0.05], [0.33, -0.125], [0.1, -0.1], [-0.08, -0.03]));
  // The flank is scraped along its fall.
  for (let i = 0; i < 5; i++) lines.push(pale(0.7, [-0.37 - 0.03 * i, 0.3], [-0.4 - 0.03 * i, 0.2], [-0.37 - 0.035 * i, 0.1]));
  // Loins and pelvis, shoulder blade.
  lines.push([
    5,
    [
      [-0.36, 0.34],
      [-0.47, 0.335],
      [-0.6, 0.235],
      [-0.62, 0.19],
      [-0.52, 0.2],
      [-0.44, 0.08],
      [-0.41, 0.11],
      [-0.43, 0.23],
      [-0.35, 0.27],
    ],
    { w: 0.7 },
  ]);
  lines.push([
    5,
    [
      [0.21, 0.34],
      [0.29, 0.37],
      [0.35, 0.33],
      [0.4, 0.15],
      [0.45, 0.03],
      [0.4, -0.01],
      [0.34, 0.08],
      [0.27, 0.22],
    ],
    { w: 0.8 },
  ]);
  lines.push(ink(0.9, [0.28, 0.34], [0.34, 0.18], [0.405, 0.04]));
  for (let i = 0; i < 4; i++) lines.push(ink(0.5, [0.25 + 0.022 * i, 0.28 - 0.045 * i], [0.3 + 0.022 * i, 0.255 - 0.045 * i]));
  // The bones of the neck.
  const nape = [
    [0.64, 0.67],
    [0.575, 0.645],
    [0.525, 0.575],
    [0.49, 0.495],
    [0.455, 0.42],
    [0.4, 0.36],
    [0.32, 0.325],
  ];
  for (let i = 0; i < 6; i++) lines.push(bone(head(nape[i]), head([mix(nape[i][0], nape[i + 1][0], 0.86), mix(nape[i][1], nape[i + 1][1], 0.86)]), 0.03, 0.036, { w: 0.6, etch: 1 }));
  for (const [j, half] of nearLegs) {
    lines.push([7, leg(j, half, 0), { w: 1.1 }]);
    for (let i = 0; i < 3; i++) lines.push(bone(j[i], j[i + 1], Math.min(0.045, 0.62 * half[i]), 0.95 * half[i + 1], { w: 0.7, etch: 1 }));
    for (let i = 0; i < 2; i++) lines.push(ink(0.6, [mix(j[i][0], j[i + 1][0], 0.18), mix(j[i][1], j[i + 1][1], 0.18)], [mix(j[i][0], j[i + 1][0], 0.82), mix(j[i][1], j[i + 1][1], 0.82)]));
  }
  // The skull: jaw first, then the long face, its sockets and teeth.
  lines.push([
    5,
    [
      [0.655, 0.66],
      [0.612, 0.55],
      [0.625, 0.45],
      [0.69, 0.41],
      [0.79, 0.385],
      [0.9, 0.312],
      [0.955, 0.285],
      [0.985, 0.315],
      [0.92, 0.345],
      [0.82, 0.425],
      [0.74, 0.475],
      [0.71, 0.56],
    ].map(head),
    { w: 0.9 },
  ]);
  lines.push([
    5,
    [
      [0.595, 0.755],
      [0.64, 0.805],
      [0.7, 0.8],
      [0.775, 0.745],
      [0.86, 0.63],
      [0.95, 0.51],
      [0.99, 0.452],
      [0.955, 0.452],
      [0.935, 0.44],
      [0.99, 0.41],
      [1.035, 0.375],
      [1.02, 0.335],
      [0.965, 0.36],
      [0.9, 0.42],
      [0.81, 0.485],
      [0.74, 0.545],
      [0.7, 0.62],
      [0.65, 0.68],
      [0.605, 0.7],
    ].map(head),
    { w: 1.3 },
  ]);
  lines.push([4, ring(0.737, 0.69, 0.034, 0.85).map(head), { w: 0.8 }]);
  lines.push([6, ring(0.742, 0.688, 0.0135, 1, 6).map(head), { w: 0.3, etch: 1 }]);
  lines.push([4, [[0.66, 0.735], [0.705, 0.735], [0.685, 0.71], [0.655, 0.712]].map(head), { w: 0.4, etch: 1 }]);
  lines.push([4, [[0.958, 0.442], [0.92, 0.49], [0.895, 0.5], [0.925, 0.445]].map(head), { w: 0.4, etch: 1 }]);
  for (let i = 0; i < 6; i++) {
    const x = 0.77 + 0.022 * i,
      y = 0.52 - 0.0165 * i;
    lines.push(ink(0.6, head([x, y]), head([x - 0.008, y - 0.037])));
  }
  for (let i = 0; i < 3; i++) lines.push(ink(0.6, head([0.985 + 0.014 * i, 0.362 + 0.002 * i]), head([0.977 + 0.014 * i, 0.337])));
  for (let i = 0; i < 5; i++)
    lines.push(ink(0.55, head([0.79 + 0.028 * i, 0.675 - 0.037 * i]), head([0.765 + 0.03 * i, 0.625 - 0.034 * i])));
  for (let i = 0; i < 5; i++) lines.push(ink(0.5, head([0.632 + 0.018 * i, 0.55 - 0.01 * i]), head([0.645 + 0.022 * i, 0.46 - 0.01 * i])));
  // So that a hoof on the ground is at zero.
  const c = Math.cos(pitch),
    s = Math.sin(pitch);
  return lines.map(([kind, line, how]) => [
    kind,
    line.map(([x, y]) => [c * x - s * y, s * x + c * y + bob + 0.72]),
    how,
  ]);
}

// A leviathan as it stands on the edge of old charts: jaws, plates and spines.
function whale(phase, beat) {
  const p = TAU * phase;
  // A wave runs through it from the head to the flukes: a filmed tail beat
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
  // Along the body, 0 at the neck and 1 at the tail: back, belly.
  const back = (u) => [mix(0.42, -1.05, u), mix(0.7, 0.45, u) + 0.09 * Math.sin(Math.PI * u) ** 1.3],
    belly = (u) => [mix(0.42, -1.05, u), mix(0.15, 0.37, u ** 1.3) - 0.03 * Math.sin(Math.PI * u)];
  const across = (u, v) => {
    const [x, y] = back(u);
    return [x - 0.07 * Math.sin(Math.PI * v) * (1 - u), mix(y, belly(u)[1], v)];
  };
  // Teeth between two points of a jaw, all of them needles, no two alike.
  const teeth = ([ax, ay], [bx, by], n, long) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const u = i / n,
        l = long * (0.55 + 0.45 * Math.abs(Math.sin(2.4 * i + 1)));
      out.push([mix(ax, bx, u), mix(ay, by, u)], [mix(ax, bx, u + 0.42 / n) - 0.12 * Math.abs(l), mix(ay, by, u + 0.42 / n) + l]);
    }
    out.push([bx, by], [mix(ax, bx, 0.5), mix(ay, by, 0.5) - 0.25 * long]);
    return [5, out, { w: 0.55, sharp: true }];
  };
  // A crest of long rays with the web between them in rags.
  const rays = Array.from({ length: 13 }, (_, i) => {
    const u = 0.03 + 0.068 * i,
      [x, y] = back(u),
      tall = 0.33 * Math.sin(Math.PI * (0.2 + 0.062 * i)) * (0.8 + 0.2 * Math.sin(5.1 * i));
    return [
      [x, y - 0.03],
      [x - 0.07 - 0.3 * tall, y + 0.6 * tall],
      [x - 0.12 - 0.75 * tall, y + tall],
    ];
  });
  const web = rays.flatMap((ray, i) => {
    const next = rays[Math.min(12, i + 1)];
    return [ray[2], [mix(ray[1][0], next[1][0], 0.6), mix(ray[1][1], next[1][1], 0.6) - 0.05 * (i % 3)]];
  });
  const lines = [
    [3, [...web, [-0.86, 0.5], [-0.4, 0.6], [0.1, 0.66], [0.4, 0.62]], { w: 0.7, sharp: true }],
    ...rays.map((ray) => pale(1.3, ...ray)),
    // The gullet between the jaws.
    [
      2,
      [
        [0.92, 0.475],
        [0.6, 0.48],
        [0.36, 0.38],
        [0.55, 0.22],
        [0.86, 0.22],
        [0.7, 0.3],
        [0.62, 0.36],
        [0.74, 0.42],
      ],
      { w: 0.4, etch: 1 },
    ],
    [
      1,
      [
        [1.24, 0.5],
        [1.2, 0.57],
        [1.08, 0.585],
        [0.94, 0.59],
        [0.8, 0.645],
        [0.7, 0.715],
        [0.58, 0.725],
        [0.44, 0.69],
        back(0.12),
        back(0.3),
        back(0.5),
        back(0.7),
        back(0.88),
        [-1.06, 0.46],
        [-1.16, 0.6],
        [-1.31, 0.86],
        [-1.27, 0.65],
        [-1.36, 0.6],
        [-1.24, 0.47],
        [-1.36, 0.38],
        [-1.26, 0.35],
        [-1.33, 0.14],
        [-1.15, 0.29],
        [-1.03, 0.36],
        belly(0.86),
        belly(0.66),
        belly(0.44),
        belly(0.22),
        [0.44, 0.145],
        [0.66, 0.1],
        [0.9, 0.075],
        [1.08, 0.105],
        [1.17, 0.17],
        [1.1, 0.185],
        [0.9, 0.17],
        [0.7, 0.21],
        [0.54, 0.29],
        [0.48, 0.38],
        [0.62, 0.45],
        [0.82, 0.468],
        [1.04, 0.465],
        [1.17, 0.445],
      ],
      { w: 1.5 },
    ],
    teeth([1.2, 0.475], [0.6, 0.455], 9, -0.12),
    teeth([1.12, 0.175], [0.62, 0.235], 8, 0.115),
    [
      1,
      [
        [0.3, 0.26],
        [0.16, 0.08],
        [0.0, -0.14],
        [-0.14, -0.2],
        [-0.14, -0.08],
        [-0.3, -0.1],
        [-0.2, 0.03],
        [-0.02, 0.2],
        [0.14, 0.32],
      ],
      { w: 1 },
    ],
    pale(1.2, [0.2, 0.21], [0.1, 0.02], [0.03, -0.12]),
    pale(1.2, [0.15, 0.22], [-0.03, 0.03], [-0.13, -0.15]),
    pale(1.2, [0.1, 0.23], [-0.1, 0.08], [-0.27, -0.06]),
    // Brow, socket and the eye far back in it.
    [4, ring(0.73, 0.6, 0.042, 0.65), { w: 0.7 }],
    [6, ring(0.742, 0.597, 0.013, 0.9, 6), { w: 0.3, etch: 1 }],
    pale(2.4, [0.6, 0.675], [0.7, 0.657], [0.83, 0.592]),
    pale(1.1, [0.64, 0.555], [0.73, 0.548], [0.8, 0.565]),
    pale(1.4, [1.2, 0.5], [0.95, 0.5], [0.7, 0.49], [0.5, 0.43]),
    pale(0.9, [1.16, 0.545], [1.1, 0.55], [1.07, 0.53]),
    ...[0, 1, 2, 3].map((i) => pale(0.8, [1.02 - 0.06 * i, 0.565 + 0.007 * i], [0.98 - 0.06 * i, 0.53 + 0.004 * i])),
    pale(1.3, [1.13, 0.155], [0.9, 0.135], [0.68, 0.165], [0.5, 0.25]),
    ...[0, 1, 2, 3, 4].map((i) => pale(0.8, [0.98 - 0.09 * i, 0.12 + 0.004 * i], [0.93 - 0.09 * i, 0.09 + 0.006 * i])),
    // Gills.
    ...[0, 1, 2, 3].map((i) => pale(1.9, [0.43 - 0.055 * i, 0.58], [0.38 - 0.055 * i, 0.44], [0.41 - 0.055 * i, 0.27])),
    // Plates across the belly, ribs under the hide, scars and flukes.
    ...Array.from({ length: 15 }, (_, i) => {
      const u = 0.14 + 0.052 * i;
      return pale(1.7 - 0.06 * i, across(u, 0.62), across(u + 0.012, 0.8), across(u - 0.012, 0.97));
    }),
    ...Array.from({ length: 13 }, (_, i) => {
      const u = 0.17 + 0.056 * i;
      return pale(1.1, across(u, 0.1), across(u + 0.02, 0.24), across(u + 0.012, 0.4));
    }),
    pale(1.1, across(0.12, 0.52), across(0.35, 0.51), across(0.6, 0.5), across(0.95, 0.5)),
    ...[0, 1, 2, 3].map((i) => pale(1, [-1.08, 0.42], [-1.18, 0.5 - 0.06 * i], [-1.29, 0.76 - 0.17 * i])),
  ];
  return lines.map(([kind, line, how]) => [kind, line.map(swim), how]);
}

// How a crane's wings stand and its body rides at a moment of the beat: the
// wing beat painted by the network from recorded ring doves (no crane was
// recorded; training/wings.md), the hand a little behind the arm, drawn up
// short when the bird folds it on the way up. On paper, where the networks are
// not at hand, a plain sine with the body thrown up by the downstroke.
function flap(phase, shape) {
  if (!shape) {
    const p = TAU * phase;
    return [Math.cos(p), Math.cos(p - 0.9), -Math.sin(p), 1, 0];
  }
  // the wrist's fold, and how far the tip reaches forward of its usual place
  const row = shape.beat.read(phase),
    sweep = Math.sin(Math.asin(clamp(row[0], -1, 1)) - 0.35);
  return [shape.stroke(phase), shape.stroke(phase - 0.11), shape.rise(phase), row[6], 0.22 * sweep];
}

// The crane of the plates is long dead: a skull with a bill, bare arms, and what
// is left of the feathers. The wings beat, neck and legs are stretched out.
function crane(phase, shape) {
  const [arm, late_, rise, fold, sweep] = flap(phase, shape);
  const lift = 0.06 * rise,
    beat = 0.12 + 0.95 * arm;
  const wing = (x0, y0, size, late) => {
    const a = beat - late,
      tip = 0.12 + 0.95 * late_ - late;
    // Out along the arm, then along the hand, which follows later.
    const at = (u, v) => {
      const arm = Math.min(u, 0.45),
        hand = Math.max(0, u - 0.45) * fold;
      const h = mix(a, tip, 0.6);
      return [
        x0 + size * (-0.12 * u - v * 0.52 - 0.18 * hand + sweep * u),
        y0 +
          size * (arm * Math.sin(a) * 1.2 + hand * Math.sin(h) * 1.35 + arm * 0.06 - v * 0.1 * Math.cos(a)),
      ];
    };
    const edge = [at(0, -0.42), at(0.22, -0.5), at(0.45, -0.47), at(0.72, -0.36), at(1, -0.12)];
    // Long ragged fingers at the tip, then what hangs from the arm.
    for (let i = 0; i < 6; i++) {
      const u = 1 - 0.105 * i;
      edge.push(at(u + 0.04, 0.2 + 0.1 * i), at(u - 0.07, 0.02 + 0.035 * i));
    }
    for (let i = 0; i < 4; i++) edge.push(at(0.37 - 0.1 * i, 0.72 - 0.05 * (i % 2)), at(0.31 - 0.1 * i, 0.3));
    edge.push(at(0, 0.3));
    const shafts = [];
    for (let i = 0; i < 6; i++) {
      const u = 1 - 0.105 * i;
      shafts.push(pale(0.9, at(u - 0.05, -0.2), at(u - 0.02, 0), at(u + 0.03, 0.15 + 0.1 * i)));
    }
    for (let i = 0; i < 4; i++) shafts.push(pale(0.8, at(0.4 - 0.1 * i, -0.26), at(0.39 - 0.1 * i, 0.2), at(0.37 - 0.1 * i, 0.62)));
    // Upper arm, forearm and hand.
    const arm_ = [at(0.02, -0.28), at(0.2, -0.36), at(0.47, -0.39), at(0.74, -0.28), at(0.97, -0.12)];
    return { edge, shafts, arm: arm_ };
  };
  const far = wing(0.24, 0.66, 0.8, -0.1),
    near = wing(0.02, 0.64, 1, 0);
  const lines = [
    [3, far.edge, { w: 0.8 }],
    pale(2.2, ...far.arm),
    ...[0, 1].map((i) => [
      0,
      [
        [-0.2 + 0.04 * i, 0.52 - 0.02 * i],
        [-0.55, 0.46 - 0.04 * i],
        [-0.95, 0.46 - 0.05 * i],
        [-1.12, 0.42 - 0.07 * i],
        [-1.24, 0.46 - 0.08 * i],
      ],
      { w: 1.2 },
    ]),
    ...[0, 1, 2].map((i) => ink(1.1, [-1.1, 0.42], [-1.2, 0.38 - 0.02 * i], [-1.27, 0.3 + 0.05 * i])),
    [
      1,
      [
        [-0.32, 0.65],
        [-0.55, 0.7],
        [-0.86, 0.66],
        [-0.64, 0.63],
        [-0.92, 0.58],
        [-0.62, 0.575],
        [-0.82, 0.5],
        [-0.52, 0.53],
        [-0.34, 0.55],
      ],
      { w: 0.8 },
    ],
    [
      1,
      [
        [-0.42, 0.61],
        [-0.2, 0.7],
        [0.06, 0.73],
        [0.28, 0.69],
        [0.46, 0.68],
        [0.62, 0.745],
        [0.76, 0.8],
        [0.77, 0.755],
        [0.64, 0.69],
        [0.5, 0.62],
        [0.34, 0.545],
        [0.1, 0.47],
        [-0.14, 0.49],
        [-0.34, 0.55],
      ],
      { w: 1.2 },
    ],
    ...Array.from({ length: 7 }, (_, i) => pale(1.6, [0.27 - 0.07 * i, 0.655], [0.23 - 0.07 * i, 0.575], [0.27 - 0.07 * i, 0.505 + 0.004 * i])),
    pale(1.3, [0.36, 0.565], [0.12, 0.49], [-0.16, 0.51]),
    ...Array.from({ length: 6 }, (_, i) => {
      const u = i / 5;
      return pale(2, [mix(0.36, 0.7, u), mix(0.635, 0.765, u) - 0.02 * Math.sin(Math.PI * u)], [mix(0.39, 0.735, u), mix(0.638, 0.78, u) - 0.02 * Math.sin(Math.PI * u)]);
    }),
    // The skull and the long bill, a little open.
    [
      5,
      [
        [0.745, 0.79],
        [0.775, 0.845],
        [0.84, 0.862],
        [0.905, 0.835],
        [1.06, 0.785],
        [1.27, 0.7],
        [1.06, 0.755],
        [0.92, 0.77],
        [0.85, 0.752],
        [0.785, 0.75],
      ],
      { w: 1 },
    ],
    [
      5,
      [
        [0.83, 0.755],
        [0.93, 0.745],
        [1.07, 0.715],
        [1.2, 0.655],
        [1.06, 0.69],
        [0.93, 0.72],
        [0.83, 0.735],
      ],
      { w: 0.7 },
    ],
    [4, ring(0.853, 0.807, 0.027, 0.95, 7), { w: 0.6 }],
    [6, ring(0.856, 0.806, 0.0105, 1, 6), { w: 0.3, etch: 1 }],
    [7, near.edge, { w: 1 }],
    ...near.shafts,
    pale(3.4, ...near.arm),
    pale(1.5, near.arm[1], [near.arm[1][0] - 0.02, near.arm[1][1] - 0.02], near.arm[2]),
  ];
  return lines.map(([kind, line, how]) => [kind, line.map(([x, y]) => [x, y + lift]), how]);
}

// A ship nobody sails: rotten timber, one side stove in, rags on the yards.
function ship(phase) {
  const p = TAU * phase;
  const roll = 0.07 * Math.sin(p);
  const fill = 0.03 * Math.sin(p + 1);
  // A square sail that bellies forward, or what is left of it.
  const sail = (x, low, high, half, belly, torn) => {
    const at = (u, v) => [x + half * u * mix(1, 0.84, v) + belly * Math.sin(Math.PI * Math.min(1, 1.15 * (1 - v))) * 0.8, mix(low, high, v)];
    const out = [at(-1, 1), at(0, 1.03), at(1, 1), at(1.02, 0.6)];
    for (let i = 0; i < 9; i++) out.push(at(1 - 0.25 * i, (i % 2 ? 0.3 : 0.02) + 0.26 * Math.abs(Math.sin(torn + 2.1 * i)) + 0.02 * Math.sin(p - i)));
    out.push(at(-0.96, 0.6));
    return [
      [9, out, { w: 0.9, sharp: true }],
      [8, [at(0.1, 0.72), at(0.34, 0.64), at(0.3, 0.42), at(0.16, 0.5), at(0.02, 0.45)], { w: 0.5, etch: 1, sharp: true }],
      ...[-0.72, -0.44, -0.18, 0.48, 0.76].map((u, i) => ink(0.8, at(u, 0.97), at(u * 1.02, 0.7), at(u, 0.42 + 0.05 * (i % 2)))),
      ink(2.2, at(-1.14, 1), at(1.14, 1)),
    ];
  };
  const b = 0.1 + fill;
  const flag = (x, y, s) => [
    2,
    [
      [x, y],
      [x - 0.12 * s, y + 0.03 + 0.02 * Math.sin(p)],
      [x - 0.36 * s, y + 0.03 * Math.sin(p - 1.2)],
      [x - 0.2 * s, y - 0.02 + 0.02 * Math.sin(p - 0.7)],
      [x - 0.33 * s, y - 0.07 + 0.03 * Math.sin(p - 1.4)],
      [x - 0.1 * s, y - 0.05 + 0.02 * Math.sin(p)],
      [x, y - 0.07],
    ],
    { w: 0.6, sharp: true },
  ];
  const line = (w, ...points) => [0, points, { w }];
  const masts = [
    [-0.52, 1.42],
    [0.04, 1.66],
    [0.52, 1.38],
  ];
  const lines = [
    ...masts.map(([x, y]) => line(2.6, [x, 0.5], [x, y])),
    // Shrouds and stays.
    ...masts.flatMap(([x, y]) => [-0.17, -0.1, 0.1].map((d) => ink(0.7, [x, y - 0.14], [x + d, 0.6]))),
    ink(0.8, [-0.52, 1.36], [0.04, 0.72]),
    ink(0.8, [0.04, 1.62], [0.52, 0.74]),
    ink(0.8, [0.04, 1.66], [0.52, 1.36], [1.29, 0.99]),
    line(2.4, [0.88, 0.72], [1.3, 0.99]),
    [
      1,
      [
        [-1.06, 1.06],
        [-0.98, 1.09],
        [-0.72, 1.0],
        [-0.71, 0.8],
        [-0.42, 0.74],
        [-0.41, 0.58],
        [-0.1, 0.53],
        [0.3, 0.53],
        [0.33, 0.66],
        [0.7, 0.7],
        [1.02, 0.84],
        [0.94, 0.66],
        [0.86, 0.42],
        [0.72, 0.18],
        [0.46, 0.03],
        [-0.42, 0.03],
        [-0.74, 0.12],
        [-0.88, 0.4],
        [-0.95, 0.72],
      ],
      { w: 1.4, sharp: true },
    ],
    // The wales and planks.
    ...[0, 1, 2, 3, 4].map((i) =>
      pale(i % 2 ? 0.8 : 1.4, [-0.9 + 0.04 * i, 0.66 - 0.115 * i], [-0.45 + 0.02 * i, 0.49 - 0.09 * i], [0.25, 0.44 - 0.085 * i], [0.86 - 0.06 * i, 0.6 - 0.105 * i]),
    ),
    // Where she is stove in one looks between her ribs.
    [
      4,
      [
        [-0.32, 0.45],
        [-0.12, 0.49],
        [0.02, 0.43],
        [0.17, 0.46],
        [0.3, 0.34],
        [0.24, 0.2],
        [0.08, 0.13],
        [-0.12, 0.17],
        [-0.25, 0.12],
        [-0.36, 0.27],
      ],
      { w: 0.8, sharp: true },
    ],
    ...[0, 1, 2, 3, 4, 5].map((i) => pale(2.6, [-0.29 + 0.1 * i, 0.44], [-0.265 + 0.1 * i, 0.3], [-0.24 + 0.1 * i, 0.17])),
    ...[0, 1, 2].map((i) => [
      6,
      [
        [-0.96 + 0.085 * i, 0.93 - 0.02 * i],
        [-0.935 + 0.085 * i, 0.98 - 0.02 * i],
        [-0.91 + 0.085 * i, 0.93 - 0.02 * i],
        [-0.905 + 0.085 * i, 0.83 - 0.02 * i],
        [-0.95 + 0.085 * i, 0.83 - 0.02 * i],
      ],
      { w: 0.5, sharp: true },
    ]),
    pale(1.3, [-1.0, 1.05], [-0.73, 0.965]),
    pale(1.1, [-0.95, 0.79], [-0.72, 0.76], [-0.43, 0.7]),
    [6, ring(-1.07, 1.17, 0.032, 1.25, 7), { w: 0.6 }],
    ink(1.2, [-1.04, 1.05], [-1.08, 1.13]),
    ...[-0.5, -0.38, 0.4, 0.52, 0.64].map((x) => [4, ring(x, 0.36 + 0.1 * x * x, 0.032, 1, 6), { w: 0.7, etch: 1 }]),
    ...[-0.5, -0.38, 0.4, 0.52, 0.64].map((x) => pale(0.8, [x - 0.04, 0.405 + 0.1 * x * x], [x + 0.04, 0.405 + 0.1 * x * x])),
    ...sail(-0.52, 0.76, 1.04, 0.22, b, 0),
    ...sail(-0.52, 1.1, 1.3, 0.16, b * 0.8, 1),
    ...sail(0.04, 0.68, 1.06, 0.28, b, 2),
    ...sail(0.04, 1.14, 1.5, 0.21, b * 0.8, 3.1),
    ...sail(0.52, 0.78, 1.02, 0.2, b, 4),
    ...sail(0.52, 1.08, 1.28, 0.15, b * 0.8, 5),
    [
      9,
      [
        [1.27, 0.96],
        [1.02, 1.06],
        [0.7, 1.24],
        [0.84, 1.02],
        [0.8, 0.94],
        [0.94, 0.95],
        [1.0, 0.86],
        [1.12, 0.93],
      ],
      { w: 0.8, sharp: true },
    ],
    ink(0.7, [0.74, 1.2], [0.98, 1.02], [1.2, 0.96]),
    flag(0.04, 1.7, 1.1),
    flag(-0.52, 1.47, 0.8),
    flag(0.52, 1.43, 0.8),
  ];
  const c = Math.cos(roll),
    s = Math.sin(roll);
  return lines.map(([kind, l, how]) => [
    kind,
    l.map(([x, y]) => [c * x - s * y, s * x + c * (y - 0.1) + 0.1 + 0.02 * Math.cos(p)]),
    how,
  ]);
}

// The coach is a hearse. Its wheels are two of the flowers.
export const axles = [
  [-0.52, 0.36, 0.36],
  [0.52, 0.28, 0.28],
];
function coach(phase) {
  const p = TAU * phase;
  const sway = 0.02 * Math.sin(p);
  const rim = ([x, y, r], w) => [0, [...ring(x, y, r, 1, 16), [x + r, y]], { w }];
  // One turn of the big wheel to a cycle; the small one makes 9/7 of a turn in
  // it, so that with 14 spokes each the last picture runs on into the first.
  const spokes = ([x, y, r], turns) =>
    Array.from({ length: 14 }, (_, i) => {
      const a = (TAU * i) / 14 - p * turns,
        at = (q) => [x + q * Math.cos(a), y + q * Math.sin(a)];
      return ink(1.5, at(0.04), at(r * 0.5), at(r * 0.98));
    });
  // A pointed arch between two sides.
  const arch = (a, b, low, high) => {
    const m = (a + b) / 2,
      s = mix(low, high, 0.62);
    return [
      [a, low],
      [a, s],
      [mix(a, m, 0.2), mix(s, high, 0.5)],
      [mix(a, m, 0.55), mix(s, high, 0.82)],
      [m, high],
      [mix(b, m, 0.55), mix(s, high, 0.82)],
      [mix(b, m, 0.2), mix(s, high, 0.5)],
      [b, s],
      [b, low],
    ];
  };
  const bays = [
    [-0.79, -0.43],
    [-0.35, 0.05],
    [0.13, 0.49],
  ];
  // Ostrich plumes, as on every hearse of the time.
  const plume = (x, y, size) => {
    const at = (u, v) => [x + size * (u + 0.25 * v * v + 0.05 * Math.sin(p + 9 * x) * v), y + size * v];
    return [
      [1, [at(-0.05, 0), at(-0.17, 0.35), at(-0.12, 0.55), at(-0.2, 0.75), at(-0.02, 0.95), at(0.14, 0.98), at(0.22, 0.8), at(0.1, 0.66), at(0.18, 0.5), at(0.06, 0.3), at(0.05, 0)], { w: 0.9 }],
      pale(0.9, at(0, 0.05), at(-0.02, 0.45), at(0.04, 0.85)),
      ...[0.35, 0.55, 0.75].flatMap((v) => [pale(0.6, at(-0.01, v - 0.1), at(-0.12, v)), pale(0.6, at(0, v - 0.1), at(0.11, v))]),
    ];
  };
  const lines = [
    // The perch and the springs.
    [
      0,
      [
        [-1.08, 0.66],
        [-1.0, 0.46],
        [-0.52, 0.36],
        [-0.1, 0.42],
        [0.3, 0.4],
        [0.52, 0.28],
        [0.86, 0.36],
        [1.02, 0.56],
      ],
      { w: 2.4 },
    ],
    ...axles.flatMap((a) => [rim([a[0], a[1], a[2] * 1.06], 2.6), rim([a[0], a[1], a[2] * 0.93], 1)]),
    ...spokes(axles[0], 1),
    ...spokes(axles[1], 9 / 7),
    ...axles.map(([x, y]) => [4, ring(x, y, 0.045, 1, 8), { w: 1 }]),
    ...plume(-0.88, 1.36, 0.32),
    ...plume(0.52, 1.36, 0.32),
    [
      1,
      [
        [-0.98, 0.5],
        [-0.96, 0.62],
        [-0.89, 0.66],
        [-0.89, 1.24],
        [-0.99, 1.27],
        [-1.0, 1.33],
        [-0.8, 1.38],
        [-0.62, 1.47],
        [-0.16, 1.51],
        [0.3, 1.47],
        [0.48, 1.38],
        [0.7, 1.33],
        [0.69, 1.27],
        [0.58, 1.24],
        [0.58, 0.66],
        [0.68, 0.62],
        [0.72, 0.5],
      ],
      { w: 1.6, sharp: true },
    ],
    ...bays.map(([a, b]) => [2, arch(a, b, 0.71, 1.22), { w: 0.9, sharp: true }]),
    // The passenger.
    [
      4,
      [
        [-0.74, 0.77],
        [-0.76, 0.84],
        [-0.58, 0.97],
        [0.28, 0.93],
        [0.4, 0.86],
        [0.4, 0.77],
      ],
      { w: 0.7, etch: 1, sharp: true },
    ],
    ...bays.map(([a, b]) => pale(1.1, [a + 0.03, 0.865], [b - 0.03, 0.865])),
    ...bays.flatMap(([a, b]) => [ink(1.1, [(a + b) / 2, 0.72], [(a + b) / 2, 1.2]), ink(0.8, [a, 1.04], [b, 1.04])]),
    ...bays.map(([a, b]) => [0, [...arch(a - 0.015, b + 0.015, 0.7, 1.245)], { w: 1.5, etch: 2, sharp: true }]),
    // Turned columns between the panes, hangings, mouldings.
    ...[-0.845, -0.39, 0.09, 0.535].flatMap((x) => [
      pale(2.1, [x, 0.72], [x, 0.98], [x, 1.2]),
      ink(0.8, [x - 0.016, 0.92], [x + 0.016, 0.92]),
    ]),
    pale(1.5, [-0.95, 0.64], [0.66, 0.64]),
    pale(0.8, [-0.95, 0.56], [0.69, 0.56]),
    pale(1.8, [-0.98, 1.3], [0.68, 1.3]),
    ...Array.from({ length: 8 }, (_, i) => pale(1, [-0.94 + 0.2 * i, 1.295], [-0.84 + 0.2 * i, 1.25], [-0.74 + 0.2 * i, 1.295])),
    ...Array.from({ length: 9 }, (_, i) => pale(0.8, [-0.6 + 0.11 * i, 1.355], [-0.52 + 0.09 * i, 1.4], [-0.42 + 0.066 * i, 1.46])),
    // An urn under a cloth on the roof.
    [
      1,
      [
        [-0.25, 1.49],
        [-0.235, 1.56],
        [-0.17, 1.575],
        [-0.215, 1.63],
        [-0.2, 1.71],
        [-0.15, 1.74],
        [-0.14, 1.775],
        [-0.125, 1.74],
        [-0.075, 1.71],
        [-0.06, 1.63],
        [-0.105, 1.575],
        [-0.04, 1.56],
        [-0.025, 1.49],
      ],
      { w: 0.9 },
    ],
    pale(0.9, [-0.2, 1.7], [-0.14, 1.675], [-0.075, 1.7]),
    pale(0.7, [-0.185, 1.69], [-0.195, 1.6], [-0.225, 1.52]),
    pale(0.7, [-0.14, 1.67], [-0.14, 1.6], [-0.15, 1.52]),
    // The lantern.
    [
      6,
      [
        [0.64, 1.18],
        [0.69, 1.1],
        [0.67, 0.98],
        [0.61, 0.98],
        [0.59, 1.1],
      ],
      { w: 0.9, sharp: true },
    ],
    // Who drives: the doctor of the plague, in waxed cloth.
    [0, [[1.17, 0.98], [1.23, 1.35], [1.27, 1.68], [1.35, 1.5], [1.37, 1.28]], { w: 1 }],
    [
      1,
      [
        [0.72, 0.62],
        [0.7, 0.95],
        [0.74, 1.18],
        [0.82, 1.31],
        [0.93, 1.27],
        [1.0, 1.1],
        [1.17, 1.03],
        [1.21, 0.97],
        [1.16, 0.935],
        [1.0, 0.95],
        [1.05, 0.78],
        [1.12, 0.52],
        [1.04, 0.56],
        [0.98, 0.48],
        [0.9, 0.56],
        [0.82, 0.5],
      ],
      { w: 1.2 },
    ],
    ...[0, 1, 2, 3, 4].map((i) => pale(0.9, [0.83 + 0.02 * i, 1.2 - 0.03 * i], [0.78 + 0.045 * i, 0.9], [0.77 + 0.065 * i, 0.6])),
    pale(1, [0.88, 1.16], [1.0, 1.02], [1.15, 0.99]),
    [
      5,
      [
        [0.79, 1.35],
        [0.82, 1.42],
        [0.93, 1.42],
        [1.0, 1.36],
        [1.1, 1.25],
        [1.17, 1.12],
        [1.05, 1.23],
        [0.96, 1.28],
        [0.86, 1.27],
      ],
      { w: 1.1 },
    ],
    [4, ring(0.925, 1.365, 0.03, 1, 7), { w: 0.6 }],
    [6, ring(0.93, 1.365, 0.012, 1, 6), { w: 0.3, etch: 1 }],
    ink(0.8, [0.97, 1.33], [1.06, 1.25], [1.13, 1.16]),
    ...[0, 1, 2].map((i) => ink(0.5, [0.98 + 0.035 * i, 1.35 - 0.04 * i], [0.96 + 0.035 * i, 1.3 - 0.035 * i])),
    [
      1,
      [
        [0.68, 1.42],
        [0.8, 1.45],
        [0.8, 1.63],
        [0.97, 1.645],
        [0.965, 1.46],
        [1.09, 1.445],
        [1.08, 1.415],
        [0.88, 1.405],
      ],
      { w: 1, sharp: true },
    ],
    pale(1.1, [0.8, 1.475], [0.965, 1.485]),
  ];
  return lines.map(([kind, l, how], i) => [
    kind,
    // Only what hangs on the springs sways.
    i > 34 ? l.map(([x, y]) => [x + sway * (y - 0.4), y + 0.6 * sway]) : l,
    how,
  ]);
}

export const cast = { horse, whale, crane, ship, coach };
export const names = Object.keys(cast);
const open = new Set([0]);

// A smooth line through the points of n steps, of even speed.
// Written for every point: where, how heavy the line is there (0: the pen is up on
// the way to it), and 0 for the pen's own lines or how it is etched.
function smooth(points, closed, n, out, to, bare, { w = 1, etch = 0, sharp: straight = false } = {}) {
  const m = points.length,
    count = closed ? m : m - 1;
  const at = (i) => (closed ? points[(i + m) % m] : points[clamp(i, 0, m - 1)]);
  const fine = [];
  for (let i = 0; i < count; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    if (straight) {
      for (let j = 0; j < 6; j++) fine.push([mix(b[0], c[0], j / 6), mix(b[1], c[1], j / 6)]);
      continue;
    }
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
    // A burin goes in thin, swells and comes out thin.
    const burin = closed ? 0.75 + 0.35 * Math.sin(TAU * 1.5 * u + points[0][0] * 9) : 0.25 + 0.95 * Math.sin(Math.PI * u) ** 0.7;
    out[to + 4 * i + 2] = i && (!bare || (u > 0.17 && u < 0.86)) ? w * burin : 0;
    out[to + 4 * i + 3] = etch;
  }
}
const lengthOf = (line) =>
  line.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0);

// All of it for the shader. A row holds one figure in one phase, a point is x,
// y, weight and etching (see smooth). Yields after every figure.
// paint(figure, frame, kind, points) is called for what is filled in.
// moves: what w.gaits painted for the figures that have it, {horse: a stride,
// whale: a tail beat, crane: the shape of a wing beat}.
export function* sketchbook(paint, moves = {}) {
  const data = new Float32Array(samples * frames * names.length * 4);
  for (const [f, name] of names.entries()) {
    const first = cast[name](0, moves[name]);
    // Longer lines get more points, the same number in every phase.
    const long = first.map(([kind, l]) => 0.08 + lengthOf(open.has(kind) ? l : [...l, l[0]])),
      sum = long.reduce((a, b) => a + b);
    const share = long.map((l) => Math.max(5, Math.floor(((samples - 6 * long.length) * l) / sum) + 5));
    share[share.indexOf(Math.max(...share))] += samples - share.reduce((a, b) => a + b);
    for (let k = 0; k < frames; k++) {
      let to = samples * 4 * (f * frames + k);
      cast[name](k / frames, moves[name]).forEach(([kind, line, how], i) => {
        smooth(line, !open.has(kind), share[i], data, to, (kind === 3 || kind === 7) && name === 'horse', how);
        if (kind && paint) paint(f, k, kind, data.subarray(to, to + 4 * share[i]));
        to += 4 * share[i];
      });
    }
    yield;
  }
  return data;
}

// How the pen gets through a figure (row: a figure in one phase): how far it has
// come at every point. Over what it does not draw it is carried, and quicker.
export function errand(data, row) {
  const stops = [],
    way = [];
  let sum = 0;
  for (let i = 0; i < samples; i++) {
    const at = 4 * (row * samples + i);
    if (data[at + 3] > 0) continue;
    if (stops.length) {
      const last = 4 * (row * samples + stops.at(-1));
      sum += Math.hypot(data[at] - data[last], data[at + 1] - data[last + 1]) * (data[at + 2] > 0 ? 1 : 0.6) + 1e-5;
    }
    stops.push(i);
    way.push(sum);
  }
  return { stops, way };
}
// Where it is after a share of the way: [x, y, how high, the point it has drawn up to].
export function along({ stops, way }, data, row, share, out) {
  const s = clamp(share) * way.at(-1);
  let a = 1,
    b = way.length - 1;
  while (a < b) {
    const mid = (a + b) >> 1;
    if (way[mid] < s) a = mid + 1;
    else b = mid;
  }
  const f = clamp((s - way[a - 1]) / (way[a] - way[a - 1])),
    p = 4 * (row * samples + stops[a - 1]),
    q = 4 * (row * samples + stops[a]),
    up = data[q + 2] <= 0;
  out[0] = mix(data[p], data[q], f);
  out[1] = mix(data[p + 1], data[q + 1], f);
  out[2] = up ? Math.sin(Math.PI * f) * Math.min(1, 2 * Math.hypot(data[q] - data[p], data[q + 1] - data[p + 1])) : 0;
  out[3] = share >= 1 ? samples - 1 : up ? stops[a - 1] : stops[a - 1] + f;
  return out;
}
