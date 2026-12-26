// A hare. Units: the radius of its head. Seven bent lines carry it: the spine, four
// legs and two ears; the skull hangs at the end of the first. In its own space x is to
// the side, y is up from the ground and z runs forward.
import * as T from 'three';
import { clamp, mix, smooth, TAU } from '../random.js';
import { gradual } from '../gradual.js';
import { Coat, Room, Skin, along, bone, cross, egg, melt, reachOf, slope, stride, unit } from './hide.js';

export const stations = 20;
export const lines = 7;
const { abs, cos, floor, hypot, max, min, PI, pow, sin, sqrt } = Math;
const SKULL = 7;
// Matter: 0 fur, 1 inside of the ear, 2 nose, 3 eye, 4 whisker. paint.x is
// pale, paint.y dark.
const end = (u) => sqrt(max(0, 1 - pow(max(0, (u - 0.9) / 0.1), 2)));
const trunk = (u) =>
  // Haunches, waist, chest, throat.
  (1.16 +
    0.42 * sin(PI * clamp(u / 0.44)) ** 1.2 +
    0.2 * sin(PI * clamp((u - 0.42) / 0.42)) -
    0.34 * smooth(0.66, 0.95, u)) *
  sqrt(clamp(u / 0.16) * (2 - clamp(u / 0.16)));
const fore = (u) => mix(0.74, 0.22, smooth(0.02, 0.5, u)) * (1 + 0.42 * smooth(0.72, 0.9, u)) * end(u);
const hind = (u) =>
  (mix(1.06, 0.25, smooth(0.14, 0.62, u)) + 0.26 * sin(PI * clamp(u / 0.4))) *
  (1 + 0.45 * smooth(0.7, 0.88, u)) *
  end(u);
const thick = [trunk, fore, fore, hind, hind];

const head = ([x, y, z]) => {
  const p = [x, y, abs(z)];
  let d = egg(p, [-0.02, 0.06, 0], [0.88, 0.82, 0.74]);
  d = melt(d, bone(p, [0.35, -0.08, 0], [0.98, -0.2, 0], 0.52, 0.33), 0.3);
  // Round cheeks, two pads under the nose, a small chin.
  d = melt(d, egg(p, [0.34, -0.3, 0.32], [0.5, 0.4, 0.36]), 0.22);
  d = melt(d, egg(p, [1.1, -0.28, 0.13], [0.26, 0.21, 0.19]), 0.09);
  d = melt(d, egg(p, [0.88, -0.5, 0], [0.3, 0.15, 0.18]), 0.12);
  return max(d, 0.18 - hypot(x - 0.5, y - 0.2, abs(z) - 0.76) * 0.9);
};
const axis = (x) => [mix(0, -0.27, smooth(0.3, 1.1, x)), 0];
// A long leaf, hollow towards its front.
const ear = (k) => (u, v) => {
  const a = v * TAU,
    front = max(0, cos(a)),
    w = 0.5 * pow(sin(PI * clamp(0.13 + 0.87 * pow(u, 0.8))), 0.62) + 0.004;
  return {
    p: [0, 0.34 * w * cos(a) - 0.56 * w * pow(front, 1.4), w * sin(a)],
    n: unit([0, front > 0.25 ? 0.8 : cos(a) - 0.3, sin(a) * (front > 0.25 ? -0.6 : 1)]),
    joint: [k, u, 0, 0],
    paint: [0.1, smooth(0.72, 0.86, u), u, front > 0.36 ? 1 : 0],
  };
};
// A little soot along the spine.
const back = (k, up) => (k ? 0 : 0.2 * smooth(0.55, 1, up));
const belly = (u, up) => smooth(0.05, -0.55, up) * (1 - 0.3 * smooth(0.7, 1, u));

export const hare = gradual(function* () {
  const skin = new Skin(),
    coat = new Coat(29),
    { rng } = coat;
  for (let k = 0; k < 5; k++) {
    skin.grid(k ? 26 : 40, k ? 16 : 28, (u, v) => {
      const a = v * TAU,
        r = thick[k](u) * 0.97,
        flat = k ? 0.8 : 0.84;
      return {
        p: [0, r * cos(a), flat * r * sin(a)],
        n: unit([0, cos(a), sin(a) / flat]),
        // The last number is for the grain of the fur.
        joint: [k, u, 0, v],
        // Under each paw there are pink pads.
        paint:
          k && u > 0.965
            ? [0, 0, 0.5, 1]
            : [k ? 0.25 * smooth(0.6, 1, u) : belly(u, cos(a)), back(k, cos(a)), 0, 0],
      };
    });
    yield;
  }
  yield* skin.turning(head, -0.902, 1.375, axis, 40, 40, [SKULL, 0, 0, 0], (p) => [
    smooth(-0.15, -0.5, p[1] + 0.12 * p[0]),
    0,
    0,
    0,
  ]);
  yield;
  for (const s of [1, -1]) {
    const k = s > 0 ? 5 : 6;
    skin.grid(26, 24, ear(k));
    skin.ball([0.42, 0.18, 0.52 * s], 0.205, 20, 26, [SKULL, 0, 0, s], (n) => [n[0], n[1], n[2], 3]);
    for (let i = 0; i < 5; i++) {
      const from = [1.14 - 0.05 * (i % 3), -0.27 - 0.06 * (i % 2), 0.22 * s],
        up = mix(0.3, -0.4, i / 4);
      skin.tube(
        [from, along(from, [-0.05, 0.45 * up, 0.6], s > 0 ? 1.1 : 0), along(from, [-0.4, up - 0.1, s], 1.35)],
        (u) => 0.0125 * (1 - 0.85 * u),
        10,
        4,
        (u) => [SKULL, 0, 0.1 * u * u, i + s],
        [1, 0, 0, 4],
      );
    }
  }
  skin.grid(10, 14, (u, v) => {
    const a = u * PI,
      n = [cos(a), sin(a) * cos(v * TAU), sin(a) * sin(v * TAU)];
    return {
      p: [1.29 + 0.07 * n[0], -0.17 + 0.075 * n[1], n[2] * (0.115 + 0.05 * n[1])],
      n,
      joint: [SKULL, 0, 0, 0],
      paint: [0, 0, 0, 2],
    };
  });
  yield;

  const fur = (more) => ({ cup: 0, curl: -0.25, sharp: 0.8, gloss: 0.4, ...more });
  for (const [k, rows, round, size] of [
    [0, 104, 112, 0.36],
    [1, 56, 30, 0.19],
    [2, 56, 30, 0.19],
    [3, 62, 52, 0.25],
    [4, 62, 52, 0.25],
  ]) {
    for (let i = 0; i < rows; i++) {
      if (i % 12 === 11) yield;
      for (let j = 0; j < round; j++) {
        const u = clamp((i + 0.15 + 0.7 * rng()) / rows, 0.02, k ? 0.95 : 0.985),
          a = (TAU * (j + 0.5 * (i & 1) + 0.4 * (rng() - 0.5))) / round,
          r = thick[k](u),
          flat = k ? 0.8 : 0.84,
          pale = k ? 0.3 * smooth(0.6, 1, u) : belly(u, cos(a));
        coat.lay(
          [0, 0.97 * r * cos(a), 0.97 * flat * r * sin(a)],
          [k ? 1 : -1, 0, 0.24 * (rng() - 0.5)],
          [0, cos(a), sin(a)],
          size * (0.75 + 0.5 * rng()) * (1 - 0.35 * smooth(0.5, 1, u) * (k ? 1 : 0)),
          k ? 0.015 : 0.018,
          {
            ...fur({ lift: 0.05 + 0.09 * rng(), bend: 0.05 * (rng() - 0.5) }),
            joint: [k, u, 0.1, rng()],
            paint: [pale, back(k, cos(a)), rng(), 0],
          },
        );
      }
    }
    yield;
  }
  // The scut: a white puff, dark on top.
  for (let i = 0; i < 520; i++) {
    const a = TAU * i * 0.61803,
      y = 1 - (2 * (i + 0.5)) / 520,
      q = sqrt(1 - y * y),
      n = [q * cos(a), y, q * sin(a)];
    coat.put(along([-0.25, 0.95, 0], n, 0.3), unit([n[0] - 0.4, n[1] + 0.5, n[2]]), n, 0.42, 0.024, {
      ...fur({ curl: 0 }),
      joint: [0, 0, 0.05, rng()],
      paint: [1, 0.8 * smooth(0.62, 0.9, n[1] + 0.35 * n[0]), rng(), 0],
    });
  }
  const room = new Room(0.2);
  for (let i = 0; i < 26000; i++) {
    if (i % 300 === 299) yield;
    const x = mix(-0.84, 1.3, (i * 0.7548776662) % 1),
      p = reachOf(head, x, axis(x), TAU * ((i * 0.5698402911) % 1));
    if (hypot(p[0] - 0.46, p[1] - 0.19, abs(p[2]) - 0.56) < 0.26 || p[0] > 1.24) continue;
    const near = smooth(0, 1, p[0]);
    if (!room.take(p, mix(0.047, 0.034, near))) continue;
    const ring = smooth(0.42, 0.3, hypot(p[0] - 0.46, p[1] - 0.19, abs(p[2]) - 0.56));
    coat.lay(
      p,
      [-1, 0.5 * p[1], 0.4 * p[2]],
      slope(head, p),
      mix(0.25, 0.1, near) * (0.8 + 0.5 * rng()),
      mix(0.016, 0.011, near),
      {
        ...fur({ lift: 0.07 + 0.09 * rng() }),
        joint: [SKULL, 0, 0.03, rng()],
        paint: [max(0.55 * ring, smooth(-0.15, -0.5, p[1] + 0.12 * p[0])), 0, rng(), 0],
      },
    );
  }
  for (const k of [5, 6])
    for (let i = 0; i < 1100; i++) {
      const u = 0.02 + 0.93 * rng(),
        { p, n } = ear(k)(u, 0.22 + 0.56 * rng());
      coat.lay(p, [1, 0, 0], n, 0.16, 0.013, {
        ...fur({ lift: 0.08 }),
        joint: [k, u, 0.03, rng()],
        paint: [0.1, smooth(0.72, 0.86, u), rng(), 0],
      });
    }
  yield;
  // Mixed, so that the first few thousand are a thinner coat for those who are further away.
  const { rows } = coat;
  for (let i = rows.length / stride - 1; i > 0; i--) {
    if (i % 4000 === 0) yield;
    const j = floor(rng() * (i + 1)) * stride;
    for (let k = 0, a = i * stride; k < stride; k++) {
      const v = rows[a + k];
      rows[a + k] = rows[j + k];
      rows[j + k] = v;
    }
  }
  const full = coat.bake(1, 3),
    thin = new T.InstancedBufferGeometry();
  thin.index = full.index;
  for (const name in full.attributes) thin.setAttribute(name, full.attributes[name]);
  thin.instanceCount = floor(full.instanceCount * 0.42);
  return { skin: skin.bake(), coat: full, thin };
});

const wave = (t) => sin(TAU * t);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
// Two bones of a leg in the plane of the run. bend tells to which side the knee goes.
function knee(a, b, one, two, bend) {
  const y = b[1] - a[1],
    z = b[2] - a[2],
    l = hypot(y, z) || 1,
    d = min(l, one + two - 0.03),
    k = (one * one - two * two + d * d) / (2 * d),
    off = bend * sqrt(max(0, one * one - k * k));
  return [mix(a[0], b[0], 0.5), a[1] + (y * k + z * off) / l, a[2] + (z * k - y * off) / l];
}
// Both pairs of paws travel at the speed of the ground while planted.
// The longer hind feet push for a larger fraction of the same stride.
export const bound = 12.5;
function step(t, front, rear, lift) {
  const k = t - floor(t),
    push = (front - rear) / bound;
  if (k < push) {
    const q = k / push;
    return [0.12, mix(front, rear, q), -0.35 * smooth(0.2, 0, q) + smooth(0.4, 1, q)];
  }
  const q = (k - push) / (1 - push);
  return [
    0.12 + lift * sin(PI * q) ** 0.8,
    mix(rear, front, q * q * (3 - 2 * q)),
    mix(1, -0.35, smooth(0.3, 0.95, q)),
  ];
}
// One bound for t from 0 to 1: at 0 stretched in the air, at .5 gathered.
export function gallop(t) {
  const long = cos(TAU * t),
    up = 3.2 + 0.34 * long,
    hip = [0, up + 0.06 + 0.42 * wave(t), -1.15 - 0.62 * long],
    chest = [0, up - 0.22 - 0.4 * wave(t), 1.2 + 0.56 * long],
    // The head keeps still while the body works.
    skull = add(chest, [0, 1.95 + 0.34 * wave(t) - 0.1 * long, 1.34 - 0.12 * long]);
  const spine = [
    add(hip, [0, -0.45 + 0.2 * long, -0.95]),
    hip,
    [0, up + 0.42 - 0.56 * long, 0.05],
    chest,
    add(chest, [0, 0.85, 0.62]),
    add(skull, [0, -0.35, -0.25]),
  ];
  const legs = [];
  for (const s of [1, -1]) {
    const late = s > 0 ? 0 : 0.13,
      [y, z, heel] = step(t + 0.94 + late, 4.4, 0.4, 1.6),
      a = add(chest, [0.42 * s, -0.35, 0.1]),
      toe = [0.36 * s, y, z + 0.3],
      bend = 0.45 + 1.5 * heel,
      c = add(toe, [0, 0.66 * sin(bend), -0.66 * cos(bend)]);
    legs.push([a, knee(a, c, 1.65, 1.8, -1), c, toe]);
  }
  for (const s of [1, -1]) {
    const late = s > 0 ? 0 : 0.09,
      [y, z, heel] = step(t + 0.4 + late, 1.5, -3.8, 1.7),
      a = add(hip, [0.5 * s, -0.25, 0.1]),
      toe = [0.55 * s, y, z + 0.5],
      bend = 0.24 + 1.15 * heel,
      c = add(toe, [0, 1.5 * sin(bend), -1.5 * cos(bend)]);
    legs.push([a, knee(a, c, 1.8, 2, 1), c, toe]);
  }
  return { spine, legs, skull, pitch: -0.14 + 0.13 * wave(t + 0.08) };
}
// Bend the seven lines of the coat to the current stride.
export function rig(put, { phase, turn, ears, flap }) {
  const { spine, legs, skull, pitch } = gallop(phase);
  put(0, spine, [0, 1, 0]);
  legs.forEach((points, i) => put(i + 1, points, [0, 0.25, i < 2 ? -1 : 1]));
  const fwd = [-sin(turn) * cos(pitch), sin(pitch), cos(turn) * cos(pitch)],
    right = unit(cross(fwd, [0, 1, 0])),
    up = cross(right, fwd);
  const place = (x, y, z) =>
    add(
      skull,
      [0, 1, 2].map((i) => fwd[i] * x + up[i] * y + right[i] * z),
    );
  for (const s of [1, -1]) {
    const lay = ears + 0.12 * flap * (s > 0 ? 1 : 0.7),
      reach = (l, more) => {
        // They follow the bound, their tips last.
        const a = lay + more + 0.1 * l * sin(TAU * phase - 0.8 * l + 0.3 * s);
        return place(-0.38 - l * sin(a), 0.86 + l * cos(a), s * (0.42 + 0.15 * l * (1 - 0.5 * ears)));
      };
    const face = [0, 1, 2].map((i) => 0.75 * fwd[i] + 0.6 * s * right[i] + 0.3 * up[i] * ears);
    put(
      s > 0 ? 5 : 6,
      [reach(0, 0), reach(1, 0), reach(2, 0.08 + 0.07 * flap), reach(3, 0.2 + 0.2 * flap)],
      face,
    );
  }
  return { skull, fwd, up };
}
