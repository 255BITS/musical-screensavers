import { clamp } from '../random.js';

const { min, max, floor, ceil } = Math;

// How much of the wall a picture covers up and down, and its rows and columns
// as the shards see them.
export const HIGH = 1.7;
const ROWS = 170,
  COLS = 320;
const PITCH = (2 * HIGH) / ROWS;

// Where there is ink in a picture, row by row.
export class Ink {
  constructor() {
    this.bits = new Uint8Array(ROWS * COLS);
    this.sums = new Float32Array(ROWS * (COLS + 1));
    this.wide = 1.7;
  }
  // `data` holds triangles of (x, y, ink, stain). Later ones lie on top.
  read(data, from, to, wide) {
    const { bits, sums } = this;
    this.wide = wide;
    bits.fill(0);
    const across = COLS / (2 * wide);
    for (let o = 4 * from; o < 4 * to; o += 12) {
      const ink = +(data[o + 2] > 0.2);
      const y0 = data[o + 1],
        y1 = data[o + 5],
        y2 = data[o + 9];
      const low = max(0, ceil((min(y0, y1, y2) + HIGH) / PITCH - 0.5)),
        high = min(ROWS - 1, floor((max(y0, y1, y2) + HIGH) / PITCH - 0.5));
      for (let r = low; r <= high; r++) {
        const y = (r + 0.5) * PITCH - HIGH;
        let a = 1e9,
          b = -1e9;
        for (let k = 0; k < 3; k++) {
          const i = o + 4 * k,
            j = o + 4 * ((k + 1) % 3);
          const p = data[i + 1],
            q = data[j + 1];
          if (p > y === q > y) continue;
          const x = data[i] + ((y - p) / (q - p)) * (data[j] - data[i]);
          a = min(a, x);
          b = max(b, x);
        }
        if (a > b) continue;
        // A thread is thinner than a column, but still there. A hole must be
        // as wide as one to count.
        const c = ink ? floor((a + wide) * across) : ceil((a + wide) * across),
          d = ink ? floor((b + wide) * across) : floor((b + wide) * across) - 1;
        for (let i = max(0, c); i <= min(COLS - 1, d); i++) bits[r * COLS + i] = ink;
      }
    }
    for (let r = 0; r < ROWS; r++) {
      let sum = 0;
      for (let c = 0; c < COLS; c++) {
        const at = r * COLS + c;
        // The rim of a figure needs more pieces than its middle, above and below
        // too, or a thin limb that lies flat comes apart.
        if (bits[at])
          sum +=
            (c && bits[at - 1] ? 1 : 5) +
            (c < COLS - 1 && bits[at + 1] ? 0 : 4) +
            (r && bits[at - COLS] ? 0 : 3) +
            (r < ROWS - 1 && bits[at + COLS] ? 0 : 3);
        sums[r * (COLS + 1) + c + 1] = sum;
      }
    }
  }
  // This height if there is ink there, else the nearest height that has some.
  inked(y) {
    if (this.amount(y) > 0) return y;
    const r = this.row(y) / (COLS + 1);
    for (let d = 1; d < ROWS; d++)
      for (let k = r - d; k <= r + d; k += 2 * d)
        if (this.sums[k * (COLS + 1) + COLS] > 0) return (k + 0.5) * PITCH - HIGH;
    return y;
  }
  row(y) {
    return clamp(floor((y + HIGH) / PITCH), 0, ROWS - 1) * (COLS + 1);
  }
  amount(y) {
    return this.sums[this.row(y) + COLS];
  }
  // Where x lies across the limb it is in: -1 at its left edge, 1 at its right.
  across(y, x) {
    const at = (this.row(y) / (COLS + 1)) * COLS,
      c = clamp(floor(((x + this.wide) * COLS) / (2 * this.wide)), 0, COLS - 1);
    let a = c,
      b = c;
    while (a > 0 && this.bits[at + a - 1]) a--;
    while (b < COLS - 1 && this.bits[at + b + 1]) b++;
    return b > a ? (2 * (c - a)) / (b - a) - 1 : 0;
  }
  // The place in a row with this share of its ink on the left.
  place(y, share) {
    const { sums } = this,
      at = this.row(y),
      need = share * sums[at + COLS];
    let a = 0,
      b = COLS;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (sums[at + m] <= need) a = m;
      else b = m;
    }
    const k = clamp((need - sums[at + a]) / (sums[at + a + 1] - sums[at + a] + 1e-6));
    return ((a + k) / COLS) * 2 * this.wide - this.wide;
  }
}

// Every shard keeps its height and its rank among its neighbors as seen from
// each lamp. Everything else about it is chaos.
export function deal(count, rng, sample) {
  const shards = [];
  const start = [rng(), rng(), rng()];
  for (let i = 0; i < count; i++) {
    const v = sample();
    // Three irrational steps spread the shards evenly in all three senses.
    const k = (n, step) => (start[n] + i * step) % 1;
    const high = k(0, 0.8191725),
      above = i % 17 === 0;
    const size = i % 11 === 0 ? 0.23 : i % 3 === 0 ? 0.135 : 0.075;
    shards.push({
      y: above ? 1.02 + 0.66 * high : -1.03 + 2.07 * high,
      a: k(1, 0.6710436),
      b: k(2, 0.5497005),
      size: size * (0.86 + 0.3 * rng() + 0.08 * v[0]),
      flat: 0.62 + 0.3 * rng() + 0.06 * v[1],
      rank: rng(),
      style: v,
    });
  }
  return shards;
}

// Hang the shards where the two pictures need them: x is what lamp A sees on
// its wall, -z what lamp B sees. Both stand `far` away. Six numbers a shard:
// its place, and its reach along x, y and z. When both pictures are the same one,
// a shard takes the same place in each: the heap is then that figure itself, in
// relief, and stands with its face to the audience. `faces` gets the way each piece
// of it is turned.
export function hang(shards, A, B, far, out, twin = false, faces = null) {
  // A shard that only one picture needs hangs close to that lamp, beside the
  // other beam.
  for (let i = 0; i < shards.length; i++) {
    const s = shards[i],
      { size } = s,
      o = 6 * i;
    let { y } = s;
    let x = 0,
      z = 0,
      a = 0,
      b = 0,
      only = 0;
    // Perspective ties the two views together, so settle in a few rounds.
    for (let round = 0; round < 3; round++) {
      const ya = y / (1 - z / far),
        yb = y / (1 - x / far);
      a = A.amount(ya);
      b = B.amount(yb);
      const p = a ? A.place(ya, s.a) : 0,
        q = twin ? p : b ? B.place(yb, s.b) : 0;
      if (twin ? !a : !a || !b) {
        only = a ? 1 : b ? 2 : 3;
        break;
      }
      // A thin limb on one wall gives little room for a broad one on the other,
      // so that one gets help. A few pieces close every chink.
      if (!twin && s.rank < (b < 24 ? 0.4 : 0.06)) only = 1;
      if (!twin && s.rank > (a < 24 ? 0.6 : 0.94)) only = 2;
      if (only) break;
      x = p * (1 - z / far);
      z = -q * (1 - x / far);
    }
    // Not quite flat: it has the thickness of a stone or two.
    if (twin && !only) {
      const deep = 0.12 * (s.b - 0.5) * min(1, a / 60);
      x += deep;
      z += deep;
      const t = 0.95 * A.across(y / (1 - z / far), A.place(y / (1 - z / far), s.a)),
        up = 0.5 * (s.rank - 0.4),
        n = Math.sqrt(1 - t * t);
      faces[4 * i] = Math.SQRT1_2 * (n + t);
      faces[4 * i + 1] = up;
      faces[4 * i + 2] = Math.SQRT1_2 * (n - t);
    }
    const near = 5.5 + 0.6 * s.rank,
      k = only ? 1 - near / far : 1;
    // A piece with no place at its height moves up or down to where one picture
    // has some, rather than hang by itself in the middle of the room.
    if (only === 3) only = A.amount(A.inked(y)) > 0 && (s.rank < 0.5 || !(B.amount(B.inked(y)) > 0)) ? 1 : 2;
    if (only === 1) y = A.inked(y);
    else if (only === 2) y = B.inked(y);
    if (only === 1) {
      a = A.amount(y);
      x = A.place(y, s.a) * k;
      z = near;
    } else if (only === 2) {
      b = B.amount(y);
      z = -B.place(y, s.b) * k;
      x = near;
    }
    const some = (only === 1 ? A : B).amount(y) > 0 || !only ? k : 0;
    // A shard never reaches much further than the limb it belongs to.
    const lone = 1.3;
    const room = (ink) => some * (only ? lone : 1) * min(size, 0.04 + 0.55 * size + 0.0018 * ink);
    out[o] = x;
    out[o + 1] = y * k;
    out[o + 2] = z;
    out[o + 3] = room(only === 2 ? 400 : a);
    out[o + 4] = some * size * (only ? lone : s.flat);
    out[o + 5] = room(only === 1 ? 400 : b);
  }
  return out;
}
