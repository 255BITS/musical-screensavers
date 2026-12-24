// The animals whose eyes these are. A head is a relief of a few swellings,
// covered with beads, feathers or scales that are laid one by one. Units: the
// iris has radius 1 and lies in the middle, facing the viewer.
import * as T from 'three';
import { clamp, mix, random, smooth, TAU } from '../random.js';

export const stride = 20;
const { abs, cos, exp, hypot, max, min, sin, sqrt } = Math;
const unit = ([x, y, z]) => {
  const l = hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
const ink = (hex) => new T.Color(hex).toArray();
const blend = (a, b, k) => a.map((x, i) => mix(x, b[i], k));

// swellings: [x, y, half length, half height, turn, height]
function land(swellings, carve = () => 0) {
  const height = (x, y) => {
    let sum = 0;
    for (const [cx, cy, a, b, turn, h] of swellings) {
      const c = cos(turn),
        s = sin(turn),
        u = (c * (x - cx) + s * (y - cy)) / a,
        v = (c * (y - cy) - s * (x - cx)) / b,
        q = u * u + v * v;
      sum += exp(4 * (q < 1 ? h * sqrt(1 - q) : 1.2 * (1 - q)));
    }
    return Math.log(sum + 1e-9) / 4 + carve(x, y);
  };
  const normal = (x, y) => {
    const e = 0.05;
    return unit([
      clamp((height(x - e, y) - height(x + e, y)) / (2 * e), -2, 2),
      clamp((height(x, y - e) - height(x, y + e)) / (2 * e), -2, 2),
      1,
    ]);
  };
  return { height, normal };
}

class Coat {
  constructor(ground, seed) {
    this.rows = [];
    this.ground = ground;
    this.rng = random(seed);
  }
  // A piece by itself. color, then how glossy it is and how strong its pattern.
  put(
    [x, y, z],
    long,
    d,
    wide,
    n,
    { cup = -0.3, curl = 0, bend = 0, sharp = 0.3, tint, gloss = 0.3, mark = 0 },
  ) {
    this.rows.push(x, y, z, long, ...unit(d), wide, ...unit(n), cup, curl, bend, sharp, gloss, ...tint, mark);
  }
  // One that lies on the skin and points along d, its tip raised by lift.
  lay(x, y, d, long, wide, { lift = 0.15, up = 0, ...form }) {
    const n = this.ground.normal(x, y),
      k = d[0] * n[0] + d[1] * n[1],
      flat = unit([d[0] - k * n[0], d[1] - k * n[1], -k * n[2]]);
    this.put(
      [x, y, this.ground.height(x, y) + up],
      long,
      flat.map((v, i) => v + lift * n[i]),
      wide,
      n,
      form,
    );
  }
  // Cover the skin. rule(x, y, z) tells the size of a piece there, or nothing.
  *cover([x0, y0, x1, y1], tries, rule) {
    const cell = 0.5,
      grid = new Map();
    for (let i = 1; i <= tries; i++) {
      if (i % 500 === 0) yield;
      const x = mix(x0, x1, (i * 0.7548776662) % 1),
        y = mix(y0, y1, (i * 0.5698402911) % 1),
        z = this.ground.height(x, y);
      if (z < 0.02) continue;
      const one = rule(x, y, z);
      if (!one) continue;
      const gx = Math.floor(x / cell),
        gy = Math.floor(y / cell),
        apart = one.apart;
      let clear = true;
      for (let a = -2; a <= 2 && clear; a++)
        for (let b = -2; b <= 2 && clear; b++)
          for (const [px, py, r] of grid.get((gx + a) * 4096 + gy + b) ?? [])
            if (hypot(px - x, py - y) < 0.5 * (r + apart)) clear = false;
      if (!clear) continue;
      const key = gx * 4096 + gy;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push([x, y, apart]);
      this.lay(x, y, one.d, one.long, one.wide, one);
    }
  }
}
// Nearest point of a bent line: distance, and which side of it.
function toLine(points, x, y) {
  let best = 99,
    side = 1;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1],
      [bx, by] = points[i];
    const dx = bx - ax,
      dy = by - ay,
      k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    const d = hypot(x - ax - k * dx, y - ay - k * dy);
    if (d < best) {
      best = d;
      side = Math.sign(y - ay - k * dy) || 1;
    }
  }
  return [best, side];
}
// Where a spine drawn from (x, y) along d takes root: back along itself until it is well inside the
// flesh. Gives the root and how much longer the spine is for it, so its point stays where it was drawn.
function root(height, x, y, [dx, dy]) {
  const l = hypot(dx, dy);
  for (let k = 0; k < 4; k += 0.08)
    if (height(x - (k * dx) / l, y - (k * dy) / l) > 0.95) return [x - (k * dx) / l, y - (k * dy) / l, k];
  return [x, y, 0];
}
// Walk along a bent line in equal steps.
function walk(points, step, visit) {
  let left = 0,
    n = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1],
      [bx, by] = points[i],
      l = hypot(bx - ax, by - ay);
    for (; left < l; left += step)
      visit(mix(ax, bx, left / l), mix(ay, by, left / l), [(bx - ax) / l, (by - ay) / l], n++);
    left -= l;
  }
}

function* chameleon() {
  const mouth = [
    [-4.75, -1.25],
    [-3.6, -1.32],
    [-2.3, -1.6],
    [-1, -2.02],
    [0.3, -2.12],
    [1.3, -1.75],
  ];
  const ground = land(
    [
      [0.35, -0.2, 2.9, 2.15, 0, 1.9],
      [-2.7, -0.95, 2.25, 1.15, 0.12, 1.25],
      [2.1, 1.75, 1.15, 2.5, -0.62, 1.2],
      [-0.9, -2.25, 2.9, 0.95, -0.08, 1.2],
      [3.7, -2.6, 2.6, 2.7, 0, 1.9],
      [8.6, -3.5, 7, 3.7, -0.1, 2.6],
      [3.5, -5.9, 0.75, 2.4, 0.2, 1.5],
      [3, -8.6, 15, 0.95, 0.04, 1.3],
    ],
    (x, y) => -0.32 * exp(-((toLine(mouth, x, y)[0] / 0.13) ** 2)),
  );
  const coat = new Coat(ground, 5);
  const teal = ink(0x0a464e),
    lime = ink(0x2b4210),
    sun = ink(0x8f430a),
    coral = ink(0x8a1420),
    sky = ink(0x2a1468),
    cream = ink(0x9a916c);
  const tintAt = (x, y) => {
    // Bands that run from the eye, and saddles over the neck.
    const a = Math.atan2(y, x),
      band = smooth(0.25, 0.7, sin(5 * a + 1.1) * 0.6 + 0.3 * sin(1.9 * x - y));
    let c = blend(teal, lime, smooth(-2.5, 1.8, y + 0.35 * x));
    c = blend(c, sun, 0.85 * band * smooth(5, 2, hypot(x, y)));
    c = blend(c, coral, 0.8 * smooth(0.5, 0.95, sin(1.35 * x + 0.5 * y - 1.4)) * smooth(2.2, 3.4, x));
    return blend(c, sky, 0.75 * smooth(-1.5, -3.1, y) * smooth(2.5, 0, x));
  };
  const wood = [ink(0x5a3a1c), ink(0x8f6a38)];
  yield* coat.cover([-9.5, -9.6, 14, 5], 24000, (x, y) => {
    if (y < -7.5 + 0.04 * x || (x < -1 && y < -4))
      return {
        apart: 0.6,
        long: 1.5,
        wide: 0.3,
        d: [1, 0.04],
        cup: -0.6,
        sharp: 0.3,
        mark: 0.3,
        gloss: 0.1,
        tint: blend(...wood, coat.rng()),
      };
    const r = hypot(x, y),
      [far] = toLine(mouth, x, y);
    if (r < 2.12 || far < 0.2) return;
    const big = 0.24 + 0.13 * coat.rng() ** 3 + 0.05 * smooth(3, 7, x);
    return {
      apart: big * 0.74,
      long: big * 1.45,
      wide: big * 0.64,
      d: [0.95, 0.25 - 0.2 * (y > 0)],
      lift: 0.12,
      cup: -0.65,
      curl: -0.7,
      sharp: 0.08,
      gloss: 0.55,
      tint: tintAt(x, y).map((v) => v * (0.75 + 0.45 * coat.rng())),
    };
  });
  // Lips.
  for (const side of [1, -1])
    walk(mouth, 0.27, (x, y, [dx, dy]) => {
      const nx = -dy * side,
        ny = dx * side;
      coat.lay(x + 0.14 * nx - 0.16 * dx, y + 0.14 * ny - 0.16 * dy, [dx, dy], 0.36, 0.13, {
        lift: 0.04,
        up: 0.1,
        cup: -0.6,
        curl: -0.4,
        sharp: 0.08,
        gloss: 0.6,
        tint: side > 0 ? cream : blend(lime, cream, 0.5),
      });
    });
  // The turret of the eye: rings of beads on a cone.
  const top = ground.height(0, 0) + 0.85;
  for (let i = 0; i < 7; i++) {
    const r = 1.09 + 0.175 * i,
      count = 20 + 3 * i;
    for (let j = 0; j < count; j++) {
      const a = (TAU * (j + 0.5 * (i & 1))) / count,
        c = cos(a),
        s = sin(a);
      const ray = smooth(0.1, 0.6, sin(8 * a + 0.5));
      const tint = i
        ? blend(blend(teal, lime, 0.3 + 0.1 * i), i % 2 ? sun : coral, ray * 0.9)
        : ink(0x123a2e);
      coat.put(
        [r * c, r * s, top + 0.02 - 0.72 * (r - 1.09) ** 1.25],
        0.27,
        [c, s, -0.85],
        0.15 + 0.014 * i,
        [0.95 * c, 0.95 * s, 1],
        { cup: -0.4, curl: -0.5, sharp: 0.06, gloss: 0.7, tint },
      );
    }
  }
  // The comb on the helmet and down the back.
  const comb = [
    [-0.9, 2.05],
    [0.4, 2.75],
    [1.7, 3.75],
    [3.15, 4.3],
    [3.95, 3.6],
    [3.75, 2.3],
    [4.1, 1.1],
    [5.2, 0.1],
    [6.6, -0.1],
    [8.6, 0],
  ];
  walk(comb, 0.3, (x, y, [dx, dy], n) => {
    const out = [-dy, dx];
    // The line is where the crest was drawn. A casque of small round scales, like the neck's, one
    // over the next, rises out of the body to it, so that the spikes grow from hide and not from air.
    const d = unit([out[0] + 0.55 * dx, out[1] + 0.55 * dy, 0.15]);
    const [sx, sy] = [x - 0.2 * out[0], y - 0.2 * out[1]];
    const [, , more] = root(ground.height, sx, sy, d);
    for (let k = more, j = 0; k > 0.04; k -= 0.15, j++) {
      const aside = 0.08 * ((j % 2) * 2 - 1);
      const at = [sx - k * d[0] + aside * d[1], sy - k * d[1] - aside * d[0], 0.16 + 0.014 * j];
      coat.put(at, 0.36, d, 0.2, [0.5 * aside * 8 * d[1], -0.5 * aside * 8 * d[0], 1], {
        cup: -0.75,
        curl: -0.7,
        sharp: 0.08,
        gloss: 0.3,
        tint: blend(teal, lime, smooth(-1, 1, sin(1.7 * n + 2.3 * j))).map((v) => v * (0.3 + 0.2 * (j % 3))),
      });
    }
    coat.put([sx, sy, 0.35], 0.62 + 0.16 * sin(n * 1.7), d, 0.13, [0.2, 0.2, 1], {
      cup: -0.5,
      sharp: 0.75,
      gloss: 0.6,
      tint: blend(coral, sun, (n % 3) / 2),
    });
  });
  coat.lay(-4.1, -0.55, [1, 0.3], 0.3, 0.1, {
    up: 0.04,
    cup: 0.5,
    sharp: 0.2,
    gloss: 0.1,
    tint: [0.01, 0.015, 0.012],
  });
  return {
    rows: coat.rows,
    height: ground.height,
    top,
    frame: [0.3, -0.35, 4.9],
    skin: [lime, teal.map((x) => 0.3 * x)],
  };
}

function* owl() {
  const gap = 3.2,
    mid = gap / 2;
  const eyes = (x) => (x < mid ? 0 : gap);
  const ground = land(
    [
      [mid, 0.1, 4.7, 4.1, 0, 2.3],
      [mid, -6.6, 6.6, 4.6, 0, 2.9],
    ],
    (x, y) => {
      const r = hypot(x - eyes(x), y);
      return (
        -0.75 * exp(-((r / 1.35) ** 2)) +
        0.28 * exp(-(((r - 2.2) / 0.4) ** 2)) +
        0.5 * exp(-(((x - mid) / 0.35) ** 2)) * smooth(-1.6, 0, y) * smooth(3, 1, y)
      );
    },
  );
  const coat = new Coat(ground, 9);
  const cream = ink(0x43306a),
    tawny = ink(0x86172a),
    bark = ink(0x1a0a18),
    snow = ink(0x6a6c98),
    ash = ink(0x352a4a);
  yield* coat.cover([mid - 7, -8.5, mid + 7, 4.3], 14000, (x, y) => {
    const ex = eyes(x),
      dx = x - ex,
      r = hypot(dx, y);
    if (r < 1.18) return;
    const beak = hypot((x - mid) / 0.4, (y + 0.9) / 0.7) < 1;
    if (beak) return;
    const shade = 0.8 + 0.4 * coat.rng();
    if (r < 2.35 && y > -2.4) {
      const k = (r - 1.1) / 1.25;
      const tint = k > 0.72 ? blend(tawny, bark, smooth(0.72, 0.95, k)) : blend(snow, cream, k * 1.3);
      return {
        apart: 0.15 + 0.1 * k,
        long: 0.74 + 0.2 * k,
        wide: 0.125 + 0.065 * k,
        d: [dx / r, y / r],
        lift: 0.13,
        cup: -0.3,
        curl: 0.25,
        sharp: 0.45,
        gloss: 0.05,
        mark: 0.35,
        tint: tint.map((v) => v * shade),
      };
    }
    if (y < -2.2) {
      const down = [0.16 * (x - mid), -1];
      const pale = exp(-(((x - mid) / 2.2) ** 2));
      return {
        apart: 0.44,
        long: 1.4,
        wide: 0.38,
        d: down,
        lift: 0.16,
        cup: -0.35,
        curl: -0.25,
        sharp: 0.3,
        gloss: 0.08,
        mark: 1,
        tint: blend(tawny, cream, 0.35 + 0.6 * pale).map((v) => v * shade),
      };
    }
    const out = [x - mid, max(0.4, y + 1.6)],
      l = hypot(...out);
    return {
      apart: 0.25,
      long: 0.95,
      wide: 0.225,
      d: [out[0] / l, out[1] / l],
      lift: 0.13,
      cup: -0.35,
      curl: -0.4,
      sharp: 0.36,
      gloss: 0.08,
      mark: 0.9,
      tint: blend(tawny, blend(bark, ash, coat.rng()), 0.55 * coat.rng() + 0.15).map((v) => v * shade),
    };
  });
  for (const s of [-1, 1]) {
    const ex = mid + s * mid;
    for (let j = 0; j < 40; j++) {
      const a = (TAU * j) / 40;
      coat.put(
        [ex + 1.06 * cos(a), 1.06 * sin(a), ground.height(0, 0) + 0.62],
        0.3,
        [cos(a), sin(a), -0.5],
        0.1,
        [0.5 * cos(a), 0.5 * sin(a), 1],
        { cup: -0.5, curl: -0.5, sharp: 0.2, gloss: 0.4, tint: ink(0x170d08) },
      );
    }
    // Pale brows that part above the beak, and the horns.
    for (let k = 0; k < 15; k++) {
      const f = k / 14,
        x = mid + s * (0.22 + 1.9 * f),
        y = -0.15 + 2.35 * f ** 0.75;
      coat.lay(x, y, [s * (0.35 + 0.5 * f), 1], 1.05 + 0.35 * f, 0.15, {
        lift: 0.3,
        up: 0.16,
        cup: -0.3,
        curl: -0.25,
        sharp: 0.55,
        gloss: 0.05,
        mark: 0.2,
        tint: blend(snow, cream, coat.rng()),
      });
    }
    for (let k = 0; k < 13; k++) {
      const f = (k - 6) / 6;
      coat.put(
        [mid + s * (2.75 + 0.42 * f), 2.95 - 0.35 * abs(f), 1 - 0.16 * abs(f) + 0.03 * k],
        2.35 - 1.1 * f * f,
        [s * (0.52 + 0.28 * f), 1, 0.12],
        0.24,
        [0, -0.1, 1],
        {
          cup: -0.4,
          curl: -0.12,
          bend: -0.05 * s,
          sharp: 0.62,
          gloss: 0.08,
          mark: 0.85,
          tint: k % 2 ? tawny : bark,
        },
      );
    }
    // Whiskers beside the beak.
    for (let k = 0; k < 10; k++)
      coat.lay(mid + s * 0.3, -0.35 - 0.1 * k, [s * 1, -0.35 - 0.11 * k], 0.85, 0.055, {
        lift: 0.4,
        up: 0.12,
        curl: -0.5,
        sharp: 0.8,
        gloss: 0,
        tint: snow,
      });
  }
  const bz = ground.height(mid, -0.6) + 0.1;
  coat.put([mid, -0.42, bz], 1.75, [0, -0.6, 0.85], 0.43, [0, 0.8, 0.6], {
    cup: -0.95,
    curl: -1.75,
    sharp: 0.5,
    gloss: 1,
    tint: ink(0x4c4038),
  });
  coat.put([mid, -0.95, bz], 1, [0, -0.8, 0.5], 0.3, [0, 0.5, 0.8], {
    cup: -0.9,
    curl: -1.2,
    sharp: 0.4,
    gloss: 0.9,
    tint: ink(0x2a211c),
  });
  return {
    rows: coat.rows,
    height: ground.height,
    top: ground.height(0, 0) + 0.6,
    frame: [mid, 0.05, 5.1],
    skin: [tawny, bark],
    twin: gap,
  };
}

function* dragon() {
  const mouth = [
    [6.35, -1.75],
    [5.2, -1.95],
    [3.6, -1.85],
    [2, -2.15],
    [0.4, -2.4],
    [-1.1, -1.95],
  ];
  const ground = land(
    [
      [-0.6, -0.2, 3, 2.2, 0.1, 2],
      [2.9, -0.95, 3.1, 1.3, -0.13, 1.5],
      [5.45, -0.95, 1.05, 0.95, 0, 1.35],
      [1.8, -2.75, 3.9, 0.85, 0.06, 1.15],
      [-2, -1.7, 2, 1.9, 0, 2],
      [-6, -3.6, 4.6, 3.5, 0.35, 2.6],
      [-8.2, -7.4, 4.6, 4.6, 0, 2.6],
    ],
    (x, y) =>
      -0.3 * exp(-((toLine(mouth, x, y)[0] / 0.14) ** 2)) - 0.35 * exp(-(((hypot(x, y) - 1.25) / 0.35) ** 2)),
  );
  const coat = new Coat(ground, 13);
  const wine = ink(0x7c0f1e),
    fire = ink(0xe2421a),
    gold = ink(0xffc247),
    night = ink(0x2a0a1c),
    bone = ink(0xf2ddb0);
  yield* coat.cover([-11, -10, 6.8, 3], 17000, (x, y) => {
    const r = hypot(x, y),
      [far] = toLine(mouth, x, y);
    if (r < 1.42 || far < 0.2) return;
    const belly = smooth(-1.9, -3.4, y + 0.24 * min(0, x + 1)),
      size = 0.3 + 0.16 * smooth(2.2, 4.5, r) + 0.22 * smooth(-3, -7, x) + 0.1 * coat.rng();
    let tint = blend(fire, wine, smooth(-1.4, 1.2, y + 0.15 * x));
    tint = blend(tint, gold, max(0.85 * belly, 0.55 * smooth(2.1, 1.4, r)));
    tint = blend(tint, night, 0.4 * coat.rng() ** 2);
    return {
      apart: size * 0.78,
      long: size * 1.75,
      wide: size * 0.6,
      d: [-1, 0.12 + 0.1 * y - 0.25 * smooth(-3, -7, x)],
      lift: 0.2,
      cup: -0.6,
      curl: -0.35,
      sharp: 0.42,
      gloss: 0.8,
      mark: 0.12,
      tint,
    };
  });
  for (const side of [1, -1])
    walk(mouth, 0.36, (x, y, [dx, dy], n) => {
      const nx = -dy * side * -1,
        ny = dx * side * -1;
      coat.lay(x + 0.17 * nx, y + 0.17 * ny, [dx, dy], 0.52, 0.17, {
        lift: 0.06,
        up: 0.13,
        cup: -0.6,
        curl: -0.4,
        sharp: 0.24,
        gloss: 0.9,
        tint: blend(wine, night, 0.4),
      });
      // Teeth, long ones in front.
      if (n < 17 && n % 2 === (side > 0 ? 0 : 1)) {
        const fang = (n === 2 || n === 3 ? 0.85 : 0.42) * (1 - 0.02 * n);
        coat.put(
          [x + 0.06 * nx, y + 0.06 * ny, ground.height(x, y) + 0.3],
          fang,
          [-0.12, -side * -1 * ny * side, 0.1],
          0.1,
          [0, 0, 1],
          { cup: -0.8, curl: -0.3, sharp: 0.85, gloss: 0.9, tint: bone },
        );
      }
    });
  // Lids of heavy scales, then a brow of horn.
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 26; j++) {
      const a = (TAU * (j + 0.5 * i)) / 26,
        r = 1.05 + 0.2 * i;
      coat.put(
        [r * cos(a), r * sin(a), ground.height(0, 0) + 0.42 - 0.16 * i],
        0.42,
        [cos(a) - 0.35, sin(a), -0.4],
        0.14,
        [0.5 * cos(a), 0.5 * sin(a), 1],
        { cup: -0.6, curl: -0.6, sharp: 0.3, gloss: 0.8, tint: i ? fire : night },
      );
    }
  for (let k = 0; k < 8; k++) {
    const f = k / 7,
      x = mix(1.75, -1.7, f),
      y = 1.12 + 0.55 * sin(Math.PI * (0.25 + 0.6 * f));
    coat.lay(x, y, [-1, 0.42 + 0.25 * f], 1 + 0.75 * f, 0.27, {
      lift: 0.42,
      up: 0.18,
      cup: -0.75,
      curl: 0.3,
      sharp: 0.72,
      gloss: 0.9,
      tint: blend(gold, bone, f),
    });
  }
  // Horns, and spines down the neck and the cheek.
  for (const [x, y, z, long, dx, dy, wide] of [
    [-1.7, 1.55, 1.5, 5.6, -1, 0.42, 0.52],
    [-2.3, 1.3, 0.7, 4.6, -1, 0.66, 0.42],
    [-2.9, 0.35, 1.9, 3, -1, 0.1, 0.36],
    [-3.1, -0.6, 1.9, 2.5, -1, -0.12, 0.32],
    [-3, -1.5, 1.9, 2.1, -1, -0.35, 0.28],
  ])
    for (const back of [0, 1])
      coat.put(
        [x + 0.55, y - 0.05 * back - 0.5 * dy, z - 0.05 * back - 0.2],
        long + 0.5,
        [dx, dy, 0.12],
        wide * (back ? 1.1 : 1),
        [0, back ? -0.7 : 0.35, back ? 0.6 : 1],
        {
          cup: -0.95,
          curl: 0,
          bend: 0.13 * long * (dy > 0 ? 1 : -0.7),
          sharp: 0.8,
          gloss: 0.85,
          mark: 2,
          tint: blend(bone, gold, 0.3),
        },
      );
  walk(
    [
      [-3.4, 1.5],
      [-5.4, 0.75],
      [-7.6, 0.4],
      [-10, 0.3],
    ],
    0.5,
    (x, y, _, n) => {
      const [rx, ry, more] = root(ground.height, x, y - 0.4, [-0.7, 1]);
      coat.put(
        [rx, ry, 0.12],
        1.25 + 0.2 * (n % 2) + more,
        [-0.7, 1, 0.05],
        0.3,
        [0, 0, 1],
        {
          cup: -0.5,
          sharp: 0.75,
          gloss: 0.7,
          tint: blend(fire, gold, n % 2),
        },
      );
    },
  );
  for (let k = 0; k < 9; k++)
    coat.lay(1.7 + 0.42 * k, 0.72 - 0.085 * k, [-1, 0.9], 0.55, 0.2, {
      lift: 0.35,
      up: 0.05,
      cup: -0.7,
      sharp: 0.7,
      gloss: 0.9,
      tint: blend(gold, fire, k / 9),
    });
  coat.lay(5.95, -0.55, [-1, 0.35], 0.62, 0.2, {
    up: 0.07,
    cup: 0.6,
    sharp: 0.25,
    gloss: 0.1,
    tint: [0.02, 0.004, 0.004],
  });
  return {
    rows: coat.rows,
    height: ground.height,
    top: ground.height(0, 0) + 0.4,
    frame: [0.75, -0.25, 5],
    skin: [wine, night],
  };
}

// Chameleon, owl and dragon: the iris from the pupil out, and the light around the animal.
export const eyes = [
  { iris: [0xffb02a, 0xc02c0a, 0x340603], sea: [0x010504, 0x06201a, 0x2f5a3a] },
  { iris: [0xffd95a, 0xf28a0c, 0x6a2404], sea: [0x050b22, 0x18305e, 0xf6ead0] },
  { iris: [0xfff06a, 0xff7a12, 0x7a1204], sea: [0x12060c, 0x5a1812, 0xff8a2e] },
].map(({ iris, sea }) => ({ iris: iris.map((c) => new T.Color(c)), sea: sea.map((c) => new T.Color(c)) }));
const kinds = [chameleon, owl, dragon];
const made = [];
// Laid out once, the first time it is seen.
export function* beast(i) {
  if (made[i]) return made[i];
  const one = yield* kinds[i]();
  one.rows = new Float32Array(one.rows);
  one.count = one.rows.length / stride;
  one.skin = one.skin.map((c) => new T.Color(...c));
  Object.assign(one, eyes[i]);
  yield;
  one.ground = yield* sheet(one.height);
  return (made[i] = one);
}
// The skin under the pieces.
function* sheet(height) {
  const g = new T.PlaneGeometry(25, 15, 116, 72),
    at = g.attributes.position;
  g.translate(1.5, -2.4, 0);
  for (let i = 0; i < at.count; i++) {
    if (i % 1000 === 999) yield;
    at.setZ(i, max(-1, height(at.getX(i), at.getY(i)) - 0.1));
  }
  g.computeVertexNormals();
  return g;
}
