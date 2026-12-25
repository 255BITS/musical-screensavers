import { mix } from '../random.js';
import { curve } from './curve.js';

// What the wire conjures for the beast to tear down: things from the dark end of
// the laboratory, drawn as anatomy and not as outlines. Each is one line that
// comes in from the left along y = 0 and leaves on the right. A point is
// [x, y, light]: the finer parts carry less current. Everything looks to the left.
const { cos, sin, hypot, PI } = Math;

// Round a list of [x, y] and give it all one light.
const round = (points, light = 1, steps = 5) => curve(points.flat(), steps).map(([x, y]) => [x, y, light]);

// A limb of bones from the first joint to a sharp tip and back down its other
// side: wide at the joints, narrow between them.
function bones(joints, wide, light) {
  const up = [],
    down = [],
    steps = 7;
  const n = joints.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = joints[i],
      [bx, by] = joints[i + 1],
      l = hypot(bx - ax, by - ay) || 1,
      nx = -(by - ay) / l,
      ny = (bx - ax) / l;
    for (let k = 0; k < steps; k++) {
      const h = (k + 0.5) / steps,
        tip = i === n - 1 ? 1 - h : 1,
        r = wide * mix(1, 0.6, i / n) * (0.3 + 0.7 * (2 * h - 1) ** 4) * tip;
      const x = mix(ax, bx, h),
        y = mix(ay, by, h);
      up.push([x + nx * r, y + ny * r, light]);
      down.push([x - nx * r, y - ny * r, light]);
    }
  }
  const [tx, ty] = joints[n];
  return [...up, [tx, ty, light], ...down.reverse()];
}

// The skeleton of a hand that claws its way up out of the wire.
function hand() {
  const fingers = [
    [[-0.13, 0.3], [-0.42, 0.46], [-0.66, 0.7], [-0.72, 0.96]],
    [[-0.08, 0.36], [-0.24, 0.84], [-0.44, 1.2], [-0.5, 1.44], [-0.44, 1.6]],
    [[0, 0.38], [0.0, 0.92], [-0.06, 1.36], [-0.04, 1.62], [0.06, 1.76]],
    [[0.08, 0.36], [0.24, 0.86], [0.32, 1.24], [0.4, 1.46], [0.53, 1.54]],
    [[0.14, 0.31], [0.42, 0.68], [0.6, 0.94], [0.73, 1.06], [0.86, 1.05]],
  ];
  return {
    eye: null,
    line: [
      ...round([[-1.15, 0], [-0.6, 0], [-0.24, 0.02], [-0.13, 0.12], [-0.17, 0.27]]),
      ...fingers.flatMap((f) => bones(f, 0.082, 0.8)),
      ...round([[0.17, 0.27], [0.12, 0.12], [0.24, 0.02], [0.6, 0], [1.15, 0]]),
    ],
  };
}

// A serpent that is only backbone, ribs and jaws, reared up to strike.
function serpent() {
  const back = curve([0.55, 0, 0.86, 0.1, 0.92, 0.34, 0.62, 0.58, 0.22, 0.72, 0.02, 0.96, 0.1, 1.24, 0.18, 1.42], 10),
    n = back.length,
    left = [],
    right = [];
  for (let i = 0; i < n; i++) {
    const [ax, ay] = back[Math.max(0, i - 1)],
      [bx, by] = back[Math.min(n - 1, i + 1)],
      l = hypot(bx - ax, by - ay) || 1,
      tx = (bx - ax) / l,
      ty = (by - ay) / l,
      [x, y] = back[i],
      s = i / (n - 1);
    for (const [side, out] of [
      [1, left],
      [-1, right],
    ]) {
      const nx = -ty * side,
        ny = tx * side;
      out.push([x + 0.018 * nx, y + 0.018 * ny, 1]);
      if (i % 4 !== 2 || s < 0.06) continue;
      // A rib leaves the backbone, bends back toward the tail, and returns.
      const long = 0.27 * sin(PI * Math.min(1, 0.12 + 0.95 * s)) ** 0.7,
        rib = (k, wide) => [
          x + nx * long * sin(1.7 * k) - tx * long * (0.95 * k * k - wide),
          y + ny * long * sin(1.7 * k) - ty * long * (0.95 * k * k - wide),
          0.62,
        ];
      const there = [0.25, 0.5, 0.75, 1].map((k) => rib(k, 0)),
        home = [0.75, 0.5, 0.25].map((k) => rib(k, 0.07));
      out.push(...there, ...home);
    }
  }
  const [hx, hy] = back[n - 1];
  const skull = [
    [0.05, 0.05], [0.0, 0.15], [-0.14, 0.18], [-0.3, 0.11], [-0.46, 0.05], [-0.46, 0.05], [-0.44, -0.02], [-0.4, -0.2],
    [-0.4, -0.2], [-0.36, -0.02], [-0.28, -0.01], [-0.26, -0.1], [-0.26, -0.1], [-0.22, -0.01], [-0.06, -0.04], [-0.06, -0.04],
    [-0.2, -0.2], [-0.24, -0.13], [-0.24, -0.13], [-0.27, -0.24], [-0.34, -0.2], [-0.34, -0.2], [-0.32, -0.33], [-0.32, -0.33],
    [-0.14, -0.27], [0.02, -0.1],
  ].map(([x, y]) => [x + hx, y + hy]);
  return {
    eye: [hx - 0.17, hy + 0.075],
    line: [
      ...round([[-1.15, 0], [-0.5, 0], [0.2, -0.01], [0.5, 0]]),
      ...left,
      ...round(skull),
      ...right.reverse(),
      ...round([[0.62, 0], [0.9, 0], [1.15, 0]]),
    ],
  };
}

// A spider that stands on the wire with its fore legs up, seen from its back:
// the head above, the heavy body below.
function spider() {
  const x = 0,
    y = 0.84;
  const legs = [
    [[-0.1, 0], [-0.42, 0.52], [-0.72, 0.2], [-0.98, -0.84]],
    [[-0.12, 0.04], [-0.36, 0.7], [-0.52, 0.3], [-0.6, -0.84]],
    [[-0.12, 0.08], [-0.58, 0.44], [-0.94, 0.62], [-1.12, 0.98]],
    [[-0.08, 0.12], [-0.34, 0.72], [-0.58, 1.0], [-0.52, 1.36]],
  ];
  const at = (leg, side) => leg.map(([a, b]) => [x + side * a, y + b]);
  const oval = (cx, cy, rx, ry, from, to, light, n = 14) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = mix(from, to, i / n);
      return [x + cx + rx * cos(a), y + cy + ry * sin(a), light];
    });
  const first = bones(at(legs[0], 1), 0.034, 1),
    half = (first.length + 1) / 2;
  const foot = bones(at(legs[0], -1), 0.034, 1);
  return {
    eye: [x, y + 0.09],
    line: [
      [-1.15, 0, 1],
      // Up the first leg, and down the last.
      ...first.slice(half - 1),
      ...[1, 2, 3].flatMap((i) => bones(at(legs[i], 1), 0.03, 0.8)),
      // Half round the body, up through the bands across it, and round the rest.
      ...oval(0, -0.36, 0.19, 0.28, 0.6 * PI, 1.5 * PI, 1),
      ...[-0.54, -0.44, -0.34, -0.24].flatMap((h, i) => {
        const r = [0.09, 0.14, 0.15, 0.12][i];
        return [
          [x, y + h - 0.03, 0.5],
          [x - r, y + h + 0.02, 0.5],
          [x, y + h - 0.01, 0.5],
          [x + r, y + h + 0.02, 0.5],
          [x, y + h - 0.02, 0.5],
        ];
      }),
      [x, y - 0.3, 0.5],
      [x, y - 0.64, 0.5],
      ...oval(0, -0.36, 0.19, 0.28, -0.5 * PI, 0.4 * PI, 1),
      ...[3, 2, 1].flatMap((i) => bones(at(legs[i], -1), 0.03, 0.8)),
      // The head, with two fangs.
      ...oval(0, 0.06, 0.11, 0.13, -0.3 * PI, 0.36 * PI, 0.9, 7),
      ...[1, -1].flatMap((s) => [
        [x + s * 0.05, y + 0.2, 0.9],
        [x + s * 0.075, y + 0.29, 0.9],
        [x + s * 0.015, y + 0.37, 0.9],
        [x + s * 0.02, y + 0.2, 0.9],
      ]),
      ...oval(0, 0.06, 0.11, 0.13, 0.64 * PI, 1.3 * PI, 0.9, 7),
      ...foot.slice(0, half),
      [1.15, 0, 1],
    ],
  };
}

// A skull on its neck bones, from the side, the jaw hanging open.
function skull() {
  const jagged = (ax, ay, bx, by, n, deep) =>
    Array.from({ length: 2 * n + 1 }, (_, i) => {
      const h = i / (2 * n);
      return [mix(ax, bx, h), mix(ay, by, h) + (i % 2 ? deep : 0), 0.75];
    });
  // Neck bones: each a step out and back. side: which edge of them.
  const neck = (side) =>
    [0.06, 0.2, 0.34].flatMap((y) => {
      const x = 0.42 - 0.24 * y + 0.075 * side;
      return [
        [x, y, 0.8],
        [x + 0.05 * side, y + 0.02, 0.8],
        [x + 0.05 * side, y + 0.08, 0.8],
        [x, y + 0.1, 0.8],
      ];
    });
  // A crack runs in from the vault and the line comes back along it.
  const crack = (...points) => [...points, ...points.slice(0, -1).reverse()].map(([x, y]) => [x, y, 0.55]);
  return {
    eye: null,
    line: [
      ...round([[-1.15, 0], [-0.4, 0], [0.2, 0], [0.33, 0.03]]),
      ...neck(-1),
      // Under the skull to the hinge, down the jaw and along its teeth.
      ...round([[0.24, 0.52], [0.16, 0.6], [0.1, 0.64], [0.14, 0.5], [0.09, 0.28], [-0.02, 0.14], [-0.22, 0.05], [-0.44, 0.0], [-0.55, 0.06], [-0.54, 0.2]]),
      ...jagged(-0.54, 0.2, -0.12, 0.3, 5, 0.06),
      ...round([[-0.08, 0.32], [-0.02, 0.44], [0.0, 0.62], [0.02, 0.72]]),
      // The cheekbone, the socket of the eye, and the upper teeth.
      ...round([[0.02, 0.72], [-0.12, 0.74], [-0.2, 0.82], [-0.17, 0.98], [-0.27, 1.11], [-0.43, 1.1], [-0.52, 0.98], [-0.46, 0.84], [-0.32, 0.79], [-0.22, 0.72], [-0.2, 0.56], [-0.18, 0.5]], 0.85),
      ...jagged(-0.18, 0.5, -0.6, 0.47, 5, -0.07),
      ...round([[-0.6, 0.47], [-0.61, 0.56], [-0.63, 0.6], [-0.63, 0.6], [-0.51, 0.63], [-0.48, 0.74], [-0.54, 0.84], [-0.54, 0.84], [-0.69, 0.8], [-0.69, 0.8], [-0.6, 0.94], [-0.6, 1.04], [-0.64, 1.12], [-0.57, 1.3], [-0.38, 1.47]]),
      ...crack([-0.3, 1.5], [-0.33, 1.38], [-0.22, 1.32], [-0.26, 1.22], [-0.1, 1.16]),
      ...round([[-0.3, 1.5], [-0.06, 1.56], [0.12, 1.55]]),
      ...crack([0.12, 1.55], [0.09, 1.42], [0.18, 1.34], [0.08, 1.22], [0.16, 1.1], [0.02, 0.98], [-0.04, 0.84]),
      ...round([[0.12, 1.55], [0.36, 1.46], [0.55, 1.26]]),
      ...crack([0.55, 1.26], [0.44, 1.2], [0.42, 1.08], [0.3, 1.04], [0.28, 0.9]),
      ...round([[0.55, 1.26], [0.61, 1.04], [0.53, 0.8], [0.4, 0.66], [0.38, 0.52]]),
      ...neck(1).reverse(),
      ...round([[0.5, 0.02], [0.7, 0], [1.15, 0]]),
    ],
  };
}

export const pictures = { hand: hand(), serpent: serpent(), spider: spider(), skull: skull() };
export const prey = Object.keys(pictures);
