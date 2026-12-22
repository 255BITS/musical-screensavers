// A hare. Units: the radius of its head. Seven bent lines carry it: the spine, four
// legs and two ears; the skull hangs at the end of the first. In its own space x is to
// the side, y is up from the ground and z runs forward.
import { clamp, mix, smooth, TAU } from '../random.js';
import { gradual } from '../gradual.js';
import { Coat, Room, Skin, along, bone, cross, egg, melt, reachOf, slope, unit } from './hide.js';

export const stations = 20;
export const lines = 7;
const { abs, cos, hypot, max, min, PI, pow, sin, sqrt } = Math;
const SKULL = 7;
// Matter: 0 fur, 1 inside of the ear, 2 nose, 3 eye, 4 whisker. paint.x is pale, paint.y dark.
const end = (u) => sqrt(max(0, 1 - pow(max(0, (u - 0.9) / 0.1), 2)));
const trunk = (u) =>
  (1.12 + 0.24 * sin(PI * clamp(u / 0.42)) - 0.1 * smooth(0.3, 0.55, u) - 0.42 * smooth(0.68, 1, u)) *
  sqrt(clamp(u / 0.13) * (2 - clamp(u / 0.13)));
const fore = (u) => mix(0.52, 0.2, smooth(0, 0.5, u)) * (1 + 0.35 * smooth(0.72, 0.9, u)) * end(u);
const hind = (u) => mix(1, 0.21, smooth(0.05, 0.6, u)) * (1 + 0.4 * smooth(0.72, 0.9, u)) * end(u);
const thick = [trunk, fore, fore, hind, hind];

const head = ([x, y, z]) => {
  const p = [x, y, abs(z)];
  let d = egg(p, [0, 0.05, 0], [0.92, 0.78, 0.7]);
  d = melt(d, bone(p, [0.35, -0.06, 0], [1.12, -0.24, 0], 0.5, 0.31), 0.3);
  d = melt(d, egg(p, [0.4, -0.3, 0.3], [0.45, 0.36, 0.3]), 0.2);
  d = melt(d, egg(p, [1.2, -0.3, 0.11], [0.26, 0.2, 0.17]), 0.1);
  d = melt(d, egg(p, [0.95, -0.52, 0], [0.32, 0.14, 0.17]), 0.12);
  return max(d, 0.18 - hypot(x - 0.52, y - 0.17, abs(z) - 0.74) * 0.9);
};
const axis = (x) => [mix(0, -0.27, smooth(0.3, 1.1, x)), 0];
// A long leaf, hollow towards its front.
const ear = (k) => (u, v) => {
  const a = v * TAU,
    front = max(0, cos(a)),
    w = 0.4 * pow(sin(PI * clamp(0.13 + 0.87 * pow(u, 0.8))), 0.62) + 0.004;
  return {
    p: [0, 0.34 * w * cos(a) - 0.75 * w * pow(front, 1.4), w * sin(a)],
    n: unit([0, front > 0.25 ? 0.8 : cos(a) - 0.3, sin(a) * (front > 0.25 ? -0.6 : 1)]),
    joint: [k, u, 0, 0],
    paint: [0.1, smooth(0.72, 0.86, u), u, front > 0.36 ? 1 : 0],
  };
};
const belly = (u, up) => smooth(0.05, -0.55, up) * (1 - 0.3 * smooth(0.7, 1, u));

export const hare = gradual(function* () {
  const skin = new Skin(),
    coat = new Coat(29),
    { rng } = coat;
  for (let k = 0; k < 5; k++)
    skin.grid(k ? 26 : 40, k ? 16 : 28, (u, v) => {
      const a = v * TAU,
        r = thick[k](u) * 0.97,
        flat = k ? 0.8 : 0.84;
      return {
        p: [0, r * cos(a), flat * r * sin(a)],
        n: unit([0, cos(a), sin(a) / flat]),
        joint: [k, u, 0, 0],
        paint: [k ? 0.25 * smooth(0.6, 1, u) : belly(u, cos(a)), 0, 0, 0],
      };
    });
  yield;
  skin.turned(head, -0.9, 1.45, axis, 40, 40, [SKULL, 0, 0, 0], (p) => [
    smooth(-0.15, -0.5, p[1] + 0.12 * p[0]),
    0,
    0,
    0,
  ]);
  yield;
  for (const s of [1, -1]) {
    const k = s > 0 ? 5 : 6;
    skin.grid(26, 24, ear(k));
    skin.ball([0.42, 0.15, 0.44 * s], 0.265, 20, 26, [SKULL, 0, 0, s], (n) => [n[0], n[1], n[2], 3]);
    for (let i = 0; i < 5; i++) {
      const from = [1.22 - 0.05 * (i % 3), -0.27 - 0.06 * (i % 2), 0.22 * s],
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
      p: [1.42 + 0.07 * n[0], -0.2 + 0.07 * n[1], n[2] * (0.1 + 0.04 * n[1])],
      n,
      joint: [SKULL, 0, 0, 0],
      paint: [0, 0, 0, 2],
    };
  });
  yield;

  const fur = (more) => ({ cup: -0.4, curl: -0.25, sharp: 0.75, gloss: 0.4, ...more });
  for (const [k, rows, round, size] of [
    [0, 44, 46, 0.5],
    [1, 26, 14, 0.24],
    [2, 26, 14, 0.24],
    [3, 28, 24, 0.32],
    [4, 28, 24, 0.32],
  ]) {
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < round; j++) {
        const u = clamp((i + 0.15 + 0.7 * rng()) / rows, 0.02, k ? 0.95 : 0.985),
          a = (TAU * (j + 0.5 * (i & 1) + 0.4 * (rng() - 0.5))) / round,
          r = thick[k](u),
          flat = k ? 0.8 : 0.84,
          pale = k ? 0.3 * smooth(0.6, 1, u) : belly(u, cos(a));
        coat.lay(
          [0, 0.97 * r * cos(a), 0.97 * flat * r * sin(a)],
          [k ? 1 : -1, 0, 0.35 * (rng() - 0.5)],
          [0, cos(a), sin(a)],
          size * (0.75 + 0.5 * rng()) * (1 - 0.35 * smooth(0.5, 1, u) * (k ? 1 : 0)),
          0.055,
          {
            ...fur({ lift: 0.12 + 0.14 * rng(), bend: 0.05 * (rng() - 0.5) }),
            joint: [k, u, 0.1, rng()],
            paint: [pale, 0, rng(), 0],
          },
        );
      }
    yield;
  }
  // The scut: a white puff, dark on top.
  for (let i = 0; i < 190; i++) {
    const a = TAU * i * 0.61803,
      y = 1 - (2 * (i + 0.5)) / 190,
      q = sqrt(1 - y * y),
      n = [q * cos(a), y, q * sin(a)];
    coat.put(along([-0.3, 0.75, 0], n, 0.2), unit([n[0] - 0.4, n[1] + 0.5, n[2]]), n, 0.42, 0.06, {
      ...fur({ curl: 0 }),
      joint: [0, 0, 0.05, rng()],
      paint: [1, smooth(0.35, 0.7, n[1] + 0.3 * n[0]), rng(), 0],
    });
  }
  const room = new Room(0.2);
  for (let i = 0; i < 9000; i++) {
    if (i % 300 === 299) yield;
    const x = mix(-0.86, 1.4, (i * 0.7548776662) % 1),
      p = reachOf(head, x, axis(x), TAU * ((i * 0.5698402911) % 1));
    if (hypot(p[0] - 0.46, p[1] - 0.15, abs(p[2]) - 0.55) < 0.26 || p[0] > 1.36) continue;
    const near = smooth(0, 1, p[0]);
    if (!room.take(p, mix(0.082, 0.05, near))) continue;
    const ring = smooth(0.42, 0.3, hypot(p[0] - 0.46, p[1] - 0.15, abs(p[2]) - 0.55));
    coat.lay(
      p,
      [-1, 0.5 * p[1], 0.4 * p[2]],
      slope(head, p),
      mix(0.3, 0.12, near) * (0.8 + 0.5 * rng()),
      mix(0.042, 0.024, near),
      {
        ...fur({ lift: 0.12 + 0.1 * rng() }),
        joint: [SKULL, 0, 0.03, rng()],
        paint: [max(0.75 * ring, smooth(-0.15, -0.5, p[1] + 0.12 * p[0])), 0, rng(), 0],
      },
    );
  }
  for (const k of [5, 6])
    for (let i = 0; i < 260; i++) {
      const u = 0.02 + 0.93 * rng(),
        { p, n } = ear(k)(u, 0.22 + 0.56 * rng());
      coat.lay(p, [1, 0, 0], n, 0.2, 0.03, {
        ...fur({ lift: 0.08 }),
        joint: [k, u, 0.03, rng()],
        paint: [0.1, smooth(0.72, 0.86, u), rng(), 0],
      });
    }
  yield;
  return { skin: skin.bake(), coat: coat.bake(2, 4) };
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
// A paw pushes back along the ground for a part of the cycle and swings forward for the rest.
function step(t, front, rear, lift, push) {
  const k = t - Math.floor(t);
  if (k < push) return [0.12, mix(front, rear, k / push)];
  const q = (k - push) / (1 - push);
  return [0.12 + lift * sin(PI * q) ** 0.8, mix(rear, front, q * q * (3 - 2 * q))];
}
// One bound for t from 0 to 1: at 0 stretched in the air, at .5 gathered.
export function gallop(t) {
  const long = cos(TAU * t),
    up = 3.3 + 0.36 * long,
    hip = [0, up - 0.1 + 0.33 * wave(t), -1.75 - 0.65 * long],
    chest = [0, up - 0.33 * wave(t), 1.35 + 0.65 * long],
    skull = add(chest, [0, 1.75 + 0.12 * wave(t), 1.5]);
  const spine = [
    add(hip, [0, -0.25, -1]),
    hip,
    [0, up + 0.5 - 0.35 * long, -0.3],
    chest,
    add(chest, [0, 0.75, 0.75]),
    add(skull, [0, -0.35, -0.25]),
  ];
  const legs = [];
  for (const s of [1, -1]) {
    const late = s > 0 ? 0 : 0.08,
      [y, z] = step(t + 0.94 + late, 4.7, 0.7, 1.6, 0.36),
      a = add(chest, [0.42 * s, -0.35, 0.1]),
      c = [0.36 * s, y + 0.3, z - 0.2];
    legs.push([a, knee(a, c, 1.65, 2, -1), c, [0.36 * s, y, z + 0.3]]);
  }
  for (const s of [1, -1]) {
    const late = s > 0 ? 0 : 0.07,
      [y, z] = step(t + 0.4 + late, 1.6, -4.7, 1.7, 0.42),
      a = add(hip, [0.5 * s, -0.25, 0.1]),
      c = [0.55 * s, y + 0.55, z - 1];
    legs.push([a, knee(a, c, 1.8, 2, 1), c, [0.55 * s, y, z + 0.5]]);
  }
  return { spine, legs, skull, pitch: -0.12 + 0.1 * wave(t) };
}
// Up on its haunches, to see who is there.
const seated = {
  spine: [
    [0, 0.95, -1.9],
    [0, 1.25, -1.2],
    [0, 2.4, -0.95],
    [0, 3.7, -0.45],
    [0, 4.7, -0.2],
    [0, 5.35, -0.15],
  ],
  skull: [0, 5.9, 0.1],
  pitch: 0.02,
  legs: [
    ...[1, -1].map((s) => [
      [0.45 * s, 3.6, 0],
      [0.62 * s, 2.7, 0.3],
      [0.42 * s, 2.65, 1.25],
      [0.36 * s, 2.25, 1.55],
    ]),
    ...[1, -1].map((s) => [
      [0.55 * s, 1.3, -1],
      [0.9 * s, 1.75, 0.55],
      [0.75 * s, 0.4, -1.1],
      [0.75 * s, 0.14, 1.1],
    ]),
  ],
};
// put takes for every line its points and the direction of its back. sit goes from 0 to
// 1; turn is how far it looks to us, ears how much they are laid back, flap what the wind does.
export function rig(put, { phase, sit, turn, ears, flap }) {
  const run = gallop(phase),
    blend = (a, b) => a.map((v, i) => (typeof v === 'number' ? mix(v, b[i], sit) : blend(v, b[i])));
  const spine = blend(run.spine, seated.spine),
    legs = blend(run.legs, seated.legs),
    skull = blend(run.skull, seated.skull),
    pitch = mix(run.pitch, seated.pitch, sit);
  put(0, spine, [0, 1, -1.2 * sit]);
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
        const a = lay + more;
        return place(-0.36 - l * sin(a), 0.68 + l * cos(a), s * (0.33 + 0.17 * l * (1 - 0.5 * ears)));
      };
    const face = [0, 1, 2].map((i) => 0.75 * fwd[i] + 0.6 * s * right[i] + 0.3 * up[i] * ears);
    put(
      s > 0 ? 5 : 6,
      [reach(0, 0), reach(0.9, 0), reach(1.75, 0.08 + 0.07 * flap), reach(2.6, 0.2 + 0.2 * flap)],
      face,
    );
  }
  return { skull, fwd, up };
}
