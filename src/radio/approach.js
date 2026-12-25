// How a flier comes in to a landing, painted by a ParticleGAN fitted to filmed
// honeybee approaches (training/homing.md). The network is asked for the length
// of the run-in; each seed is another individual. A path is given as shares of
// the straight line from start to touchdown: how far along it, how far to the
// side and how far above, at a share u of the time it takes.
//
//   const run = new Approaches(bytes, record).path(seed);
//   const [along, side, up] = run.at(u);   // [0, 0, 0] at 0, [1, 0, 0] at 1
import { Patterns } from '../patterns.js';

const BLEND = 0.16;

function hash(n) {
  n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return (n ^ (n >>> 16)) >>> 0;
}

export class Run {
  constructor(block, steps) {
    this.steps = steps;
    const rows = Array.from({ length: steps }, (_, k) => [...block.subarray(3 * k, 3 * k + 3)]);
    // It never backs away from where it is going, and it starts and ends exactly there.
    for (let k = 1; k < steps; k++) rows[k][0] = Math.max(rows[k][0], rows[k - 1][0]);
    const [first, last] = [rows[0].slice(), rows[steps - 1].slice()];
    rows.forEach((row, k) => {
      const u = k / (steps - 1);
      row[0] = (row[0] - first[0]) / (last[0] - first[0] || 1);
      for (const c of [1, 2]) row[c] -= first[c] + (last[c] - first[c]) * u;
    });
    this.rows = rows;
  }

  at(u) {
    const n = this.steps - 1,
      t = Math.min(1, Math.max(0, u)) * n,
      k = Math.min(n - 1, Math.floor(t)),
      f = t - k,
      { rows } = this;
    return [0, 1, 2].map((c) => rows[k][c] + (rows[k + 1][c] - rows[k][c]) * f);
  }
}

export class Approaches {
  constructor(bytes, record) {
    this.net = new Patterns(bytes);
    if (this.net.width !== 1 || this.net.channels !== 3) throw Error('Not an approach model');
    this.record = record;
  }

  path(seed, meters = this.record['length m'][1]) {
    const { net } = this,
      n = net.n,
      codes = net.run(hash(seed) % n, hash(seed + 7919) % n, BLEND, [Math.log10(meters)]);
    return new Run(net.block(codes), net.steps);
  }
}

const made = new WeakMap();
// One reader for each set of weights, from a scene's world.
export function approaches(w) {
  const entry = w.gaits.model('homing');
  let reader = made.get(entry);
  if (!reader) made.set(entry, (reader = new Approaches(entry.bytes, entry.record)));
  return reader;
}
