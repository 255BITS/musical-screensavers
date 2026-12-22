// A hare. Units: the radius of its head. Seven bent lines carry it: the spine, four
// legs and two ears; the skull hangs at the end of the first. In its own space x is to
// the side, y is up from the ground and z runs forward.
import { clamp, mix, random, smooth, TAU } from '../random.js';
import { gradual } from '../gradual.js';
import { Coat, Room, Skin, along, bone, cross, egg, melt, reachOf, slope, unit } from './hide.js';

export const stations = 20;
export const lines = 7;
const { abs, cos, hypot, max, min, PI, pow, sin, sqrt } = Math;
const SKULL = 7;
// Matter: 0 fur, 1 inside of the ear, 2 nose, 3 eye, 4 whisker. paint.x is pale, paint.y dark.
const end = (u) => sqrt(max(0, 1 - pow(max(0, (u - 0.9) / 0.1), 2)));
const trunk = (u) =>
  // Haunches, waist, chest, throat.
  (1.18 +
    0.36 * sin(PI * clamp(u / 0.44)) ** 1.2 +
    0.14 * sin(PI * clamp((u - 0.4) / 0.4)) -
    0.34 * smooth(0.66, 0.95, u)) *
  sqrt(clamp(u / 0.16) * (2 - clamp(u / 0.16)));
const fore = (u) => mix(0.66, 0.23, smooth(0.05, 0.55, u)) * (1 + 0.42 * smooth(0.72, 0.9, u)) * end(u);
const hind = (u) =>
  (mix(1.02, 0.26, smooth(0.16, 0.6, u)) + 0.22 * sin(PI * clamp(u / 0.4))) *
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
        joint: [k, u, 0, 0],
        // Under each paw there are pink pads.
        paint: k && u > 0.965 ? [0, 0, 0.5, 1] : [k ? 0.25 * smooth(0.6, 1, u) : belly(u, cos(a)), 0, 0, 0],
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
    skin.ball([0.42, 0.18, 0.45 * s], 0.285, 20, 26, [SKULL, 0, 0, s], (n) => [n[0], n[1], n[2], 3]);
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

  const fur = (more) => ({ cup: 0, curl: -0.3, sharp: 0.9, gloss: 0.4, ...more });
  for (const [k, rows, round, size] of [
    [0, 72, 74, 0.46],
    [1, 38, 22, 0.22],
    [2, 38, 22, 0.22],
    [3, 44, 38, 0.3],
    [4, 44, 38, 0.3],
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
          k ? 0.028 : 0.034,
          {
            ...fur({ lift: 0.08 + 0.13 * rng(), bend: 0.07 * (rng() - 0.5) }),
            joint: [k, u, 0.1, rng()],
            paint: [pale, 0, rng(), 0],
          },
        );
      }
    yield;
  }
  // The scut: a white puff, dark on top.
  for (let i = 0; i < 520; i++) {
    const a = TAU * i * 0.61803,
      y = 1 - (2 * (i + 0.5)) / 520,
      q = sqrt(1 - y * y),
      n = [q * cos(a), y, q * sin(a)];
    coat.put(along([-0.25, 0.95, 0], n, 0.3), unit([n[0] - 0.4, n[1] + 0.5, n[2]]), n, 0.42, 0.034, {
      ...fur({ curl: 0 }),
      joint: [0, 0, 0.05, rng()],
      paint: [1, 0.8 * smooth(0.62, 0.9, n[1] + 0.35 * n[0]), rng(), 0],
    });
  }
  const room = new Room(0.2);
  for (let i = 0; i < 14000; i++) {
    if (i % 300 === 299) yield;
    const x = mix(-0.84, 1.3, (i * 0.7548776662) % 1),
      p = reachOf(head, x, axis(x), TAU * ((i * 0.5698402911) % 1));
    if (hypot(p[0] - 0.46, p[1] - 0.19, abs(p[2]) - 0.56) < 0.26 || p[0] > 1.24) continue;
    const near = smooth(0, 1, p[0]);
    if (!room.take(p, mix(0.062, 0.042, near))) continue;
    const ring = smooth(0.42, 0.3, hypot(p[0] - 0.46, p[1] - 0.19, abs(p[2]) - 0.56));
    coat.lay(
      p,
      [-1, 0.5 * p[1], 0.4 * p[2]],
      slope(head, p),
      mix(0.3, 0.12, near) * (0.8 + 0.5 * rng()),
      mix(0.026, 0.017, near),
      {
        ...fur({ lift: 0.12 + 0.1 * rng() }),
        joint: [SKULL, 0, 0.03, rng()],
        paint: [max(0.55 * ring, smooth(-0.15, -0.5, p[1] + 0.12 * p[0])), 0, rng(), 0],
      },
    );
  }
  for (const k of [5, 6])
    for (let i = 0; i < 620; i++) {
      const u = 0.02 + 0.93 * rng(),
        { p, n } = ear(k)(u, 0.22 + 0.56 * rng());
      coat.lay(p, [1, 0, 0], n, 0.2, 0.02, {
        ...fur({ lift: 0.08 }),
        joint: [k, u, 0.03, rng()],
        paint: [0.1, smooth(0.72, 0.86, u), rng(), 0],
      });
    }
  yield;
  return { skin: skin.bake(), coat: coat.bake(1, 3), crowd: yield* listener() };
});

// One of the audience: a head with ears and paper glasses, on shoulders, in a seat. Its
// frame is that of the head. Matter as above, and 5 glasses, 6 coat, 7 seat.
// joint: 0 head, 1 and 2 ears, 3 body; how far along an ear.
function* listener() {
  const s = new Skin(),
    pale = (p) => smooth(-0.15, -0.5, p[1] + 0.12 * p[0]);
  yield* s.turning(head, -0.902, 1.375, axis, 24, 22, [0, 0, 0, 0], (p) => [pale(p), 0, 0, 0]);
  yield;
  for (const side of [1, -1])
    s.grid(14, 16, (u, v) => {
      const { p, n, paint } = ear(1)(u, v),
        at = 2.75 * u;
      return {
        p: [
          -0.3 + 1.05 * p[1] - 0.1 * u * u,
          0.6 + at,
          side * (0.36 + 0.2 * at * (1 - 0.12 * at)) + 1.1 * p[2],
        ],
        n: [n[1], 0.05, n[2]],
        joint: [side > 0 ? 1 : 2, u, 0, 0],
        paint,
      };
    });
  s.ball([1.3, -0.17, 0], 0.095, 8, 10, [0, 0, 0, 0], [0, 0, 0, 2]);
  // Paper glasses, bent around the face: across, up, and the two lenses.
  s.grid(18, 4, (u, v) => {
    const z = (u * 2 - 1) * 1.05;
    return {
      p: [1.18 - 0.5 * z * z, 0.24 + (v - 0.5) * 0.84, z],
      n: unit([1, 0.05, z]),
      joint: [0, 0, 0, 0],
      paint: [u * 2 - 1, v * 2 - 1, 0, 5],
    };
  });
  for (const side of [1, -1])
    s.tube(
      [
        [0.67, 0.4, 0.96 * side],
        [0.2, 0.42, 0.86 * side],
        [-0.25, 0.4, 0.74 * side],
      ],
      () => 0.035,
      5,
      5,
      [0, 0, 0, 0],
      [0, 1, 0, 5],
    );
  s.ball([-0.15, -2.25, 0], 1.45, 12, 18, [3, 0, 0, 0], [0, 0, 0, 6]);
  s.grid(12, 6, (u, v) => {
    const z = (u - 0.5) * 3.1,
      top = -1.25 - 0.7 * abs(u * 2 - 1) ** 4;
    return {
      p: [-1.5 - 0.12 * cos(z), mix(-9, top, v), z],
      n: unit([-1, v > 0.9 ? 1 : 0, z * 0.2]),
      joint: [3, 0, 0, 0],
      paint: [v, 0, 0, 7],
    };
  });
  yield;
  // Short fur, as pairs of triangles in the same mesh.
  const rng = random(41),
    room = new Room(0.2);
  for (let i = 0; i < 9000; i++) {
    if (i % 300 === 299) yield;
    const x = mix(-0.84, 1.1, (i * 0.7548776662) % 1),
      p = reachOf(head, x, axis(x), TAU * ((i * 0.5698402911) % 1));
    if (!room.take(p, 0.075) || (p[0] > 0.6 && p[1] > 0.05)) continue;
    const n = slope(head, p),
      way = unit(along([-1, 0.35 * p[1] - 0.2, 0.3 * p[2]], n, 0.22 + 0.7 * max(0, n[0]) + 0.2 * rng())),
      b = unit(cross(n, way)),
      long = mix(0.27, 0.14, smooth(0, 1, p[0])) * (0.75 + 0.5 * rng());
    s.grid(1, 1, (u, v) => ({
      p: along(along(p, way, long * u), b, (v - 0.5) * 0.05 * (1 - 0.9 * u)),
      n,
      joint: [0, 0, 0, 0],
      paint: [pale(p), 0, 0.5 + 0.5 * u, 0],
    }));
  }
  // The batch that draws them has a paint of its own.
  const g = s.bake();
  g.setAttribute('tone_', g.attributes.paint);
  g.deleteAttribute('paint');
  return g;
}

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
    up = 3.15 + 0.32 * long,
    hip = [0, up + 0.08 + 0.36 * wave(t), -1.15 - 0.5 * long],
    chest = [0, up - 0.2 - 0.34 * wave(t), 1.2 + 0.46 * long],
    skull = add(chest, [0, 1.95 + 0.12 * wave(t), 1.3]);
  const spine = [
    add(hip, [0, -0.4, -0.95]),
    hip,
    [0, up + 0.3 - 0.4 * long, 0.05],
    chest,
    add(chest, [0, 0.85, 0.62]),
    add(skull, [0, -0.35, -0.25]),
  ];
  const legs = [];
  for (const s of [1, -1]) {
    const late = s > 0 ? 0 : 0.08,
      [y, z] = step(t + 0.94 + late, 4.3, 0.5, 1.5, 0.36),
      a = add(chest, [0.42 * s, -0.35, 0.1]),
      c = [0.36 * s, y + 0.3, z - 0.2];
    legs.push([a, knee(a, c, 1.65, 2, -1), c, [0.36 * s, y, z + 0.3]]);
  }
  for (const s of [1, -1]) {
    const late = s > 0 ? 0 : 0.07,
      [y, z] = step(t + 0.4 + late, 1.5, -3.8, 1.6, 0.42),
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
