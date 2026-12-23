import * as T from 'three';
import { TAU, random, smooth } from '../random.js';

const { sin, cos, max, min, PI } = Math;

// Rings of points joined to tubes and turned shapes. The uv says how far up a
// point is (0 at the foot, 1 at the tip) and which twig it belongs to.
class Clay {
  constructor() {
    this.at = [];
    this.out = [];
    this.uv = [];
    this.index = [];
  }
  ring(points, first) {
    const from = this.at.length / 3,
      n = points.length;
    for (const [p, out, u, v] of points) {
      this.at.push(...p);
      this.out.push(...out);
      this.uv.push(u, v);
    }
    if (!first)
      for (let i = 0; i < n - 1; i++)
        this.index.push(from + i - n, from + i, from + i - n + 1, from + i, from + i + 1, from + i - n + 1);
  }
  // A twig along a path of [x, y, z, radius, how far up].
  twig(path, sides, kin) {
    path.forEach((p, i) => {
      const a = path[max(0, i - 1)],
        b = path[min(path.length - 1, i + 1)];
      const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const e = new T.Vector3(0, 0, 1).cross(d);
      if (e.lengthSq() < 0.01) e.set(1, 0, 0);
      e.normalize();
      const f = d.clone().cross(e);
      this.ring(
        Array.from({ length: sides + 1 }, (_, k) => {
          const s = sin((k / sides) * TAU),
            c = cos((k / sides) * TAU);
          const n = [e.x * c + f.x * s, e.y * c + f.y * s, e.z * c + f.z * s];
          return [n.map((v, j) => p[j] + v * p[3]), p[3] < 0.5 * a[3] ? [d.x, d.y, d.z] : n, p[4], kin];
        }),
        i === 0,
      );
    });
  }
  // Turned on a wheel: [radius, height, how square it is].
  turned(profile, sides, [x, z] = [0, 0], kin = 0) {
    const tall = max(...profile.map((p) => p[1]));
    profile.forEach(([r, y, square = 0], i) => {
      const a = profile[max(0, i - 1)],
        b = profile[min(profile.length - 1, i + 1)];
      const long = Math.hypot(b[1] - a[1], b[0] - a[0]) || 1;
      this.ring(
        Array.from({ length: sides + 1 }, (_, k) => {
          const s = sin((k / sides) * TAU + PI / 4),
            c = cos((k / sides) * TAU + PI / 4);
          const box = 1 + square * (min(1.36, 1 / max(Math.abs(s), Math.abs(c))) - 1);
          return [
            [x + r * box * c, y, z + r * box * s],
            [((b[1] - a[1]) / long) * c, (a[0] - b[0]) / long, ((b[1] - a[1]) / long) * s],
            y / tall,
            kin,
          ];
        }),
        i === 0,
      );
    });
  }
  done() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.at, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.out, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    return g;
  }
}

// A sea fan: it forks and forks again in one plane, across the current. It
// takes a while to grow, so it does so limb by limb.
export function* fan(seed) {
  const rng = random(seed),
    clay = new Clay();
  const grow = (x, y, z, angle, long, level) => {
    const path = [],
      kin = rng(),
      bend = 0.5 * (rng() - 0.5) - 0.12 * angle;
    const thick = (k) => 0.009 + 0.03 * (1 - k) ** 2;
    for (let i = 0; i < 4; i++) {
      const up = min(1, Math.hypot(x, y));
      path.push([x, y, z, thick(up), up]);
      if (i === 3) break;
      angle += bend / 3;
      x += (long / 3) * sin(angle);
      y += (long / 3) * cos(angle);
      z += 0.02 * (rng() - 0.5);
    }
    const end = Math.hypot(x / 0.95, y);
    if (level > 6 || end > 0.93) path.at(-1)[3] *= 0.6;
    clay.twig(path, 3, kin);
    if (level > 6 || end > 0.93) return;
    const open = 0.27 + 0.2 * rng();
    grow(x, y, z, angle + open, long * (0.8 + 0.16 * rng()), level + 1);
    grow(x, y, z, angle - open, long * (0.8 + 0.16 * rng()), level + 1);
  };
  clay.twig(
    [
      [0, -0.05, 0, 0.075, 0],
      [0, 0.03, 0, 0.05, 0],
      [0, 0.1, 0, 0.045, 0.1],
    ],
    6,
    0.5,
  );
  for (const a of [-1.05, -0.38, 0.3, 1]) {
    grow(0, 0.07, 0, a, 0.19, 0);
    yield;
  }
  return clay.done();
}

// Stag's horn coral: a bush of blunt arms with pale tips.
export function horns(seed) {
  const rng = random(seed),
    clay = new Clay();
  const grow = (p, d, long, r, level) => {
    const path = [];
    for (let i = 0; i < 4; i++) {
      const k = i / 3;
      path.push([...p, r * (1 - 0.3 * k), min(1, (level + k) / 3.4)]);
      if (i === 3) break;
      d = [d[0] + 0.24 * (rng() - 0.5), d[1] + 0.17, d[2] + 0.24 * (rng() - 0.5)];
      const n = Math.hypot(...d);
      d = d.map((v) => v / n);
      p = p.map((v, j) => v + (long / 3) * d[j]);
    }
    const kids = level > 2 ? 0 : level === 2 ? 1 + Math.floor(2 * rng()) : 2 + Math.floor(1.4 * rng());
    if (!kids) {
      // A rounded end.
      const tip = path.at(-1);
      for (const [f, s] of [
        [0.5, 0.86],
        [0.9, 0.45],
        [1, 0.02],
      ])
        path.push([...p.map((v, j) => v + f * tip[3] * d[j]), tip[3] * s, 1]);
    }
    clay.twig(path, 7, rng());
    const spin = rng() * TAU;
    for (let i = 0; i < kids; i++) {
      const a = spin + (i / kids) * TAU;
      grow(
        p,
        [d[0] + 0.75 * cos(a), d[1] + 0.1, d[2] + 0.75 * sin(a)],
        long * (0.72 + 0.2 * rng()),
        r * 0.72,
        level + 1,
      );
    }
  };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5 * rng(),
      lean = i ? 0.75 : 0.1;
    grow([0.1 * cos(a), -0.05, 0.1 * sin(a)], [lean * cos(a), 1, lean * sin(a)], 0.36, 0.085, 0);
  }
  return clay.done();
}

// A family of tube sponges on one foot.
export function pipes(seed) {
  const rng = random(seed),
    clay = new Clay();
  for (let i = 0; i < 6; i++) {
    const a = 2.4 * i,
      far = 0.17 * Math.sqrt(i),
      tall = 1 - 0.11 * i + 0.12 * rng(),
      r = 0.105 + 0.03 * rng();
    const wall = [];
    for (let k = 0; k <= 9; k++)
      wall.push([r * (0.62 + 0.5 * (k / 9) ** 1.6 + 0.05 * sin(k * 2.3 + i)), (tall * k) / 9 - 0.03]);
    const lip = r * 1.12;
    wall.push(
      [lip * 1.02, tall + 0.012],
      [lip * 0.92, tall + 0.022],
      [lip * 0.8, tall],
      [lip * 0.7, tall * 0.8],
      [0.01, tall * 0.6],
    );
    clay.turned(wall, 14, [far * cos(a), far * sin(a)], i);
  }
  return clay.done();
}

// A column one unit thick at the foot of the shaft: plinth, two rolls, the
// shaft, a bell of leaves and a square slab.
export const columnTall = 7.4;
export function column() {
  const clay = new Clay();
  const p = [
    [0, 0, 1],
    [0.8, 0, 1],
    [0.8, 0, 1],
    [0.8, 0.2, 1],
    [0.8, 0.2, 1],
  ];
  for (let i = 0; i <= 6; i++) p.push([0.62 + 0.13 * sin((i / 6) * PI), 0.2 + 0.2 * (i / 6)]);
  for (let i = 0; i <= 4; i++) p.push([0.54 + 0.07 * sin((i / 4) * PI), 0.43 + 0.13 * (i / 4)]);
  for (let i = 0; i <= 22; i++) p.push([0.5 - 0.09 * (i / 22) ** 1.7, 0.6 + (5.55 * i) / 22]);
  for (let i = 0; i <= 4; i++) p.push([0.42 + 0.05 * sin((i / 4) * PI), 6.17 + 0.1 * (i / 4)]);
  for (let i = 0; i <= 8; i++) p.push([0.41 + 0.33 * (i / 8) ** 2.2, 6.3 + 0.75 * (i / 8)]);
  p.push([0.72, 7.08, 1], [0.72, 7.08, 1], [0.8, 7.2, 1], [0.8, 7.4, 1], [0.8, 7.4, 1], [0, 7.4, 1]);
  clay.turned(p, 32);
  return clay.done();
}

// Half a ring of stone. x: along the arch, y: around its section.
export function arch() {
  return new T.PlaneGeometry(1, 1, 36, 12);
}

export function amphora() {
  const clay = new Clay();
  const p = [];
  for (let i = 0; i <= 18; i++) {
    const k = i / 18;
    p.push([0.05 + 0.36 * sin(PI * k ** 0.72) ** 0.9 + 0.09 * smooth(0.86, 1, k), k * 1.05]);
  }
  p.push([0.17, 1.12], [0.19, 1.15], [0.12, 1.15], [0.09, 1.0], [0.01, 0.9]);
  clay.turned(p, 26);
  for (const s of [-1, 1])
    clay.twig(
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * PI;
        return [
          s * (0.13 + 0.2 * sin(a) + 0.12 * (i / 8)),
          1.08 - 0.32 * (i / 8) + 0.05 * sin(a),
          0,
          0.03,
          0.8,
        ];
      }),
      6,
      0,
    );
  return clay.done();
}
