// What a phoenix is made of: a slim body with a long neck and an eagle's head, and its
// feathers, laid one by one. In this pose it lies straight along z, its back towards y;
// the spine in magnetar-bird.js bends all of it.
import * as T from 'three';
import { clamp, mix, random, smooth, TAU } from '../random.js';
import { along, bone, egg, melt, reachOf, Skin, slope, unit } from './hide.js';

const { abs, max, round } = Math;
export const quills = 16;
const train = 11,
  fan = 12,
  crest = 7;
// Groups of feathers.
export const wing = 0,
  plume = 1,
  rudder = 2,
  crown = 3,
  down = 4;
// Where the skull begins, and where the tail does.
export const nape = 1,
  rump = -0.5;

// Carved with x ahead, like the other beasts, and turned at the end.
const trunk = (p) => {
  let d = egg(p, [0, -0.012, 0], [0.4, 0.135, 0.13]);
  d = melt(d, egg(p, [0.17, -0.03, 0], [0.22, 0.145, 0.155]), 0.06);
  d = melt(d, bone(p, [-0.28, 0, 0], [-0.62, 0.01, 0], 0.075, 0.028), 0.1);
  d = melt(d, bone(p, [0.3, 0.005, 0], [0.62, 0, 0], 0.115, 0.07), 0.1);
  return melt(d, bone(p, [0.62, 0, 0], [1.02, 0, 0], 0.07, 0.05), 0.04);
};
const brow = 0.036,
  eye = [1.118, 0.02, 0.0375];
const head = (p) => {
  let d = melt(trunk(p), egg(p, [1.07, 0.006, 0], [0.102, 0.066, 0.056]), 0.05);
  d = melt(d, bone(p, [1.09, -0.006, 0], [1.17, 0, 0], 0.044, 0.031), 0.04);
  d = melt(d, bone(p, [1.03, -0.03, 0], [1.1, -0.03, 0], 0.038, 0.03), 0.03);
  const s = [p[0], p[1], abs(p[2])];
  // The socket, and over it the ridge that gives an eagle its look.
  d = -melt(-d, egg(s, [eye[0], eye[1] - 0.002, 0.058], [0.026, 0.02, 0.018]), 0.012);
  return melt(d, bone(s, [1.075, 0.052, brow], [1.148, 0.036, 0.034], 0.013, 0.0085), 0.014);
};
const turned = ([x, y, z]) => [z, y, x];

export function* carved() {
  const skin = new Skin(),
    middle = () => [0, 0],
    place = (p) => [p[0], p[1], p[2], 0];
  yield* skin.turning(trunk, -0.635, 0.97, middle, 44, 22, [0, 0, 0, 0], place);
  yield;
  yield* skin.turning(head, 0.95, 1.196, middle, 44, 44, [0, 0, 0, 0], place);
  yield;
  // The bill is narrower than it is high, and only its end is a hook.
  const from = skin.position.length;
  skin.tube(
    [
      [1.15, 0.006, 0],
      [1.196, 0.01, 0],
      [1.244, 0.006, 0],
      [1.279, -0.012, 0],
      [1.288, -0.044, 0],
    ],
    (u) => 0.031 * (1 - u ** 1.6) ** 0.85 + 0.0008,
    24,
    18,
    [0, 0, 0, 0],
    (u, v) => [u, v, 0, 1],
  );
  skin.tube(
    [
      [1.14, -0.02, 0],
      [1.19, -0.026, 0],
      [1.236, -0.027, 0],
    ],
    (u) => 0.0185 * (1 - u ** 2) ** 0.8 + 0.0008,
    12,
    14,
    [0, 0, 0, 0],
    (u, v) => [u, v, 1, 1],
  );
  for (let i = from + 2; i < skin.position.length; i += 3) skin.position[i] *= 0.74;
  for (const s of [-1, 1])
    skin.ball([eye[0], eye[1], eye[2] * s], 0.0195, 14, 20, [0, 0, 0, s], (n) => [n[0], n[1], n[2] * s, 2]);
  const g = skin.bake();
  for (const key of ['position', 'normal']) {
    const { array } = g.attributes[key];
    for (let i = 0; i < array.length; i += 3) array.set(turned(array.slice(i, i + 3)), i);
  }
  return g;
}

// foot: where it begins, or for a wing: side, place along the wing, row. way, back: its
// frame. form: how long, how wide, group, a number of its own.
export function* plumage() {
  const rows = [],
    rng = random(77);
  const put = (foot, way, back, long, wide, group) =>
    rows.push(...foot, ...way, ...back, long, wide, group, rng());
  for (const s of [-1, 1]) {
    // The rows of the wing, from the long quills up to the small ones at the edge.
    for (const [row, n, long, wide] of [
      [0, 23, 1, 0.088],
      [1, 22, 0.52, 0.074],
      [2, 22, 0.33, 0.062],
      [3, 24, 0.19, 0.05],
      [4, 26, 0.1, 0.042],
      [-1, 22, 0.46, 0.074],
      [-2, 24, 0.22, 0.056],
      [-3, 26, 0.11, 0.042],
    ])
      for (let i = 0; i < n; i++) {
        const u = clamp((i + (row & 1 ? 0.5 : 0)) / (n - 1));
        // Short at the body, longest at the hand, a round end.
        const reach = mix(0.62, 1.34, smooth(0.05, 0.78, u)) * (1 - 0.16 * smooth(0.88, 1, u));
        put([s, u, row], [0, 0, 0], [0, 1, 0], long * reach, wide * mix(1, 1.18, u), wing);
      }
    yield;
  }
  for (let i = 0; i < train; i++) {
    const s = (2 * i) / (train - 1) - 1,
      long = 2.5 - 0.95 * s * s + 0.16 * (i % 2);
    put([0.045 * s, 0.03 - 0.02 * s * s, rump - 0.04], [0.26 * s, 0, -1], [0.1 * s, 1, 0], long, 0.1, plume);
  }
  for (let i = 0; i < fan; i++) {
    const s = (2 * i) / (fan - 1) - 1;
    put(
      [0.045 * s, 0.012 - 0.012 * abs(s), rump + 0.02],
      [0.5 * s, 0, -1],
      [-0.16 * s, 1, 0],
      0.62 - 0.24 * s * s,
      0.062,
      rudder,
    );
  }
  for (let i = 0; i < crest; i++) {
    const k = i / (crest - 1),
      s = i % 2 ? 1 : -1;
    // One behind the other from the brow to the nape, the longest in the middle.
    put(
      [0.012 * s * (i > 0), 0.064 - 0.03 * k * k, 1.105 - 0.1 * k],
      [0.1 * s * k, 0.62 - 0.5 * k, -0.8],
      [0, 0.8, 0.62 - 0.4 * k],
      0.3 + 0.32 * Math.sin(Math.PI * (0.25 + 0.6 * k)),
      0.03,
      crown,
    );
  }
  yield;
  // From the nape to the tail: long and pointed on the neck like the hackles of an eagle,
  // broad on the breast, and loose behind. The head is smooth.
  let x = 1.045,
    row = 0;
  while (x > -0.5) {
    const neck = smooth(1.02, 0.85, x) * smooth(0.18, 0.42, x),
      size = mix(mix(0.07, 0.13, smooth(1.03, 0.6, x)), 0.17, smooth(0.62, 0.1, x)) + 0.05 * neck,
      slim = mix(mix(0.36, 0.3, smooth(0, -0.4, x)), 0.17, max(neck, smooth(0.8, 0.9, x))),
      field = x > 0.93 ? head : trunk,
      girth = max(0.03, reachOf(field, x, [0, 0], 0, 0.4)[1]),
      n = round(clamp((TAU * girth) / (size * slim * 1.05), 9, 34));
    for (let j = 0; j < n; j++) {
      const a = (TAU * (j + (row & 1) * 0.5 + 0.5 * (rng() - 0.5))) / n,
        p = reachOf(field, x + (rng() - 0.5) * size * 0.2, [0, 0], a, 0.4),
        n_ = slope(field, p),
        flat = unit(along([-1, 0, 0], n_, n_[0])),
        way = unit(along(along(flat, n_, 0.1 + 0.12 * rng()), [0, rng() - 0.5, rng() - 0.5], 0.3));
      const long = size * (0.95 + 0.6 * rng());
      put(turned(along(p, n_, 0.004)), turned(way), turned(n_), long, long * slim, down);
    }
    x -= size * 0.33;
    if (row++ % 4 === 3) yield;
  }
  // The shoulders, where a wing grows out of the body.
  for (const s of [-1, 1])
    for (const y of [-1, 1])
      for (let i = 0; i < 14; i++) {
        const k = i / 13,
          p = [s * (0.06 + 0.05 * rng()), y * (0.075 + 0.03 * rng()), 0.36 - 0.42 * k];
        put(
          p,
          [s * (0.95 - 0.5 * k), 0.05 * y, -0.5 - 0.7 * k],
          [0.35 * s, y, 0],
          0.2 + 0.12 * k,
          0.052,
          down,
        );
      }
  const steps = [0, 0.05, 0.12, 0.22, 0.34, 0.46, 0.58, 0.69, 0.78, 0.85, 0.9, 0.94, 0.97, 0.99, 1],
    across = 4,
    position = [],
    index = [];
  steps.forEach((k, i) => {
    for (let j = 0; j <= across; j++) {
      position.push((2 * j) / across - 1, k, 0);
      if (!i || !j) continue;
      const a = i * (across + 1) + j;
      index.push(a, a - 1, a - across - 1, a - across - 1, a - 1, a - across - 2);
    }
  });
  const g = new T.InstancedBufferGeometry(),
    buffer = new T.InstancedInterleavedBuffer(new Float32Array(rows), 13);
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.setAttribute('foot', new T.InterleavedBufferAttribute(buffer, 3, 0));
  g.setAttribute('way', new T.InterleavedBufferAttribute(buffer, 3, 3));
  g.setAttribute('back', new T.InterleavedBufferAttribute(buffer, 3, 6));
  g.setAttribute('form', new T.InterleavedBufferAttribute(buffer, 4, 9));
  g.instanceCount = rows.length / 13;
  return g;
}
