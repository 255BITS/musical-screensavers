// Where the stag of light goes, and when: a walk along the shore on whole
// strides, one stride that turns it away from us, and then bounds over the
// meadow and up the sky to its stars. A leap goes straight: it turns only with
// its hoofs down, and grows only in the air, so that they stay where they are
// put. Everything is laid out for a stag that faces right (hand 1) and mirrored
// for one that faces left. Headings are atan2(z, x): 0 is right, below 0 away.
import { clamp, mix, smooth } from '../../random.js';

// Seconds from the last hoof leaving the water to its place among the stars.
export const flight = 6;
const deg = Math.PI / 180;

// Bounds: the way each goes, the size it lands with, and the height of the
// ground it lands on. The first comes down on the meadow, the others on the dark.
// They cross the picture to and fro, for a deer is known by its side.
export const route = {
  ways: [-45, -130, -42, -144, -20].map((a) => a * deg),
  sizes: [1.95, 2.05, 2.3, 2.65, 3.15],
  steps: [0, 0.4, 6, 11.5, 15.7],
  long: 1.3,
};

// From one crouch to the next, by the progress of the painted leap: the push is
// over, the fore feet come down, and the hind feet stand where they stood at 0.
export const beats = { off: 0.145, down: 0.68, again: 0.945, held: 0.29 };

const bell = (x) => Math.exp(-x * x);

// A run laid out by the distance covered, read by time. Each row: seconds,
// x, height of its ground, z, size, bound, distance into the leap in withers.
export function skyward(leap, { from, tall, to, size, ground, plan = route }) {
  const { ways, sizes, steps } = plan;
  const far = (p) => leap.ahead(p),
    off = far(beats.off),
    down = far(beats.down),
    again = far(beats.again),
    held = far(beats.held),
    fine = 160,
    last = ways.length - 1;
  const grown = [...sizes, size],
    heights = [...steps, to[1]];
  heights[1] = ground;
  const rows = [];
  let [x, , z] = from,
    gone = 0;
  for (let i = 0; i <= last; i++) {
    const end = i < last ? again : held;
    for (let k = i ? 1 : 0; k <= fine; k++) {
      const a = (end * k) / fine,
        // in the air it grows, and climbs or falls to the next ground
        air = clamp((a - off) / ((i < last ? down : held) - off)),
        big = mix(grown[i], grown[i + 1], smooth(0, 1, air)),
        rise =
          air < 0.12 ? air ** 2 / 0.24 : air > 0.88 && i < last ? 0.88 - (1 - air) ** 2 / 0.24 : air - 0.06,
        y = mix(heights[i], heights[i + 1], rise / (i < last ? 0.88 : 0.94));
      // It turns about its fore feet, from their coming down to the next push.
      const met = i < last && a > down,
        [was, will] = met ? [ways[i], ways[i + 1]] : [ways[Math.max(0, i - 1)], ways[i]],
        on = (met ? a - down : a + again - down) / (again - down + off),
        way = mix(was, will, smooth(0, 1, on));
      if (rows.length) {
        const d = (end / fine) * big * tall;
        x += d * Math.cos(way);
        z += d * Math.sin(way);
        gone += d;
      }
      rows.push({ x, y, z, size: big, bound: i, a, gone });
    }
  }
  // What is missing to its place in the stars is spread over the whole way.
  const end = rows.at(-1),
    miss = [to[0] - end.x, to[2] - end.z];
  for (const r of rows) {
    const k = r.gone / gone;
    r.x += miss[0] * k;
    r.z += miss[1] * k;
  }
  // Quicker as it grows, held up a little by each landing; it springs from
  // standing and comes to rest at the end.
  const pace = (r) => {
      const stood = r.bound ? bell((r.a - 0.1) / 0.5) : 0,
        met = r.bound < last ? bell((r.a - again + 0.35) / 0.6) : 0;
      return Math.sqrt(r.size) * (1 - 0.2 * Math.max(stood, met));
    },
    spring = off * tall * grown[0],
    rest = 0.62 * (end.gone - rows.findLast((r) => r.bound === last && r.a <= off).gone);
  const speed = (r) => {
    let v = pace(r);
    if (r.gone < spring) v *= Math.sqrt((r.gone + 0.02 * spring) / spring);
    if (gone - r.gone < rest) v *= Math.sqrt((gone - r.gone + 0.004 * rest) / rest);
    return v;
  };
  let s = 0,
    left = 0;
  rows.forEach((r, j) => {
    if (j) s += (r.gone - rows[j - 1].gone) / speed({ ...r, gone: (r.gone + rows[j - 1].gone) / 2 });
    r.t = s;
    if (r.gone < spring) left = s;
  });
  const slow = flight / (s - left);
  for (const r of rows) r.t = (r.t - left) * slow;
  return rows;
}

// The row at a time, part of the way between two.
export function rowAt(rows, t) {
  let a = 0,
    b = rows.length - 1;
  if (t <= rows[0].t) return rows[0];
  if (t >= rows[b].t) return rows[b];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (rows[m].t <= t) a = m;
    else b = m;
  }
  const [p, q] = [rows[a], rows[b]],
    k = (t - p.t) / Math.max(1e-9, q.t - p.t),
    out = { bound: q.bound };
  for (const key of ['t', 'x', 'y', 'z', 'size', 'gone']) out[key] = mix(p[key], q[key], k);
  out.a = p.bound === q.bound ? mix(p.a, q.a, k) : q.a * k;
  return out;
}

// A walk of whole strides, that starts and stops with all four hoofs down. Its
// first and last steps are shorter, and it bends from one heading to another.
// stride: scene units, of which it takes `full` in the middle. turn: from where to where along the way it bends.
export function strides({ count, stride, from, to, turn: [a, b], ends = 0.55, full = 1 }) {
  const fine = 120,
    short = (k) => mix(ends, full, smooth(0, 0.3, k) * smooth(1, 0.7, k));
  let sum = 0;
  for (let i = 0; i < fine; i++) sum += 1 / short((i + 0.5) / fine) / fine;
  const long = (count * stride) / sum,
    rows = [{ x: 0, z: 0, way: from, cycles: 0, short: ends }];
  let x = 0,
    z = 0,
    cycles = 0;
  for (let i = 0; i < fine; i++) {
    const k = (i + 0.5) / fine,
      way = mix(from, to, smooth(a, b, k));
    x += (long / fine) * Math.cos(way);
    z += (long / fine) * Math.sin(way);
    cycles += long / fine / stride / short(k);
    rows.push({
      x,
      z,
      way: mix(from, to, smooth(a, b, (i + 1) / fine)),
      cycles,
      short: short((i + 1) / fine),
    });
  }
  return {
    long,
    end: [x, z],
    // k: 0..1 of the way
    at(k) {
      const u = clamp(k) * fine,
        i = Math.min(fine - 1, Math.floor(u)),
        out = {};
      for (const key of ['x', 'z', 'way', 'cycles', 'short'])
        out[key] = mix(rows[i][key], rows[i + 1][key], u - i);
      return out;
    },
  };
}
// Set off, keep a pace, and come to a stop.
export const going = (k, soft = 0.14) => {
  const v = 1 / (1 - soft);
  k = clamp(k);
  if (k < soft) return (v * k * k) / (2 * soft);
  if (k > 1 - soft) return 1 - (v * (1 - k) ** 2) / (2 * soft);
  return v * (k - soft / 2);
};
