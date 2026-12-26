// The three miniatures of the bubbles, built from bent sheets with colored
// corners: a galleon, a village in the snow and an island in the clouds.
import * as T from 'three';
import { TAU, clamp, mix } from '../random.js';

const { sin, cos, abs, sqrt, max, min, PI, sign } = Math;
const pigments = new Map();
const ink = (hex) => {
  if (!pigments.has(hex)) pigments.set(hex, new T.Color(hex).toArray());
  return pigments.get(hex);
};
const blend = (a, b, k) => [0, 1, 2].map((i) => mix(a[i], b[i], k));
const add = (a, b, k = 1) => [0, 1, 2].map((i) => a[i] + k * b[i]);

// How a part moves, for the shader.
export const parts = { still: 0, sail: 1, flag: 2, leaf: 3, leaper: 4 };

// Collects sheets into one mesh. `glow` is 0, or the voice that lights it.
class Clay {
  place = new T.Matrix4();
  position = [];
  normal = [];
  tint = [];
  kind = [];
  index = [];
  with(x, y, z, yaw, scale, build) {
    const before = this.place.clone();
    this.place
      .multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z))
      .scale(new T.Vector3(scale, scale, scale));
    build();
    this.place = before;
  }
  sheet(at, nu, nv, color, { glow = 0, part = 0, sway = () => 0 } = {}) {
    const first = this.position.length / 3,
      p = new T.Vector3(),
      a = new T.Vector3(),
      b = new T.Vector3();
    const point = (v, x, y) => v.fromArray(at(x, y)).applyMatrix4(this.place);
    const e = 1e-3;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          v = j / nv;
        point(p, u, v);
        const x = clamp(u, 2 * e, 1 - 2 * e),
          y = clamp(v, 2 * e, 1 - 2 * e);
        const du = point(new T.Vector3(), x + e, y).sub(point(a, x - e, y));
        const dv = point(new T.Vector3(), x, y + e).sub(point(b, x, y - e));
        du.cross(dv).normalize();
        this.position.push(p.x, p.y, p.z);
        this.normal.push(du.x, du.y, du.z);
        this.tint.push(...(typeof color === 'function' ? color(u, v, p) : color));
        this.kind.push(glow, part, sway(u, v));
        if (i < nu && j < nv) {
          const k = first + j * (nu + 1) + i;
          this.index.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1);
        }
      }
  }
  tube(path, radius, color, nu = 6, nv = 6, options) {
    const r = typeof radius === 'function' ? radius : () => radius;
    // One side for the whole length, or the skin would be wrung somewhere.
    const run = add(path(1), path(0), -1),
      aside = abs(run[1]) > 0.7 * Math.hypot(...run) ? [1, 0, 0] : [0, 1, 0];
    this.sheet(
      (u, v) => {
        const p = path(u),
          q = path(min(1, u + 0.01)),
          o = path(max(0, u - 0.01));
        const d = new T.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
        const s = new T.Vector3(...aside).cross(d).normalize(),
          t = d.clone().cross(s);
        const a = TAU * v;
        return add(add(p, s.multiplyScalar(cos(a)).toArray(), r(u)), t.toArray(), r(u) * sin(a));
      },
      nu,
      nv,
      color,
      options
    );
  }
  rod(a, b, radius, color, options, nv = 6) {
    this.tube((u) => blend(a, b, u), radius, color, 1, nv, options);
  }
  ball([x, y, z], r, color, options = {}, n = 12) {
    const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r];
    this.sheet(
      (u, v) => {
        const a = TAU * u,
          b = PI * mix(0.02, 0.98, v);
        return [x + rx * cos(a) * sin(b), y - ry * cos(b), z + rz * sin(a) * sin(b)];
      },
      n,
      n,
      color,
      options
    );
  }
  // Turned on a lathe: v runs along the profile of radius and height.
  lathe([x, y, z], profile, color, nu = 20, nv = 14, options) {
    this.sheet(
      (u, v) => {
        const [r, h] = profile(v, u);
        return [x + r * cos(TAU * u), y + h, z + r * sin(TAU * u)];
      },
      nu,
      nv,
      color,
      options
    );
  }
  box([x, y, z], [w, h, d], color, options) {
    for (const [i, s] of [0, 1, 2].flatMap((i) => [
      [i, -1],
      [i, 1],
    ]))
      this.sheet(
        (u, v) => {
          const q = [0, 0, 0];
          q[i] = 0.5 * s;
          q[(i + 1) % 3] = u - 0.5;
          q[(i + 2) % 3] = v - 0.5;
          return [x + w * q[0], y + h * q[1], z + d * q[2]];
        },
        1,
        1,
        color,
        options
      );
  }
  geometry() {
    const g = new T.BufferGeometry();
    for (const [key, size] of [
      ['position', 3],
      ['normal', 3],
      ['tint', 3],
      ['kind', 3],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(this[key], size));
    g.setIndex(this.index);
    return g;
  }
}

const cream = ink(0xfff0d2),
  gold = ink(0xe8a23a),
  snow = ink(0xf2f6ff),
  oak = ink(0x6b3a20),
  dark = ink(0x2a1712);

// Wind comes from astern, so the bow points along +x and the sails belly to it.
export function* galleon(rng) {
  const c = new Clay();
  const wide = (s) => 0.92 * (1 - max(0, s) ** 2.6) ** 0.8 * (1 - 0.32 * max(0, -s) ** 2);
  const rail = (s) => 0.72 + 0.55 * max(0, s) ** 2 + 0.95 * clamp((-s - 0.28) / 0.72) ** 1.3;
  const keel = (s) => -0.75 + 0.75 * max(0, s) ** 5;
  const length = 3.05;
  const coat = [ink(0x1f3f6e), ink(0x7c2430), ink(0x1f5a4c)][Math.floor(3 * rng())];
  c.sheet(
    (u, v) => {
      const s = 2 * u - 1,
        a = PI * v,
        down = sin(a) ** 0.62;
      const flare = 1 + 0.1 * (1 - down);
      return [
        length * s + 0.35 * max(0, s) ** 3 * (1 - down),
        mix(rail(s), keel(s), down),
        -flare * wide(s) * sign(cos(a)) * abs(cos(a)) ** 0.5,
      ];
    },
    72,
    60,
    (u, v) => {
      const down = sin(PI * v) ** 0.62;
      if (down < 0.1) return gold;
      if (down < 0.3) return coat;
      if (down < 0.36) return gold;
      return blend(oak, dark, 0.35 + 0.3 * sin(60 * down) + 0.25 * (down > 0.75));
    }
  );
  c.sheet(
    (u, v) => {
      const s = 1.94 * u - 0.97;
      return [length * s, rail(s) - 0.17, (2 * v - 1) * wide(s)];
    },
    30,
    2,
    ink(0xa5713f)
  );
  yield;
  // The cabin of the captain, with its row of lit windows.
  c.sheet(
    (u, v) => [-length - 0.16 * v, mix(0.42, rail(-1) + 0.1, v), (u - 0.5) * 2 * wide(-1) * (1 + 0.1 * v)],
    6,
    6,
    coat
  );
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * 0.225,
        y = 0.68 + 0.46 * row;
      c.box([-length - 0.09 - 0.07 * row, y, z], [0.05, 0.3, 0.18], gold);
      c.box([-length - 0.115 - 0.07 * row, y, z], [0.03, 0.23, 0.12], cream, { glow: 1 + ((i + row) % 4) });
    }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const s = -0.72 + 0.155 * i,
        z = side * wide(s) * 1.0;
      c.box([length * s, 0.36 + 0.4 * clamp((-s - 0.3) / 0.7), z], [0.17, 0.15, 0.1], gold);
      c.box([length * s, 0.36 + 0.4 * clamp((-s - 0.3) / 0.7), z + side * 0.02], [0.115, 0.1, 0.1], cream, {
        glow: 1 + (i % 6),
      });
    }
    for (let i = 0; i <= 22; i++) {
      const s = -0.97 + 0.082 * i;
      c.rod(
        [length * s, rail(s), side * 1.09 * wide(s)],
        [length * s, rail(s) + 0.17, side * 1.09 * wide(s)],
        0.02,
        gold,
        {},
        4
      );
    }
    c.tube(
      (u) => {
        const s = -0.97 + 1.82 * u;
        return [length * s, rail(s) + 0.18, side * 1.09 * wide(s)];
      },
      0.028,
      gold,
      30,
      5
    );
  }
  // Masts, yards, sails and ropes.
  const spar = ink(0x8a5a30),
    rope = ink(0x4a3a30);
  const stripe = ink([0xd8433a, 0x3f8ec4, 0xe0a030][Math.floor(3 * rng())]);
  const masts = [
    [1.55, 4.7, 1],
    [0.05, 5.6, 1.14],
    [-1.65, 4.5, 0.86],
  ];
  const brace = -0.5;
  masts.forEach(([x, top, size], m) => {
    c.rod([x, 0.4, 0], [x - 0.12, top, 0], (u) => mix(0.085, 0.03, u), spar, {}, 8);
    c.lathe([x - 0.07, 0.66 * top, 0], (v) => [0.13 + 0.09 * v, 0.2 * v], spar, 12, 2);
    const heights = [0.27, 0.6, 0.86].map((k) => mix(0.7, top, k));
    const spans = [1.28, 1.02, 0.72].map((k) => k * size);
    for (let n = 0; n < 3; n++) {
      const upper = n < 2 ? heights[n + 1] - 0.12 : top - 0.05,
        lower = heights[n] + 0.04;
      const half = (v) => mix(spans[n], (n < 2 ? spans[n + 1] : 0.5 * size) * 1.06, v);
      const lay = (z, y, out) => [
        x - 0.08 + 0.1 + out * cos(brace) + z * sin(brace),
        y,
        z * cos(brace) - out * sin(brace),
      ];
      c.rod(lay(-half(1) * 1.08, upper, -0.06), lay(half(1) * 1.08, upper, -0.06), 0.035, spar);
      if (n === 0) c.rod(lay(-half(0) * 1.05, lower, -0.06), lay(half(0) * 1.05, lower, -0.06), 0.032, spar);
      c.sheet(
        (u, v) => {
          const z = 2 * u - 1,
            belly = 0.42 * size * (1 - z * z) ** 0.8 * sin(PI * mix(0.06, 0.94, v)) ** 0.7;
          return lay(
            z * half(v) * (1 - 0.07 * sin(PI * v)),
            mix(lower + 0.16 * (1 - z * z), upper, v),
            belly
          );
        },
        18,
        12,
        (u, v) => {
          const seam = abs(((u * 6) % 1) - 0.5) > 0.44 ? 0.8 : 1;
          const base = (m + n) % 2 === 0 && abs(u - 0.5) < 0.17 ? stripe : cream;
          return base.map((q) => q * seam * (0.86 + 0.14 * v));
        },
        { part: parts.sail, sway: (u, v) => sin(PI * u) * sin(PI * v) }
      );
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const foot = x - 0.42 + 0.17 * i,
          s = foot / length;
        c.rod(
          [foot, rail(s) + 0.1, side * 1.06 * wide(s)],
          [x - 0.08, 0.7 * top, side * 0.05],
          0.011,
          rope,
          {},
          3
        );
      }
    for (const side of [-1, 1])
      for (let i = 1; i < 6; i++) {
        const k = i / 7,
          y = mix(0.85, 0.7 * top, k),
          z = side * mix(0.93, 0.05, k);
        c.rod([x - 0.42 * (1 - k), y, z], [x + 0.26 * (1 - k), y, z], 0.008, rope, {}, 3);
      }
    c.sheet(
      (u, v) => [
        x - 0.12 + 0.95 * u,
        top + 0.02 - 0.3 * v * (1 - 0.5 * u) - 0.04 * u,
        0.02 + 0.07 * sin(5 * u),
      ],
      12,
      2,
      stripe,
      { part: parts.flag, sway: (u) => u }
    );
  });
  yield;
  const nose = [4.35, 2.02, 0];
  c.rod([2.6, 1.15, 0], nose, (u) => mix(0.075, 0.03, u), spar, {}, 7);
  c.rod(nose, [1.45, 4.55, 0], 0.012, rope, {}, 3);
  c.rod([1.45, 4.55, 0], [-0.05, 5.4, 0], 0.012, rope, {}, 3);
  c.rod([-0.05, 5.4, 0], [-1.75, 4.3, 0], 0.012, rope, {}, 3);
  c.rod([-1.75, 4.3, 0], [-3.1, 1.9, 0], 0.012, rope, {}, 3);
  for (const [a, b, t] of [
    [nose, [1.95, 1.6, 0], [1.68, 4.1, 0]],
    [
      [3.45, 1.62, 0],
      [1.85, 1.35, 0],
      [1.72, 3.1, 0],
    ],
  ])
    c.sheet(
      (u, v) => {
        const p = blend(blend(a, b, u), t, v);
        p[2] += 0.3 * sin(PI * min(1, v + 0.05)) * sin(PI * mix(0.05, 0.95, u));
        return p;
      },
      10,
      10,
      cream,
      { part: parts.sail, sway: (u, v) => sin(PI * u) * sin(PI * v) }
    );
  // The figurehead and three great lanterns astern.
  c.ball([3.2, 1.1, 0], [0.24, 0.15, 0.12], gold);
  for (const z of [-0.45, 0, 0.45]) {
    const y = 2.2 + 0.22 * (z === 0);
    c.rod([-3.1, 1.65, z], [-3.3, y - 0.12, z], 0.022, gold);
    c.lathe([-3.32, y - 0.14, z], (v) => [0.1 * sin(PI * mix(0.12, 0.88, v)) ** 0.6, 0.3 * v], cream, 10, 6, {
      glow: 7,
    });
    c.lathe([-3.32, y + 0.14, z], (v) => [0.12 * (1 - v), 0.12 * v], gold, 10, 2);
  }
  // A dolphin, which the shader sends over the waves.
  c.sheet(
    (u, v) => {
      const r = 0.24 * sin(PI * u ** 0.62) ** 0.9 * (u > 0.9 ? 0.75 : 1) + 0.012,
        fin = u > 0.4 && u < 0.56 ? 0.2 * (1 - abs(u - 0.47) / 0.09) : 0;
      const a = TAU * v;
      return [
        1.7 * (0.5 - u),
        r * cos(a) + (cos(a) > 0.96 ? max(0, fin) : 0),
        0.78 * r * sin(a) + (u > 0.94 ? sign(sin(a)) * 3.6 * (u - 0.94) : 0),
      ];
    },
    32,
    24,
    (u, v) => blend(ink(0xcfe6ee), ink(0x7cc4e0), clamp(0.5 + 1.8 * cos(TAU * v) + 0.6)),
    { part: parts.leaper }
  );
  return c.geometry();
}

// The lie of the snow, the same as `lie` in the shader.
export const lie = (x, z) =>
  0.3 * sin(0.42 * x + 1.1) * cos(0.5 * z + 0.4) + 0.14 * sin(0.95 * x - 0.8 * z) - 0.1;

function fir(c, rng, x, z, h) {
  const base = lie(x, z),
    needle = blend(ink(0x137a5e), ink(0x3fae78), rng()),
    turn = TAU * rng();
  c.rod([x, base - 0.1, z], [x, base + 0.3 * h, z], 0.05 * h, dark);
  for (let i = 0; i < 6; i++) {
    const k = i / 6,
      y = base + h * (0.12 + 0.76 * k),
      r = h * 0.31 * (1 - 0.84 * k);
    c.lathe(
      [x, y, z],
      (v, u) => {
        const frill = 1 + 0.13 * sin(9 * TAU * u + turn + i) * (1 - v);
        return [
          r * (1 - v) * frill,
          0.3 * h * (1 - 0.35 * k) * v ** 0.85 - 0.04 * h * (1 - v) * sin(9 * TAU * u + turn + i),
        ];
      },
      (u, v) =>
        blend(
          needle,
          snow,
          clamp(0.8 * (1 - abs(v - 0.12) / 0.2) + 0.3 * sin(9 * TAU * u + turn + i + 1.6) - 0.1)
        ),
      27,
      5
    );
  }
}
function roof(c, x0, x1, y, rise, w, over, tile) {
  // Two thick quilts of snow over the tiles.
  for (const side of [-1, 1]) {
    c.sheet(
      (u, v) => [
        mix(x0 - over, x1 + over, u),
        y + rise * v + 0.02 - 0.2 * (1 - v) * over,
        side * (w + over) * (1 - v),
      ],
      1,
      6,
      (u, v) => tile.map((q) => q * (0.6 + 0.4 * (Math.round(v * 6) % 2)))
    );
    c.sheet(
      (u, v) => {
        const a = PI * v,
          along = 0.5 - 0.5 * cos(a),
          puff = 0.13 * sin(a) ** 0.45 * (1 + 0.16 * sin(11 * u + x0 + 4 * along));
        const k = mix(0.03, 1.02, along);
        return [
          mix(x0 - over - 0.03, x1 + over + 0.03, u),
          y + rise * k + 0.03 + puff - 0.2 * (1 - k) * over,
          side * (w + over) * (1 - k),
        ];
      },
      20,
      12,
      snow
    );
  }
}
function pane(c, x, y, z, w, h, glow, face) {
  // `face`: 0 looks along z, 1 along x.
  const at = (a, b, out) => (face ? [x + out, y + b, z + a] : [x + a, y + b, z + out]);
  const size = (a, b, d) => (face ? [d, b, a] : [a, b, d]);
  c.box(at(0, 0, 0), size(w + 0.09, h + 0.09, 0.05), oak);
  for (const i of [-1, 1])
    for (const j of [-1, 1])
      c.box(at(0.26 * w * i, 0.26 * h * j, 0), size(0.44 * w, 0.44 * h, 0.075), cream, { glow });
  c.box(at(0, -0.5 * h - 0.06, 0), size(w + 0.2, 0.05, 0.16), snow);
}
function cottage(c, rng, x, z, yaw, w, h, lane, chimney = true) {
  const wall = [0xf3d8ae, 0xe9b48c, 0xd9cfe0, 0xc7d8dd, 0xe8c3b8][Math.floor(5 * rng())],
    tile = ink([0x8c3a34, 0x4a4a70, 0x7c4a2e][Math.floor(3 * rng())]);
  const d = 0.62 * w,
    rise = 0.82 * w * (0.85 + 0.3 * rng());
  c.with(x, lie(x, z) - 0.06, z, yaw, 1, () => {
    const coat = ink(wall);
    c.box([0, h / 2, 0], [2 * w, h, 2 * d], coat);
    for (const s of [-1, 1]) c.sheet((u, v) => [s * w, h + rise * v, (2 * u - 1) * d * (1 - v)], 2, 2, coat);
    // Timber.
    for (const s of [-1, 1]) {
      for (const k of [-1, -0.34, 0.34, 1]) c.box([k * w, h / 2, s * d], [0.07, h, 0.05], oak);
      for (const y of [0.04, h]) c.box([0, y, s * d], [2 * w, 0.08, 0.05], oak);
      for (const k of [-1, 0, 1])
        c.box([s * w, h / 2 + 0.2 * h * (k === 0), k * d], [0.05, h * (k ? 1 : 1.4), 0.07], oak);
      c.box([s * w, h, 0], [0.05, 0.08, 2 * d], oak);
    }
    roof(c, -w, w, h, rise, d, 0.2, tile);
    pane(c, -0.66 * w, 0.52 * h, d + 0.03, 0.34 * w, 0.4 * h, lane, 0);
    pane(c, 0.66 * w, 0.52 * h, d + 0.03, 0.34 * w, 0.4 * h, 1 + ((lane + 3) % 12), 0);
    c.box([0, 0.36 * h, d + 0.02], [0.36 * w, 0.72 * h, 0.06], ink(0x9a3b30));
    c.box([0, 0.8 * h, d + 0.02], [0.3 * w, 0.1 * h, 0.07], cream, { glow: lane });
    for (const s of [-1, 1]) {
      pane(
        c,
        s * (w + 0.03),
        0.52 * h,
        0.5 * d * (s > 0 ? 1 : -1),
        0.3 * w,
        0.4 * h,
        1 + ((lane + 5) % 12),
        1
      );
      pane(c, s * (w + 0.03), h + 0.32 * rise, 0, 0.24 * w, 0.26 * rise, 1 + ((lane + 7) % 12), 1);
    }
    if (chimney) {
      c.box([0.45 * w, h + 0.85 * rise, 0.25 * d], [0.24, 0.85 * rise, 0.24], ink(0x8a4a3a));
      c.box([0.45 * w, h + 1.29 * rise, 0.25 * d], [0.31, 0.07, 0.31], ink(0x6a3a30));
      c.box([0.45 * w, h + 1.35 * rise, 0.25 * d], [0.32, 0.06, 0.32], snow);
    }
  });
  const a = [0.45 * w, h + 1.4 * rise, 0.25 * d];
  return [
    x + a[0] * cos(yaw) + a[2] * sin(yaw),
    lie(x, z) - 0.06 + a[1],
    z - a[0] * sin(yaw) + a[2] * cos(yaw),
  ];
}

export function* village(rng) {
  const c = new Clay();
  c.sheet(
    (u, v) => {
      const x = 34 * (u - 0.5),
        z = 26 * v - 18;
      return [x, lie(x, z), z];
    },
    110,
    84,
    snow
  );
  yield;
  const vent = cottage(c, rng, 2.9, 1.5, -0.32, 1.15, 1.05, 2);
  cottage(c, rng, -3.3, 1.2, 0.42, 1.05, 0.95, 5);
  yield;
  cottage(c, rng, -0.6, -1.7, -0.1, 0.95, 0.95, 8);
  cottage(c, rng, 5.3, -1.8, -0.6, 0.95, 0.9, 11);
  yield;
  cottage(c, rng, -5.9, -1.7, 0.7, 0.9, 0.9, 1);
  cottage(c, rng, 1.6, -5, 0.25, 0.9, 0.85, 4);
  cottage(c, rng, -4, -5.4, -0.3, 0.9, 0.9, 7);
  yield;
  // The church.
  c.with(-1.9, lie(-1.9, -4) - 0.05, -3.9, 0.35, 1, () => {
    const stone = ink(0xcdbfb8),
      slate = ink(0x4b5578);
    c.box([1.2, 0.75, 0], [2.4, 1.5, 1.5], stone);
    for (const s of [-1, 1])
      c.sheet((u, v) => [1.2 + 1.2 * s, 1.5 + 0.95 * v, (2 * u - 1) * 0.75 * (1 - v)], 2, 2, stone);
    roof(c, 0.1, 2.4, 1.5, 0.95, 0.75, 0.14, slate);
    for (let i = 0; i < 3; i++) {
      c.box([0.65 + 0.62 * i, 0.82, 0.76], [0.3, 0.86, 0.05], oak);
      c.box([0.65 + 0.62 * i, 0.82, 0.77], [0.21, 0.74, 0.06], ink([0xff9a5a, 0xffd27a, 0xff8a8a][i]), {
        glow: 3 + 3 * i,
      });
    }
    c.box([-0.35, 1.6, 0], [1, 3.2, 1], stone);
    for (const y of [1.15, 2.3, 3.2]) c.box([-0.35, y, 0], [1.1, 0.09, 1.1], snow);
    c.sheet(
      (u, v) => {
        const a = TAU * (u + 0.125),
          r = 0.82 * (1 - v) ** 1.12 + 0.015;
        const square = 1 / max(abs(cos(a)), abs(sin(a)));
        return [-0.35 + r * 0.72 * square * cos(a), 3.24 + 2.5 * v, r * 0.72 * square * sin(a)];
      },
      24,
      12,
      (u, v) => blend(slate, snow, clamp(0.75 - 0.6 * v + 0.3 * sin(38 * u)))
    );
    c.rod([-0.35, 5.6, 0], [-0.35, 6.05, 0], 0.025, gold);
    c.ball([-0.35, 6.08, 0], 0.075, gold);
    for (const [x, z, face] of [
      [-0.35, 0.51, 0],
      [-0.86, 0, 1],
    ]) {
      c.sheet(
        (u, v) =>
          face
            ? [x, 2.75 + 0.3 * v * sin(TAU * u), z + 0.3 * v * cos(TAU * u)]
            : [x + 0.3 * v * cos(TAU * u), 2.75 + 0.3 * v * sin(TAU * u), z],
        24,
        1,
        cream,
        { glow: 13 }
      );
      if (!face) {
        c.rod([x, 2.75, z + 0.02], [x + 0.12, 2.9, z + 0.02], 0.016, dark);
        c.rod([x, 2.75, z + 0.02], [x - 0.02, 2.98, z + 0.02], 0.012, dark);
        c.box([x, 1.75, z], [0.22, 0.6, 0.04], cream, { glow: 6 });
      }
    }
  });
  yield;
  const firs = [
    [-7.4, 0.8, 2.5],
    [-6.6, 2.9, 1.8],
    [-8.6, -2.4, 3],
    [-5.4, 3.7, 1.25],
    [6.9, 0.9, 2.2],
    [7.9, -1.4, 3],
    [6.5, 3.2, 1.4],
    [9.4, 0.2, 2.4],
    [3.6, -4.2, 2.3],
    [-2.6, -7.5, 2.8],
    [4.6, -7, 3],
    [7.4, -5.4, 3.2],
    [-7, -5.6, 3.2],
    [0.4, -8.2, 2.7],
    [-9.8, -5, 3.3],
    [10.4, -4, 3.1],
    [-10.4, 0.2, 2.6],
    [2.5, -9.5, 3],
    [-5, -9.6, 3.1],
  ];
  for (const [x, z, h] of firs) {
    fir(c, rng, x + 0.5 * (rng() - 0.5), z + 0.5 * (rng() - 0.5), h * (0.9 + 0.2 * rng()));
    yield;
  }
  // Lamps along the way, and somebody who watches the bubbles go up.
  for (const [x, z, lane] of [
    [-1.6, 2.6, 7],
    [-0.1, 3.6, 9],
    [-0.8, 0.4, 3],
    [4.9, 2.6, 12],
  ]) {
    const y = lie(x, z);
    c.rod([x, y, z], [x, y + 1.15, z], 0.032, dark);
    c.lathe([x, y + 1.13, z], (v) => [0.07 + 0.05 * v, 0.24 * v], cream, 8, 2, { glow: lane });
    c.lathe([x, y + 1.36, z], (v) => [0.17 * (1 - v), 0.13 * v], snow, 8, 3);
  }
  c.with(0.75, lie(0.75, 2.2), 2.2, 0.5, 1, () => {
    c.ball([0, 0.26, 0], 0.32, snow, {}, 18);
    c.ball([0, 0.7, 0], 0.23, snow, {}, 18);
    c.ball([0, 1.03, 0], 0.165, snow, {}, 18);
    c.lathe([0, 1.13, 0], (v) => [v < 0.2 ? 0.21 : 0.12, 0.26 * max(0, v - 0.1)], ink(0x23243c), 16, 10);
    c.tube((u) => [0.19 * cos(TAU * u), 0.87, 0.19 * sin(TAU * u)], 0.05, ink(0xd8323c), 18, 7);
    c.rod([0.1, 0.86, 0.17], [0.14, 0.58, 0.24], 0.042, ink(0xd8323c));
    c.rod([0.02, 1.03, 0.15], [0.09, 1.03, 0.36], (u) => 0.035 * (1 - u) + 0.004, ink(0xff7a22));
    for (const s of [-1, 1]) {
      c.ball([0.02 + 0.06 * s, 1.08, 0.15], 0.02, dark, {}, 6);
      c.rod([0.2 * s, 0.74, 0], [0.52 * s, 0.98 + 0.1 * s, 0.05], 0.015, oak);
    }
    for (const y of [0.62, 0.74]) c.ball([0.01, y, 0.23], 0.022, dark, {}, 6);
  });
  return { geometry: c.geometry(), vent };
}

export const wand = [3.3, 1.42, 0.5];
export function* isle(rng) {
  const c = new Clay();
  const grass = ink(0x5fae4e),
    moss = ink(0x9ed05e),
    rock = ink(0x8d7a86),
    shade = ink(0x54486a);
  const turn = TAU * rng();
  const shore = (a) =>
    3.05 * (1 + 0.09 * sin(3 * a + turn) + 0.05 * sin(7 * a - turn)) * (1 + 0.12 * max(0, cos(a)));
  const hill = (x, z) =>
    0.55 * Math.exp(-((x + 1.1) ** 2 + (z + 0.3) ** 2) / 2.4) + 0.05 * sin(2.3 * x) * cos(2.7 * z);
  const bed = (cx, cy, r, depth, lush) => {
    c.sheet(
      (u, v) => {
        const a = TAU * u,
          k = r * shore(a) * v,
          x = k * cos(a),
          z = 0.72 * k * sin(a);
        return [cx + x, cy + (lush ? hill(x, z) : 0) - 0.12 * v ** 8, z + (lush ? 0 : -1.8)];
      },
      64,
      18,
      (u, v) => blend(grass, moss, clamp(0.5 + 0.5 * sin(23 * u * v + 9 * v)))
    );
    c.sheet(
      (u, v) => {
        const a = TAU * u,
          crag = 1 + 0.1 * sin(11 * a + 6 * v) + 0.12 * abs(sin(5 * a + 9 * v + turn)) - 0.06;
        const k = r * shore(a) * (1 - v) ** 0.72 * mix(1, crag, min(1, 5 * v));
        return [
          cx + k * cos(a) + 0.3 * r * v * v,
          cy - 0.12 - depth * v ** 1.12 * (1 + 0.08 * sin(9 * a)),
          0.72 * k * sin(a) + (lush ? 0 : -1.8),
        ];
      },
      72,
      26,
      (u, v) =>
        v < 0.05 ? grass : blend(rock, shade, clamp(v * 0.9 + 0.35 * sin(34 * v + 3 * sin(TAU * 3 * u))))
    );
  };
  bed(0, 0, 1, 3.1, true);
  yield;
  bed(-5.1, 1.5, 0.27, 1.1, false);
  bed(5.4, -1.9, 0.33, 1.3, false);
  yield;
  // An old tree in blossom.
  const trunk = ink(0x6d4636),
    foot = [-1.1, 0.4, -0.3];
  const bow = (u) => [foot[0] + 0.55 * sin(2.4 * u), foot[1] + 2.35 * u, foot[2]];
  c.tube(bow, (u) => 0.3 * (1 - 0.6 * u) + 0.22 * max(0, 0.2 - u), trunk, 12, 10);
  const crowns = [];
  for (let i = 0; i < 8; i++) {
    const a = (TAU * (i + 0.5 * rng())) / 8,
      from = bow(0.55 + 0.055 * i);
    const reach = 1.05 + 0.65 * rng(),
      to = [from[0] + reach * 1.25 * cos(a), from[1] + 0.7 + 0.75 * rng(), from[2] + 0.8 * reach * sin(a)];
    c.tube(
      (u) => add(blend(from, to, u), [0, 0.3 * sin(PI * u), 0]),
      (u) => 0.12 * (1 - 0.75 * u),
      trunk,
      7,
      6
    );
    crowns.push([...to, 0.72 + 0.3 * rng()]);
  }
  crowns.push([-0.6, 3.75, -0.3, 1.02], [-1.35, 3.6, 0.1, 0.8], [0.15, 3.4, 0.2, 0.75]);
  yield;
  const blossoms = [0xeb92a5, 0xae5485, 0xffdbd1, 0x854372].map(ink);
  let work = 0;
  const petal = (p, n, r, color, glow, part = parts.leaf) => {
    // A small leaf that lies along its crown.
    const a = new T.Vector3(...n).normalize(),
      s = new T.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(a).normalize(),
      t = a.clone().cross(s);
    const first = c.position.length / 3;
    for (const [i, j] of [
      [-1, 0],
      [0, -0.6],
      [1, 0],
      [0, 0.6],
    ]) {
      const q = [0, 1, 2].map((k) => p[k] + r * (i * s.getComponent(k) + j * t.getComponent(k)));
      c.position.push(...q);
      c.normal.push(a.x, a.y, a.z);
      c.tint.push(...color);
      c.kind.push(glow, part, 1);
    }
    c.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  for (const [x, y, z, r] of crowns) {
    c.ball(
      [x, y, z],
      0.82 * r,
      blossoms[3].map((q) => 0.55 * q),
      {},
      14
    );
    for (let i = 0; i < 620; i++) {
      const h = 2 * rng() - 1,
        a = TAU * rng(),
        k = sqrt(1 - h * h),
        n = [k * cos(a), h, k * sin(a)],
        out = r * (0.8 + 0.24 * rng());
      const pink = blend(blossoms[Math.floor(4 * rng())], blossoms[2], clamp(0.35 * h));
      petal(
        [x + out * n[0], y + 0.85 * out * n[1], z + out * n[2]],
        add(n, [rng() - 0.5, rng() - 0.5, rng() - 0.5], 0.7),
        0.085,
        pink,
        i % 41 ? 0 : 1 + (i % 12)
      );
      if (++work % 150 === 0) yield;
    }
  }
  // Grass, and flowers in it.
  for (let i = 0; i < 1500; i++) {
    const a = TAU * rng(),
      k = shore(a) * sqrt(rng()) * 0.97,
      x = k * cos(a),
      z = 0.72 * k * sin(a),
      y = hill(x, z);
    if (i % 5) {
      const h = 0.1 + 0.13 * rng();
      const first = c.position.length / 3;
      for (const [dx, dy] of [
        [-0.025, -0.02],
        [0.025, -0.02],
        [0.05 * (rng() - 0.5), h],
      ]) {
        c.position.push(x + dx, y + dy, z);
        c.normal.push(0, 1, 0.3);
        c.tint.push(...blend(grass, moss, dy > 0 ? 1 : 0.1));
        c.kind.push(0, parts.leaf, dy > 0 ? 1 : 0);
      }
      c.index.push(first, first + 1, first + 2);
    } else
      petal([x, y + 0.13, z], [0, 1, 0.6], 0.05, ink([0xfff6d8, 0xffd23f, 0xff7a8a, 0xb48cff][i % 4]), 0);
    if (i % 200 === 0) yield;
  }
  // The timber and roofline echo the village across the bubble.
  c.with(-2.18, hill(-2.18, 0.64) - 0.08, 0.64, 0.4, 0.65, () => {
    const stucco = ink(0xd7b594);
    c.box([0, 0.47, 0], [1.64, 0.94, 1.06], stucco);
    for (const s of [-1, 1]) {
      c.sheet((u, v) => [s * 0.82, 0.94 + 0.52 * v, (u - 0.5) * 1.06 * (1 - v)], 3, 3, stucco);
      c.box([0.8 * s, 0.47, 0.53], [0.08, 0.94, 0.06], oak);
      pane(c, 0.51 * s, 0.54, 0.55, 0.29, 0.31, 4, 0);
    }
    c.box([0, 0.35, 0.54], [0.35, 0.7, 0.05], ink(0x305864));
    roof(c, -0.82, 0.82, 0.94, 0.52, 0.53, 0.12, ink(0x394168));
    c.box([0.4, 1.33, -0.18], [0.19, 0.68, 0.2], ink(0x764534));
  });
  // The girl with her soap and her wand.
  const [wx, wy, wz] = wand;
  c.with(2.42, hill(2.42, 0.5), 0.5, 0, 1, () => {
    const skin = ink(0xffc9a4),
      dress = ink([0xf2545b, 0x3f8ee0, 0xf5a524][Math.floor(3 * rng())]),
      hair = ink([0x7a3b1d, 0xf0b040, 0x35202a][Math.floor(3 * rng())]);
    for (const s of [-1, 1]) {
      c.rod([0.02, 0, 0.09 * s], [0, 0.45, 0.08 * s], 0.042, skin);
      c.ball([0.05, 0.03, 0.09 * s], [0.1, 0.055, 0.055], ink(0x5a2f28), {}, 8);
    }
    c.lathe(
      [0, 0.34, 0],
      (v, u) => [mix(0.33 + 0.022 * sin(8 * TAU * u), 0.1, v ** 0.6), 0.68 * v],
      (u, v) => (v < 0.12 ? cream : dress),
      32,
      12
    );
    c.ball([0.03, 1.22, 0], [0.175, 0.19, 0.175], skin, {}, 16);
    c.ball([-0.035, 1.27, 0], [0.195, 0.2, 0.2], hair, {}, 16);
    c.ball([0.2, 1.21, 0], 0.022, skin, {}, 6);
    c.ball([0.165, 1.25, 0.09], [0.012, 0.024, 0.02], dark, {}, 6);
    for (const s of [-1, 1]) {
      c.tube(
        (u) => [-0.12 - 0.34 * u, 1.3 - 0.42 * u + 0.18 * sin(PI * u), 0.14 * s],
        (u) => 0.075 * sin(PI * mix(0.12, 0.93, u)),
        hair,
        9,
        8,
        { part: parts.flag, sway: (u) => 0.4 * u }
      );
      c.ball([-0.13, 1.3, 0.14 * s], 0.045, dress, {}, 8);
    }
    c.tube(
      (u) => [mix(0.05, 0.42, u), 0.93 - 0.14 * sin(PI * u) + 0.11 * u, 0.1 + 0.03 * u],
      0.038,
      skin,
      8,
      7
    );
    c.tube((u) => [mix(0.03, 0.3, u), 0.9 - 0.25 * u, -0.11], 0.038, skin, 6, 7);
    c.lathe([0.33, 0.56, -0.11], (v) => [0.065, 0.16 * v], ink(0x6fd0e0), 12, 1);
    const ring = [wx - 2.42 - 0.12, wy - hill(2.42, 0.5) - 0.14, 0.09];
    c.rod([0.42, 1.0, 0.13], ring, 0.013, gold);
    c.tube(
      (u) => [
        ring[0] + 0.04 + 0.09 * cos(TAU * u) * 0.5,
        ring[1] + 0.05 + 0.11 * sin(TAU * u),
        0.09 + 0.09 * cos(TAU * u),
      ],
      0.014,
      gold,
      20,
      6
    );
  });
  return c.geometry();
}
