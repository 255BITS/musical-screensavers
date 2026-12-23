import { mix, smooth, TAU } from '../../random.js';
import { each, Giant, giantAll, spin } from './cumulus-giant.js';

// Sheep and clouds as heaps of puffs. A sheep that lets go of the grass keeps its
// puffs: they swell, loosen and settle on a flat foot of air, and it is a cloud.
const { sin, cos, PI, sqrt, abs, sign, hypot } = Math;
export const herd = 14;
const neck = 12,
  tail = 4,
  core = 26;
const bank = 210;
export const stand = 0.56;

// How large, how gray the wool, the color of the face, horns, how round.
const pale = [15, 14, 12.4],
  brown = [5.2, 3.1, 1.75],
  black = [1, 1, 1];
const breeds = [
  { big: 1.04, gray: 0, hue: black, plump: 1 },
  { big: 1.06, gray: 1, hue: black, plump: 1.05 },
  { big: 1.1, gray: 0.04, hue: pale, horns: 1, plump: 1.08 },
  { big: 0.6, gray: 0, hue: black, plump: 0.84 },
  { big: 1, gray: 0.3, hue: brown, plump: 0.94 },
  { big: 0.94, gray: 0, hue: pale, plump: 1.14 },
  { big: 1.08, gray: 0.12, hue: brown, horns: 1, plump: 0.98 },
  { big: 0.62, gray: 0.02, hue: pale, plump: 0.86 },
  { big: 0.98, gray: 0, hue: black, plump: 1.16 },
];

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
    wool.push([...p, r, i < neck + tail + core ? 0 : 0.7]);
    puff.push([...q, s, thin]);
  }
  return { wool, puff };
}

export class Flock {
  constructor(w, ground) {
    const { rng } = w;
    Object.assign(this, { w, ground, rng });
    this.moving = herd * each;
    this.count = this.moving + giantAll + bank;
    this.seat = new Float32Array(4 * this.count);
    this.trait = new Float32Array(4 * this.count);
    this.lay = new Float32Array(4 * this.count);
    for (let i = 0; i < this.count; i++) this.trait[4 * i] = rng();
    this.beasts = Array.from({ length: herd }, (_, i) => ({
      ...fleece(w, i),
      // There is only one black sheep.
      breed: breeds[i % 9 === 1 && i > 1 ? 0 : i % 9],
      bare: 1,
      i,
      at: [0, 0, -8],
      size: 1,
      yaw: 0,
      k: 0,
      run: 0,
      stretch: 0,
      hill: 1,
      head: { low: rng() < 0.7 ? 1 : 0.1, turn: 0, goal: 1, look: 0, wait: 2 * rng() },
      phase: TAU * rng(),
      steps: 0,
    }));
    this.giant = new Giant(this);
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
      this.lay.set([-0.2, 1.2, 1, 0], 4 * i);
    }
  }
  // Where the head of a beast is and which way it points.
  pose(b, t) {
    const { head } = b,
      low = head.low * (1 - smooth(0.02, 0.2, b.k)),
      hide = 0.75 * smooth(0.3, 0.78, b.k),
      nod = 0.02 * sin(1.3 * t + b.phase);
    const at = [
      mix(mix(0.56, 0.6, low) + 0.12 * smooth(0.08, 0.45, b.k), 0.34, hide),
      mix(mix(0.25, -0.33, low), 0.02, hide) + nod * (1 - low) + 0.03 * b.run * sin(b.steps + 1),
      0.1 * sin(head.turn) * (1 - hide),
    ];
    return { at, pitch: mix(-0.05, -0.92, low) + nod, turn: head.turn, size: b.k < 0.78 ? 1 : 0 };
  }
  write(i, x, y, z, r, dark, hill, loose, front, size, much, curl) {
    const g = 4 * i;
    this.seat[g] = x;
    this.seat[g + 1] = y;
    this.seat[g + 2] = z;
    this.seat[g + 3] = r;
    this.trait[g + 1] = dark;
    this.trait[g + 2] = hill;
    this.trait[g + 3] = loose;
    this.lay[g] = front;
    this.lay[g + 1] = size;
    this.lay[g + 2] = much;
    this.lay[g + 3] = curl;
  }
  fill(t) {
    const p = [0, 0, 0],
      { giant } = this,
      gone = giant.burst ? smooth(0.8, 0.95, giant.burst) : 1 - smooth(0.08, 0.2, giant.show);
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
      // Its face and legs come out of the wool that flies back to it.
      b.bare = b.grounded ? 1 : giant.burst ? smooth(0.5, 0.85, giant.burst) : gone;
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
        y *= mix(b.breed.plump, 1, q);
        spin(p, x, y, z, turned);
        this.write(
          i * each + j,
          at[0] + size * p[0],
          at[1] + size * p[1],
          at[2] + size * p[2],
          show > 0 ? r * size : 0,
          (b.dark = i === 1 ? 1 : b.breed.gray * (1 - 0.7 * q)),
          b.hill,
          0.06 + 0.94 * loose,
          p[2],
          size,
          show * mix(1, c[4], q),
          (1 - loose) * a[4],
        );
      }
    }
    giant.fill(t);
  }
}
