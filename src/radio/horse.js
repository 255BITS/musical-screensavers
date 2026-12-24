import { TAU } from '../random.js';
import { trace } from './knot.js';

// A horse at full gallop as one closed line that never leaves the paper:
// tail, back, mane, head, chest, two fore legs, belly, two hind legs.
export const strides = 16,
  points = 256;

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
// Down one side of a leg and up the other.
const around = (joints, half, first = 0) => {
  const side = (s) =>
    joints.slice(first).map(([x, y], j) => {
      const i = j + first;
      const a = joints[Math.max(0, i - 1)],
        b = joints[Math.min(joints.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [x + (s * half[i] * -(b[1] - a[1])) / l, y + (s * half[i] * (b[0] - a[0])) / l];
    });
  const down = side(1),
    up = side(-1).reverse();
  const [x, y] = joints.at(-1),
    [px, py] = joints.at(-2);
  // The hoof points forward.
  const toe = [x + 0.075 + 0.2 * (x - px), y - 0.05 + 0.2 * (y - py)],
    heel = [x - 0.02 + 0.12 * (x - px), y - 0.055 + 0.2 * (y - py)];
  return [...down, toe, heel, ...up];
};

// A rig moves the legs and the trunk in place of the drawn gallop: {legs: two
// fore and two hind, each four joints down from the root; pitch; bob}.
export function gallop(phase, rig) {
  const p = TAU * phase;
  const pitch = rig ? rig.pitch : 0.075 * Math.sin(p + 0.5),
    bob = rig ? rig.bob : 0.05 * Math.sin(p - 0.9);
  const fore = (q) => {
    const swing = 0.12 + 0.78 * Math.sin(q),
      fold = Math.max(0, Math.sin(q + 1.25)) ** 1.3;
    return limb([0.4, -0.02], [0.27, 0.25, 0.2], [swing, swing - 1.35 * fold, swing - 1.9 * fold - 0.05]);
  };
  const hind = (q) => {
    const swing = 0.02 + 0.66 * Math.sin(q),
      fold = Math.max(0, Math.sin(q + 1.1)) ** 1.3;
    return limb(
      [-0.42, 0.02],
      [0.28, 0.27, 0.23],
      [swing + 0.32, swing - 0.62 - 0.55 * fold, swing + 0.02 - 0.85 * fold],
    );
  };
  const nod = 0.1 * Math.sin(p - 0.5),
    wave = (k) => 0.05 * Math.sin(p - k);
  const legs = rig ? rig.legs : [fore(p), fore(p - 0.75), hind(p + 2.75), hind(p + 2.05)];
  const f1 = around(legs[0], [0.12, 0.05, 0.03, 0.026]),
    f2 = around(legs[1], [0.1, 0.05, 0.03, 0.026], 1);
  const h1 = around(legs[2], [0.16, 0.07, 0.034, 0.028]),
    h2 = around(legs[3], [0.14, 0.07, 0.034, 0.028], 1);
  const head = [
    [0.31, 0.33],
    [0.4, 0.48],
    [0.52, 0.63],
    [0.66, 0.7],
    [0.69, 0.8],
    [0.75, 0.7],
    [0.87, 0.56],
    [0.98, 0.4],
    [0.97, 0.33],
    [0.9, 0.32],
    [0.8, 0.41],
    [0.71, 0.43],
    [0.64, 0.27],
    [0.58, 0.1],
  ].map(([x, y], i) => {
    const far = Math.min(1, i / 4) * Math.min(1, (13 - i) / 2.5);
    return [x + 0.5 * nod * far * (y - 0.2), y - nod * far * (x - 0.3)];
  });
  const line = [
    [-0.62, 0.2],
    [-0.76, 0.33 + wave(1)],
    [-0.95, 0.33 + 1.6 * wave(2)],
    [-1.2, 0.24 + 2.4 * wave(3)],
    [-1.02, 0.22 + 1.8 * wave(2.3)],
    [-0.86, 0.21 + wave(1.5)],
    [-0.7, 0.24],
    [-0.5, 0.34],
    [-0.28, 0.32],
    [-0.02, 0.24],
    [0.2, 0.27],
    ...head,
    [0.55, 0.0],
    ...f1,
    ...f2,
    [0.2, -0.14],
    [0, -0.17],
    [-0.18, -0.12],
    ...h2,
    ...h1.slice(0, -1),
    [-0.62, 0.02],
  ];
  const c = Math.cos(pitch),
    s = Math.sin(pitch);
  return trace(line, new Float32Array(points * 3), (x, y) => [c * x - s * y, s * x + c * y + bob, 0]);
}
