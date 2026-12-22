// A cat. Units: the radius of its head. Six bent lines carry it (spine, tail and four
// legs); the skull hangs at the end of the first. In its own space x is to the side,
// y is up and z runs forward, to the bowl and to us.
import { clamp, mix, smooth, TAU } from '../random.js';
import { gradual } from '../gradual.js';
import { Coat, Room, Skin, along, bone, cross, curve, egg, melt, reachOf, slope, unit } from './hide.js';

export const stations = 24;
export const lines = 6;
const { cos, hypot, max, PI, pow, sin, sqrt } = Math;
// Hinges after the six lines.
const SKULL = 6,
  TONGUE = 7,
  EAR = 8;
// Matter: 0 fur, 1 inside of the ear, 2 nose and tongue, 3 eye, 4 whisker.
const thick = [
  (u) => mix(1.02, 0.6, smooth(0.45, 1, u)) * pow(sin(PI * mix(0.13, 0.62, u)), 0.5) * 1.05,
  (u) => 0.2 * (1 - 0.35 * u) * sqrt(max(0, 1 - pow(u, 14))),
  (u) => mix(0.4, 0.2, smooth(0, 0.6, u)) + 0.07 * smooth(0.82, 0.95, u) - 0.12 * smooth(0.97, 1, u),
  null,
  (u) => mix(0.66, 0.24, smooth(0.1, 0.8, u)) - 0.1 * smooth(0.96, 1, u),
  null,
];
thick[3] = thick[2];
thick[5] = thick[4];

const head = ([x, y, z]) => {
  const p = [x, y, Math.abs(z)];
  let d = egg(p, [0, 0.02, 0], [0.86, 0.84, 1]);
  d = melt(d, egg(p, [0.3, -0.26, 0.42], [0.5, 0.42, 0.44]), 0.3);
  d = melt(d, bone(p, [0.45, 0.1, 0], [0.84, -0.14, 0], 0.32, 0.17), 0.25);
  d = melt(d, egg(p, [0.84, -0.3, 0.15], [0.25, 0.19, 0.19]), 0.1);
  d = melt(d, egg(p, [0.72, -0.5, 0], [0.24, 0.17, 0.2]), 0.12);
  // Hollows for the eyes.
  return max(d, 0.2 - hypot(x - 0.98, y - 0.12, Math.abs(z) - 0.42) * 0.9);
};
const ear = (s) => (u, v) => {
  // A hollow leaf that opens to the front.
  const a = v * TAU,
    front = max(0, cos(a)),
    w = 0.4 * pow(1 - u, 0.85) * (1 + 0.25 * sin(PI * u)),
    c = curve(
      [
        [-0.02, 0.5, 0.56 * s],
        [-0.03, 0.88, 0.66 * s],
        [-0.02, 1.24, 0.74 * s],
        [0.02, 1.56, 0.78 * s],
      ],
      u,
    );
  const deep = 0.3 * w * cos(a) - 0.62 * w * pow(front, 1.5) * (1 - 0.4 * u);
  return {
    p: [c[0] + deep + 0.05, c[1] + 0.18 * w * sin(a) * s * -1, c[2] + w * sin(a)],
    n: unit([front > 0.25 ? 0.7 - front * 0.2 : cos(a) - 0.3, 0.1, sin(a) * (front > 0.25 ? -0.55 : 1)]),
    joint: [EAR, 0, 0, s],
    paint: [front > 0.32 ? 1 : 0, u, 0, front > 0.32 ? 1 : 0],
  };
};

export const cat = gradual(function* () {
  const skin = new Skin(),
    coat = new Coat(17),
    { rng } = coat;
  for (let k = 0; k < lines; k++)
    skin.grid(k ? 26 : 40, k ? 16 : 28, (u, v) => {
      const a = v * TAU,
        r = thick[k](u) * 0.96;
      return {
        p: [0, r * cos(a), r * sin(a)],
        n: [0, cos(a), sin(a)],
        joint: [k, u, 0, 0],
        paint: [u, cos(a), 0, 0],
      };
    });
  yield* skin.turning(
    head,
    -0.95,
    1.12,
    (x) => [mix(0, -0.25, smooth(0.3, 0.9, x)), 0],
    44,
    44,
    [SKULL, 0, 0, 0],
    (p) => [p[0], p[1], 0, 0],
  );
  yield;
  for (const s of [1, -1]) {
    skin.grid(20, 28, ear(s));
    skin.ball([0.6, 0.13, 0.4 * s], 0.285, 22, 28, [SKULL, 0, 0, s], (n) => [n[0], n[1], n[2], 3]);
    for (let i = 0; i < 6; i++) {
      const from = [0.93 - 0.05 * (i % 3), -0.26 - 0.06 * (i % 2), 0.24 * s],
        up = mix(0.34, -0.42, i / 5),
        far = 1.35 + 0.35 * sin(PI * (i / 5));
      skin.tube(
        [from, along(from, [0.06, 0.45 * up, 0.55 * s], far), along(from, [-0.2, up - 0.1, 1.02 * s], far)],
        (u) => 0.0125 * (1 - 0.85 * u),
        12,
        4,
        (u) => [SKULL, 0, 0.12 * u * u, i + s],
        [1, 0, 0, 4],
      );
    }
  }
  // The nose: a small soft triangle.
  skin.ball([1.05, -0.17, 0], 1, 12, 16, [SKULL, 0, 0, 0], [0, 0, 0, 2]);
  const { position } = skin;
  for (let i = position.length - 13 * 17 * 3; i < position.length; i += 3) {
    const y = position[i + 1] + 0.17,
      z = position[i + 2];
    position[i] = 1.02 + 0.06 * (position[i] - 1.05);
    position[i + 1] = -0.16 + 0.062 * y;
    position[i + 2] = z * (0.075 + 0.045 * y);
  }
  // The tongue curls back under itself, as a ladle.
  const lick = [
    [0.78, -0.42, 0],
    [0.98, -0.5, 0],
    [1.1, -0.66, 0],
    [1.1, -0.84, 0],
    [0.98, -0.94, 0],
  ];
  skin.grid(18, 14, (u, v) => {
    const c = curve(lick, u),
      t = unit(along(curve(lick, Math.min(1, u + 0.02)), curve(lick, max(0, u - 0.02)), -1)),
      n = [t[1], -t[0], 0],
      a = v * TAU,
      w = 0.15 * sqrt(max(0, 1 - pow(u, 6))) + 0.002;
    return {
      p: [c[0] + n[0] * 0.3 * w * cos(a), c[1] + n[1] * 0.3 * w * cos(a), w * sin(a)],
      n: unit([n[0] * cos(a), n[1] * cos(a), 0.6 * sin(a)]),
      joint: [TONGUE, u, 0, 0],
      paint: [1, u, sin(a), 2],
    };
  });
  yield;

  // Fur. On a line it lies towards the far end: rump, tip of the tail, paws.
  const fur = (more) => ({ cup: -0.4, curl: -0.25, sharp: 0.75, gloss: 0.4, ...more });
  for (const [k, rows, round, size] of [
    [0, 62, 66, 0.42],
    [1, 52, 17, 0.28],
    [2, 30, 20, 0.24],
    [3, 30, 20, 0.24],
    [4, 26, 27, 0.3],
    [5, 26, 27, 0.3],
  ]) {
    const way = k ? 1 : -1;
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < round; j++) {
        const u = clamp((i + 0.15 + 0.7 * rng()) / rows, 0, k > 1 ? 0.93 : 0.985),
          a = (TAU * (j + 0.5 * (i & 1) + 0.4 * (rng() - 0.5))) / round,
          r = thick[k](u),
          long = size * (0.75 + 0.5 * rng());
        // The chest is shaggier than the back.
        const bib = k ? 0 : smooth(0.55, 0.85, u) * smooth(0.2, -0.6, cos(a));
        coat.lay(
          [0, r * cos(a) * 0.97, r * sin(a) * 0.97],
          [way, 0, 0.35 * (rng() - 0.5)],
          [0, cos(a), sin(a)],
          long * (1 + 0.7 * bib),
          0.044 * (1 + 0.6 * bib),
          {
            ...fur({ lift: 0.12 + 0.16 * rng(), bend: 0.05 * (rng() - 0.5) }),
            joint: [k, u, 0.12, rng()],
            paint: [rng(), u, cos(a), 0],
          },
        );
      }
    yield;
  }
  const room = new Room(0.2);
  for (let i = 0; i < 14000; i++) {
    if (i % 300 === 299) yield;
    const x = mix(-0.9, 0.98, (i * 0.7548776662) % 1),
      p = reachOf(head, x, [mix(0, -0.25, smooth(0.3, 0.9, x)), 0], TAU * ((i * 0.5698402911) % 1));
    const eye = hypot(p[0] - 0.72, p[1] - 0.13, Math.abs(p[2]) - 0.44);
    if (eye < 0.25 || (p[0] > 0.96 && p[1] > -0.24)) continue;
    const near = smooth(0.1, 0.8, p[0]);
    if (!room.take(p, mix(0.072, 0.042, near))) continue;
    // It parts at the nose and streams back over the brow and the cheeks.
    const n = slope(head, p),
      d = unit([-0.75, p[1] + 0.22, 1.1 * p[2]]);
    const ruff = smooth(0.1, -0.5, p[1]) * smooth(0.55, 0.8, Math.abs(p[2]));
    coat.lay(
      p,
      d,
      n,
      mix(0.34, 0.13, near) * (0.8 + 0.5 * rng()) * (1 + 0.6 * ruff),
      mix(0.036, 0.02, near),
      {
        ...fur({ lift: 0.14 + 0.1 * rng() }),
        joint: [SKULL, 0, 0.04, rng()],
        paint: [rng(), p[0], p[1], 0],
      },
    );
  }
  for (const s of [1, -1])
    for (let i = 0; i < 230; i++) {
      const u = 0.02 + 0.9 * rng(),
        // The back of the ear, its edges, and a tuft inside.
        inside = i < 40,
        v = inside ? 0.5 * (rng() - 0.5) * 0.6 : 0.25 + 0.5 * rng();
      const { p, n } = ear(s)(inside ? 0.3 * rng() ** 2 : u, (v + 1) % 1);
      coat.lay(
        p,
        inside ? [0.5, 0.8, -0.3 * s] : [-0.1, 1, 0.1 * s],
        n,
        inside ? 0.3 + 0.35 * rng() : 0.2,
        0.026,
        {
          ...fur({ lift: inside ? 0.5 : 0.1 }),
          joint: [EAR, 0, 0.05, s],
          paint: [rng(), u, 0.5, 0],
        },
      );
    }
  yield;
  return { skin: skin.bake(), coat: coat.bake(2, 5) };
});

// Where everything is, in three moods. Feet are given for the right side.
export const poses = {
  watch: {
    rump: [0, 1.2, -5.3],
    mid: [0, 1.42, -4.2],
    chest: [0, 1.3, -3.05],
    neck: [0, 1.75, -2.5],
    head: [0, 2.2, -2.0],
    pitch: -0.5,
    fore: [0.72, 0.16, -2.15],
    hind: [1.05, 0.16, -4.1],
    curl: 0,
  },
  drink: {
    rump: [0, 1.55, -5.1],
    mid: [0, 1.5, -4.05],
    chest: [0, 1.12, -2.95],
    neck: [0, 1.12, -2.25],
    head: [0, 1.06, -1.6],
    pitch: -0.3,
    fore: [0.95, 0.16, -2.2],
    hind: [1.05, 0.16, -4.3],
    curl: 0,
  },
  sit: {
    rump: [0, 0.85, -3.75],
    mid: [0, 1.5, -3.55],
    chest: [0, 2.35, -3.05],
    neck: [0, 3.25, -2.7],
    head: [0, 3.95, -2.4],
    pitch: -0.05,
    fore: [0.4, 0.16, -2.2],
    hind: [1.12, 0.16, -2.55],
    curl: 1,
  },
};
export const blank = () => structuredClone(poses.watch);
export function lean(now, goal, k) {
  for (const key in goal)
    if (typeof goal[key] === 'number') now[key] += (goal[key] - now[key]) * k;
    else for (let i = 0; i < 3; i++) now[key][i] += (goal[key][i] - now[key][i]) * k;
}
const add = (a, b) => a.map((x, i) => x + b[i]);
// Two bones of a leg. The joint goes towards bend.
function knee(a, b, one, two, bend) {
  const d = add(
      b,
      a.map((x) => -x),
    ),
    l = Math.min(hypot(...d), one + two - 0.02),
    t = unit(d),
    k = (one * one - two * two + l * l) / (2 * l),
    off = sqrt(max(0, one * one - k * k)),
    side = unit(along(bend, t, -(bend[0] * t[0] + bend[1] * t[1] + bend[2] * t[2])));
  return along(along(a, t, k), side, off);
}
// p.paws and p.toes, if given, are the fore and the hind paws one by one, the right one first;
// p.hips is half the distance between the hips.
// put takes for every line its points and the direction of its back.
export function rig(put, p, { time, sway, breath, turn, tilt, nod }) {
  const swing = (v, k) => [v[0] + k * sin(0.8 * time) * 0.09, v[1] + 0.02 * breath, v[2]];
  const rump = p.rump,
    mid = add(p.mid, [0, 0.05 * breath, 0]),
    chest = swing(p.chest, 0.6),
    neck = swing(p.neck, 1),
    skull = add(swing(p.head, 1.2), [0.25 * sin(turn), 0.05 * nod, 0]);
  // The back of a cat that sits looks to the rear.
  put(0, [rump, mid, chest, neck, add(skull, [0, -0.25, -0.3])], [0, 1 - p.curl * 0.75, -0.25 - p.curl]);
  const wave = (i) => sway * sin(1.9 * time - 0.75 * i) * 0.13 * i;
  const up = [
      add(rump, [0, 0.1, -0.75]),
      add(rump, [0.25 + wave(1), 0.35, -1.5]),
      add(rump, [0.7 + wave(2), 1.25, -1.9]),
      add(rump, [0.75 + wave(3), 2.2, -1.7]),
      add(rump, [0.35 + wave(4), 3, -1.55]),
      add(rump, [0.6 + wave(5), 3.7, -1.6]),
    ],
    round = [
      add(rump, [0, -0.45, -0.7]),
      add(rump, [1.1, -0.62, -0.85]),
      add(rump, [1.95, -0.63, -0.1]),
      add(rump, [2.05, -0.62, 0.95]),
      add(rump, [1.5, -0.61 + 0.12 * max(0, wave(4)), 1.75]),
      add(rump, [0.62 + 0.5 * wave(3), -0.6 + 0.25 * max(0, wave(5)), 1.95]),
    ];
  put(
    1,
    up.map((v, i) => v.map((x, k) => mix(x, round[i][k], p.curl))),
    (u) => [0, 0.2 + p.curl, -1 + p.curl],
  );
  for (const s of [1, -1]) {
    const side = (v) => [v[0] * s, v[1], v[2]];
    const shoulder = add(chest, [0.52 * s, -0.25, 0.1]),
      paw = p.paws?.[s > 0 ? 0 : 1] ?? side(p.fore),
      wrist = add(paw, [0, 0.16, -0.12]),
      elbow = knee(shoulder, wrist, 0.95, 1.05, [0.35 * s, 0.1, -1]);
    put(s > 0 ? 2 : 3, [shoulder, elbow, wrist, add(paw, [0, -0.02, 0.24])], [0, 0.3, 1]);
    const hip = add(rump, [(p.hips ?? 0.62) * s, -0.05, 0.25]),
      toe = p.toes?.[s > 0 ? 0 : 1] ?? side(p.hind),
      heel = add(toe, [0, 0.1, -0.3]);
    put(
      s > 0 ? 4 : 5,
      [hip, knee(hip, heel, 0.85, 0.85, [0.5 * s, 0.35, 1]), heel, add(toe, [0, 0.0, 0.32])],
      [0, 0.8, 0.6],
    );
  }
  // The skull: forward and up.
  const a = p.pitch + 0.05 * nod,
    fwd = [sin(turn) * cos(a), sin(a), cos(turn) * cos(a)],
    over = unit([sin(tilt), 1, 0]),
    right = unit(cross(fwd, over));
  return { skull, fwd, up: cross(right, fwd) };
}
