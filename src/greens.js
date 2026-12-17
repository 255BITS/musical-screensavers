import {
  surface,
  star,
  bow,
  metal,
  lit,
  iron,
  gold,
  ruby,
  brass,
  pine,
  CANDLE,
  PI,
  RIGHT,
  snow,
} from './craft.js';
import { TAU } from './random.js';
const { sin, cos } = Math;
const leafKinds = [0x0b4238, 0x166149, 0x0d4b38, 0x163e36, 0x1b6045];
const red = metal(0xd81228, 0.84);
const ornaments = [red, red, gold, gold, metal(0x45b3b6), metal(0xdedfc9), metal(0xdd4b20)];
const lights = [CANDLE, 0xffe5ae, CANDLE, 0xffca67, 0xff8347, 0xff5742, 0xffdf81, 0xa2ecff];
const branches = new Map();

// A shallow arched bough with a serrated edge. Its local axis points to +Z.
function branchGeo(ice, quality) {
  const key = 'bough' + ice + quality;
  if (branches.has(key)) return branches.get(key);
  const points = [],
    faces = [],
    m = quality ? 10 : 6,
    n = quality ? 9 : 5;
  for (let k = 0; k <= m; k++) {
    const u = k / m;
    const y0 = (ice ? 0.045 : -0.046) - 0.18 * u - 0.092 * Math.sin(u * PI) + 0.065 * u ** 6;
    let w = (1 - u) ** 0.58 * (0.235 + 0.115 * Math.sin(u * PI));
    if (k % 2 === 1) w *= ice ? 0.78 : 0.61;
    for (let j = 0; j < n; j++) {
      const a = (j * TAU) / n;
      const y = y0 + (0.43 + 0.1 * Math.sin(a * 3 + 0.43)) * Math.cos(a) * w;
      points.push(w * Math.sin(a), y, u + (k % 2 ? 0.085 : 0.012) * Math.abs(Math.sin(a)) * (1 - u));
    }
  }
  for (let k = 0; k < m; k++)
    for (let j = 0; j < n; j++) {
      const a = k * n + j,
        b = k * n + ((j + 1) % n);
      faces.push(a, a + n, b, b, a + n, b + n);
    }
  const shape = surface(points, faces);
  branches.set(key, shape);
  return shape;
}
const firProfiles = new Map();
function tier(n, flavor) {
  const key = n * 10 + flavor;
  if (firProfiles.has(key)) return firProfiles.get(key);
  const p = [],
    f = [];
  for (const [w, h] of [
    [0.03, 0.86],
    [0.38, 0.36],
    [0.75, 0.11],
    [1, 0],
    [0.75, -0.054],
    [0, -0.03],
  ]) {
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n,
        ruffle = (i % 2 ? 0.77 : 1) * (0.94 + 0.07 * cos(3 * a + flavor));
      const r = w * ruffle;
      p.push(r * sin(a), h + (i % 2 ? 0.053 : 0) * w + 0.059 * w * sin(5 * a + flavor), r * cos(a));
    }
  }
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < n; i++) {
      const a = j * n + i,
        b = j * n + ((i + 1) % n);
      f.push(a, a + n, b, b, a + n, b + n);
    }
  const g = surface(p, f);
  firProfiles.set(key, g);
  return g;
}

export function fir(
  b,
  x,
  y,
  z,
  h,
  { iced = true, hero = false, festive = false, detail = 1, broad = 0.28 } = {}
) {
  const rand = b.random;
  const shape = b.world.models.nets.bough.sample(rand, 0.21);
  const seed = shape[0] * Math.PI + shape[4] * 0.741;
  broad *= 1 + 0.117 * shape[1];
  b.at(
    x,
    y,
    z,
    [0, seed, 0],
    () => {
      b.cyl(0x3d2523, 0, 0.24, 0, 0.032, 0.49, null, 8, 0.6);
      const count = hero ? 12 : detail ? 7 : 4;
      for (let layer = 0; layer < count; layer++) {
        const v = layer / count,
          r = broad * (1 - 0.878 * v);
        const a = 0.105 + v * 0.799;
        const turn = layer * (1.8 + 0.136 * shape[6]);
        if (!hero || layer < 11) {
          const g = tier(detail ? 16 : 10, layer % 3);
          const length = hero ? r * 0.92 : r * 1.2;
          const height = (detail ? 0.38 : 0.54) * (1 - v) + 0.096;
          b.part(g, leafKinds[layer % leafKinds.length], 0, a, 0, length, height, length, [0, turn, 0]);
          if (iced)
            b.part(g, snow, 0, a + 0.043, 0, length * 0.88, height * 0.942, length * 0.88, [0, turn, 0]);
        }
        if (hero) {
          const arms = Math.ceil(19 - 9 * v);
          for (let j = 0; j < arms; j++) {
            const growth = b.world.models.nets.bough.sample(rand, 0.24);
            const theta = ((j + 0.11 * growth[1]) * TAU) / arms + turn;
            const l = r * (1 + 0.137 * growth[0]);
            const o = [-0.08 + 0.125 * growth[2], theta, 0.21 * growth[4]];
            const y = a + 0.047 + 0.019 * growth[3];
            const green = leafKinds[Math.floor(rand() * leafKinds.length)];
            b.part(branchGeo(false, true), green, 0, y, 0, l, l, l, o);
            if (iced) b.part(branchGeo(true, true), snow, 0, y + 0.006, 0, l * 0.88, l, l * 0.94, o);
            for (const side of [-1, 1]) {
              const dx = Math.sin(theta) * l * 0.4,
                dz = Math.cos(theta) * l * 0.4;
              const rot = [-0.31, theta + side * 0.37, (rand() - 0.5) * 0.41];
              b.part(
                branchGeo(false, false),
                green,
                dx,
                y - l * 0.094,
                dz,
                l * 0.52,
                l * 0.52,
                l * 0.56,
                rot
              );
              if (iced)
                b.part(
                  branchGeo(true, false),
                  snow,
                  dx,
                  y - l * 0.081,
                  dz,
                  l * 0.44,
                  l * 0.43,
                  l * 0.53,
                  rot
                );
            }
          }
        }
      }
      b.cyl(iced ? snow : pine, 0, 0.899, 0, 0.065, 0.222, null, 10, 0.01);
    },
    h
  );
  if (!festive) return;
  b.at(
    x,
    y,
    z,
    null,
    () => {
      const turns = hero ? 6.4 : 4.7;
      const count = hero ? 178 : 52;
      const spiral = (u, delta = 0) => {
        const a = u * turns * TAU + seed * 0.46;
        const f = 0.125 + 0.815 * u + 0.017 * cos(3 * a);
        const r = broad * (1.04 - 0.905 * u) + delta;
        return [sin(a) * r, f, cos(a) * r];
      };
      let last = null;
      for (let i = 0; i <= count; i++) {
        const u = i / count;
        const [a, f, c] = spiral(u);
        const ph = 4.8 + u * 28 + rand() * 0.8;
        if (hero && last) b.rod(gold, last, [a, f, c], 0.00185, 5);
        last = [a, f, c];
        const col = lights[Math.floor(rand() * lights.length)];
        b.lamp(a, f, c, hero ? 0.0048 : 0.0076, col, 5.1, hero ? 10 : 7, ph, i % 9 === 0 ? 0.84 : 0);
      }
      for (let i = 0; i < (hero ? 101 : 19); i++) {
        const a = i * 2.4006,
          u = (i + rand() * 0.89) / (hero ? 101 : 19);
        const r = broad * (1 - 0.91 * u) * (0.95 + 0.085 * rand());
        const x = r * sin(a),
          z = r * cos(a),
          y = 0.122 + 0.763 * u;
        const s = hero ? 0.0105 + rand() * 0.0115 : 0.016;
        const p = ornaments[Math.floor(rand() * ornaments.length)];
        b.ball(p, x, y, z, s, s, s, null, hero ? 12 : 8);
        if (hero) {
          b.cyl(gold, x, y + s, z, s * 0.3, s * 0.39, null, 6);
          b.rod(brass, [x, y + s, z], [x * 0.924, y + s * 1.92, z * 0.924], 0.0008, 4);
          if (i % 4 === 3) b.ring(gold, x, y, z, s * 1.005, s * 0.069, [RIGHT, 0.18, 0.1], 16);
        }
      }
      if (hero)
        for (let i = 0; i < 16; i++) {
          const a = i * 2.393,
            u = (i + 0.43) / 16;
          const r = broad * (1.1 - 0.91 * u);
          b.at(r * sin(a), 0.195 + u * 0.63, r * cos(a), [0, a, 0], () => {
            bow(b, 0, 0, 0, 0.038, ruby, 0.24 * sin(a));
          });
        }
      star(b, 0, 1.017, 0, hero ? 0.077 : 0.091, gold);
    },
    h
  );
}

export function forest(b, x0, x1, z, y, n, low, high, deep = 2, detail = 0) {
  const rand = b.random;
  for (let k = 0; k < n; k++) {
    const tree = b.world.models.nets.village.sample(rand, 0.18);
    const x = x0 + ((k + 0.5 + 0.47 * tree[3]) / n) * (x1 - x0);
    const height = Math.max(0, Math.min(1, 0.53 + 0.46 * tree[1] - 0.1 * b.world.layout[0]));
    fir(b, x, y, z + tree[7] * 0.53 * deep, low + height * (high - low), {
      detail,
      broad: 0.231 + 0.057 * tree[4],
    });
  }
}

export function garland(b, curve, n = 60, r = 0.087, lamps = true) {
  const rand = b.random;
  let prev;
  for (let k = 0; k <= n; k++) {
    const p = curve(k / n);
    if (prev) b.rod(0x12412c, prev, p, r * 0.58, 6);
    prev = p;
    for (let i = 0; i < 3; i++) {
      const a = rand() * TAU;
      const s = 0.7 + 0.6 * rand();
      b.pebble(
        leafKinds[Math.floor(rand() * leafKinds.length)],
        p[0] + r * 0.44 * cos(a),
        p[1] + r * 0.53 * sin(a),
        p[2] + rand() * 0.59 * r,
        r * 1.62 * s,
        r * 0.54 * s,
        r * 0.73 * s,
        [rand() * 0.54, rand() * 0.38 - 0.19, a]
      );
    }
    if (k % 3 === 0)
      b.ball(k % 2 ? red : gold, p[0], p[1] + 0.31 * r * cos(3 * k), p[2] + r * 0.97, r * 0.54);
    if (lamps && k % 3 === 1)
      b.lamp(
        p[0],
        p[1],
        p[2] + r * 1.14,
        r * 0.26,
        k % 4 ? CANDLE : 0xffd17a,
        5,
        11,
        k * 0.41,
        k % 4 === 0 ? 0.63 : 0
      );
  }
}

export function wreath(b, x, y, z, r) {
  b.at(
    x,
    y,
    z,
    null,
    () => {
      garland(b, (u) => [0.79 * cos(u * TAU), 0.79 * sin(u * TAU), 0], 44, 0.19);
      bow(b, 0, -0.63, 0.19, 0.575, ruby, 0.05);
    },
    r
  );
}

export function lantern(b, x, y, z, s = 1, post = true) {
  b.at(
    x,
    y,
    z,
    null,
    () => {
      const h = post ? 2.62 : 0.42;
      if (post) {
        b.cyl(0x162032, 0, 1.18, 0, 0.065, 2.36);
        b.cyl(0x11213a, 0, 0.14, 0, 0.184, 0.28, null, 12, 0.8);
        b.cyl(0x222c3e, 0, 0.44, 0, 0.126, 0.45, null, 12, 0.57);
        for (const y of [0.23, 0.625, 2.12, 2.22]) b.cyl(brass, 0, y, 0, y < 0.53 ? 0.174 : 0.092, 0.046);
        bow(b, 0, 2.14, 0.083, 0.27);
      }
      b.cyl(0x1e2739, 0, h - 0.265, 0, 0.238, 0.088, null, 6);
      b.cyl(lit(0xffab41, 3.82, -1), 0, h, 0, 0.185, 0.48, null, 6, 1.23);
      for (let i = 0; i < 6; i++) {
        const a = (TAU * i) / 6;
        b.rod(
          iron,
          [0.187 * sin(a), h - 0.24, 0.187 * cos(a)],
          [0.237 * sin(a), h + 0.244, 0.237 * cos(a)],
          0.02,
          5
        );
      }
      b.cyl(0x202a38, 0, h + 0.336, 0, 0.322, 0.202, null, 6, 0.25);
      b.cyl(snow, 0, h + 0.407, 0, 0.3, 0.174, null, 6, 0.28);
      b.ball(gold, 0, h + 0.514, 0, 0.064);
      b.glow(0, h, 0.21, 1.4, CANDLE, 1.74, -4, 0.68);
    },
    s
  );
}
