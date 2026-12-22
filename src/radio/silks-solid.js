// Heads, and what else the ribbon is wound on. Over a face every turn meets the next one
// exactly, so that it is calm and whole. Everywhere else there is air between the turns.
import { TAU, clamp, mix, smooth } from '../random.js';
import { cut, egg, join, rod } from './sculpt.js';
import { Limb, add, cross, dot, unit } from './silks-path.js';

const { sin, cos, max, abs, PI } = Math;
// From the frame of a head to the stage: turned to a side, and tipped up or down.
export const placed =
  ({ at, size, turn, tip = 0 }) =>
  ([x, y, z]) => {
    const u = y * cos(tip) - z * sin(tip),
      d = z * cos(tip) + y * sin(tip);
    return [
      at[0] + size * (x * cos(turn) - d * sin(turn)),
      at[1] + size * u,
      at[2] + size * (d * cos(turn) + x * sin(turn)),
    ];
  };
// A pale of 2 and more means that the turns close and no hem is seen.
export const closed = (tone, pale = 0) => [tone, 2 + pale];
// A tone of its own: dark hair.
export const dark = 1.25;

// How far the skin is from a point inside.
function reach(solid, [x, y, z], [a, b, c], far) {
  let r = far;
  for (let i = 0; i < 30; i++) {
    const d = solid(x + r * a, y + r * b, z + r * c);
    r -= 0.8 * d;
    if (d < 0.001 || r < 0.004) break;
  }
  return max(0.004, r);
}
const across = (a, b) => dot(a, b) / Math.max(1e-6, dot(b, b)) ** 0.5;
// Turns over a surface whose hems meet. What it hangs by tells instead how the skin bends
// over to the next turn on either side, so that no turn is seen in the light.
export function* wind(to, surface, turns, per, { dye, from = 0, till = 1 }) {
  const n = turns * per,
    half = (0.5 * (till - from)) / turns,
    start = to.size,
    faces = [];
  for (let i = 0; i <= n; i++) {
    const v = mix(from, till, i / n),
      a = (TAU * i) / per,
      one = surface(v - half, a),
      two = surface(v + half, a),
      p = one.p.map((x, j) => 0.5 * (x + two.p[j])),
      w = one.p.map((x, j) => 0.5 * (two.p[j] - x)),
      way = add(surface(v, a + 0.05).p, surface(v, a - 0.05).p, -1),
      face = unit(cross(way, w)),
      // Its right side looks out.
      flip = dot(face, add(p, add(one.c, two.c), -0.5)) < 0 ? -1 : 1;
    faces.push(face.map((x) => x * flip));
    to.dyed(...(dye.call ? dye(v) : dye));
    to.push(
      p,
      w.map((x) => x * flip),
      1,
    );
    if (i % 160 === 159) yield;
  }
  for (let i = 0; i <= n; i++) {
    if (to.dye[start + i][1] < 2) continue;
    const w = to.wide[start + i],
      bend = (j) => (j < 0 || j > n ? 0 : clamp(0.5 * across(faces[j], w), -0.6, 0.6)),
      up = i + per <= n && dot(add(to.at[start + i + per], to.at[start + i], -1), w) > 0 ? per : -per,
      kind = to.kind[start + i];
    kind[0] = bend(i + up);
    kind[4] = 0.5 + 0.8 * bend(i - up);
  }
}

// The head of the dancer: x to her left, y up, z ahead. An egg with a brow, a small nose, a
// soft mouth and a chin, on a long neck.
function doll(x, y, z) {
  x = abs(x);
  let d = egg(x, y, z, 0, 0.42, -0.12, 0.64, 0.7, 0.78);
  d = join(d, egg(x, y, z, 0, 0.1, 0.16, 0.5, 0.78, 0.52), 0.24);
  d = join(d, egg(x, y, z, 0, -0.56, 0.45, 0.16, 0.13, 0.15), 0.26);
  d = join(d, egg(x, y, z, 0.24, -0.08, 0.4, 0.2, 0.2, 0.2), 0.2);
  if (z > 0.2) {
    d = join(d, rod(x, y, z, [0, 0.26, 0.63], [0, -0.03, 0.79], 0.035, 0.052), 0.15);
    d = join(d, egg(x, y, z, 0, -0.32, 0.63, 0.13, 0.085, 0.085), 0.1);
  }
  return join(d, rod(x, y, z, [0, -0.3, -0.2], [0, -1.9, -0.17], 0.235, 0.265), 0.24);
}
const heart = [0, 0.3, -0.12],
  bun = unit([0, 0.6, -0.8]),
  fore = [0, 0.8, 0.6],
  brow = 0.7;
function face(v, a) {
  const y = mix(-1.75, 1.12, clamp(v)),
    o = [0, y, -0.16 * smooth(0.0, -0.8, y)],
    d = [cos(a), 0, sin(a)];
  return { p: add(o, d, reach(doll, o, d, 1.3)), c: o };
}
// The hair from the bun to the hairline: high over the brow, low at the ears, high at the nape.
function hair(v, a) {
  const far = (1.88 + 0.175 * cos(a) - 0.19 * cos(2 * a)) * clamp(v),
    round = [sin(a), fore[1] * cos(a), fore[2] * cos(a)],
    d = bun.map((x, i) => x * cos(far) + round[i] * sin(far));
  return { p: add(heart, d, reach(doll, heart, d, 1.3) + mix(0.07, 0.035, smooth(0.6, 1, v))), c: heart };
}
// stand takes a point from her frame to the stage, where her head has that size.
export function* dollHead(to, stand, size, skin) {
  const seated = (surface) => (v, a) => {
    const { p, c } = surface(v, a);
    return { p: stand(p), c: stand(c) };
  };
  // The hair is first: she is never seen without it.
  to.hop(stand(add(heart, bun, 0.7)));
  yield* wind(to, seated(hair), 13, 56, { dye: closed(dark), from: 0.01, till: 1.05 });
  // The bun: a ball of bright ribbon, and a bow under it.
  const ball = add(heart, bun, 0.98),
    side = [1, 0, 0],
    up = cross(bun, side);
  to.hop(stand(ball), [stand(heart)]);
  to.dyed(0.98, 0);
  to.coil(
    seated((v, a) => {
      const t = PI * v,
        out = add(
          add(
            bun.map((x) => -x * cos(t)),
            side,
            sin(t) * cos(a),
          ),
          up,
          sin(t) * sin(a),
        );
      return { p: add(ball, out, 0.31), c: ball };
    }),
    5,
    40,
    { from: 0.02, till: 0.98, cover: 1.04 },
  );
  const knot = add(heart, bun, 0.74);
  for (const s of [-1, 1]) {
    to.hop(stand(knot), [stand(ball)]);
    to.dyed(0.55, 0);
    to.lay(
      (u) => {
        const q = 0.5 - 0.5 * cos(TAU * u),
          o = sin(TAU * u);
        return stand([s * (0.1 + 0.62 * q), knot[1] + 0.16 * o - 0.2 * q, knot[2] - 0.05 - 0.22 * q]);
      },
      36,
      () => stand([0, 0, -1]).map((x, i) => (stand([0, 0, 0])[i] - x) / size),
      () => 0.1 * size,
    );
  }
  to.hop(stand([0, 1.1, 0]));
  yield* wind(to, seated(face), 24, 56, { dye: closed(...skin), from: 1, till: 0.08 });
}

// The head of the cat, in the same frame: broad, with full cheeks and a short muzzle.
function puss(x, y, z) {
  x = abs(x);
  let d = egg(x, y, z, 0, 0.06, -0.05, 0.95, 0.8, 0.84);
  d = join(d, egg(x, y, z, 0.44, -0.3, 0.22, 0.46, 0.4, 0.46), 0.25);
  d = join(d, egg(x, y, z, 0.13, -0.32, 0.74, 0.2, 0.16, 0.18), 0.14);
  d = join(d, egg(x, y, z, 0, -0.5, 0.6, 0.18, 0.13, 0.18), 0.14);
  return join(d, egg(x, y, z, 0, -0.17, 0.84, 0.1, 0.07, 0.1), 0.12);
}
export function* catHead(to, stand, size, { coat, mark, cream }) {
  const mid = (y) => [0, y, 0.12 * smooth(0, -0.6, y)];
  const surface = (v, a) => {
    const o = mid(mix(0.855, -0.7, clamp(v))),
      d = [cos(a), 0, sin(a)];
    return { p: stand(add(o, d, reach(puss, o, d, 1.4))), c: stand(o) };
  };
  to.hop(stand([0, 0.7, 0]));
  yield* wind(to, surface, 24, 72, { dye: closed(coat), from: 0, till: 1 });
  // Two ears, wound to a point.
  for (const s of [-1, 1]) {
    const ear = new Limb(
      [
        [0.46 * s, 0.5, 0],
        [0.6 * s, 0.86, 0.02],
        [0.72 * s, 1.32, 0.0],
      ].map(stand),
      [
        [0, 0.36 * size, 0.2 * size],
        [0.4, 0.27 * size, 0.13 * size],
        [1, 0.01, 0.01],
      ],
    );
    to.hop(ear.frame(0.02).c, [stand([0, 0.3, 0])]);
    to.coil((v, a) => ear.at(v, a), 6, 36, {
      from: 0.02,
      till: 0.99,
      cover: 0.76,
      dye: (v) => [v > 0.6 ? mark : coat, 0],
    });
  }
  // Whiskers, there and back.
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const root = [0.27 * s, -0.27 - 0.06 * i, 0.82],
        far = [0.85 * s, 0.14 - 0.17 * i, 0.0];
      to.hop(stand(root), [stand([0, -0.2, 0.3])]);
      to.dyed(...cream);
      to.lay(
        (u) => {
          const q = sin(PI * u);
          return stand(add(add(root, far, q), [0, -0.16, 0], q * q));
        },
        22,
        () => [0.2, 0.3, 1],
        () => 0.012,
      );
    }
  to.hop(stand([0, -0.5, 0]), [stand([0, -0.2, 0.2])]);
}

// The head of the horse: x from the poll to the nose, y out of its brow, z to the side.
export function steed(x, y, z) {
  z = abs(z);
  let d = egg(x, y, z, 0.12, -0.01, 0, 0.2, 0.17, 0.14);
  d = join(d, egg(x, y, z, 0.26, -0.13, 0.03, 0.24, 0.215, 0.1), 0.12);
  d = join(d, rod(x, y, z, [0.24, 0.0, 0], [0.74, -0.045, 0], 0.13, 0.082), 0.1);
  d = join(d, egg(x, y, z, 0.84, -0.06, 0, 0.125, 0.1, 0.088), 0.08);
  d = join(d, egg(x, y, z, 0.8, -0.14, 0, 0.075, 0.045, 0.045), 0.05);
  d = join(d, egg(x, y, z, 0.29, 0.055, 0.095, 0.08, 0.045, 0.045), 0.06);
  if (x > 0.65) {
    d = join(d, egg(x, y, z, 0.885, -0.015, 0.058, 0.05, 0.036, 0.03), 0.05);
    d = cut(d, rod(x, y, z, [0.8, -0.115, 0.1], [0.98, -0.1, 0.04], 0.008), 0.025);
  }
  return d;
}
export const muzzle = (v, a, off = 0) => {
  // Short steps where it is blunt.
  const k = clamp(v),
    x = mix(-0.075, 0.966, k + 0.07 * sin(TAU * k)),
    o = [x, -0.055 - 0.03 * smooth(0.1, 0.3, x) * smooth(0.6, 0.35, x), 0],
    d = [0, cos(a), sin(a)];
  return { p: add(o, d, reach(steed, o, d, 0.6) + off), c: o };
};

// A leg as a limb with a hoof, closed below, that stands flat on the floor.
export const hoofed = (limb) => (v, a) => {
  const { p, c } = limb.at(v, a),
    k = smooth(1.045, 1, v),
    [x, y, z] = v > 1 ? c.map((q, i) => mix(q, p[i], k)) : p;
  return { p: [x, max(0.03, y), z], c: limb.frame(clamp(v) - 0.03).c };
};
