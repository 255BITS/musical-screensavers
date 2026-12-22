import { clamp, mix, smooth } from '../../random.js';
import { egg, join, rod } from '../sculpt.js';

// All the clouds as one sheep. They run together into a tall cumulus, and out of
// that come a neck, a face and legs of mist: the same puffs, from first to last.
const { sin, cos, PI, max, min, sqrt, abs, hypot, round } = Math;
// How many puffs a beast of the flock has.
export const each = 118;
const throat = 70,
  heart = 110,
  shins = 84,
  tail = 14,
  fleece = 420,
  trunk = throat + heart + tail + fleece + shins,
  skull = 40,
  face = 250,
  nose = 40,
  curls = 92,
  ruff = 76,
  leaves = 34,
  bust = skull + face + nose + curls + ruff + 2 * leaves,
  mists = 110;
const solid = trunk + bust;
export const giantAll = solid + mists;
const big = 1.42;

// Yaw about the upright, x is forward.
export const spin = (out, x, y, z, a) => {
  const c = cos(a),
    s = sin(a);
  out[0] = x * c + z * s;
  out[1] = y;
  out[2] = z * c - x * s;
  return out;
};

// Its face as a distance: a round forehead, cheeks, a short soft nose.
function mask(x, y, z) {
  z = abs(z);
  let d = egg(x, y, z, 0, 0.004, 0, 0.112, 0.1, 0.088);
  d = join(d, rod(x, y, z, [0.05, -0.018, 0], [0.182, -0.094, 0], 0.068, 0.037), 0.05);
  d = join(d, egg(x, y, z, 0.03, -0.045, 0.05, 0.065, 0.055, 0.04), 0.03);
  return join(d, egg(x, y, z, 0.194, -0.098, 0.008, 0.032, 0.033, 0.032), 0.03);
}
// The puff of a cloud at a place of the head: across, up, away, radius, how loose,
// how much, how dark, how curly, how far out on an ear.
function bustForm(w) {
  const { rng } = w,
    out = [];
  for (let i = 0; i < skull; i++) {
    const k = i / (skull - 1),
      v = w.sample(1);
    out.push([
      -0.05 + 0.22 * k,
      0.01 - 0.095 * k + 0.012 * v[0],
      0.02 * v[1],
      0.08 - 0.045 * k,
      0.25,
      0.7,
      0.9,
    ]);
  }
  for (let i = 0; i < face; i++) {
    const y = 1 - (2 * (i + 0.5)) / face,
      a = 2.39996 * i,
      e = sqrt(1 - y * y);
    // More of them in front, where the face is.
    const d = [0.35 + e * cos(a), y, e * sin(a)],
      l = hypot(...d),
      from = [0.055, -0.025, 0];
    let r = 0;
    for (let k = 0; k < 26; k++) r += 0.8 * max(4e-4, -mask(...d.map((x, j) => from[j] + (r * x) / l)));
    const p = d.map((x, j) => from[j] + ((r - 0.016) * x) / l),
      wool = smooth(0.0, -0.06, p[0]);
    out.push([
      ...p,
      (0.024 + 0.016 * rng()) * mix(1, 0.62, smooth(0.08, 0.2, p[0])),
      0.14,
      1,
      mix(1, 0.2, wool),
      0.35,
    ]);
  }
  for (let i = 0; i < nose; i++) {
    // The round soft end of the nose.
    const y = 1 - (2 * (i + 0.5)) / nose,
      a = 2.39996 * i,
      e = sqrt(1 - y * y);
    out.push([0.183 + 0.034 * e * cos(a), -0.095 + 0.032 * y, 0.034 * e * sin(a), 0.021, 0.14, 1, 0.9, 0.2]);
  }
  for (let i = 0; i < curls; i++) {
    // Locks on its forehead, the longest in the middle.
    const a = 2.39996 * i,
      k = sqrt((i + 0.5) / curls),
      x = 0.004 + 0.106 * k * cos(a),
      z = 0.094 * k * sin(a),
      lock = rng();
    const y = 0.128 + 0.022 * lock - 0.075 * k * k - 0.75 * max(0, x - 0.03);
    out.push([x, y, z, 0.03 + 0.013 * rng(), 0.16, 1, 0.12 * (1 - lock), 1]);
  }
  for (let i = 0; i < ruff; i++) {
    const b = 2.39996 * i,
      k = (i + 0.5) / ruff,
      r = 0.108 + 0.022 * k;
    // Under the chin it lies farther back.
    out.push([
      -0.045 - 0.1 * k - 0.05 * max(0, -cos(b)),
      -0.012 + 1.02 * r * cos(b),
      r * sin(b),
      0.042 + 0.014 * rng(),
      0.2,
      1,
      0.08,
      1,
    ]);
  }
  for (const side of [-1, 1])
    for (let i = 0; i < leaves; i++) {
      // Ears are thin, so the light comes through them.
      const k = (i + 0.5) / leaves,
        wide = 0.032 * sin(PI * (0.12 + 0.82 * k)) ** 0.9,
        lane = ((i * 0.618) % 1) * 2 - 1;
      out.push([
        -0.03 - 0.02 * k + 0.01 * lane,
        0.05 - 0.012 * k - 0.075 * k * k + wide * lane,
        side * (0.082 + 0.2 * k),
        0.012 + 0.42 * wide,
        0.15,
        0.7,
        0.8 - 0.35 * abs(lane) - 0.2 * k,
        0,
        k,
      ]);
    }
  return out;
}

// Across, up, away, radius, how loose, how much, how dark, how curly; in lengths
// of its body.
function trunkForm(w) {
  const { rng } = w,
    out = [];
  // Its fleece is a cloud: domes on domes.
  const domes = Array.from({ length: 34 }, (_, k) => {
    const y = 1 - (2 * (k + 0.5)) / 34,
      a = 2.39996 * k + 0.5 * w.sample(1)[0],
      e = sqrt(1 - y * y);
    return [e * cos(a), y, e * sin(a), 0.34 + 0.16 * rng()];
  });
  const ball = (i, n) => {
    const y = 1 - (2 * (i + 0.5)) / n,
      a = 2.39996 * i,
      e = sqrt(1 - y * y);
    return [e * cos(a), y, e * sin(a)];
  };
  for (let i = 0; i < throat; i++) {
    const k = i / (throat - 1),
      a = 2.4 * i,
      r = 0.105 * (1 - 0.3 * k) * sqrt((i % 7) / 6);
    out.push([k, r * cos(a), r * sin(a), 0.115 - 0.03 * k + 0.02 * rng(), 0.25, 0.9, 0, 0.5]);
  }
  for (let i = 0; i < heart; i++) {
    const [x, y, z] = ball(i, heart);
    out.push([0.27 * x, 0.165 * y, 0.16 * z, 0.1, 0.2, 0.3]);
  }
  for (let i = 0; i < tail; i++) {
    const k = i / (tail - 1);
    out.push([
      -0.45 - 0.05 * sin(2.6 * k),
      0.1 - 0.24 * k,
      0.012 * w.sample(1)[0],
      0.05 - 0.012 * k,
      0.4,
      1,
      0.1,
    ]);
  }
  for (let i = 0; i < fleece; i++) {
    const d = ball(i, fleece),
      v = w.sample(1);
    let high = 0;
    for (const [x, u, z, r] of domes) {
      const q = 1 - ((x - d[0]) ** 2 + (u - d[1]) ** 2 + (z - d[2]) ** 2) / (r * r);
      if (q > 0) high = max(high, r * sqrt(q));
    }
    const deep = 0.72 + 0.78 * high + 0.02 * v[1];
    out.push([
      0.45 * deep * d[0],
      (d[1] > 0 ? 0.285 : 0.26) * deep * d[1],
      0.27 * deep * d[2],
      0.038 + 0.032 * rng(),
      0.18 + 0.2 * rng(),
      0.7,
      // Between the domes and under the belly it is in its own shade.
      0.25 * (1 - smooth(0.22, 0.44, high)) + 0.25 * smooth(0.1, -0.9, d[1]),
      0.75,
    ]);
  }
  for (let i = 0; i < shins; i++) {
    const leg = i % 4,
      down = ((i / 4) | 0) / (shins / 4 - 1),
      v = w.sample(1);
    // Below the knee a leg is mist.
    out.push([
      (leg & 1 ? 0.25 : -0.27) + 0.05 * down * v[0] + (leg & 1 ? 0.015 : -0.03) * sin(PI * down),
      -0.2 - 0.52 * down,
      (leg & 2 ? 0.12 : -0.12) + 0.03 * v[1],
      0.078 - 0.03 * sin(PI * min(1, 1.2 * down)) + 0.05 * down * down,
      0.3 + 0.7 * down,
      1 - 0.86 * smooth(0.3, 0.95, down),
    ]);
  }
  return out;
}

// The cumulus in between: across, up from the middle, radius of each dome. Its
// tallest tower stands where the head will come out.
const heap = [
  [-0.6, -0.1, 0.13],
  [-0.38, 0.0, 0.2],
  [-0.1, 0.1, 0.25],
  [0.18, 0.04, 0.23],
  [0.32, 0.17, 0.2],
  [0.45, 0.3, 0.16],
  [0.58, 0.13, 0.15],
];
const foot = -0.2;

export class Giant {
  constructor(flock) {
    const { w } = flock;
    Object.assign(this, { flock, trunk: trunkForm(w), bust: bustForm(w) });
    Object.assign(this, { at: [0, 0, -11], size: 5, yaw: 0, show: 0, made: 0 });
    Object.assign(this, { low: 0, turn: 0, near: 0, back: 0, chew: 0, perk: 0, burst: 0 });
    this.mist = Array.from({ length: mists }, (_, i) => [
      w.rng(),
      w.rng(),
      w.rng(),
      0.6 + 0.4 * w.rng(),
      i % 5 < 3,
    ]);
    // Where each puff is in the cumulus.
    this.heap = [...this.trunk, ...this.bust].map(([x, y], i) => {
      if (i < throat) [x, y] = [0.3 + 0.25 * x, 0.1 + 0.3 * x];
      if (i >= trunk) [x, y] = [0.45 + 0.7 * x, 0.3 + y];
      let best = 9,
        dome;
      for (const l of heap) {
        const d = hypot(x - l[0], y - l[1]) - l[2] + 0.12 * ((i * 0.618) % 1);
        if (d < best) [best, dome] = [d, l];
      }
      const up = 1 - 2 * ((i * 0.7548) % 1),
        e = sqrt(1 - up * up),
        a = 2.39996 * i,
        r = dome[2] * (0.72 + 0.28 * ((i * 0.382) % 1));
      const high = dome[1] + r * up;
      return [
        dome[0] + r * e * cos(a),
        high < foot ? foot + 0.12 * (high - foot) : high,
        r * e * sin(a),
        0.026 + 0.1 * dome[2] + 0.025 * w.rng(),
      ];
    });
  }
  // A place on its head, in the world. near brings it over the hill and up to us.
  crown(x, y, z, flap = 0) {
    const { low, turn, size, yaw, at, near, back, chew } = this;
    const pitch = mix(-0.02, -0.62, low) - 0.16 * near + 0.05 * chew + (0.3 + 0.1 * near) * back,
      p = [0, 0, 0];
    y += flap;
    [x, y] = [x * cos(pitch) - y * sin(pitch), x * sin(pitch) + y * cos(pitch)];
    spin(p, x * big, y * big, z * big, turn);
    spin(p, p[0] + mix(0.64, 0.74, low), p[1] + mix(0.35, 0.1, low), p[2] + 0.1, yaw);
    if (near > 0) {
      spin(this.anchor, mix(0.64, 0.74, low), mix(0.35, 0.1, low), 0.1, yaw);
      this.reach.forEach((to, i) => (p[i] += near * ((to - at[i]) / size - this.anchor[i])));
    }
    return [at[0] + size * p[0], at[1] + size * p[1], at[2] + size * p[2]];
  }
  anchor = [0, 0, 0];
  reach = [0, 0.3, -4];
  // Which puff of which cloud becomes what. Each cloud flows as a whole to its
  // part of the cumulus, and there each puff takes the near place.
  gather() {
    const { yaw, at, size } = this,
      { beasts } = this.flock,
      p = [0, 0, 0];
    const parts = this.heap.map(([x, y, z], i) => {
      spin(p, x, y, z, yaw);
      const across = p[0] * size + at[0];
      // Not cut with a knife: neighbors share their border.
      return [i, y, across, across + 0.3 * size * (((i * 0.618) % 1) - 0.5)];
    });
    parts.sort((a, b) => a[3] - b[3]);
    const clouds = beasts
      .filter((b) => !b.hill)
      .sort((a, b) => a.at[0] / (4 - a.at[2]) - b.at[0] / (4 - b.at[2]));
    this.sources = null;
    if (!clouds.length) return;
    this.sources = new Int16Array(solid);
    this.late = new Float32Array(solid);
    const whole = clouds.reduce((sum, b) => sum + b.size, 0);
    let from = 0,
      share = 0;
    for (const b of clouds) {
      share += b.size / whole;
      const to = round(share * parts.length),
        list = parts.slice(from, to),
        middle = [0, 0];
      let left = 99,
        right = -99;
      for (const q of list) {
        middle[0] += q[2] / list.length;
        middle[1] += q[1] / list.length;
        left = min(left, q[2]);
        right = max(right, q[2]);
      }
      // Where it has to be, and how much larger, before it lets go of its shape.
      b.goal = [middle[0], at[1] + size * middle[1], clamp((right - left) / (1.1 * b.size), 0.8, 2)];
      for (const q of list) {
        const x = (2.2 * (q[2] - middle[0])) / size,
          y = q[1] - middle[1];
        let best = 99;
        b.puff.forEach(([a, c, , r, thin], j) => {
          const d = hypot(a - x, c - y) + 0.5 * ((j * 0.618 + q[0] * 0.382) % 1) - r + (thin < 1 ? 9 : 0);
          if (d < best) [best, this.sources[q[0]]] = [d, b.i * each + j];
        });
        this.late[q[0]] = 0.4 * ((q[0] * 0.7548) % 1);
      }
      from = to;
    }
    // The face comes last.
    for (let i = trunk; i < solid; i++) this.late[i] = 0.55 + 0.45 * this.late[i];
  }
  fill(t) {
    const {
        flock,
        trunk: body,
        bust: head,
        mist,
        size,
        yaw,
        at,
        show,
        low,
        near,
        sources,
        late,
        burst,
      } = this,
      { seat, trait, moving, beasts } = flock;
    const p = [0, 0, 0],
      h = [0, 0, 0];
    if (show <= 0) {
      for (let i = moving; i < moving + giantAll; i++) seat[4 * i + 3] = 0;
      return;
    }
    const there = smooth(0.02, 0.12, show) * (1 - smooth(0.86, 1, burst));
    const place = (n, x, y, z, r, loose, much, dark = 0, curl = 0, front, over = 0) => {
      const i = moving + n;
      let q = 1,
        first = r * size,
        from = 0;
      front ??= min(0.5, (z - at[2]) / size);
      if (sources) {
        const j = sources[n],
          s = 4 * j,
          b = beasts[(j / each) | 0];
        dark = max(0, dark);
        if (burst) {
          // It flies apart, and every sheep gets its wool back.
          q = 1 - smooth(0, 0.6 + 0.3 * trait[4 * i], burst);
          const out = 1.1 * sin(PI * q) * (0.4 + trait[4 * i]);
          x = mix(seat[s], x + out * (x - this.reach[0]), q);
          y = mix(seat[s + 1], y + out * (y - this.reach[1] + 0.8), q);
          z = mix(seat[s + 2], z, q);
          first = b.wool[j % each][3] * b.size;
          from = b.dark;
        } else {
          const a = 1.25 * show - 0.25 * late[n],
            near = smooth(0, 0.4, a),
            into = smooth(0.08, 0.48, a),
            [gx, gy, wide] = b.goal,
            large = mix(1, wide, near),
            [hx, hy, hz, hr] = this.heap[n];
          q = smooth(0.46, 1, a);
          spin(h, hx, hy, hz, yaw);
          const cx = mix(b.at[0], gx, near) + (seat[s] - b.at[0]) * large,
            cy = mix(b.at[1], gy, near) + (seat[s + 1] - b.at[1]) * large;
          x = mix(mix(cx, at[0] + size * h[0], into), x, q);
          y = mix(mix(cy, at[1] + size * h[1], into), y, q);
          z = mix(mix(seat[s + 2], at[2] + size * h[2], into), z, q);
          first = mix(1.05 * b.puff[j % each][3] * b.size * large, hr * size, smooth(0, 0.7, into));
          from = b.dark * (1 - into);
        }
        // A cloud that comes from close by must not outweigh all the rest.
        front = mix(clamp((z - at[2]) / size, -0.3, 0.3), front, q);
      }
      flock.write(
        i,
        x,
        y,
        z,
        mix(first, r * size, q),
        mix(from, dark, q),
        over * q,
        mix(burst ? 0.06 + 0.8 * sin(PI * q) : 0.5, loose, q),
        front,
        // Small ones stand out one by one, or the curls would melt together.
        1.5 * mix(first, r * size, q),
        there * mix(1, much, q),
        mix(burst ? 0 : 0.35, curl, q),
      );
    };
    const nape = this.crown(-0.05, -0.02, 0);
    body.forEach(([x, y, z, r, loose, much, dark, curl], i) => {
      if (i >= throat) {
        spin(p, x, y * (1 + 0.02 * sin(1.1 * t)), z, yaw);
        place(i, at[0] + size * p[0], at[1] + size * p[1], at[2] + size * p[2], r, loose, much, dark, curl);
        return;
      }
      const s = 0.98 * x;
      spin(p, 0.27, 0.06 + 0.06 * sin(PI * s), 0.02, yaw);
      place(
        i,
        mix(at[0] + size * p[0], nape[0], s) + size * z,
        mix(at[1] + size * p[1], nape[1], s) + size * y + 0.2 * sin(PI * s) * (1 - low),
        mix(at[2] + size * p[2], nape[2], s) - 0.1 * size * (1 - s),
        r,
        loose,
        much,
        0,
        curl,
        0.12 * s,
      );
    });
    const middle = this.crown(0.05, 0, 0)[2],
      wave = 0.02 * sin(1.7 * t) + 0.05 * this.perk,
      over = max(smooth(0.15, 0.6, near), smooth(0.3, 0.7, low));
    head.forEach(([x, y, z, r, loose, much, dark, curl, ear], i) => {
      const [a, b, c] = this.crown(x, y, z, ear ? wave * ear * ear : 0);
      place(
        trunk + i,
        a,
        b,
        c,
        r * big,
        loose,
        much,
        dark,
        curl,
        0.17 + clamp((3 * (c - middle)) / size, -0.35, 0.38),
        over,
      );
    });
    // Mist about its feet, and wisps that the wind combs from its back.
    const made = burst ? 1 - smooth(0, 0.3, burst) : smooth(0.7, 1, show);
    mist.forEach(([x, y, z, r, deep], i) => {
      const k = (x + t * (deep ? 0.016 : 0.045) * (0.7 + 0.6 * z)) % 1,
        a = PI * (0.12 + 0.62 * y);
      if (deep) spin(p, 0.75 - 1.5 * k, -0.66 - 0.12 * y + 0.03 * sin(t * 0.4 + 9 * z), 0.3 * z, yaw);
      else
        spin(
          p,
          -0.3 * cos(a) - 0.75 * k,
          0.27 * sin(a) + 0.16 * k + 0.05 * k * sin(5 * k + 6 * z),
          0.05,
          yaw,
        );
      flock.write(
        moving + solid + i,
        at[0] + size * p[0],
        at[1] + size * p[1],
        at[2] + size * p[2],
        size * r * (deep ? 0.15 : 0.06 + 0.11 * k),
        0,
        0,
        1,
        -0.25,
        size * 0.42,
        made * sin(PI * k) * (deep ? 0.2 : 0.09 * (1 - 0.6 * k)),
        0,
      );
    });
  }
}
