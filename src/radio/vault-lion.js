// The head of a big cat that grows on a stem: a lion, or a tiger, which is the same head in
// another coat. x is to the side, y up, z runs forward to us. Units: about half its width.
import { clamp, mix, smooth, TAU } from '../random.js';
import { Coat, Room, Skin, bone, dot, egg, melt, slope, unit } from './hide.js';

const { abs, acos, cos, hypot, max, min, PI, pow, sin, sqrt } = Math;
// Bones: 0 skull, 1 jaw, 2 and 3 ears. Matter: 0 fur, 1 ear inside, 2 nose, 3 eye, 4 whisker,
// 5 mouth, 6 tongue, 7 tooth.
const SKULL = 0,
  JAW = 1,
  EAR = 2;
export const eyeAt = [0.37, 0.2, 0.53];
export const eyeSize = 0.165;
// The nose of a lion is broad and long.
const broad = 1.36,
  high = 1.32;

export const skull = ([x, y, z]) => {
  const p = [abs(x), y, z];
  let d = egg(p, [0, 0.16, -0.1], [0.74, 0.84, 0.72]);
  // Cheekbones, set wide and low.
  d = melt(d, egg(p, [0.45, -0.2, 0.1], [0.34, 0.42, 0.4]), 0.25);
  // The long flat bridge of the nose, broad all the way up to the brow.
  d = melt(d, bone(p, [0.1, 0.5, 0.42], [0.105, -0.06, 0.92], 0.21, 0.165), 0.12);
  // The brow stands over the eyes like a roof, lower at the nose.
  d = melt(d, bone(p, [0.19, 0.37, 0.62], [0.58, 0.485, 0.33], 0.125, 0.11), 0.11);
  // Hollows for the eyes, then the deep square muzzle.
  d = max(d, 0.17 - hypot(p[0] - 0.375, (y - 0.19) * 1.12, z - 0.665) * 0.98);
  d = melt(d, egg(p, [0.1, -0.3, 0.66], [0.33, 0.3, 0.38]), 0.12);
  d = melt(d, egg(p, [0.215, -0.385, 0.87], [0.265, 0.235, 0.27]), 0.07);
  return max(d, -egg(p, [0, -0.61, 0.52], [0.21, 0.13, 0.38]));
};
const jaw = ([x, y, z]) => {
  const p = [abs(x), y, z];
  let d = egg(p, [0.05, -0.69, 0.72], [0.24, 0.2, 0.27]);
  d = melt(d, egg(p, [0.14, -0.56, 0.3], [0.27, 0.17, 0.34]), 0.14);
  return max(d, -egg(p, [0, -0.45, 0.52], [0.17, 0.1, 0.28]));
};
const nose = ([x, y, z]) => {
  const p = [abs(x) / broad, (y + 0.12) / high - 0.12, z];
  // Wide above, a point below, two nostrils.
  let d = melt(
    egg(p, [0.105, -0.095, 1.05], [0.125, 0.078, 0.075]),
    egg(p, [0, -0.165, 1.065], [0.1, 0.115, 0.07]),
    0.08,
  );
  return max(0.9 * d, -egg(p, [0.125, -0.14, 1.13], [0.042, 0.027, 0.07]));
};
// Out from the middle of a solid, in every direction, to its skin.
function reach(field, c, d, far) {
  const at = (r) => [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r];
  let r = far;
  for (let i = 0; i < 48; i++) {
    const h = field(at(r));
    if (h < 0.0012) break;
    r -= 0.85 * h;
    if (r <= 0) return at(0.001);
  }
  return at(r);
}
function* shell(skin, field, c, far, nu, nv, axis, joint, paint) {
  // The pole looks along the axis, where the rows lie close together.
  const side = [1, 0, 0],
    up = [0, axis[2], -axis[1]],
    ways = [];
  for (let i = 0; i <= nu; i++) {
    const a = PI * pow(i / nu, 1.35);
    for (let j = 0; j <= nv; j++) {
      const b = (TAU * j) / nv,
        s = sin(a),
        d = [0, 1, 2].map((k) => axis[k] * cos(a) + s * (side[k] * cos(b) + up[k] * sin(b)));
      const p = reach(field, c, d, far);
      ways.push([p, slope(field, p), typeof paint === 'function' ? paint(p) : paint]);
    }
    if (i % 5 === 4) yield;
  }
  skin.grid(nu, nv, (u, v, i, j) => {
    const [p, n, coat] = ways[i * (nv + 1) + j];
    return { p, n, joint, paint: coat };
  });
}

// What the fur looks like at a place: how pale, how dark on a lion, and the stripes of a tiger.
function coatAt([x, y, z]) {
  const s = abs(x);
  const muzzle =
    smooth(0.44, 0.3, hypot(s - 0.17, (y + 0.46) * 1.15, (z - 0.9) * 0.5)) * smooth(-0.2, -0.29, y);
  const chin = smooth(-0.48, -0.56, y) * smooth(0.2, 0.5, z);
  const under = smooth(0.15, 0.07, hypot((s - 0.37) * 0.72, y - 0.0)) * smooth(0.2, 0.4, z);
  const above = smooth(0.13, 0.05, hypot((s - 0.36) * 0.62, y - 0.47)) * smooth(0.2, 0.4, z);
  const pale = clamp(max(muzzle, chin, 0.75 * under, 0.45 * above));
  // Only the tiger has white cheeks and brows.
  const cheek = max(
    smooth(0.5, 0.3, hypot(s - 0.66, (y + 0.3) * 0.9)),
    smooth(0.2, 0.1, hypot((s - 0.33) * 0.7, y - 0.4)) * smooth(0.1, 0.3, z),
  );
  // A dark line from the corner of the eye to the lip, and the rows the whiskers grow from.
  let dark = smooth(0.05, 0.015, abs(s - mix(0.215, 0.27, smooth(0.0, -0.22, y)))) * smooth(-0.24, -0.1, y);
  dark *= smooth(0.12, 0.02, y) * smooth(0.45, 0.6, z) * 0.75;
  dark = max(dark, 0.35 * smooth(0.45, 0.8, y) * smooth(0.26, 0, s));
  for (const [a, b] of [
    [0.2, -0.33],
    [0.28, -0.32],
    [0.36, -0.305],
    [0.22, -0.4],
    [0.31, -0.395],
    [0.39, -0.38],
  ])
    dark = max(dark, 0.95 * smooth(0.028, 0.012, hypot(s - a, y - b)) * smooth(0.6, 0.7, z));
  // The seam under the nose, and the dark lips.
  dark = max(dark, smooth(0.024, 0.008, s) * smooth(-0.24, -0.28, y) * smooth(0.7, 0.8, z));
  dark = max(dark, smooth(-0.545, -0.6, y - 0.3 * s * s) * smooth(0.45, 0.6, z) * smooth(0.44, 0.36, s));
  // Stripes: chevrons on the brow, bars on the cheeks that run back to the ears.
  let bar = 0;
  const brow = smooth(0.27, 0.36, y) * smooth(0.52, 0.4, s);
  for (const [h, w, rise, end] of [
    [0.46, 0.046, 0.4, 0.22],
    [0.59, 0.056, 0.42, 0.36],
    [0.73, 0.06, 0.3, 0.42],
    [0.8, 0.05, 0.12, 0.46],
  ])
    bar = max(
      bar,
      smooth(w, w * 0.45, abs(y - h - rise * s + 0.5 * s * s)) * smooth(end, end - 0.14, s) * brow,
    );
  bar = max(bar, smooth(0.026, 0.01, s) * smooth(0.38, 0.5, y) * smooth(0.86, 0.7, y));
  const a = Math.atan2(y - 0.1, s - 0.12);
  const far = hypot(s - 0.12, y - 0.1);
  for (const [at, w, from] of [
    [0.34, 0.075, 0.42],
    [0.04, 0.085, 0.42],
    [-0.28, 0.08, 0.4],
    [-0.58, 0.075, 0.44],
    [-0.86, 0.065, 0.5],
  ]) {
    const t = clamp((far - from) / 0.5);
    bar = max(
      bar,
      smooth(1.3 * w, 0.6 * w, abs(a - at + 0.35 * t * t)) * smooth(0, 0.12, t) * (z < 0.68 ? 1 : 0),
    );
  }
  bar = clamp(bar * (1 - 0.9 * muzzle));
  return [pale, dark, bar > 0.02 ? bar : -cheek];
}
const ear = (s) => (u, v) => {
  // A round shell that opens to the front.
  const a = v * TAU,
    front = max(0, cos(a)),
    w = 0.29 * sqrt(max(0, 1 - pow(max(0, (u - 0.42) / 0.58), 2.2))) * (0.86 + 0.14 * smooth(0, 0.4, u)),
    deep = 0.2 * w * cos(a) - 0.62 * w * pow(front, 1.4) * (1 - 0.5 * u);
  const root = [0.56 * s, 0.52, 0.06],
    tall = 0.44 * u,
    out = sin(a) * w;
  return {
    p: [
      root[0] + s * tall * 0.58 + out * 0.86,
      root[1] + tall * 0.78 - s * out * 0.5,
      root[2] + deep + 0.05 * u,
    ],
    n: unit(front > 0.25 ? [0.1 * s - 0.6 * sin(a), 0.15, 0.7] : [sin(a) * 0.9, 0.1, cos(a) - 0.2]),
    joint: [EAR, 0, 0, s],
    paint: [u, front, 0, front > 0.3 ? 1 : 0],
  };
};

export function* lion(full = true) {
  const skin = new Skin(),
    size = full ? 1 : 0.52,
    q = (n) => Math.round(n * size);
  const mouth = (p) =>
    p[1] < -0.45 && egg([abs(p[0]), p[1], p[2]], [0, -0.61, 0.52], [0.21, 0.13, 0.38]) < 0.02;
  yield* shell(skin, skull, [0, 0, 0.12], 1.5, q(84), q(120), unit([0, -0.12, 1]), [SKULL, 0, 0, 0], (p) => {
    const [pale, dark, bar] = coatAt(p);
    // From afar a thin lip would only be a smear.
    return [pale, full ? dark : dark * smooth(-0.55, -0.45, p[1]), bar, mouth(p) ? 5 : 0];
  });
  yield* shell(skin, jaw, [0, -0.63, 0.42], 0.66, q(30), q(44), unit([0, -0.2, 1]), [JAW, 0, 0, 0], (p) => [
    1,
    0,
    0,
    p[1] > -0.52 || egg([abs(p[0]), p[1], p[2]], [0, -0.45, 0.52], [0.17, 0.1, 0.28]) < 0.03 ? 5 : 0,
  ]);
  yield* shell(skin, nose, [0, -0.13, 1.05], 0.4, q(30), q(40), unit([0, 0, 1]), [SKULL, 0, 0, 0], (p) => [
    p[0] / broad,
    (p[1] + 0.12) / high - 0.12,
    p[2],
    2,
  ]);
  for (const s of [1, -1]) {
    skin.grid(q(20), q(28), ear(s));
    skin.ball([eyeAt[0] * s, eyeAt[1], eyeAt[2]], eyeSize, q(26), q(34), [SKULL, 0, 0, s], (n) => [...n, 3]);
    if (!full) continue;
    // Teeth: long above, short below.
    for (const [x, y, z, l, r, part] of [
      [0.13, -0.49, 0.9, -0.15, 0.034, SKULL],
      [0.1, -0.53, 0.82, 0.09, 0.027, JAW],
      [0.03, -0.51, 0.95, -0.035, 0.018, SKULL],
      [0.07, -0.51, 0.935, -0.035, 0.018, SKULL],
    ])
      skin.tube(
        [
          [x * s, y, z],
          [x * s, y + 0.5 * l, z + 0.012],
          [x * s, y + l, z],
        ],
        (u) => r * sqrt(max(0, 1 - u ** 1.6)),
        8,
        8,
        [part, 0, 0, 0],
        (u) => [u, 0, 0, 7],
      );
    // Whiskers. On a tiger lily they are stamens, so they carry their own length.
    for (let i = 0; i < 4; i++) {
      const y = -0.32 - 0.045 * i,
        up = 0.3 - 0.2 * i;
      const from = [(0.34 + 0.02 * (i % 2)) * s, y - 0.03, 1.0 - 0.02 * i];
      skin.tube(
        [
          from,
          [from[0] + 0.42 * s, y + 0.3 * up + 0.06, 1.0],
          [from[0] + 0.85 * s, y + 0.75 * up + 0.02, 0.82],
          [from[0] + 1.2 * s, y + 1.2 * up - 0.12, 0.6],
        ],
        () => 0.0085,
        20,
        6,
        (u) => [SKULL, u, 0, i * s + 0.5 * s],
        (u) => [u, 0, 0, 4],
      );
    }
  }
  if (full)
    skin.grid(16, 16, (u, v) => {
      const a = v * TAU,
        w = 0.115 * sqrt(max(0, 1 - pow(max(0, u - 0.45) / 0.55, 2)));
      const n = [cos(a), sin(a), 0];
      return {
        p: [
          w * n[0] * (1 - 0.1 * u),
          -0.53 + 0.028 * n[1] + 0.05 * sin(PI * u) - 0.02 * abs(n[0]),
          0.36 + 0.42 * u,
        ],
        n: unit([0.5 * n[0], n[1] + 0.2, 0.3 * u]),
        joint: [JAW, u, 0, 0],
        paint: [u, n[0], n[1], 6],
      };
    });
  yield;
  if (!full) {
    // A dark throat and a tongue are all one sees from afar.
    skin.ball([0, -0.54, 0.46], 0.2, 10, 14, [JAW, 0, 0, 0], () => [0, 0, 0, 5]);
    skin.ball([0, -0.56, 0.66], 0.09, 8, 12, [JAW, 0, 0, 0], () => [0.7, 0, 0.4, 6]);
    return { skin: skin.bake() };
  }

  const coat = new Coat(17),
    { rng } = coat,
    room = new Room(0.12);
  const fur = (more) => ({ cup: -0.35, curl: -0.3, sharp: 0.8, ...more });
  const hinge = (part, dark) => [part, rng(), 0.05, dark];
  for (let i = 0; i < 44000; i++) {
    if (i % 300 === 299) yield;
    // More of them where it looks at us.
    const t = acos(1 - 2 * pow((i + 0.5) / 44000, 1.5)),
      a = i * 2.399963,
      d = [sin(t) * cos(a), sin(t) * sin(a), cos(t)],
      p = reach(skull, [0, 0, 0.12], d, 1.5),
      s = abs(p[0]);
    if (hypot(s - 0.375, (p[1] - 0.19) * 1.12, p[2] - 0.665) < 0.19 || mouth(p)) continue;
    if (p[2] > 0.8 && s < 0.34 * smooth(-0.35, -0.06, p[1]) && p[1] < 0 && p[1] > -0.3) continue;
    const near = smooth(-0.1, 0.65, p[2]),
      pad = smooth(0.3, 0.2, hypot(s - 0.17, p[1] + 0.34)) * near;
    if (!room.take(p, mix(mix(0.058, 0.0245, near), 0.021, pad))) continue;
    const n = slope(skull, p);
    // It parts along the nose, goes up over the brow, and back over the cheeks and lips.
    const up = smooth(-0.1, 0.35, p[1]),
      way = unit([
        p[0] * mix(1.6, 0.9, up) + 0.25 * Math.sign(p[0]) * pad,
        mix(-0.35, 1, up) - 0.25 * pad,
        -0.55,
      ]);
    if (abs(dot(way, n)) > 0.97) continue;
    const [pale, dark, bar] = coatAt(p);
    coat.lay(
      p,
      [way[0] + 0.25 * (rng() - 0.5), way[1] + 0.25 * (rng() - 0.5), way[2]],
      n,
      mix(mix(0.26, 0.1, near), 0.062, pad) *
        (0.75 + 0.5 * rng()) *
        (1 + 1.1 * smooth(0.5, 0.75, hypot(s, p[1] - 0.1)) * smooth(0.55, 0.3, p[2])),
      mix(mix(0.025, 0.0098, near), 0.0078, pad),
      {
        ...fur({ lift: mix(0.2, 0.12, near) + 0.12 * rng() }),
        joint: hinge(SKULL, dark),
        paint: [rng(), pale, bar, 0],
      },
    );
  }
  for (let i = 0; i < 1500; i++) {
    const t = acos(1 - 2 * ((i + 0.5) / 1500)),
      a = i * 2.399963,
      p = reach(jaw, [0, -0.63, 0.42], [sin(t) * cos(a), sin(t) * sin(a), cos(t)], 0.66);
    if (p[1] > -0.56 || !room.take([p[0], p[1] - 4, p[2]], 0.03)) continue;
    const beard = smooth(0.2, 0.05, abs(p[0])) * smooth(-0.6, -0.72, p[1]) * smooth(0.4, 0.6, p[2]);
    coat.lay(
      p,
      [p[0], -0.55 - beard, mix(-0.55, 0.05, beard)],
      slope(jaw, p),
      0.085 * (0.8 + 0.5 * rng()) * (1 + 1.6 * beard),
      0.013,
      { ...fur({ lift: 0.15 + 0.15 * beard }), joint: hinge(JAW, 0), paint: [rng(), 1, 0, 0] },
    );
  }
  yield;
  for (const s of [1, -1])
    for (let i = 0; i < 420; i++) {
      const tuft = i < 90,
        u = tuft ? 0.05 + 0.4 * rng() : 0.04 + 0.94 * sqrt(rng()),
        v = tuft ? 0.32 * (rng() - 0.5) : 0.2 + 0.6 * rng(),
        { p, n } = ear(s)(u, (v + 1) % 1);
      const rim = smooth(0.12, 0.02, min(abs(v - 0.2), abs(v - 0.8)));
      coat.lay(
        p,
        tuft ? [0.35 * s, 0.7, 0.35] : [0.5 * s, 0.85, 0.05],
        n,
        tuft ? 0.17 + 0.16 * rng() : 0.1 + 0.05 * rng(),
        0.015,
        {
          ...fur({ lift: tuft ? 0.35 : 0.12 }),
          joint: [EAR + (s < 0 ? 1 : 0), rng(), 0.05, tuft ? 0 : 0.75 * (1 - rim)],
          paint: [rng(), tuft ? 1 : 0.7 * rim, tuft || rim > 0.5 ? 0 : 1, 0],
        },
      );
    }
  yield;
  return { skin: skin.bake(), coat: coat.bake(2, 4) };
}
