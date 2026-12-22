// A long dragon of the eastern kind. Units: the body is 1 thick at its widest and
// 52 long. x runs forward along the spine, the skull lies ahead of 0, y is up.
import { mix, smooth, TAU } from '../random.js';
import { gradual } from '../gradual.js';
import { Coat, Room, Skin, along, bone, cross, curve, egg, melt, reachOf, slope, unit } from './hide.js';

export const long = 52;
const { cos, max, PI, pow, sin } = Math;
// Parts: 0 body, 1 skull, 2 jaw, 3 leg, 4 streaming hair and whiskers of the head.
// Matter: 0 hide, 1 horn, 2 mouth, 3 eye.
export const girth = (x) => {
  const s = -x;
  return mix(0.8, 1, smooth(0, 9, s)) * (s < 24 ? 1 : 0.06 + 0.94 * (1 - pow((s - 24) / 28, 1.7)));
};
const mouth = (x) => -0.42 + 0.05 * (x - 2) + 0.16 * smooth(3.4, 4.9, x) - 0.12 * smooth(2, 0.6, x);
const skull = ([x, y, z]) => {
  const p = [x, y, Math.abs(z)];
  let d = egg(p, [0.35, 0.3, 0], [1.75, 1.08, 1.05]);
  d = melt(d, bone(p, [1.6, 0.12, 0.12], [4.35, -0.02, 0.2], 0.66, 0.44), 0.5);
  d = melt(d, egg(p, [4.55, 0.12, 0.12], [0.62, 0.5, 0.56]), 0.25);
  d = melt(d, egg(p, [4.62, 0.44, 0.34], [0.36, 0.27, 0.26]), 0.16);
  d = melt(d, bone(p, [0.7, 1.06, 0.78], [2.5, 0.8, 0.5], 0.3, 0.17), 0.22);
  d = melt(d, egg(p, [0.4, -0.35, 0.8], [1.05, 0.7, 0.46]), 0.35);
  d = melt(d, bone(p, [2.5, 0.0, 0.5], [4.2, -0.18, 0.46], 0.26, 0.2), 0.2);
  // The sockets, then the cut of the mouth.
  d = max(d, 0.42 - Math.hypot(x - 1.82, y - 0.52, Math.abs(z) - 1.0));
  const cut = mouth(x) - y;
  return x > 0.75 ? max(d, cut) : max(d, cut - (0.75 - x) * 1.4);
};
const jaw = ([x, y, z]) => {
  const p = [x, y, Math.abs(z)];
  let d = bone(p, [0.5, -0.72, 0.38], [3.9, -0.86, 0.12], 0.5, 0.3);
  d = melt(d, egg(p, [3.95, -0.8, 0], [0.55, 0.34, 0.42]), 0.25);
  d = melt(d, bone(p, [0.2, -0.6, 0.6], [1.6, -0.72, 0.5], 0.42, 0.3), 0.3);
  return max(d, y - mouth(x) + 0.03);
};
// Half as wide as the lips are at x.
const lips = (field, x, side) => {
  const y = mouth(x) + (field === skull ? 0.03 : -0.06);
  let z = 1.4;
  while (z > 0.02 && field([x, y, z]) > 0) z -= 0.01;
  return [x, y, side * z];
};

export const dragon = gradual(function* () {
  const skin = new Skin(),
    coat = new Coat(31);
  const body = [0, 0, 0, 0],
    head = [0, 1, 0, 0],
    chin = [0, 2, 0, 0];
  const { rng } = coat;
  const tone = (y, gold = 0, light = 1) => [smooth(0.7, -0.75, y), gold, light * (0.82 + 0.36 * rng()), 0];

  skin.grid(230, 20, (u, v) => {
    const x = -long * u,
      r = girth(x) * 0.93,
      a = v * TAU,
      y = cos(a),
      z = sin(a);
    return {
      p: [x, r * y * (y < 0 ? 0.92 : 1.04), r * z * 0.92],
      n: [0, y, z],
      joint: [x, 0, 0, 0],
      paint: [y, 0, 1, 0],
    };
  });
  yield;
  skin.turned(
    skull,
    -0.95,
    5.25,
    (x) => [mix(0.2, 0.05, smooth(0, 3, x)), 0],
    60,
    40,
    head,
    (p) => [p[1], 0, 0.8, p[1] < mouth(p[0]) + 0.02 && p[0] > 0.8 ? 2 : 0],
  );
  yield;
  skin.turned(
    jaw,
    -0.1,
    4.55,
    (x) => [mouth(x) - 0.2, 0],
    40,
    28,
    chin,
    (p) => [p[1], 0.6, 0.9, p[1] > mouth(p[0]) - 0.09 ? 2 : 0],
  );
  yield;
  // Tongue: rolled, with a raised tip.
  skin.tube(
    [
      [0.9, -0.62, 0],
      [2, -0.6, 0],
      [3, -0.62, 0],
      [3.7, -0.52, 0],
      [4.2, -0.42, 0],
    ],
    (u) => 0.2 * (1 - 0.72 * u) * (u > 0.97 ? 0.3 : 1),
    16,
    10,
    [0, 2, 0.5, 0],
    [0, 0, 1.7, 2],
  );
  for (const s of [1, -1]) {
    skin.ball([1.82, 0.5, s * 0.64], 0.42, 18, 24, head, (n) => [n[0], n[1], n[2], 3]);
    // Antlers with three tines, and an ear below them.
    const beam = [
      [0.1, 0.95, 0.5 * s],
      [-0.9, 1.75, 0.8 * s],
      [-2.2, 2.25, 1.02 * s],
      [-3.6, 2.5, 1.2 * s],
      [-4.9, 3.2, 1.15 * s],
    ];
    const horn = (points, thick, n = 22) =>
      skin.tube(
        points,
        (u) => thick * pow(1 - u, 0.62) * (0.93 + 0.07 * sin(u * 34)) + 0.004,
        n,
        9,
        head,
        (u) => [u, 0, 1, 1],
      );
    horn(beam, 0.24, 34);
    for (const [u, rise, back, size] of [
      [0.24, 1.35, -0.1, 0.15],
      [0.5, 1.45, -0.55, 0.14],
      [0.72, -0.75, -1.25, 0.1],
    ]) {
      const from = curve(beam, u);
      horn(
        [from, along(from, [back * 0.3, rise * 0.6, 0.1 * s], 1), along(from, [back, rise, 0.02 * s], 1)],
        size,
        12,
      );
    }
    // Whiskers, longer than the head.
    skin.tube(
      [
        [4.35, 0.12, 0.6 * s],
        [4.6, 0.35, 1.3 * s],
        [3.7, 0.5, 2.1 * s],
        [1.6, 0.1, 2.5 * s],
        [-1.2, 0.35, 2.7 * s],
        [-4.2, -0.2, 2.6 * s],
        [-7, 0.2, 2.5 * s],
      ],
      (u) => 0.085 * pow(1 - u, 0.6) + 0.008,
      52,
      6,
      (u) => [0, 4, 1.5 * u * u, 1.7 * s],
      [0, 1, 1.25, 0],
    );
  }
  yield;
  // Legs with four claws. Bones are held back, as when swimming.
  for (const x of [-10.5, -30])
    for (const s of [1, -1]) {
      const joint = [x, 3, 0, s],
        g = girth(x);
      const line = [
        [x + 0.5, -0.1, 0.55 * s * g],
        [x + 0.2, -0.75, 1.1 * s * g],
        [x - 0.9, -1.55, 1.35 * s],
        [x - 0.1, -2.3, 1.45 * s],
        [x + 0.75, -2.62, 1.5 * s],
      ];
      const thick = (u) => mix(0.62, 0.23, smooth(0, 0.62, u)) + 0.09 * smooth(0.78, 1, u);
      skin.tube(line, thick, 26, 12, joint, [0, 0, 1, 0]);
      for (let i = 0; i < 15; i++)
        for (let j = 0; j < 11; j++) {
          const u = 0.05 + (0.9 * (i + 0.5 * (j & 1))) / 15,
            a = (TAU * j) / 11;
          const c = curve(line, u),
            t = unit(along(curve(line, u + 0.02), c, -1)),
            side = unit(cross(t, [0, 0, 1])),
            n = unit(side.map((v, k) => v * cos(a) + cross(t, side)[k] * sin(a)));
          coat.lay(along(c, n, thick(u) * 0.96), t, n, 0.6 * thick(u) + 0.24, 0.3 * thick(u) + 0.06, {
            joint,
            paint: tone(0.1, u > 0.7 ? 0.5 : 0),
            gloss: 0.8,
            cup: -0.6,
            curl: -0.4,
            sharp: 0.3,
          });
        }
      // Claws: tubes, or they look like leaves.
      const paw = line.at(-1);
      for (let i = 0; i < 4; i++) {
        const a = i === 3 ? PI : mix(-0.75, 0.75, i / 2),
          d = [cos(a), 0, sin(a)];
        const knuckle = along(paw, d, 0.42);
        skin.tube(
          [paw, along(knuckle, [0, 0.16, 0], 1), along(knuckle, along([0, -0.1, 0], d, 0.3), 1)],
          (u) => 0.2 - 0.08 * u,
          6,
          8,
          joint,
          [0, 0.4, 1, 0],
        );
        skin.tube(
          [
            along(knuckle, d, 0.2),
            along(along(knuckle, d, 0.62), [0, 0, 0], 1),
            along(along(knuckle, d, 0.88), [0, -0.42, 0], 1),
          ],
          (u) => 0.13 * pow(1 - u, 0.6) + 0.004,
          8,
          7,
          joint,
          [0.9, 0, 1, 1],
        );
      }
      // A flame at the elbow.
      for (let i = 0; i < 7; i++)
        coat.put(
          [x - 0.7, -1.4 + 0.1 * i, 1.3 * s],
          [-1, 0.5 - 0.17 * i, 0.12 * s],
          [0, 0, s],
          1.5 - 0.1 * Math.abs(i - 3),
          0.2,
          {
            joint: [x, 3, 0.6, s],
            paint: [0, 0.9, 1, 1],
            curl: 0.4,
            sharp: 0.8,
            gloss: 0.3,
          },
        );
    }
  yield;
  // Scales of the body, in rows like roof tiles. The belly has plates of its own.
  let x = 0.4,
    row = 0;
  while (x > -long + 0.8) {
    const g = girth(x),
      n = 15;
    for (let j = 0; j < n; j++) {
      const a = mix(-2.25, 2.25, (j + (row & 1 ? 0.5 : 0)) / n);
      const y = cos(a),
        z = sin(a);
      coat.lay([x, g * y * 0.97, g * z * 0.86], [-1, 0, 0], [0, y, z], 0.86 * g + 0.05, 0.31 * g, {
        joint: [x, 0, 0, 0],
        paint: tone(y, 0.12 * smooth(0.4, -0.6, y)),
        lift: 0.17,
        cup: -0.55,
        curl: -0.35,
        sharp: 0.22,
        gloss: 0.9,
      });
    }
    x -= 0.42 * g + 0.02;
    row++;
    if (row % 40 === 0) yield;
  }
  // The crest: a low flame on every vertebra.
  for (let s = 1.2, i = 0; s < long - 1; i++) {
    const g = girth(-s),
      tall = (0.95 + 0.25 * (i % 2)) * g + 0.12;
    coat.put([-s + 0.2, 0.86 * g, 0], [-1.15, 1, 0], [0, 0, 1], tall * 1.35, 0.34 * g + 0.04, {
      joint: [-s, 0, 0.12, 0],
      paint: [0.5, 0.3 + 0.3 * (i % 2), 1, 1],
      cup: 0,
      curl: 0.35,
      sharp: 0.7,
      gloss: 0.5,
    });
    s += 0.62 * g + 0.05;
  }
  // The end of the tail is a flame too.
  for (let i = 0; i < 15; i++) {
    const a = mix(-0.8, 0.8, i / 14);
    coat.put([-long + 0.7, 0, 0], [-cos(a), sin(a), 0.1 * sin(9 * a)], [0, 0, 1], 3.1 - 1.5 * a * a, 0.22, {
      joint: [-long + 0.5, 0, 0.8, 0],
      paint: [0, 0.5 + 0.5 * (i % 2), 1, 1],
      curl: 0.5 * a,
      sharp: 0.8,
      gloss: 0.3,
    });
  }
  yield;
  // The head: small scales on the snout, larger ones to the back.
  const room = new Room(0.4);
  for (let i = 0; i < 5200; i++) {
    const u = (i * 0.7548776662) % 1,
      a = TAU * ((i * 0.5698402911) % 1),
      hx = mix(-0.9, 5.1, u);
    const low = i % 4 === 0,
      field = low ? jaw : skull;
    if (low && hx > 4.4) continue;
    const p = reachOf(field, hx, [low ? mouth(hx) - 0.25 : 0.1, 0], a);
    const cut = p[1] - mouth(p[0]);
    if (low ? cut > -0.12 : cut < 0.09 && p[0] > 0.7) continue;
    if (Math.hypot(p[0] - 1.82, p[1] - 0.52, Math.abs(p[2]) - 0.85) < 0.5) continue;
    const size = mix(0.42, 0.15, smooth(-0.4, 4, p[0]));
    if (!room.take(p, size * 0.72)) continue;
    const n = slope(field, p);
    coat.lay(p, [-1, 0.06, 0.1 * Math.sign(p[2])], n, size * 1.5, size * 0.56, {
      joint: low ? chin : head,
      paint: tone(
        low ? -0.6 : p[1],
        low
          ? 0.55
          : 0.3 * smooth(2.6, 4.8, p[0]) +
              0.25 * smooth(2.4, 1.3, Math.abs(p[0] - 1.8) + Math.abs(p[1] - 0.5) * 2),
      ),
      up: 0.045,
      lift: 0.13,
      cup: -0.55,
      curl: -0.4,
      sharp: 0.25,
      gloss: 0.95,
    });
    if (i % 900 === 899) yield;
  }
  yield;
  for (const s of [1, -1]) {
    // Lips, teeth and four fangs.
    for (const [field, joint, dir] of [
      [skull, head, 1],
      [jaw, chin, -1],
    ])
      for (let i = 0; i < 24; i++) {
        const lx = mix(1, field === skull ? 4.9 : 4.25, i / 23),
          [, ly, lz] = lips(field, lx, s);
        const n = unit([0.15, 0.35 * dir, s]);
        coat.lay([lx, ly + 0.07 * dir, lz * 1.02], [-1, 0, 0], n, 0.36, 0.105, {
          joint,
          paint: [0, 1, 1.05, 0],
          lift: 0.05,
          up: 0.03,
          cup: -0.7,
          sharp: 0.1,
          gloss: 0.8,
        });
        if (i % 2) continue;
        const fang = i === 20 ? 0.78 : i === 14 && dir > 0 ? 0.5 : 0.24;
        const q = [lx, ly + 0.05 * dir, lz * 0.9];
        skin.tube(
          [
            q,
            along(q, [0.02, -fang * 0.6 * dir, 0.05 * s], 1),
            along(q, [-0.12 * fang, -fang * dir, 0.02 * s], 1),
          ],
          (u) => (0.05 + 0.07 * fang) * pow(1 - u, 0.7) + 0.003,
          5,
          6,
          joint,
          [0.95, 0, 1.25, 1],
        );
      }
    // Brow: heavy lids that rise to the back, and a ring around the eye.
    for (let i = 0; i < 18; i++) {
      const a = (TAU * i) / 18,
        c = [1.82 + 0.43 * cos(a), 0.5 + 0.4 * sin(a), 0];
      c[2] = s * (0.86 - 0.12 * cos(a));
      coat.put(c, [cos(a) - 0.3, sin(a), -0.15 * s], [0.35 * cos(a), 0.35 * sin(a), s], 0.32, 0.12, {
        joint: head,
        paint: [0.2, sin(a) > 0 ? 0.15 : 0.9, 0.7, 0],
        cup: -0.6,
        curl: -0.5,
        gloss: 0.8,
      });
    }
    for (let i = 0; i < 9; i++) {
      const f = i / 8,
        from = [mix(2.55, 0.6, f), 0.93 + 0.24 * sin(PI * (0.2 + 0.6 * f)), s * mix(0.5, 0.92, f)];
      coat.put(from, [-1, 0.5 + 0.3 * f, 0.45 * s], [0.2, 0.7, 0.7 * s], 0.75 + 0.75 * f, 0.2, {
        joint: [0, 4, 0.12, s],
        paint: [0, 0.8, 1.15, 1],
        cup: -0.6,
        curl: 0.25,
        sharp: 0.7,
        gloss: 0.6,
      });
    }
    // Beard under the jaw and a frill behind it.
    for (let i = 0; i < 11; i++) {
      const f = i / 10;
      coat.put(
        [mix(3.4, 0.2, f), -1.1 + 0.1 * f, s * mix(0.16, 0.6, f)],
        [-0.9, -0.85, 0.25 * s],
        [0, -0.2, s],
        1.1 + 0.8 * f,
        0.15,
        {
          joint: [0, 2, 0.5, s],
          paint: [0, 0.75, 1, 1],
          curl: -0.5,
          sharp: 0.85,
          gloss: 0.25,
        },
      );
    }
  }
  // The mane: collars of long locks that stream back.
  for (let ring = 0; ring < 6; ring++)
    for (let j = 0; j < 21; j++) {
      const a = mix(-2.6, 2.6, (j + 0.5 * (ring & 1)) / 20.5) + 0.1 * (rng() - 0.5),
        y = cos(a),
        z = sin(a),
        out = mix(0.62, 0.3, ring / 5) + 0.12 * rng();
      coat.put(
        [-0.2 - 0.62 * ring, 0.1 + 0.95 * y, 0.93 * z],
        [-1, out * y - 0.1, out * z],
        [0.4, y, z],
        2.6 + 1.7 * rng() + 0.5 * smooth(0, -1, y),
        0.17 + 0.05 * rng(),
        {
          joint: [0, 4, 0.5, j + 0.37 * ring],
          paint: [0.25 + 0.75 * rng(), 0.18 + 0.5 * rng() * (ring & 1), 0.85 + 0.4 * rng(), 1],
          cup: -0.7,
          curl: 0.55 * (rng() - 0.35),
          bend: 0.7 * (rng() - 0.5),
          sharp: 0.7,
          gloss: 0.4,
        },
      );
    }
  yield;
  return { skin: skin.bake(), coat: coat.bake(2, 7) };
});
export const headLength = 4.9;
