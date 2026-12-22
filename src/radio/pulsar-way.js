// Where the dragon flies. A way is a line of keys. Each has a place, in the frame of
// the viewer (x right, y up, z towards us) or, for flat = 1, in the plane of the gas.
import { clamp, mix, TAU } from '../random.js';
import { curve } from './hide.js';

const { cos, hypot, PI, sin } = Math;
export const size = 0.3;
export const body = 52 * size;
// Closed when the nose reaches the tail.
export const ring = (body + 0.95) / TAU;
const row = ({ p, up = [0, 1, 0], flat = 0, wave = 0.2, pace = 5 }) => [...p, ...up, flat, wave, pace];

export class Way {
  constructor(keys, marks = {}) {
    const rows = keys.map(row),
      per = 9;
    this.rows = [];
    this.s = [];
    this.marks = {};
    let length = 0,
      last = null;
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < per; j++) {
        const at = curve(
          rows.slice(Math.max(0, i - 1), i + 3),
          (Math.min(i, 1) + j / per) / (Math.min(i, 1) + Math.min(2, rows.length - 1 - i)),
        );
        if (last) length += hypot(at[0] - last[0], at[1] - last[1], at[2] - last[2]);
        if (!j) for (const [name, k] of Object.entries(marks)) if (k === i) this.marks[name] = length;
        this.rows.push(at);
        this.s.push(length);
        last = at;
      }
    this.length = length;
    this.hint = 0;
  }
  at(s, out) {
    const { s: list, rows } = this;
    let i = this.hint;
    while (i > 0 && list[i] > s) i--;
    while (i < list.length - 2 && list[i + 1] <= s) i++;
    this.hint = i;
    const k = (s - list[i]) / (list[i + 1] - list[i]),
      a = rows[i],
      b = rows[i + 1];
    // Before the start and past the end it goes straight on.
    for (let j = 0; j < 9; j++) out[j] = mix(a[j], b[j], j < 3 ? k : clamp(k));
    return out;
  }
}

// g = 1: from the right, and round against the clock.
export function hunt(g, still) {
  const keys = [];
  const key = (x, y, z, more) => keys.push({ p: [g * x, y, z], ...more });
  // Out of the distance, and behind the hole, where its image is bent to a ring.
  key(17, 6.5, -30, { pace: 13 });
  key(11.5, 4.4, -21, { pace: 11 });
  key(7, 2.2, -13, { pace: 6 });
  key(3.4, 0.7, -8, { pace: 4.4, wave: 0.05 });
  key(0.5, 0.22, -6.2, { pace: 3.6, wave: 0 });
  key(-2.6, 0.5, -6, { pace: 4, wave: 0.02 });
  key(-5.6, 1, -4.2, { pace: 5 });
  key(-7.2, 0.9, 0.2, { pace: 5.4 });
  key(-5.6, 0, 5.2, { pace: 5.2, wave: 0.12 });
  // Close by, in front of the shadow.
  const near = keys.length;
  const z = still ? 7 : 11.4;
  key(-2.7, -0.6, z - 1.6, { pace: 4.2, wave: 0.1 });
  key(0.4, -0.5, z, { pace: 3.6, wave: 0.1 });
  key(3, 0.05, z - 2.6, { pace: 4.6, wave: 0.1 });
  key(5.2, 0.25, z - 6.6, { pace: 5.2, wave: 0.1 });
  // Once and a half round the disc, eating.
  const eat = keys.length,
    turns = 1.33,
    steps = 26;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps,
      a = 0.42 - TAU * turns * k,
      r = mix(6.3, 3.3, k ** 0.9);
    key(r * cos(a), 0.1, r * sin(a), { flat: 1, pace: 5.4, wave: 0.1 });
  }
  // From the far side of the disc up into a ring around the shadow.
  const close = keys.length;
  const round = 30,
    rounds = 1.96;
  for (let i = 0; i <= round; i++) {
    const a = PI / 2 + 0.35 + (TAU * rounds * i) / round,
      c = cos(a),
      s = sin(a);
    key(ring * c, ring * s, 0.35, { up: [g * c, s, 0], pace: i < 17 ? 4.6 : 2.6, wave: 0 });
  }
  const free = keys.length;
  key(-2.4, 2.75, 0.2, { up: [-0.2 * g, 1, 0], pace: 4, wave: 0 });
  key(-5.2, 2.9, -1.4, { pace: 6, wave: 0.1 });
  key(-8.6, 3.4, -6, { pace: 9 });
  key(-12.5, 4.4, -13, { pace: 12 });
  key(-18, 6.4, -24, { pace: 15 });
  key(-27, 9, -42, { pace: 24 });
  return new Way(keys, { near, eat, close, closed: close + 16, free });
}
// Two of them and one pearl. They come from both sides and hold it between them.
export function guard(g, over) {
  const keys = [];
  const key = (x, y, z, more) => keys.push({ p: [g * x, y, z], ...more });
  key(24, 8, -26, { pace: 15 });
  key(17, 5.6, -16, { pace: 14 });
  key(11.6, 3.3, -8, { pace: 11 });
  key(8.4, 2.5, -3.4, { pace: 9, wave: 0.05 });
  key(6.9, 0.9, -0.6, { pace: 7, wave: 0 });
  key(6.5, -0.9, 0.6, { pace: 6, wave: 0 });
  key(5.5, -2, 1.3, { pace: 5, wave: 0 });
  key(4.35, -1.45, 1.7, { pace: 3.6, wave: 0 });
  key(3.95, -0.4, 1.6, { pace: 2, wave: 0 });
  const hold = keys.length;
  key(3.55, 0.3, 1.4, { pace: 0.14, wave: 0 });
  key(2.95, 0.48, 1.4, { pace: 0.3, wave: 0 });
  key(2.3, 0.62, 1.5, { pace: 1.2, wave: 0 });
  const free = keys.length;
  key(1.7, over ? 1.75 : -0.6, 2, { pace: 3, wave: 0 });
  key(-0.6, over ? 2.35 : -1.9, 2.2, { pace: 5, wave: 0 });
  key(-3.6, over ? 1.4 : -1.3, 2, { pace: 6 });
  key(-7.2, 1, -1.5, { pace: 9 });
  key(-12, 2.6, -9, { pace: 13 });
  key(-18, 5.4, -24, { pace: 16 });
  key(-27, 9, -42, { pace: 17 });
  key(-37, 13, -62, { pace: 17 });
  return new Way(keys, { hold, free });
}
