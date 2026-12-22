import { TAU, clamp, mix, random, smooth } from '../random.js';
import { curve } from './curve.js';

// Where the grains lie. Every picture is a density on one square grid, and the
// same grains are dealt out over it along a Hilbert curve. Neighbours in one
// picture are therefore neighbours in the next, and the sand travels in flocks.
export const GRAINS = 131072,
  ROW = 512;
// So many small steps may be taken before the show gets a turn again.
const CHUNK = 32768;
const SIDE = 512,
  HALF = 1.95,
  cell = (2 * HALF) / SIDE;

// Half the outline of a violin by Stradivari: millimeters from the bottom, then
// from the middle. A corner is given twice.
const half = [
  0, 0, 1, 26, 9, 60, 30, 90, 60, 103, 86, 103.5, 112, 96, 130, 89, 139, 90, 139, 90, 143, 74, 156, 61, 176,
  56, 196, 58, 211, 66, 219, 77, 219, 77, 229, 73, 246, 78, 266, 83.5, 288, 83, 311, 75, 331, 60, 346, 38,
  352, 16, 354, 0,
].map((v, i) => (i % 2 ? v * 0.01014 : (v - 177) * 0.01014));
export function outline() {
  const upper = curve(half, 10);
  const lower = upper
    .slice(1, -1)
    .map(([x, z]) => [x, -z])
    .reverse();
  return [...upper, ...lower];
}
export const fHole = (side) =>
  curve(
    [-0.42, 0.62, -0.36, 0.56, -0.28, 0.585, -0.18, 0.5, 0.02, 0.41, 0.14, 0.3, 0.2, 0.31, 0.24, 0.36],
    8,
  ).map(([x, z]) => [x, side * z]);

export class Pen {
  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE;
    this.c = canvas.getContext('2d', { willReadFrequently: true });
  }
  clear() {
    const { c } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#000';
    c.fillRect(0, 0, SIDE, SIDE);
    c.setTransform(1 / cell, 0, 0, 1 / cell, SIDE / 2, SIDE / 2);
    c.lineCap = c.lineJoin = 'round';
  }
  // Draw on both sides of the middle line.
  both(draw) {
    for (const side of [1, -1]) {
      this.c.save();
      this.c.scale(1, side);
      draw();
      this.c.restore();
    }
  }
  path(points, closed) {
    const { c } = this;
    c.beginPath();
    curve(points, 8, closed).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (closed) c.closePath();
  }
  // How dense, 0..1, and which tint, 0..1.
  ink(dense, tint) {
    return `rgb(${Math.round(255 * dense)},0,${Math.round(255 * tint)})`;
  }
  blob(points, dense, tint) {
    this.path(points, true);
    this.c.fillStyle = this.ink(dense, tint);
    this.c.fill();
  }
  line(points, wide, dense, tint, closed = false) {
    this.path(points, closed);
    this.c.lineWidth = wide;
    this.c.strokeStyle = this.ink(dense, tint);
    this.c.stroke();
  }
  dot(x, y, r, dense, tint, tall = r) {
    const { c } = this;
    c.beginPath();
    c.ellipse(x, y, r, tall, 0, 0, TAU);
    c.fillStyle = this.ink(dense, tint);
    c.fill();
  }
  read() {
    return this.c.getImageData(0, 0, SIDE, SIDE).data;
  }
}

// Animals seen from above. They look along +x, and like every figure on such a
// plate they are the same on both sides of the middle.
const beasts = {
  butterfly(p) {
    p.both(() => {
      const hind = [
        -0.02, 0.04, -0.12, 0.5, -0.3, 0.74, -0.56, 0.72, -0.74, 0.5, -1.08, 0.4, -1.08, 0.4, -0.78, 0.3,
        -0.5, 0.12, -0.25, 0.04,
      ];
      const fore = [
        0.24, 0.04, 0.5, 0.5, 0.72, 0.98, 0.7, 1.16, 0.44, 1.12, 0.14, 0.94, -0.06, 0.62, -0.02, 0.2, 0.04,
        0.04,
      ];
      p.blob(hind, 0.62, 0.55);
      p.line(hind, 0.055, 1, 1, true);
      for (const [x, z] of [
        [-0.3, 0.68],
        [-0.5, 0.64],
        [-0.68, 0.48],
      ])
        p.line([-0.06, 0.08, x * 0.5, z * 0.62, x, z], 0.018, 0.04, 0.5);
      p.dot(-0.5, 0.44, 0.1, 0.03, 0);
      p.dot(-0.5, 0.44, 0.066, 1, 0);
      p.blob(fore, 0.6, 0.3);
      p.line(fore, 0.065, 1, 1, true);
      for (const [x, z] of [
        [0.62, 1.0],
        [0.42, 1.02],
        [0.22, 0.9],
        [0.04, 0.66],
        [0.0, 0.4],
      ])
        p.line([0.1, 0.06, x * 0.42 + 0.08, z * 0.5, x, z], 0.018, 0.04, 0.3);
      p.line([0.5, 0.56, 0.32, 0.66, 0.14, 0.6], 0.03, 0.05, 0.2);
      for (let i = 0; i < 6; i++) p.dot(0.6 - 0.12 * i, 1.03 - 0.02 * i * i, 0.022, 0.1, 0);
      p.dot(0.42, 0.78, 0.075, 0.03, 0);
      p.dot(0.42, 0.78, 0.048, 1, 0.75);
      p.line([0.36, 0.03, 0.62, 0.14, 0.82, 0.3], 0.018, 1, 0.9);
      p.dot(0.83, 0.31, 0.032, 1, 0.9);
    });
    p.dot(-0.14, 0, 0.36, 1, 0.92, 0.062);
    p.dot(0.2, 0, 0.17, 1, 0.8, 0.085);
    p.dot(0.38, 0, 0.07, 1, 0.95);
    for (let i = 0; i < 6; i++) p.line([-0.12 - 0.06 * i, -0.06, -0.13 - 0.06 * i, 0.06], 0.014, 0.1, 0.8);
  },
  turtle(p) {
    p.both(() => {
      const fore = [
        0.5, 0.3, 0.62, 0.62, 0.46, 1.02, 0.12, 1.36, -0.06, 1.4, 0.02, 1.12, 0.12, 0.8, 0.22, 0.46,
      ];
      const back = [-0.62, 0.3, -0.84, 0.44, -1.12, 0.66, -1.22, 0.6, -1.12, 0.36, -0.84, 0.16];
      for (const limb of [fore, back]) {
        p.blob(limb, 0.55, 0.75);
        p.line(limb, 0.035, 1, 0.5, true);
      }
      // Scales on the flippers.
      for (let i = 0; i < 16; i++) p.dot(0.42 - 0.03 * i + 0.05 * (i % 2), 0.56 + 0.052 * i, 0.03, 0.08, 0.7);
      for (let i = 0; i < 5; i++) p.dot(-0.84 - 0.06 * i, 0.36 + 0.05 * i, 0.024, 0.08, 0.7);
    });
    p.line([-0.9, 0, -1.14, 0], 0.07, 0.9, 0.7);
    p.blob([0.66, -0.13, 0.86, -0.17, 1.08, -0.13, 1.2, 0, 1.08, 0.13, 0.86, 0.17, 0.66, 0.13], 0.8, 0.7);
    p.both(() => {
      p.dot(1.04, 0.11, 0.045, 0.02, 0);
      p.dot(1.04, 0.11, 0.022, 1, 0);
      p.line([0.8, 0.02, 0.86, 0.09, 0.98, 0.07], 0.016, 0.05, 0.6);
    });
    const shell = [
      0.74, 0, 0.66, 0.3, 0.4, 0.52, 0.02, 0.6, -0.4, 0.5, -0.76, 0.26, -0.94, 0, -0.76, -0.26, -0.4, -0.5,
      0.02, -0.6, 0.4, -0.52, 0.66, -0.3,
    ];
    p.blob(shell, 0.72, 0.2);
    p.line(shell, 0.07, 1, 0.05, true);
    // The plates: a row in the middle, one on each side, small ones on the rim.
    const seam = (points) => p.line(points, 0.03, 0.03, 0.2);
    const sharp = (...q) => q.flatMap(([x, z]) => [x, z, x, z]);
    p.both(() => {
      seam(
        sharp(
          [0.6, 0],
          [0.5, 0.16],
          [0.34, 0.2],
          [0.26, 0.13],
          [0.1, 0.22],
          [-0.02, 0.13],
          [-0.2, 0.2],
          [-0.32, 0.12],
          [-0.5, 0.16],
          [-0.62, 0.08],
          [-0.76, 0.1],
        ),
      );
      seam(sharp([0.34, 0.2], [0.42, 0.42]));
      seam(sharp([0.1, 0.22], [0.12, 0.48]));
      seam(sharp([-0.2, 0.2], [-0.24, 0.44]));
      seam(sharp([-0.5, 0.16], [-0.58, 0.3]));
      seam([0.56, 0.24, 0.42, 0.42, 0.12, 0.49, -0.24, 0.45, -0.58, 0.3, -0.78, 0.12]);
      for (let i = 0; i < 9; i++) {
        const a = 0.35 + 0.29 * i,
          x = -0.1 + 0.84 * Math.cos(a),
          z = 0.6 * Math.sin(a);
        seam([x * 0.86 - 0.01, z * 0.84, x * 0.99, z * 0.98]);
      }
      for (const [x, z] of [
        [0.42, 0.08],
        [0.1, 0.09],
        [-0.2, 0.08],
        [0.24, 0.33],
        [-0.06, 0.34],
        [-0.4, 0.3],
      ])
        p.dot(x, z, 0.07, 1, 0.45, 0.045);
    });
    for (const x of [0.26, -0.02, -0.32, -0.62]) seam([x, -0.13, x, 0.13]);
  },
};
export const kinds = { pattern: 0, butterfly: 1, turtle: 2, tree: 4, violin: 5 };
export const creatures = ['butterfly', 'turtle', 'tree'];

// The order in which a Hilbert curve visits the grid.
function* hilbert() {
  const order = new Uint32Array(SIDE * SIDE);
  for (let d = 0; d < order.length; d++) {
    let x = 0,
      y = 0,
      t = d;
    for (let s = 1; s < SIDE; s *= 2) {
      const rx = 1 & (t >> 1),
        ry = 1 & (t ^ rx);
      if (!ry) {
        if (rx) {
          x = s - 1 - x;
          y = s - 1 - y;
        }
        [x, y] = [y, x];
      }
      x += s * rx;
      y += s * ry;
      t >>= 2;
    }
    order[d] = y * SIDE + x;
    if (d % 16384 === 16383) yield;
  }
  return order;
}

// As the map of an array, with rests.
function* map(from, make) {
  const to = new from.constructor(from.length);
  for (let i = 0; i < from.length; i++) {
    to[i] = make(from[i], i);
    if (i % CHUNK === 0) yield;
  }
  return to;
}

function* blur(from, reach) {
  // Two box blurs in each direction, close enough to a round one.
  let a = from,
    b = new Float32Array(a.length);
  for (let pass = 0; pass < 4; pass++) {
    const step = pass % 2 ? SIDE : 1,
      line = pass % 2 ? 1 : SIDE;
    for (let j = 0; j < SIDE; j++) {
      const at = j * line;
      let sum = 0;
      for (let i = -reach; i < SIDE; i++) {
        if (i + reach < SIDE) sum += a[at + (i + reach) * step];
        if (i - reach > 0) sum -= a[at + (i - reach - 1) * step];
        if (i >= 0) b[at + i * step] = sum / (2 * reach + 1);
      }
    }
    [a, b] = [b, pass ? a : new Float32Array(a.length)];
    yield;
  }
  return a;
}

export class Sand {
  // Generators all the way: building one picture takes some ten milliseconds.
  *build(rng) {
    this.rng = rng;
    this.order = yield* hilbert();
    this.pen = new Pen();
    const { pen } = this,
      { c } = pen;
    pen.clear();
    const shape = outline();
    c.beginPath();
    shape.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
    c.closePath();
    c.fillStyle = pen.ink(1, 0);
    c.fill();
    for (const side of [1, -1]) {
      c.strokeStyle = pen.ink(0, 0);
      c.lineWidth = 0.1;
      c.beginPath();
      fHole(side).forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
      c.stroke();
    }
    const data = pen.read();
    this.mask = Float32Array.from({ length: SIDE * SIDE }, (_, i) => data[4 * i] / 255);
    yield;
    // Half the width of the plate at each x, with the corners smoothed away.
    const wide = new Float32Array(SIDE);
    for (const [x, z] of shape) {
      const i = Math.round((x + HALF) / cell);
      if (z >= 0) wide[clamp(i, 0, SIDE - 1)] = z;
    }
    let last = 0;
    for (let i = 0; i < SIDE; i++) last = wide[i] ||= last * (i > 498 ? 0 : 1);
    this.wide = wide.map((_, i) => {
      let sum = 0;
      for (let k = -14; k <= 14; k++) sum += wide[clamp(i + k, 0, SIDE - 1)];
      return Math.max(0.06, sum / 29);
    });
    yield;
  }
  // The still places of a plate that sounds one of its notes.
  *notes([m, n, p, q, k, bend]) {
    const { wide } = this;
    const u = new Float32Array(SIDE * SIDE);
    for (let i = 0; i < SIDE; i++) {
      if (i % 32 === 31) yield;
      const x = ((i + 0.5) * cell - HALF) / 1.8,
        w = wide[i];
      const a = Math.cos(m * Math.PI * x * 0.5 + (m % 2 ? Math.PI / 2 : 0)),
        b = Math.cos(p * Math.PI * x * 0.5 + (p % 2 ? Math.PI / 2 : 0));
      for (let j = 0; j < SIDE; j++) {
        const z = ((j + 0.5) * cell - HALF) / w,
          s = Math.abs(z);
        const at = j * SIDE + i;
        const ring = bend * Math.cos(5.2 * Math.hypot(x * 1.5, s * 0.9) + 0.6);
        u[at] = a * Math.cos(n * Math.PI * s * 0.5) + k * b * Math.cos(q * Math.PI * s * 0.5) + ring;
      }
    }
    return yield* this.still(u);
  }
  // As wide as a line of sand everywhere, however steep the wave is there.
  *still(u) {
    const { mask } = this,
      dense = new Float32Array(SIDE * SIDE);
    for (let j = 1; j < SIDE - 1; j++) {
      if (j % 64 === 0) yield;
      for (let i = 1; i < SIDE - 1; i++) {
        const at = j * SIDE + i;
        if (mask[at] < 0.5) continue;
        const slope = Math.hypot(u[at + 1] - u[at - 1], u[at + SIDE] - u[at - SIDE]) / (2 * cell);
        const d = Math.abs(u[at]) / (slope + 0.9);
        dense[at] = mask[at] * (Math.exp(-((d / 0.021) ** 2)) + 0.1 * Math.exp(-((d / 0.07) ** 2)) + 0.0022);
      }
    }
    dense.wave = u;
    return dense;
  }
  // How far it is from here to the edge of a shape, below zero inside it.
  *reach(own) {
    const far = [];
    for (const inside of [false, true]) {
      const d = new Float32Array(SIDE * SIDE);
      for (let i = 0; i < d.length; i++) d[i] = own[i] > 0.02 === inside ? 1e3 : 0;
      yield;
      const near = (i, j, step) => {
        if (d[j] + step < d[i]) d[i] = d[j] + step;
      };
      for (let i = SIDE + 1; i < d.length; i++) {
        if (i % CHUNK === 0) yield;
        near(i, i - 1, 1);
        near(i, i - SIDE, 1);
        near(i, i - SIDE - 1, 1.414);
        near(i, i - SIDE + 1, 1.414);
      }
      yield;
      for (let i = d.length - SIDE - 2; i >= 0; i--) {
        if (i % CHUNK === 0) yield;
        near(i, i + 1, 1);
        near(i, i + SIDE, 1);
        near(i, i + SIDE + 1, 1.414);
        near(i, i + SIDE - 1, 1.414);
      }
      yield;
      far.push(d);
    }
    return yield* map(far[0], (d, i) => (d - far[1][i]) * cell);
  }
  // The lines of a note bend, step by step, until they are those of a shape.
  *bend(from, to) {
    const steps = [];
    for (const k of [0.36, 0.68, 1]) {
      const u = yield* map(from, (x, i) => mix(x, to[i], k));
      steps.push(yield* this.deal(null, yield* this.still(u)));
    }
    return steps;
  }
  // Deal the grains out over what is drawn here.
  *deal(name, ground) {
    if (name === 'tree') {
      // The rings of its years come first.
      const rings = new Float32Array(SIDE * SIDE);
      for (let i = 0; i < rings.length; i++) {
        if (i % CHUNK === 0) yield;
        const x = ((i % SIDE) + 0.5) * cell - HALF + 0.12,
          z = (((i / SIDE) | 0) + 0.5) * cell - HALF - 0.1,
          q = Math.atan2(z, x);
        const r = Math.hypot(x, z) * (1 + 0.035 * Math.sin(3 * q + 1) + 0.02 * Math.sin(7 * q));
        rings[i] = Math.sin((Math.PI * r) / 0.125);
      }
      yield;
      const steps = yield* this.bend(ground.wave, rings);
      const tree = yield* this.tree(yield* this.still(rings));
      return { ...tree, steps };
    }
    const { pen, rng, order } = this;
    const size = SIDE * SIDE;
    let own = null,
      tint = null,
      steps = [];
    if (name) {
      pen.clear();
      beasts[name](pen);
      yield;
      const data = pen.read();
      yield;
      own = new Float32Array(size);
      tint = new Float32Array(size);
      for (let i = 0; i < size; i++) own[i] = data[4 * i] / 255;
      yield;
      // An animal is drawn the way the plate draws: line beside line.
      const far = yield* this.reach(own);
      const u = yield* map(far, (d) =>
        d > 0 ? Math.sin((Math.PI * d) / 0.15) : Math.sin((Math.PI * d) / 0.105),
      );
      yield;
      steps = yield* this.bend(ground.wave, u);
      ground = yield* this.still(u);
      for (let i = 0; i < size; i++) {
        if (i % CHUNK === 0) yield;
        const inside = far[i] < 0.018;
        if (!inside) {
          own[i] = 0;
          ground[i] *= Math.exp(-1.3 * far[i]);
          continue;
        }
        const drawn = own[i],
          edge = Math.exp(-((far[i] / 0.022) ** 2));
        const line = Math.sin((Math.PI * far[i]) / 0.105) ** 2;
        // The plate shows less between the lines, and what the pen left out.
        own[i] = drawn < 0.2 ? 0.05 : 0.2 + 0.85 * (1 - line) ** 3 + 0.6 * edge + (drawn > 0.9 ? 0.5 : 0);
        tint[i] = edge > 0.4 || drawn > 0.9 ? 0.5 : -0.5 * line;
      }
      yield;
    }
    const swell = own && (yield* blur(own, 9));
    const wide = own && (yield* blur(own, 20));
    let mine = 0,
      rest = 0;
    const both = ground.slice();
    for (let i = 0; i < size; i++) {
      if (i % CHUNK === 0) yield;
      if (own) {
        both[i] *= Math.max(0, 1 - 9 * wide[i]);
        mine += own[i];
      }
      rest += both[i];
    }
    yield;
    // Most of the sand goes into the animal.
    const share = own ? (0.36 * mine) / Math.max(1e-6, rest) : 1,
      total = own ? 1.36 * mine : rest;
    const at = new Float32Array(4 * GRAINS),
      lie = new Float32Array(4 * GRAINS);
    const step = total / GRAINS;
    let sum = 0,
      n = 0;
    const lift = 0.3;
    for (let d = 0; d < size && n < GRAINS; d++) {
      if (d % 16384 === 16383) yield;
      const i = order[d],
        a = own ? own[i] : 0,
        b = both[i] * share;
      sum += a + b;
      while (n < GRAINS && sum > (n + 0.5) * step) {
        const x = i % SIDE,
          y = (i / SIDE) | 0,
          k = 4 * n++;
        const beast = rng() * (a + b) < a;
        at[k] = (x + rng()) * cell - HALF;
        at[k + 1] = (y + rng()) * cell - HALF;
        if (beast) {
          const gx = swell[i + 2] - swell[i - 2],
            gy = swell[i + 2 * SIDE] - swell[i - 2 * SIDE];
          at[k + 2] = lift * Math.sqrt(Math.max(0, swell[i])) + 0.012 * rng();
          at[k + 3] = 1;
          lie[k] = clamp(-gx * 5, -1.6, 1.6);
          lie[k + 1] = clamp(-gy * 5, -1.6, 1.6);
          lie[k + 2] = tint[i];
          lie[k + 3] = 1;
        } else {
          at[k + 2] = 0.05 * rng() * Math.min(1, b / share);
          lie[k + 3] = 0.8 + 0.3 * at[k + 2] * 20;
          lie[k + 2] = 0;
        }
      }
    }
    // Rounding may leave the last few over.
    for (; n < GRAINS; n++) {
      at.copyWithin(4 * n, 4 * (n - 1), 4 * n);
      lie.copyWithin(4 * n, 4 * (n - 1), 4 * n);
    }
    yield;
    return { name: name ?? 'pattern', at, lie, steps };
  }
  // The whole instrument: what the plate was made for.
  *violin() {
    const { rng, mask } = this;
    const raw = [];
    const put = (x, y, z, nx, nz, tint, shade, part = 1) => raw.push([x, z, y, part, nx, nz, tint, shade]);
    const some = function* (share, draw) {
      for (let i = Math.round(share * GRAINS); i-- > 0;) {
        draw(rng(), rng());
        if (i % 2048 === 0) yield;
      }
    };
    const inside = (x, z) =>
      mask[
        clamp(Math.floor((z + HALF) / cell), 0, SIDE - 1) * SIDE +
          clamp(Math.floor((x + HALF) / cell), 0, SIDE - 1)
      ] > 0.5;
    // Waves in the sand around the bridge.
    const rim = outline();
    for (let part = 0; part < 2; part++) {
      yield* some(0.09, (a, b) => {
        for (let i = 0; i < 60; i++) {
          const x = -1.78 + 3.56 * rng(),
            z = -1.05 + 2.1 * rng();
          if (!inside(x, z)) continue;
          const r = Math.hypot(x - bridgeX, 1.25 * z);
          if (Math.cos(r * 30) < 0.35 + 0.6 * a || (Math.abs(z) < 0.24 && (x > 0.3 || x < -0.5))) continue;
          put(x, 0.02 * b, z, 0, 0, 0.1 * a, 0.8, 0);
          return;
        }
        const [x, z] = rim[Math.floor(a * rim.length)];
        put(x * 0.985, 0.03 * b, z * 0.97, 0, 0, 0, 0.9, 0);
      });
    }
    yield* some(0.05, (a, b) => {
      const i = a * (rim.length - 1),
        p = rim[Math.floor(i)],
        q = rim[Math.ceil(i)];
      put(mix(p[0], q[0], i % 1) * 0.982, 0.035 * b, mix(p[1], q[1], i % 1) * 0.965, 0, 0, -0.7, 1.1, 0);
    });
    // The fingerboard, round on top, and the neck under it.
    yield* some(0.22, (a, b) => {
      const s = 2 * b - 1,
        x = mix(boardX, nutX, a),
        hw = mix(0.215, 0.12, a);
      put(x, mix(0.27, 0.19, a) - 0.035 * s * s, hw * s, 0, 0.7 * s, -1, 0.55);
    });
    yield* some(0.1, (a, b) => {
      const s = b < 0.5 ? -1 : 1,
        x = mix(boardX, nutX, a);
      put(x, mix(0.235, 0.155, a) - 0.14 * rng(), s * mix(0.215, 0.12, a), 0, 1.6 * s, -0.2, 0.95);
    });
    // The box of the pegs: two cheeks and the hollow between them.
    yield* some(0.06, (a, b) => {
      const x = mix(nutX, 3.68, a),
        s = b < 0.5 ? -1 : 1,
        hw = mix(0.115, 0.075, a);
      if (rng() < 0.55) put(x, mix(0.17, 0.06, a), s * hw * (1 - 0.35 * rng()), 0, 0.2 * s, 0, 1.15);
      else put(x, mix(0.17, 0.06, a) - 0.18 * rng(), s * hw, 0, 1.6 * s, -0.4, 0.95);
    });
    // The scroll winds round twice, and its middle stands out on both sides.
    yield* some(0.08, (a, b) => {
      const turn = a * 2.15 * TAU,
        r = 0.235 * Math.exp(-0.135 * turn) * (rng() < 0.7 ? 1 : 0.9),
        out = 0.075 + 0.085 * smooth(0, 1, a);
      const s = 2 * b - 1,
        edge = Math.abs(s) > 0.8 ? 1 : 0;
      put(
        3.79 + r * Math.sin(turn - 0.5),
        -0.04 + r * Math.cos(turn - 0.5),
        out * s,
        0.5 * Math.sin(turn - 0.5),
        s,
        edge ? 0.5 : -0.4,
        edge ? 1.3 : 0.95,
      );
    });
    for (let i = 0; i < 4; i++) {
      const x = 3.17 + 0.125 * i,
        s = i % 2 ? 1 : -1,
        y = 0.08 - 0.02 * i;
      yield* some(0.0075, (a, b) =>
        put(
          x + 0.024 * Math.cos(TAU * b),
          y + 0.024 * Math.sin(TAU * b),
          s * mix(-0.12, 0.32, a),
          Math.cos(TAU * b),
          0,
          -0.6,
          0.8,
        ),
      );
      yield* some(0.0075, (a, b) => {
        const r = Math.sqrt(a);
        put(
          x + 0.075 * r * Math.cos(TAU * b),
          y + 0.03 * (rng() - 0.5),
          s * (0.39 + 0.085 * r * Math.sin(TAU * b)),
          0.3 * Math.cos(TAU * b),
          0,
          -0.5,
          0.9,
        );
      });
    }
    yield;
    // The bridge with its two feet, and the tailpiece.
    yield* some(0.055, () => {
      for (let i = 0; i < 40; i++) {
        const z = 0.44 * rng() - 0.22,
          y = 0.36 * rng(),
          s = Math.abs(z);
        const top = 0.355 - 2.2 * z * z,
          wide = mix(0.215, 0.19, y / 0.36) - 0.06 * Math.exp(-(((y - 0.15) / 0.05) ** 2));
        const hole =
          (y < 0.06 && s < 0.12) || Math.hypot(s - 0.095, y - 0.13) < 0.035 || Math.hypot(z, y - 0.2) < 0.04;
        if (y > top || s > wide || hole) continue;
        put(bridgeX + 0.022 * (rng() - 0.5), y, z, 0.4, 0, -0.12, 1.2);
        return;
      }
    });
    yield* some(0.085, (a, b) => {
      const s = 2 * b - 1,
        hw = mix(0.09, 0.2, a ** 0.8);
      put(
        mix(-1.66, -0.62, a),
        mix(0.12, 0.235, a) - 0.05 * s * s,
        hw * s,
        0,
        0.8 * s,
        a > 0.93 ? 0 : -1,
        a > 0.93 ? 1.3 : 0.55,
      );
    });
    yield* some(0.006, (a, b) =>
      put(mix(-1.8, -1.64, a), 0.07 + 0.05 * a, 0.05 * (b < 0.5 ? -1 : 1), 0, 0, 0.05, 1),
    );
    // Four strings.
    for (let k = 0; k < 4; k++)
      yield* some(0.0258, (a, b) => {
        const x = mix(-0.64, a > 0.94 ? 3.17 + 0.125 * k : nutX, a > 0.94 ? 1 : a / 0.94);
        const [y, z] = stringAt(k, x);
        put(x, y + 0.008 * b, z + 0.008 * (rng() - 0.5), 0, 0, 0, 1.5, 2 + k);
      });
    yield;
    return yield* this.pack('violin', raw);
  }
  // The wood remembers what it was. This one stands: a trunk, limbs that fork and
  // fork again, and leaves of a few grains each. Part 1.0 to 1.9 says how late a
  // grain comes when it grows.
  *tree(ground) {
    const { order } = this,
      rng = random(4242),
      raw = [],
      limbs = [],
      twigs = [];
    const unit = (v) => {
      const n = Math.hypot(...v) || 1;
      return v.map((x) => x / n);
    };
    const grow = (from, way, long, wide, depth, late) => {
      let at = from,
        dir = way;
      const steps = depth > 3 ? 5 : 3;
      for (let i = 0; i < steps; i++) {
        // It winds a little and always looks for the light.
        dir = unit(dir.map((x, k) => x + 0.34 * (rng() - 0.5) + (k === 1 ? 0.1 : 0)));
        const next = at.map((x, k) => x + (dir[k] * long) / steps);
        const thin = 1 - (0.34 * i) / steps,
          then = 1 - (0.34 * (i + 1)) / steps;
        limbs.push({ a: at, b: next, r: wide * thin, s: wide * then, late: late + (0.09 * i) / steps });
        if (depth < 3) twigs.push({ at: next, late: late + 0.1, depth });
        at = next;
      }
      if (!depth) return;
      const n = depth > 4 ? 4 : rng() < 0.4 ? 3 : 2,
        turn = rng() * TAU;
      const side = unit([dir[1], -dir[0], 0.3]),
        other = [
          dir[1] * side[2] - dir[2] * side[1],
          dir[2] * side[0] - dir[0] * side[2],
          dir[0] * side[1] - dir[1] * side[0],
        ];
      for (let i = 0; i < n; i++) {
        const q = turn + (i * TAU) / n,
          open = 0.62 + 0.3 * rng();
        const out = dir.map((x, k) => x + open * (Math.cos(q) * side[k] + Math.sin(q) * other[k]));
        grow(
          at,
          unit(out),
          long * (0.7 + 0.14 * rng()),
          wide * (n > 2 ? 0.56 : 0.66),
          depth - 1,
          late + 0.13,
        );
      }
    };
    grow([0, 0.02, 0], [0.12, 1, 0.02], 0.72, 0.085, 5, 0);
    // Roots, over the wood and into it.
    for (let i = 0; i < 9; i++) {
      let q = (i / 9) * TAU + 0.4 * rng(),
        at = [0.03 * Math.cos(q), 0.07, 0.03 * Math.sin(q)];
      const reach = 0.07 + 0.05 * rng();
      for (let j = 0; j < 6; j++) {
        q += 0.7 * (rng() - 0.5);
        const next = [at[0] + reach * Math.cos(q), 0.045 * (1 - j / 5), at[2] + reach * Math.sin(q)];
        limbs.push({ a: at, b: next, r: 0.045 * (1 - j / 7), s: 0.045 * (1 - (j + 1) / 7), late: 0 });
        at = next;
      }
    }
    yield;
    const weight = limbs.map(
      ({ a, b, r }) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * (r + 0.004),
    );
    const all = weight.reduce((x, y) => x + y);
    const bark = 0.3 * GRAINS;
    for (const [i, { a, b, r, s, late }] of limbs.entries()) {
      if (i % 40 === 39) yield;
      const n = Math.ceil((bark * weight[i]) / all);
      const d = unit(b.map((x, k) => x - a[k])),
        u = unit([d[1], -d[0], 0.01]),
        v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
      for (let k = 0; k < n; k++) {
        const t = rng(),
          q = rng() * TAU,
          wide = mix(r, s, t) * (1 + 0.1 * Math.sin(5 * q + 9 * t));
        const n3 = u.map((x, m) => x * Math.cos(q) + v[m] * Math.sin(q)),
          p = a.map((x, m) => mix(x, b[m], t) + wide * n3[m]);
        const up = Math.max(0.25, n3[1] + 0.35);
        raw.push([
          p[0],
          p[2],
          Math.max(0.004, p[1]),
          1 + late,
          n3[0] / up,
          n3[2] / up,
          -1,
          0.42 + 0.3 * rng(),
        ]);
      }
    }
    yield;
    // A leaf is a small dish that hangs its tip.
    const leaves = Math.floor((0.56 * GRAINS) / 10);
    for (let i = 0; i < leaves; i++) {
      const { at, late, depth } = twigs[Math.floor(rng() * twigs.length)];
      const q = rng() * TAU,
        far = (0.03 + 0.085 * rng()) * (depth ? 1 : 1.25),
        rise = 0.09 * (rng() - 0.45);
      const c = [at[0] + far * Math.cos(q), at[1] + rise, at[2] + far * Math.sin(q)];
      const long = 0.028 + 0.014 * rng(),
        dip = 0.2 + 0.7 * rng();
      const tint = rng() < 0.16 ? 0.14 + 0.12 * rng() : -0.28 - 0.5 * rng() ** 1.4,
        shade = 0.78 + 0.45 * smooth(0.7, 2.2, c[1]) + 0.18 * rng();
      for (let k = 0; k < 10; k++) {
        const x = (k + rng()) / 5 - 1,
          y = 0.42 * (1 - x * x) * (2 * rng() - 1);
        raw.push([
          c[0] + long * (x * Math.cos(q) - y * Math.sin(q)),
          c[2] + long * (x * Math.sin(q) + y * Math.cos(q)),
          c[1] - long * dip * x,
          1 + late,
          0.8 * Math.cos(q) * dip + 0.5 * (rng() - 0.5),
          0.8 * Math.sin(q) * dip + 0.5 * (rng() - 0.5),
          tint,
          shade,
        ]);
      }
      if (i % 400 === 399) yield;
    }
    // The rest stays where the last note left it, but not under the tree.
    let sum = 0;
    const size = SIDE * SIDE,
      open = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      if (i % CHUNK === 0) yield;
      const x = ((i % SIDE) + 0.5) * cell - HALF,
        z = (((i / SIDE) | 0) + 0.5) * cell - HALF;
      sum += open[i] = ground[i] * smooth(0.35, 0.75, Math.hypot(x, z));
    }
    yield;
    const rest = GRAINS - raw.length;
    let run = 0,
      n = 0;
    for (let d = 0; d < size && n < rest; d++) {
      if (d % 16384 === 16383) yield;
      const i = order[d];
      run += open[i];
      for (; n < rest && run > ((n + 0.5) * sum) / rest; n++)
        raw.push([
          ((i % SIDE) + rng()) * cell - HALF,
          (((i / SIDE) | 0) + rng()) * cell - HALF,
          0.03 * rng(),
          0,
          0,
          0,
          0.1 * rng(),
          0.9,
        ]);
    }
    yield;
    return yield* this.pack('tree', raw);
  }
  // Bring the grains in the order of the other pictures.
  *pack(name, raw) {
    const place = new Uint32Array(SIDE * SIDE);
    this.order.forEach((i, d) => (place[i] = d));
    yield;
    const keys = yield* map(new Float64Array(GRAINS), (_, i) => {
      const [x, z] = raw[i] ?? raw[i % raw.length];
      const u = clamp(Math.floor(((x + 1.8) / 5.9) * SIDE), 0, SIDE - 1),
        v = clamp(Math.floor((z / 5.9 + 0.5) * SIDE), 0, SIDE - 1);
      return place[v * SIDE + u] * GRAINS + i;
    });
    keys.sort();
    yield;
    const at = new Float32Array(4 * GRAINS),
      lie = new Float32Array(4 * GRAINS);
    for (const [n, key] of keys.entries()) {
      if (n % 16384 === 16383) yield;
      const r = raw[(key % GRAINS) % raw.length];
      for (let j = 0; j < 4; j++) {
        at[4 * n + j] = r[j];
        lie[4 * n + j] = r[4 + j];
      }
    }
    yield;
    return { name, at, lie };
  }
}
export const bridgeX = -0.18,
  boardX = 0.38,
  nutX = 3.04;
// Height and place across of string k at x.
export function stringAt(k, x) {
  const s = k - 1.5;
  const top = 0.375 - 2.2 * (0.113 * s) ** 2;
  if (x < bridgeX) {
    const f = (x + 0.64) / (bridgeX + 0.64);
    return [mix(0.24, top, f), mix(0.075, 0.113, f) * s];
  }
  const f = Math.min(1, (x - bridgeX) / (nutX - bridgeX));
  return [mix(top, 0.205, f), mix(0.113, 0.05, f) * s];
}
