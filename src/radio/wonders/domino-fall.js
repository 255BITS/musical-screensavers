import { clamp, mix } from '../../random.js';
import { COLS, ROWS } from './domino-pictures.js';

// How dominoes fall. A domino is `tall` high and `deep` thick and the next one
// stands one unit away. All states of the field live in a table WIDE entries
// wide: the field comes first, then the run.
export const WIDE = 128;
export const fall = { wide: 0.92, tall: 2, deep: 0.3, cols: COLS, rows: ROWS, field: COLS * ROWS };
const { asin, sin, cos, PI } = Math;
const slope = (x) => asin(clamp(x, -1, 1));

// A domino leans with its top edge against the back of the next one, which
// itself has fallen by phi. h: its height, s: the distance between their front
// feet, d: thickness of the next one, e: how much higher the next one stands.
export const lean = (phi, h = fall.tall, s = 1, d = fall.deep, e = 0) =>
  phi + slope((s * cos(phi) - d - e * sin(phi)) / h);

// The whole train behind a wave. Time is counted in dominoes: at 0 this one is
// touched, at 1 it touches the next, and from then on it can only lean on it.
const fine = 24;
const reach = 13;
const train = new Float32Array(fine * reach + 1);
export const tip = (k) => k * (0.42 + 0.58 * k);
for (let i = 0; i < train.length; i++) train[i] = i <= fine ? lean(0) * tip(i / fine) : lean(train[i - fine]);
export const flat = train[train.length - 1];
export function fallen(time) {
  if (time <= 0) return 0;
  const x = time * fine;
  if (x >= train.length - 1) return flat;
  const i = Math.floor(x);
  return mix(train[i], train[i + 1], x - i);
}
// The last one of a row finds nothing to lean on and lies down flat, so the
// ones before it lie lower too.
const lastly = [PI / 2];
for (let i = 1; i < 6; i++) lastly.push(lean(lastly[i - 1]));
export const extra = (fromEnd, time) =>
  fromEnd > 5 || time <= 1 ? 0 : (lastly[fromEnd] - flat) * clamp((time - 1 - fromEnd) / 3) ** 2;

// The orders in which the field can fall: when each domino is touched, and to
// which side it goes (-1 away from the viewer, 1 toward). Within a column the
// wave may never outrun the falling dominoes, which is what the numbers below 1
// are for. Between the columns everything is allowed.
const patterns = {
  // From the near edge, one flank ahead of the other, along a wavy line.
  unroll: (x, z, k) => [ROWS / 2 - z + 13 * (1 + k.hand * (x / 60)) + 5 * sin(0.07 * x + k.phase), -1],
  // From the far edge.
  home: (x, z, k) => [ROWS / 2 + z + 13 * (1 - k.hand * (x / 60)) + 5 * sin(0.06 * x - k.phase), 1],
  // From where the tower came down.
  impact: (x, z, k) => [0.93 * Math.hypot(x - k.at[0], z - k.at[1]), 1],
  // Two waves start in the two near corners and meet in the middle.
  fork: (x, z) => [ROWS / 2 - z + 34 * (1 - Math.abs(x) / 60), -1],
  // One wave starts in the middle of the far edge and parts for both corners.
  part: (x, z) => [ROWS / 2 + z + 0.62 * Math.abs(x), 1],
  // Out of an iris that has just closed.
  bloom: (x, z, k) => [0.7 * k.iris(x, z), k.side],
};
export function plan(name, k) {
  const touch = new Float32Array(fall.field),
    side = new Int8Array(fall.field);
  let low = Infinity,
    high = 0;
  for (let i = 0; i < fall.field; i++) {
    const [t, s] = patterns[name]((i % COLS) - (COLS - 1) / 2, Math.floor(i / COLS) - (ROWS - 1) / 2, k);
    touch[i] = t;
    side[i] = s;
    low = Math.min(low, t);
    high = Math.max(high, t);
  }
  for (let i = 0; i < fall.field; i++) touch[i] -= low;
  return { touch, side, length: high - low + 11 };
}

// A clock that counts the beats of the music, even through a rest.
export class Beats {
  constructor() {
    this.now = this.last = 0;
    this.length = 0.5;
    this.since = 0;
    this.debt = 0;
    this.count = 0;
  }
  step(dt, air) {
    this.since += dt;
    this.last = this.now;
    if (air.justBeat) {
      let gap = this.since;
      this.since = 0;
      if (gap > 0.25 && gap < 1.6) {
        while (gap > 0.74) gap /= 2;
        while (gap < 0.36) gap *= 2;
        this.length = mix(this.length, clamp(gap, 0.36, 0.74), 0.2);
      }
      this.debt = Math.round(this.now) - this.now;
    }
    const pay = this.debt * -Math.expm1(-dt * 4);
    this.debt -= pay;
    this.now += Math.max(0.2 * (dt / this.length), dt / this.length + pay);
    // True once for every beat that passes.
  }
}
