// Where the dragon flies. A way is a line of keys. Each has a place, in the frame of
// the viewer (x right, y up, z towards us) or, for flat = 1, in the plane of the gas.
import { clamp, mix, TAU } from '../random.js';
import { curve } from './hide.js';
import { long } from './pulsar-dragon.js';

const { cos, hypot, PI, sin } = Math;
export const big = 0.34;
export const small = 0.2;
// Around the shadow: closed when the nose of the one reaches the tail, or of the two.
export const ring = (long * big + 1.15) / TAU;
export const wide = (2 * long * small + 1.35) / TAU;
// The gas lies in coils like a sleeping serpent. The same numbers are in the shader.
export const inner = 1.9;
export const pitch = 1.12;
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
const about = (keys, r, from, turns, pace) => {
  const steps = Math.round(turns * 16);
  for (let i = 0; i <= steps; i++) {
    const a = from + (TAU * turns * i) / steps,
      c = cos(a),
      s = sin(a),
      far = r(a);
    keys.push({ p: [far * c, far * s, 0.35], up: [c, s, 0], pace, wave: 0 });
  }
};
// Out of a coil of the disc, past us, round behind the hole, and into a ring.
export function wake() {
  const keys = [];
  const key = (x, y, z, more) => keys.push({ p: [x, y, z], ...more });
  const leave = 0.95;
  let start = 0;
  for (let i = 0; i <= 26; i++) {
    const a = leave - 6.1 * (1 - i / 26),
      r = inner + pitch * (2.5 + a / TAU);
    if (a < leave - 2.1) start = i;
    key(r * cos(a), 0.06, r * sin(a), { flat: 1, pace: 3.3, wave: 0 });
  }
  const out = keys.length - 1;
  key(1.5, -0.62, 5.9, { pace: 3, wave: 0.05 });
  key(-0.4, -0.35, 7.3, { pace: 2.7, wave: 0.1 });
  const near = keys.length;
  key(-1.9, 0.1, 7.2, { pace: 2.7, wave: 0.12 });
  key(-3.3, 0.8, 5.6, { pace: 3.4, wave: 0.12 });
  key(-4.3, 1.5, 2.6, { pace: 4.2, wave: 0.1 });
  key(-4.4, 1.7, -1.3, { pace: 4.6, wave: 0.1 });
  key(-3, 1.05, -4.7, { pace: 4.4, wave: 0.02 });
  key(-0.6, 0.3, -6.4, { pace: 3.7, wave: 0 });
  key(2.2, -0.15, -6, { pace: 4, wave: 0 });
  key(4.4, -0.95, -4, { pace: 4.4, wave: 0 });
  key(4.6, -1.7, -1.6, { pace: 4, wave: 0 });
  const close = keys.length;
  about(keys, () => ring, -0.38, 5, 3.4);
  return new Way(keys, { start, out, near, close });
}
// One of two that chase each other round the hole, for ever a little out of true.
export function chase(from) {
  const keys = [];
  about(keys, (a) => wide * (1 + 0.045 * sin(3 * a)), from, 9, 3.6);
  const way = new Way(keys);
  way.marks.start = long * small + 1;
  return way;
}
