// A hare. Units: the radius of its head. Seven bent lines carry it: the spine, four
// legs and two ears; the skull hangs at the end of the first. In its own space x is to
// the side, y is up from the ground and z runs forward.
import * as T from 'three';
import { clamp, mix, random, smooth, TAU } from '../random.js';
import { gradual } from '../gradual.js';
import { Coat, Room, Skin, along, bone, cross, egg, melt, reachOf, slope, stride, unit } from './hide.js';

export const stations = 20;
export const lines = 7;
const { abs, cos, exp, floor, hypot, max, min, PI, pow, sin, sqrt } = Math;
const SKULL = 7;
// Matter: 0 fur, 1 inside of the ear, 2 nose, 3 eye, 4 whisker, 8 hat, 9 scarf. paint.x is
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
  dress(skin);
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
  return { skin: skin.bake(), coat: full, thin, crowd: yield* listener() };
});

// What he takes along: a white hat from the west, a scarf from the north.
function dress(skin) {
  const felt = (part) => [part, 0, 0, 8];
  skin.grid(8, 40, (u, v) => {
    const a = v * TAU,
      r = mix(0.5, 1.24, u),
      z = r * sin(a),
      x = 1.12 * r * cos(a);
    return {
      p: [0.14 + x, 0.74 + 0.42 * z * z * u - 0.1 * x * x * u, 0.94 * z],
      n: unit([0.2 * x * u, 1, -0.8 * z * u]),
      joint: [SKULL, 0, 0, 0],
      paint: felt(0),
    };
  });
  skin.grid(16, 40, (u, v) => {
    const a = v * TAU,
      side = smooth(0, 0.62, u),
      close = smooth(0.62, 1, u),
      r = mix(0.6, 0.47, side) * (1 - close),
      dent = 0.2 * exp(-((sin(a) * r) ** 2) / 0.03) * close;
    return {
      p: [0.14 + 1.12 * r * cos(a), 0.74 + 0.86 * side - dent + 0.05 * close, r * sin(a)],
      n: unit([cos(a) * (1.1 - close), 0.15 + close, sin(a) * (1.1 - close)]),
      joint: [SKULL, 0, 0, 0],
      paint: felt(u > 0.06 && u < 0.26 ? 1 : 0),
    };
  });
  const [neck, round] = [0.815, 1.02];
  skin.grid(40, 12, (u, v) => {
    const a = u * TAU,
      b = v * TAU,
      thick = 0.23 + 0.03 * sin(5 * a),
      r = round + thick * cos(b);
    return {
      p: [0.36 * sin(b) + 0.12 * cos(a), r * cos(a), 0.86 * r * sin(a)],
      n: unit([0.7 * sin(b), cos(b) * cos(a), cos(b) * sin(a)]),
      joint: [0, neck, 0, 0],
      paint: [0, u * 9, v, 9],
    };
  });
  // Two ends that fly: across, along, where they start. The shader lays them in the wind.
  for (const [from, long] of [
    [0.3, 3.4],
    [-0.12, 2.6],
  ])
    skin.grid(26, 4, (u, v) => ({
      p: [v - 0.5, long * u, from],
      n: [0, 1, 0],
      joint: [0, neck, 0, 0],
      paint: [1, long * u * 1.5, v, 9],
    }));
}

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
      way = unit(along([-1, 0.35 * p[1] - 0.2, 0.3 * p[2]], n, 0.12 + 0.6 * max(0, n[0]) + 0.14 * rng())),
      b = unit(cross(n, way)),
      long = mix(0.2, 0.12, smooth(0, 1, p[0])) * (0.75 + 0.5 * rng());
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
// A paw pushes back along the ground for a part of the cycle and swings forward for the
// rest. The last number is how far its heel is up.
function step(t, front, rear, lift, push) {
  const k = t - floor(t);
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
      [y, z, heel] = step(t + 0.94 + late, 4.4, 0.4, 1.6, 0.34),
      a = add(chest, [0.42 * s, -0.35, 0.1]),
      toe = [0.36 * s, y, z + 0.3],
      bend = 0.45 + 1.5 * heel,
      c = add(toe, [0, 0.66 * sin(bend), -0.66 * cos(bend)]);
    legs.push([a, knee(a, c, 1.65, 1.8, -1), c, toe]);
  }
  for (const s of [1, -1]) {
    const late = s > 0 ? 0 : 0.09,
      [y, z, heel] = step(t + 0.4 + late, 1.5, -3.8, 1.7, 0.42),
      a = add(hip, [0.5 * s, -0.25, 0.1]),
      toe = [0.55 * s, y, z + 0.5],
      bend = 0.24 + 1.15 * heel,
      c = add(toe, [0, 1.5 * sin(bend), -1.5 * cos(bend)]);
    legs.push([a, knee(a, c, 1.8, 2, 1), c, toe]);
  }
  return { spine, legs, skull, pitch: -0.14 + 0.13 * wave(t + 0.08) };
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
const reaching = [1, -1].map((s) => [
  [0.45 * s, 3.8, 0],
  [0.66 * s, 4.1, 1.35],
  [0.42 * s, 5.5, 2],
  [0.3 * s, 6.05, 2.15],
]);
// put takes for every line its points and the direction of its back. sit goes from 0 to
// 1, grab from its breast up to what hangs there; turn is how far it looks to us, nod how
// far up, ears how much they are laid back, flap what the wind does.
export function rig(put, { phase, sit, grab = 0, turn, nod = 0, ears, flap }) {
  const run = gallop(phase),
    mixed = (a, b, k) => a.map((v, i) => (typeof v === 'number' ? mix(v, b[i], k) : mixed(v, b[i], k))),
    blend = (a, b) => mixed(a, b, sit);
  const spine = blend(run.spine, seated.spine),
    legs = blend(run.legs, [...mixed(seated.legs.slice(0, 2), reaching, grab), ...seated.legs.slice(2)]),
    skull = blend(run.skull, seated.skull),
    pitch = mix(run.pitch, seated.pitch, sit) + nod;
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
        // They follow the bound, their tips last.
        const a = lay + more + 0.1 * l * (1 - sit) * sin(TAU * phase - 0.8 * l + 0.3 * s);
        return place(-0.38 - l * sin(a), 0.86 + l * cos(a), s * (0.42 + 0.15 * l * (1 - 0.5 * ears)));
      };
    const face = [0, 1, 2].map((i) => 0.75 * fwd[i] + 0.6 * s * right[i] + 0.3 * up[i] * ears);
    put(
      s > 0 ? 5 : 6,
      [reach(0, 0), reach(1, 0), reach(2, 0.08 + 0.07 * flap), reach(3, 0.2 + 0.2 * flap)],
      face,
    );
  }
  return { skull, fwd, up, mouth: place(1.76, -0.6, 0) };
}
