import { clamp, mix, smooth, TAU } from '../../random.js';

// Sheep and clouds as heaps of puffs. A sheep that lets go of the grass keeps its
// puffs: they swell, loosen and settle on a flat foot of air, and it is a cloud.
const { sin, cos, PI, max, min, sqrt, abs, sign, hypot } = Math;
export const herd = 14;
const each = 118,
  neck = 12,
  tail = 4,
  core = 26;
const giantBody = 640,
  giantHead = 190,
  giantMist = 110,
  bank = 210,
  throat = 60,
  shins = 80;
const giantAll = giantBody + giantHead + giantMist;
export const stand = 0.56;

// Yaw about the upright, x is forward.
const spin = (out, x, y, z, a) => {
  const c = cos(a),
    s = sin(a);
  out[0] = x * c + z * s;
  out[1] = y;
  out[2] = z * c - x * s;
  return out;
};

// The shapes a cloud can have: across, how high above its foot, how wide.
const shapes = [
  // A heap with its top in the middle.
  [
    [-0.58, 0, 0.15],
    [-0.31, 0.02, 0.22],
    [0, 0.07, 0.27],
    [0.3, 0.01, 0.22],
    [0.57, 0, 0.145],
  ],
  // A long low roll.
  [
    [-0.78, 0, 0.09],
    [-0.5, 0, 0.15],
    [-0.18, 0.02, 0.18],
    [0.16, 0, 0.16],
    [0.46, 0.01, 0.17],
    [0.76, 0, 0.1],
  ],
  // A tower that leans over its own shoulder.
  [
    [-0.5, 0, 0.17],
    [-0.2, 0.05, 0.24],
    [-0.12, 0.26, 0.2],
    [0.02, 0.42, 0.15],
    [0.22, 0, 0.19],
    [0.5, 0, 0.12],
  ],
  // A small round one with a child.
  [
    [-0.2, 0.04, 0.24],
    [0.08, 0.1, 0.25],
    [0.32, 0, 0.16],
    [0.68, 0.05, 0.1],
  ],
  // Two peaks and a saddle.
  [
    [-0.6, 0, 0.13],
    [-0.36, 0.13, 0.21],
    [-0.05, 0, 0.18],
    [0.25, 0.2, 0.22],
    [0.5, 0, 0.17],
    [0.72, 0, 0.09],
  ],
];

function fleece(w, i) {
  const { rng } = w;
  const wool = [],
    puff = [];
  // How high the towers of this cloud are, from the learned drift.
  const learned = [w.sample(2), w.sample(2)];
  const way = rng() < 0.5 ? -1 : 1;
  // The black one is the storm, a big plain heap.
  const lobes = shapes[i === 1 ? 0 : (i * 3) % 5].map(([x, up, wide], k) => {
    const r = wide * (1 + 0.24 * learned[k & 1][k % 4]);
    return [way * x + 0.05 * learned[1][k % 4], -0.15 + 0.82 * r + up, r];
  });
  // Every puff joins the dome that is nearest to where it was, for its size.
  const domeOf = (p) => {
    let best = 9,
      dome;
    for (const l of lobes) {
      const d = hypot(1.75 * p[0] - l[0], 0.8 * (1.6 * p[1] + 0.12 - l[1])) / l[2] ** 0.6;
      if (d < best) [best, dome] = [d, l];
    }
    return dome;
  };
  for (let i = 0; i < each; i++) {
    const v = w.sample(1);
    let p,
      r,
      q,
      s,
      thin = 1;
    if (i < neck) {
      // Along the neck; where it goes the head decides.
      const k = i / (neck - 1);
      p = [k, 0.03 * v[0], 0.05 * v[1]];
      r = 0.125 - 0.045 * k;
      q = [0.42 + 0.22 * k + 0.05 * v[2], -0.08 + 0.1 * rng(), 0.12 * v[1]];
      s = 0.1 + 0.05 * rng();
    } else if (i < neck + tail) {
      const k = (i - neck) / tail;
      p = [-0.43 - 0.03 * k, 0.12 - 0.13 * k, 0.02 * v[0]];
      r = 0.062 - 0.008 * k;
      q = [-0.6 - 0.12 * k, -0.1 + 0.04 * v[1], 0.1 * v[0]];
      s = 0.1;
    } else {
      const inner = i < neck + tail + core,
        n = inner ? core : each - neck - tail - core,
        k = inner ? i - neck - tail : i - neck - tail - core;
      const y = 1 - (2 * (k + 0.5)) / n,
        a = 2.39996 * k + 0.4 * v[0],
        e = sqrt(1 - y * y),
        deep = inner ? 0.5 : 0.9 + 0.05 * v[1];
      p = [0.4 * deep * e * cos(a), 0.27 * deep * y, 0.27 * deep * e * sin(a)];
      r = inner ? 0.155 + 0.02 * v[2] : 0.07 + 0.022 * rng();
      // A cumulus is a row of domes on one flat foot. Every puff keeps its side.
      const [lx, ly, lr] = domeOf(p),
        b = a * 1.7 + v[2],
        out = inner ? 0.45 : 0.86 + 0.14 * v[1];
      q = [lx + lr * out * e * cos(b), ly + lr * out * y, 0.05 + lr * out * abs(sin(b)) * e];
      if (q[1] < -0.15) q[1] = -0.15 + 0.12 * (q[1] + 0.15);
      s = inner ? 0.62 * lr : 0.045 + 0.05 * rng() ** 2 + 0.13 * lr;
      if (!inner && k % 8 === 3) {
        // Scraps that the wind pulls out of it.
        q = [q[0] * 1.13 + 0.14 * way, mix(q[1], -0.08, 0.5) + 0.05 * v[2], q[2] - 0.1];
        s = 0.11 + 0.07 * rng();
        thin = 0.32;
      }
    }
    wool.push([...p, r]);
    puff.push([...q, s, thin]);
  }
  return { wool, puff };
}

// The one that is made of all of them: its places, in lengths of its body.
// Each: across, up, away, radius, how loose, how much of it there is, how dark.
function giantForm(w) {
  const { rng } = w,
    body = [],
    crown = [],
    mist = [];
  // Its fleece is a cloud: domes on domes.
  const domes = Array.from({ length: 34 }, (_, k) => {
    const y = 1 - (2 * (k + 0.5)) / 34,
      a = 2.39996 * k + 0.5 * w.sample(1)[0],
      e = sqrt(1 - y * y);
    return [e * cos(a), y, e * sin(a), 0.34 + 0.16 * rng()];
  });
  for (let i = 0; i < giantBody; i++) {
    const v = w.sample(1);
    if (i < throat) {
      const k = i / (throat - 1),
        a = 2.4 * i,
        r = 0.085 * (1 - 0.35 * k) * sqrt((i % 7) / 6);
      body.push([k, r * cos(a), r * sin(a), 0.105 - 0.035 * k + 0.02 * rng(), 0.3, 0.8]);
      continue;
    }
    if (i >= giantBody - shins) {
      const k = i % 20,
        leg = ((i - giantBody + shins) / 20) | 0,
        down = k / 19;
      // Below the knee a leg is mist.
      body.push([
        (leg & 1 ? 0.25 : -0.27) + 0.05 * down * v[0] + (leg & 1 ? 0.015 : -0.03) * sin(PI * down),
        -0.2 - 0.52 * down,
        (leg & 2 ? 0.12 : -0.12) + 0.03 * v[1],
        0.078 - 0.03 * sin(PI * min(1, 1.2 * down)) + 0.05 * down * down,
        0.3 + 0.7 * down,
        1 - 0.86 * smooth(0.3, 0.95, down),
      ]);
      continue;
    }
    if (i >= giantBody - shins - 14) {
      const k = (giantBody - shins - 1 - i) / 13;
      body.push([-0.45 - 0.05 * sin(2.6 * k), 0.1 - 0.24 * k, 0.012 * v[0], 0.05 - 0.012 * k, 0.4, 1, 0.1]);
      continue;
    }
    const inner = i < 170,
      n = inner ? 170 - throat : giantBody - shins - 184,
      k = inner ? i - throat : i - 170;
    const y = 1 - (2 * (k + 0.5)) / n,
      a = 2.39996 * k,
      e = sqrt(1 - y * y),
      d = [e * cos(a), y, e * sin(a)];
    let high = 0;
    for (const [x, u, z, r] of domes) {
      const q = 1 - ((x - d[0]) ** 2 + (u - d[1]) ** 2 + (z - d[2]) ** 2) / (r * r);
      if (q > 0) high = max(high, r * sqrt(q));
    }
    const deep = inner ? 0.6 : 0.72 + 0.78 * high + 0.02 * v[1];
    body.push([
      0.45 * deep * d[0],
      (d[1] > 0 ? 0.285 : 0.26) * deep * d[1],
      0.27 * deep * d[2],
      inner ? 0.1 : 0.036 + 0.03 * rng(),
      inner ? 0.2 : 0.2 + 0.25 * rng(),
      inner ? 0.4 : 1,
      // Between the domes and under the belly it is in its own shade.
      inner ? 0 : 0.9 * (1 - smooth(0.22, 0.44, high)) + 0.3 * smooth(0.1, -0.9, d[1]),
    ]);
  }
  for (let i = 0; i < giantHead; i++) {
    const v = w.sample(1),
      a = 2.39996 * i;
    if (i < 78) {
      // The woolly crown, down over the forehead.
      const k = sqrt((i + 0.5) / 78),
        x = -0.015 + 0.088 * k * cos(a),
        z = 0.082 * k * sin(a);
      const lock = rng();
      crown.push([
        x,
        0.112 + 0.026 * lock - 0.075 * k * k - 0.25 * max(0, x) + 0.005 * v[0],
        z,
        0.018 + 0.014 * rng(),
        0.25,
        1,
        0.5 * (1 - lock),
      ]);
    } else if (i < 150) {
      // A ruff behind the cheeks.
      const b = (TAU * (i - 78)) / 72,
        r = 0.1 + 0.018 * v[1];
      crown.push([
        -0.085 - 0.03 * rng(),
        -0.012 + r * cos(b),
        0.95 * r * sin(b),
        0.034 + 0.016 * rng(),
        0.4,
        1,
      ]);
    } else {
      // The heart of it. The face condenses about these.
      const k = (i - 150) / 40;
      crown.push([-0.03 + 0.26 * k, 0.01 - 0.13 * k + 0.02 * v[0], 0.03 * v[1], 0.088 - 0.034 * k, 1, 0.45]);
    }
  }
  for (let i = 0; i < giantMist; i++) mist.push([rng(), rng(), rng(), 0.6 + 0.4 * rng(), i % 5 < 3 ? 1 : 0]);
  return { body, crown, mist };
}

export class Flock {
  constructor(w, ground) {
    const { rng } = w;
    Object.assign(this, { w, ground, rng });
    this.moving = herd * each;
    this.count = this.moving + giantAll + bank;
    this.seat = new Float32Array(4 * this.count);
    this.trait = new Float32Array(4 * this.count);
    this.lay = new Float32Array(3 * this.count);
    for (let i = 0; i < this.count; i++) this.trait[4 * i] = rng();
    this.beasts = Array.from({ length: herd }, (_, i) => ({
      ...fleece(w, i),
      i,
      at: [0, 0, -8],
      size: 1,
      yaw: 0,
      k: 0,
      dark: i === 1 ? 1 : 0,
      run: 0,
      stretch: 0,
      hill: 1,
      head: { low: rng() < 0.7 ? 1 : 0.1, turn: 0, goal: 1, look: 0, wait: 2 * rng() },
      phase: TAU * rng(),
      steps: 0,
    }));
    this.giant = {
      ...giantForm(w),
      at: [0, 0, -11],
      size: 5,
      yaw: 0,
      show: 0,
      made: 0,
      low: 0,
      turn: 0,
      chew: 0,
      perk: 0,
    };
    // Far clouds over the end of the land. Towers grow where the drift is high.
    const { design } = w;
    for (let k = 0; k < bank; k++) {
      const i = this.count - bank + k,
        v = w.sample(2),
        x = (((k * 0.61803) % 1) - 0.5) * 17,
        f = rng();
      const high = (0.5 + 0.5 * sin(0.8 * x + 9 * design[4]) * cos(1.5 * x + 7 * design[6])) ** 2;
      const r = (0.24 + 0.3 * (1 - f)) * (0.85 + 0.25 * v[0]);
      this.seat.set([x + 0.1 * v[1], -1.25 + (0.2 + 1.1 * high) * f, -14 - 0.4 * v[2], r], 4 * i);
      this.trait.set([rng(), 0.12, 0, 0.9], 4 * i);
      this.lay.set([-0.2, 1.2, 1], 3 * i);
    }
  }
  // Where the head of a beast is and which way it points.
  pose(b, t) {
    const { head } = b,
      low = head.low * (1 - smooth(0.02, 0.2, b.k)),
      hide = smooth(0.3, 0.62, b.k),
      nod = 0.02 * sin(1.3 * t + b.phase);
    const at = [
      mix(mix(0.56, 0.6, low) + 0.12 * smooth(0.08, 0.45, b.k), 0.34, hide),
      mix(mix(0.25, -0.33, low), 0.02, hide) + nod * (1 - low) + 0.03 * b.run * sin(b.steps + 1),
      0.1 * sin(head.turn) * (1 - hide),
    ];
    return { at, pitch: mix(-0.05, -0.92, low) + nod, turn: head.turn, size: 1 - smooth(0.34, 0.6, b.k) };
  }
  write(i, x, y, z, r, dark, hill, loose, front, size, much) {
    const g = 4 * i;
    this.seat[g] = x;
    this.seat[g + 1] = y;
    this.seat[g + 2] = z;
    this.seat[g + 3] = r;
    this.trait[g + 1] = dark;
    this.trait[g + 2] = hill;
    this.trait[g + 3] = loose;
    this.lay[3 * i] = front;
    this.lay[3 * i + 1] = size;
    this.lay[3 * i + 2] = much;
  }
  fill(t) {
    const p = [0, 0, 0],
      { giant } = this,
      gone = 1 - smooth(0.25, 0.75, giant.show);
    for (const b of this.beasts) {
      const { wool, puff, at, size, yaw, k, i } = b,
        q = smooth(0.06, 0.95, k),
        loose = smooth(0.1, 0.9, k),
        held = (b.face = this.pose(b, t));
      // A cloud always shows its broad side.
      const side = sign(cos(yaw)) || 1,
        turned = yaw * (1 - q) + (side > 0 ? 0 : PI * sign(yaw)) * q;
      b.turned = turned;
      const show = b.grounded ? 1 : gone;
      for (let j = 0; j < each; j++) {
        const a = wool[j],
          c = puff[j];
        let x = a[0],
          y = a[1],
          z = a[2];
        if (j < neck) {
          const s = 0.86 * x;
          x = mix(0.3, held.at[0], s);
          y = mix(0.08, held.at[1] - 0.01, s) + a[1] + 0.05 * sin(PI * s);
          z = z + s * held.at[2];
        }
        x = mix(x, c[0], q) * (1 + b.stretch);
        y = mix(y, c[1], q) * (1 - 0.6 * b.stretch);
        z = mix(z, c[2], q);
        const r = mix(a[3], c[3], q) * (1 + 0.25 * sin(PI * q));
        spin(p, x, y, z, turned);
        this.write(
          i * each + j,
          at[0] + size * p[0],
          at[1] + size * p[1],
          at[2] + size * p[2],
          show > 0 ? r * size : 0,
          b.dark,
          b.hill,
          0.06 + 0.94 * loose,
          p[2],
          size,
          show * mix(1, c[4], q),
        );
      }
    }
    this.fillGiant(t);
  }
  // A place on the head of the giant, in the world.
  crown(x, y, z) {
    const { giant } = this,
      { low, turn, size, yaw, at } = giant;
    const pitch = mix(-0.02, -0.6, low) + 0.05 * giant.chew,
      p = [0, 0, 0],
      big = 1.42;
    [x, y] = [x * cos(pitch) - y * sin(pitch), x * sin(pitch) + y * cos(pitch)];
    spin(p, x * big, y * big, z * big, turn);
    spin(p, p[0] + mix(0.62, 0.72, low), p[1] + mix(0.33, 0.07, low), p[2] + 0.1, yaw);
    return [at[0] + size * p[0], at[1] + size * p[1], at[2] + size * p[2]];
  }
  // Which part of which cloud becomes what. Each cloud flows as a whole into the
  // part of the body that is next to it, and there each puff takes the near place.
  gather() {
    const { giant, moving, beasts } = this,
      { yaw, at, size } = giant,
      p = [0, 0, 0];
    const parts = [];
    giant.body.forEach(([x, y, z], i) =>
      parts.push([i, i < throat ? 0.42 + 0.2 * x : x, i < throat ? 0.1 + 0.25 * x : y, z]),
    );
    giant.crown.forEach(([x, y, z], i) => parts.push([giantBody + i, 0.72 + x, 0.36 + y, z]));
    for (const part of parts) (spin(p, part[1], part[2], part[3], yaw), (part[4] = p[0] * size + at[0]));
    // Not cut with a knife: neighbors share their border.
    for (const part of parts) part[5] = part[4] + 0.3 * size * (((part[0] * 0.618) % 1) - 0.5);
    parts.sort((a, b) => a[5] - b[5]);
    const clouds = beasts
      .filter((b) => !b.hill)
      .sort((a, b) => a.at[0] / (4 - a.at[2]) - b.at[0] / (4 - b.at[2]));
    this.sources = null;
    if (!clouds.length) return;
    this.sources = new Int16Array(giantBody + giantHead);
    this.late = new Float32Array(giantBody + giantHead);
    const whole = clouds.reduce((sum, b) => sum + b.size, 0);
    let from = 0,
      share = 0;
    for (const b of clouds) {
      share += b.size / whole;
      const to = Math.round(share * parts.length),
        list = parts.slice(from, to),
        middle = [0, 0],
        reach = 0.2;
      let left = 99,
        right = -99;
      for (const q of list) ((middle[0] += q[4] / list.length), (middle[1] += q[2] / list.length));
      for (const q of list) ((left = min(left, q[4])), (right = max(right, q[4])));
      // Where it has to be, and how much larger, before it lets go of its shape.
      b.goal = [middle[0], at[1] + size * middle[1], clamp((right - left) / (0.95 * b.size), 0.8, 2)];
      for (const q of list) {
        const x = (0.45 * (q[4] - middle[0])) / (reach * size),
          y = (0.2 * (q[2] - middle[1])) / reach;
        let best = 99;
        b.puff.forEach(([a, c, , r, thin], j) => {
          const d = hypot(a - x, c - y) + 0.5 * ((j * 0.618 + q[0] * 0.382) % 1) - r + (thin < 1 ? 9 : 0);
          if (d < best) [best, this.sources[q[0]]] = [d, b.i * each + j];
        });
        // The head comes last.
        this.late[q[0]] = 0.7 * smooth(-0.4, 0.75, q[1]) + 0.3 * this.trait[4 * (moving + q[0])];
      }
      from = to;
    }
  }
  fillGiant(t) {
    const { giant, moving, seat, beasts } = this,
      { body, crown, mist, size, yaw, at, show, low } = giant;
    const p = [0, 0, 0],
      { sources, late } = this;
    if (show <= 0) {
      for (let i = moving; i < moving + giantAll; i++) this.seat[4 * i + 3] = 0;
      return;
    }
    const there = smooth(0.12, 0.4, show);
    const place = (n, x, y, z, r, loose, much, dark = 0) => {
      const i = moving + n;
      let q = 1,
        first = r * size;
      if (sources) {
        const a = 1.4 * show - 0.4 * late[n],
          near = smooth(0, 0.72, a);
        q = smooth(0.4, 1, a);

        const from = sources[n],
          s = 4 * from,
          b = beasts[(from / each) | 0];
        const [gx, gy, wide] = b.goal,
          large = mix(1, wide, near);
        first = 1.05 * b.puff[from % each][3] * b.size * large;
        x = mix(mix(b.at[0], gx, near) + (seat[s] - b.at[0]) * large, x, q);
        y = mix(mix(b.at[1], gy, near) + (seat[s + 1] - b.at[1]) * large, y, q);

        z = mix(seat[s + 2], z, q);
      }
      this.write(
        i,
        x,
        y,
        z,
        mix(first, r * size, q) * (1 + 0.12 * sin(PI * q)),
        dark * q,
        0,
        mix(1, loose, q * q),
        // A cloud that comes from close by must not outweigh all the rest.
        min(0.6, (z - at[2]) / size),
        size * 0.42,
        there * mix(1, much, q),
      );
    };
    const mouth = this.crown(-0.03, -0.015, 0);
    body.forEach(([x, y, z, r, loose, much, dark], i) => {
      if (i < throat) {
        const s = 0.98 * x;
        spin(p, 0.27, 0.06 + 0.06 * sin(PI * s), 0.02, yaw);
        place(
          i,
          mix(at[0] + size * p[0], mouth[0], s) + size * z,
          mix(at[1] + size * p[1], mouth[1], s) + size * y + 0.2 * sin(PI * s) * (1 - low),
          mix(at[2] + size * p[2], mouth[2], s) - 0.1 * size * (1 - s),
          r,
          loose,
          much,
        );
        return;
      }
      spin(p, x, y * (1 + 0.02 * sin(1.1 * t)), z, yaw);
      place(i, at[0] + size * p[0], at[1] + size * p[1], at[2] + size * p[2], r, loose, much, dark);
    });
    crown.forEach(([x, y, z, r, loose, much, dark], i) => {
      const [a, b, c] = this.crown(x, y, z);
      place(giantBody + i, a, b, c + 0.32 * size, r * 1.42, loose, much, dark);
    });
    // Mist about its feet, and wisps that the wind combs from its back.
    const made = smooth(0.7, 1, show);
    mist.forEach(([x, y, z, r, low], i) => {
      const n = moving + giantBody + giantHead + i;
      const k = (x + t * (low ? 0.016 : 0.045) * (0.7 + 0.6 * z)) % 1,
        a = PI * (0.12 + 0.62 * y);
      if (low) spin(p, 0.75 - 1.5 * k, -0.66 - 0.12 * y + 0.03 * sin(t * 0.4 + 9 * z), 0.3 * z, yaw);
      else
        spin(
          p,
          -0.3 * cos(a) - 0.75 * k,
          0.27 * sin(a) + 0.16 * k + 0.05 * k * sin(5 * k + 6 * z),
          0.05,
          yaw,
        );
      this.write(
        n,
        at[0] + size * p[0],
        at[1] + size * p[1],
        at[2] + size * p[2],
        size * r * (low ? 0.15 : 0.06 + 0.11 * k),
        0,
        0,
        1,
        -0.25,
        size * 0.42,
        made * sin(PI * k) * (low ? 0.2 : 0.09 * (1 - 0.6 * k)),
      );
    });
  }
}
