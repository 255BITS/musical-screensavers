import * as T from 'three';
import { mix, smooth } from '../random.js';

// One bay of the church, right half: x runs out from the middle, z from the
// pier at 0 to the next one at -BAY. Everything is a grid of points with a
// place on the stone (meters), a depth of the corner it sits in, and a kind.
export const BAY = 6,
  HALF = 5,
  SPRING = 11.4,
  RISE = 5.6,
  AXIS = 8.6;
export const kinds = { wall: 0, web: 1, rib: 2, pier: 3, glass: 4, aisle: 5, iron: 6, saint: 7 };
const { sqrt, sin, cos, PI, abs, max, min } = Math;

const v0 = (y) => (y > 8.4 ? 1.5 : 0);

export class Mold {
  constructor() {
    this.points = [];
    this.normals = [];
    this.mark = []; // u, v, corner, kind
    this.index = [];
  }
  // f(u, v) gives [x, y, z, s, t, corner]; the normal is toward `face`.
  grid(nu, nv, kind, f, face) {
    const first = this.points.length / 3,
      e = 1e-3;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          v = j / nv,
          p = f(u, v),
          a = f(max(0, u - e), v),
          b = f(min(1, u + e), v),
          c = f(u, max(0, v - e)),
          d = f(u, min(1, v + e));
        const n = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
          .cross(new T.Vector3(d[0] - c[0], d[1] - c[1], d[2] - c[2]))
          .normalize();
        const to = face(p, u, v);
        if (n.x * to[0] + n.y * to[1] + n.z * to[2] < 0) n.negate();
        this.points.push(p[0], p[1], p[2]);
        this.normals.push(n.x, n.y, n.z);
        this.mark.push(p[3], p[4], p[5] ?? 1, kind);
        if (i < nu && j < nv) {
          const k = first + j * (nu + 1) + i;
          this.index.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
        }
      }
  }
  build() {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('mark', new T.Float32BufferAttribute(this.mark, 4));
    g.setIndex(this.index);
    return g;
  }
}

// Height of a pointed arch, 1 in the middle and 0 at t = 1.
const R = 1.32;
export const pointed = (t, r = R) => sqrt(max(0, r * r - (abs(t) + r - 1) ** 2)) / sqrt(r * r - (r - 1) ** 2);
// A pointed arch as a line from the left foot over the tip to the right.
function arch(k, half, foot, r) {
  const t = 2 * k - 1,
    w = Math.sign(t) * (1 - (1 - abs(t)) ** 2);
  return [half * w, foot + sqrt(r * r - (r - half) ** 2) * pointed(w, r / half)];
}

// Sweep a molded bar along a line of [point, down] pairs.
function bar(m, line, steps, wide, deep, kind, round = 7) {
  const shape = [];
  for (let i = 0; i <= round; i++) {
    const a = PI * (i / round);
    // Pear: narrow at the tip, a hollow on each side.
    const s = cos(a),
      d = sin(a);
    shape.push([wide * s * (1 - 0.42 * d + 0.3 * sin(2.6 * d) * (1 - d)), deep * d ** 0.8]);
  }
  const q = new T.Vector3(),
    along = new T.Vector3(),
    down = new T.Vector3(),
    side = new T.Vector3();
  const e = 0.004;
  const at = (u, v) => {
    const [p, d] = line(u),
      [a] = line(max(0, u - e)),
      [b] = line(min(1, u + e));
    along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    down.set(...d);
    down.addScaledVector(along, -down.dot(along)).normalize();
    side.crossVectors(along, down);
    const x = v * round,
      i = min(round - 1, x | 0),
      f = x - i;
    const s = mix(shape[i][0], shape[i + 1][0], f),
      h = mix(shape[i][1], shape[i + 1][1], f);
    q.set(...p)
      .addScaledVector(side, s)
      .addScaledVector(down, h);
    return [q.x, q.y, q.z, 3 * s, u * 7, 0.45 + 0.55 * min(1, (1.4 * h) / deep), p];
  };
  m.grid(steps, round, kind, at, (p) =>
    [p[0] - p[6][0], p[1] - p[6][1], p[2] - p[6][2]].map((x, i) => x + 1e-4 * i),
  );
}

export const highAisle = { steps: 14, foot: 0.14, bend: 0.64, wall: 8.7, vault: 1.2 },
  lowAisle = { steps: 9, foot: 0.12, bend: 0.55, wall: 6.2, vault: 3.3 };
export function* bay(fine = 1, { steps, foot, bend, wall, vault } = highAisle) {
  const m = new Mold(),
    n = (x) => max(2, Math.round(x * fine));
  // A pier: a core with eight shafts, on a stepped foot, with a capital.
  const lobe = (a) => {
    const c = 0.5,
      r = 0.15,
      d = ((((a + PI / 8) % (PI / 4)) + PI / 4) % (PI / 4)) - PI / 8;
    const h = c * sin(d);
    return max(0.46, abs(h) < r ? c * cos(d) + sqrt(r * r - h * h) : 0);
  };
  const outline = [
    [-34, 1.9, 0],
    [-4, 1.9, 0],
    [-0.6, 1.9, 0.2],
    [0, 1.7, 1],
    [0.32, 1.7, 1],
    [0.36, 1.5, 0.8],
    [0.62, 1.46, 0.5],
    [0.7, 1.28, 0.2],
    [0.8, 1.3, 0.1],
    [0.9, 1.12, 0],
    [1.02, 1, 0],
    [2.6, 1, 0],
    [2.7, 1.12, 0],
    [2.82, 1.12, 0],
    [2.92, 1, 0],
    [4.6, 1, 0],
    [4.66, 1.14, 0],
    [4.74, 1.14, 0],
    [4.8, 1.02, 0],
    [5.1, 1.12, 0.1],
    [5.3, 1.36, 0.3],
    [5.36, 1.52, 0.7],
    [5.56, 1.56, 0.9],
    [5.6, 1.2, 0.5],
  ];
  m.grid(
    n(48),
    outline.length - 1,
    kinds.pier,
    (u, v) => {
      const a = u * 2 * PI,
        x = v * (outline.length - 1),
        i = min(outline.length - 2, x | 0),
        f = x - i,
        [y, s, q] = outline[i].map((o, k) => mix(o, outline[i + 1][k], f));
      // The foot is an octagon.
      const flat = 0.56 / cos(((((a + PI / 8) % (PI / 4)) + PI / 4) % (PI / 4)) - PI / 8);
      const r = s * mix(lobe(a), flat, q);
      return [
        HALF + 0.35 + r * cos(a),
        y,
        r * sin(a),
        a * 0.7,
        y,
        0.35 + 0.65 * min(1, max(0, (r / s - 0.44) / 0.2)) * min(1, 0.5 + abs(y)),
      ];
    },
    (p) => [p[0] - HALF - 0.35, 0.02, p[2]],
  );
  yield;
  // A figure of stone before the shafts, on a bracket. Its hood is empty.
  m.grid(
    n(44),
    n(44),
    kinds.saint,
    (u, v) => {
      const a = 2 * PI * u,
        front = max(0, -cos(a)),
        q = min(1, v / 0.12);
      const y = v < 0.12 ? 0.55 * (q - 1) : ((v - 0.12) / 0.88) * 2.75,
        t = y / 2.75;
      // The bracket swells up to the feet. The cloak hangs from the shoulders.
      let r =
        y < 0 ? 0.07 + 0.3 * q ** 0.5 + 0.09 * smooth(0.8, 0.95, q) : mix(0.4, 0.27, smooth(0, 0.55, t));
      const crease = 1 - abs(sin(4.5 * a + 1.3 * sin(5 * t)));
      const folds = y < 0 ? 0 : -0.1 * crease ** 2 * smooth(0.68, 0.3, t);
      if (t > 0.55) r = mix(0.27, 0.35, smooth(0.55, 0.69, t));
      if (t > 0.69) r = mix(0.35, 0.175, smooth(0.69, 0.78, t));
      if (t > 0.78)
        r =
          mix(0.175, 0.205, smooth(0.78, 0.86, t)) * sqrt(max(0, 1 - max(0, (t - 0.86) / 0.14) ** 1.7)) +
          0.002;
      const broad = 1 + 0.35 * smooth(0.5, 0.66, t) * smooth(0.79, 0.7, t);
      // Arms folded in wide sleeves that hang down.
      const arms = 0.2 * smooth(0.36, 0.5, t) * smooth(0.62, 0.52, t) * front ** 0.6;
      // The opening of the hood.
      const dx = sin(a) / 0.62,
        dy = (t - 0.86) / 0.085,
        hole = y > 0 && cos(a) < 0 ? smooth(1.05, 0.72, Math.hypot(dx, dy)) : 0;
      r = r + folds + arms;
      const bow = -0.16 * smooth(0.55, 1, t);
      return [
        HALF - 0.5 + bow + r * (1 - 1.15 * hole) * cos(a),
        5.98 + y,
        r * sin(a) * 1.05 * broad,
        a * 0.4,
        y,
        (1 - 0.97 * hole) * (1 + 7 * folds),
      ];
    },
    (p, u) => [cos(2 * PI * u), v0(p[1]), sin(2 * PI * u)],
  );
  yield;
  // The shafts that run up to the vault.
  m.grid(
    n(22),
    n(6),
    kinds.pier,
    (u, v) => {
      const a = PI * (0.5 + u),
        y = mix(5.5, SPRING + 0.4, v),
        d = u * 3 - Math.floor(min(2.999, u * 3)) - 0.5,
        r = 0.34 + 0.13 * sqrt(max(0, 0.25 - d * d)) * 2;
      const cap = 1 + 0.35 * max(0, 1 - abs(y - SPRING) * 2.2);
      return [
        HALF + 0.16 + r * cap * cos(a),
        y,
        r * cap * sin(a) * 1.15,
        a * 0.6,
        y,
        0.4 + 0.6 * sqrt(max(0, 1 - 4 * d * d)),
      ];
    },
    (p) => [p[0] - HALF - 0.4, 0, p[2]],
  );
  const mid = -BAY / 2;
  // The great arch to the aisle, and the wall above it.
  const low = (k) => arch(k, 2.22, 5.4, 3.7);
  const inward = () => [-1, 0, 0];
  m.grid(
    n(36),
    n(4),
    kinds.wall,
    (u, v) => {
      const [z, y] = low(u),
        top = 9.7;
      const edge = 0.24 * (1 - v);
      return [
        HALF + 0.12,
        mix(y + edge, top, v),
        mid + z * mix(1.1, 1.36, v),
        z,
        mix(y, top, v),
        0.55 + 0.45 * v,
      ];
    },
    inward,
  );
  // Its molding, in three rolls into the depth of the wall.
  m.grid(
    n(36),
    12,
    kinds.rib,
    (u, v) => {
      const [z, y] = low(u),
        s = v * 3,
        f = s - Math.floor(min(2.999, s)),
        step = Math.floor(min(2.999, s));
      const swell = 0.13 * sin(PI * f),
        out = 0.27 - 0.13 * step - swell * 0.55,
        t = 2 * u - 1;
      const nz = t < 0 ? -1 : 1,
        lean = min(1, abs(t) * 1.4);
      return [
        HALF - 0.02 + 0.3 * step + 0.3 * f - swell * 0.4,
        y + out * (1 - 0.55 * lean),
        mid + z + nz * out * lean,
        u * 9,
        v * 1.2,
        0.35 + 0.65 * sin(PI * f),
      ];
    },
    (p, u) => {
      const [z, y] = low(u);
      return [-0.55, 6.6 - y, -z * 0.8].map((x, i) => (i === 1 ? min(x, -0.05) : x));
    },
  );
  yield;
  // A course of stone between the floors, with a shadow below.
  bar(
    m,
    (u) => [
      [HALF + 0.12, 9.75, -BAY * u],
      [-1, -0.25, 0],
    ],
    2,
    0.16,
    0.22,
    kinds.rib,
    5,
  );
  // The window high up, in a wall that ends in the vault.
  const high = (k) => {
    if (k < 0.18) return [-1.75, mix(10.2, 12, k / 0.18)];
    if (k > 0.82) return [1.75, mix(12, 10.2, (k - 0.82) / 0.18)];
    return arch((k - 0.18) / 0.64, 1.75, 12, 3.1);
  };
  m.grid(
    n(40),
    n(3),
    kinds.wall,
    (u, v) => {
      const [z, y] = high(u);
      const a = [mid + z, y];
      const b = [
        mid + (z / 1.75) * 3,
        y < 10.9 ? mix(9.7, 10.9, (y - 10.2) / 0.7) : mix(10.9, 17.4, (y - 10.9) / 3.6),
      ];
      return [
        HALF + 0.26,
        mix(a[1], b[1], v),
        mix(a[0], b[0], v),
        mix(z, (z / 1.75) * 3, v),
        mix(a[1], b[1], v),
        0.5 + 0.5 * v,
      ];
    },
    inward,
  );
  m.grid(
    n(40),
    4,
    kinds.rib,
    (u, v) => {
      const [z, y] = high(u);
      return [
        HALF + 0.22 + 0.5 * v,
        y + 0.05 * sin(PI * 2 * v),
        mid + z * (1 + 0.05 * sin(PI * 2 * v)),
        u * 9,
        v,
        0.8 - 0.4 * v,
      ];
    },
    (p, u) => {
      const [z, y] = high(u);
      return [-0.3, 11.9 - y, -z];
    },
  );
  m.grid(
    1,
    1,
    kinds.glass,
    (u, v) => [HALF + 0.6, mix(10, 15.6, v), mid + mix(-1.9, 1.9, u), mix(-1.9, 1.9, u), mix(10, 15.6, v), 1],
    inward,
  );
  yield;
  // Four shells of the vault meet along the diagonals.
  const shell = (x, z) => [
    HALF * x + 0.1 * x,
    SPRING + RISE * max(pointed(x), pointed(z)),
    mid + (BAY / 2) * z,
  ];
  const sag = (x, z) => 0.16 * (1 - x * x) * (1 - z * z);
  const under = () => [-0.05, -1, 0];
  const k = n(12);
  for (const s of [-1, 1])
    m.grid(
      k,
      k,
      kinds.web,
      (u, v) => {
        const r = 0.001 + 0.999 * v,
          p = shell(r * u, s * r);
        return [
          p[0],
          p[1] + sag(r * u, r),
          p[2],
          p[2],
          6.5 * u * r,
          0.45 + 0.55 * min(1, 5 * (1 - u) * r + 0.1),
        ];
      },
      under,
    );
  m.grid(
    k,
    k,
    kinds.web,
    (u, v) => {
      const r = 0.001 + 0.999 * v,
        w = 2 * u - 1,
        p = shell(r, r * w);
      return [
        p[0],
        p[1] + sag(r, r * w),
        p[2],
        p[0],
        4 * w * r,
        0.45 + 0.55 * min(1, 5 * (1 - abs(w)) * r + 0.1),
      ];
    },
    under,
  );
  // Ribs: across, along both diagonals, along the ridge and at the wall.
  const rib = (f, steps, wide, deep) => bar(m, (u) => [f(u), [0, -1, 0]], n(steps), wide, deep, kinds.rib);
  const lift = (p) => (p[1] < SPRING + 1.5 ? [p[0], p[1], p[2]] : p);
  bar(
    m,
    (u) => {
      const x = cos((PI / 2) * u) ** 0.8 || 0,
        p = shell(min(1, x), 1);
      return [lift(p), [-0.9 * x, -1 + 0.5 * x, 0]];
    },
    n(18),
    0.24,
    0.46,
    kinds.rib,
  );
  for (const s of [-1, 1])
    bar(
      m,
      (u) => {
        const x = min(1, cos((PI / 2) * u) ** 0.8 || 0),
          p = shell(x, s * x);
        return [lift(p), [-0.9 * x, -1 + 0.5 * x, -0.7 * s * x]];
      },
      n(18),
      0.15,
      0.36,
      kinds.rib,
    );
  rib((u) => [0.001, SPRING + RISE + 0.12, -BAY * u], 2, 0.11, 0.24);
  rib((u) => [HALF * u, SPRING + RISE + 0.12, mid], 3, 0.09, 0.2);
  yield;
  // A boss where they meet.
  m.grid(
    10,
    4,
    kinds.rib,
    (u, v) => {
      const a = PI * u,
        r = 0.42 * sin((PI / 2) * min(1, v * 1.05));
      return [
        r * sin(a),
        SPRING + RISE - 0.42 + 0.26 * v * v,
        mid + r * cos(a),
        3 * r * sin(a),
        3 * r * cos(a),
        1 - 0.5 * v,
      ];
    },
    (p) => [p[0], -1, p[2] - mid],
  );
  // The aisle beyond the arches: an outer wall that bends over into a vault. The high
  // one has room for great windows.
  m.grid(
    n(10),
    n(steps),
    kinds.aisle,
    (u, v) => {
      const a = (PI / 2) * min(1, max(0, (v - bend) / (1 - bend))),
        z = -BAY * u;
      const x = v < bend ? 10.4 : 5.8 + 4.6 * cos(a),
        y =
          v < foot
            ? -34 * (1 - v / foot)
            : v < bend
              ? ((v - foot) / (bend - foot)) * wall
              : wall + vault * sin(a);
      return [x, y, z, z - mid, y, 0.8];
    },
    (p) => [5 - p[0] - 0.5, 4 - p[1], 0],
  );
  return m.build();
}

// Wrought iron: a band, a rod between two points, a turned stem.
export function band(m, r, y, tall, thick, n) {
  const c = [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ];
  m.grid(
    n,
    4,
    kinds.iron,
    (u, v) => {
      const a = 2 * PI * u,
        x = v * 4,
        i = min(3, x | 0),
        f = x - i;
      const s = r + thick * mix(c[i][0], c[i + 1][0], f),
        h = y + tall * mix(c[i][1], c[i + 1][1], f);
      return [s * cos(a), h, s * sin(a), a * r, h, 1];
    },
    (p, u, v) =>
      v < 0.25 || v > 0.99
        ? [-p[0], 0, -p[2]]
        : v < 0.5
          ? [0, 1, 0]
          : v < 0.75
            ? [p[0], 0, p[2]]
            : [0, -1, 0],
  );
}
export function rod(m, a, b, r, end = r) {
  const A = new T.Vector3(...a),
    B = new T.Vector3(...b),
    d = B.clone().sub(A),
    s = new T.Vector3(d.z, 0, -d.x);
  if (s.lengthSq() > 1e-6) s.normalize();
  else s.set(1, 0, 0);
  const t = s.clone().cross(d).normalize();
  m.grid(
    5,
    1,
    kinds.iron,
    (u, v) => {
      const c = 2 * PI * u,
        w = mix(r, end, v),
        q = A.clone()
          .lerp(B, v)
          .addScaledVector(s, w * cos(c))
          .addScaledVector(t, w * sin(c));
      return [q.x, q.y, q.z, u, v * d.length(), 1];
    },
    (p, u) => [
      s.x * cos(2 * PI * u) + t.x * sin(2 * PI * u),
      t.y * sin(2 * PI * u),
      s.z * cos(2 * PI * u) + t.z * sin(2 * PI * u),
    ],
  );
}
function stem(m, x, z, profile, n = 9) {
  const last = profile.length - 1;
  m.grid(
    n,
    last,
    kinds.iron,
    (u, v) => {
      const i = min(last - 1, (v * last) | 0),
        f = v * last - i,
        r = mix(profile[i][0], profile[i + 1][0], f),
        y = mix(profile[i][1], profile[i + 1][1], f);
      return [x + r * cos(2 * PI * u), y, z + r * sin(2 * PI * u), u, y, 1];
    },
    (p) => [p[0] - x, 0.02, p[2] - z],
  );
}
// A bent bar through a few points of [radius, height], standing out at angle a.
function scroll(m, a, line, r) {
  const at = ([q, y]) => [q * cos(a), y, q * sin(a)];
  for (let i = 1; i < line.length; i++) rod(m, at(line[i - 1]), at(line[i]), r);
}
const pan = (r, y) => [
  [0.01, y - 0.16],
  [0.035, y - 0.08],
  [r, y - 0.02],
  [r * 1.15, y + 0.03],
  [r * 0.8, y + 0.01],
];

// A chandelier of two hoops on chains: x, y, z around its own middle.
export const HOOP = 1.25,
  RING = 16,
  CROWN = 8;
export function hoop() {
  const m = new Mold();
  band(m, HOOP, 0, 0.17, 0.05, 48);
  band(m, HOOP * 0.5, 0.75, 0.11, 0.04, 28);
  for (let i = 0; i < RING; i++) {
    const a = (2 * PI * (i + 0.5)) / RING,
      b = (2 * PI * i) / RING,
      r = HOOP + 0.025;
    stem(m, r * cos(a), r * sin(a), pan(0.075, 0.17), 6);
    // Between the candles a leaf of iron, and a thorn below it.
    const x = r * cos(b),
      z = r * sin(b);
    rod(m, [x, 0.15, z], [x * 1.05, 0.4, z * 1.05], 0.03, 0.004);
    rod(m, [x, 0.02, z], [x * 0.97, -0.2, z * 0.97], 0.024, 0.003);
  }
  for (let i = 0; i < 6; i++) {
    const a = (PI / 3) * i,
      c = cos(a),
      s = sin(a);
    rod(m, [HOOP * c, 0.1, HOOP * s], [HOOP * 0.5 * c, 0.8, HOOP * 0.5 * s], 0.018);
    rod(m, [HOOP * 0.5 * c, 0.84, HOOP * 0.5 * s], [0, 1.9, 0], 0.014);
    scroll(
      m,
      a,
      [
        [HOOP, 0.05],
        [0.95, -0.2],
        [0.6, -0.3],
        [0.28, -0.18],
        [0.2, 0],
        [0.34, 0.08],
        [0.42, -0.03],
      ],
      0.02,
    );
  }
  chain(m, 1.8, 12);
  stem(m, 0, 0, [
    [0.005, -0.8],
    [0.05, -0.62],
    [0.13, -0.48],
    [0.05, -0.36],
    [0.2, -0.2],
    [0.07, 0],
    [0.04, 0.9],
    [0.09, 1.1],
    [0.03, 1.3],
    [0.03, 1.9],
  ]);
  return m.build();
}

// Forged links, each turned across the one before, heavy enough to read from the floor.
function chain(m, from, to) {
  const tall = 0.2,
    wide = 0.105,
    thick = 0.034;
  for (let i = 0, y = from + tall; y < to; i++, y += 2 * (tall - thick)) {
    const at = (u, v) => {
      const a = 2 * PI * u,
        b = 2 * PI * v,
        out = thick * cos(b),
        x = cos(a) * (wide + out),
        h = y + sin(a) * (tall + out),
        z = thick * sin(b);
      return i % 2 ? [z, h, x, u, h, 2] : [x, h, z, u, h, 2];
    };
    m.grid(10, 3, kinds.iron, at, (p, u) => {
      const a = 2 * PI * u,
        x = p[i % 2 ? 2 : 0] - wide * cos(a);
      return i % 2 ? [p[0], p[1] - y - tall * sin(a), x] : [x, p[1] - y - tall * sin(a), p[2]];
    });
  }
}

// A standing candelabrum: eight arms around a tall stem.
export const STAND = 0.56,
  ARMS = 8;
export function candelabrum() {
  const m = new Mold();
  stem(m, 0, 0, [
    [0.2, 0.18],
    [0.1, 0.3],
    [0.05, 0.42],
    [0.11, 0.56],
    [0.045, 0.68],
    [0.035, 1.2],
    [0.09, 1.3],
    [0.035, 1.4],
    [0.035, 1.78],
    [0.12, 1.92],
    [0.05, 2.06],
    [0.03, 2.55],
    [0.1, 2.66],
    [0.12, 2.7],
    [0.06, 2.69],
  ]);
  for (let i = 0; i < 3; i++)
    scroll(
      m,
      (2 * PI * i) / 3 + 0.4,
      [
        [0.06, 0.42],
        [0.24, 0.36],
        [0.38, 0.18],
        [0.46, 0.02],
        [0.54, 0.05],
        [0.52, 0.12],
      ],
      0.028,
    );
  band(m, STAND * 0.72, 2, 0.05, 0.025, 28);
  for (let i = 0; i < ARMS; i++) {
    const a = (2 * PI * (i + 0.5)) / ARMS;
    scroll(
      m,
      a,
      [
        [0.05, 1.5],
        [0.2, 1.42],
        [0.42, 1.55],
        [STAND, 1.85],
        [STAND, 2.2],
      ],
      0.017,
    );
    scroll(
      m,
      a,
      [
        [0.42, 1.55],
        [0.36, 1.72],
        [0.24, 1.7],
        [0.26, 1.6],
      ],
      0.012,
    );
    stem(m, STAND * cos(a), STAND * sin(a), pan(0.085, 2.24), 6);
  }
  return m.build();
}
