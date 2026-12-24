// A title as the pen strokes of one hand, for a set which writes it itself. A
// ParticleGAN writes each letter (training/hand.md): it is told the letter, the
// small letters beside it, where the pen left the one before, and which hand (a
// particle) it is. It places its own dots and bars. How close letters stand is
// drawn from p(gap | the two letters, hand), and how far apart words from the
// spaces real writers left (training/hand_space.py, hand_words.py). The player
// knows the words; the picture receives nothing but this drawing of them.
import {
  fine,
  hands,
  heights,
  middle,
  shapes,
  signs,
  smoothers,
  space as between,
  spaceShapes,
  spaces,
  spread,
  steps,
  strokes as usual,
  weights,
} from './hand-data.js';

export { hands };

// Points are [x, y, time, starts a stroke]: x and y in 1/256 of the x height
// from the left end of the first baseline, y up; time in units of 2 ms.
export const scale = 256;
export const tick = 2;
export const rowStep = 4;
export const most = 8000;

// The layout of the network's numbers for one letter (training/hand_prep.py).
const BODY = 32,
  MARK = 8,
  JOIN = 8;
const AT_MARK = 4 * BODY,
  AT_JOIN = AT_MARK + 2 * MARK + 1;
const SIZE = AT_JOIN + 2 * JOIN + 4;
const HAS_MARK = AT_JOIN - 1,
  HAS_JOIN = SIZE - 4,
  LONG = SIZE - 2,
  SHEAR = SIZE - 1;
const space = signs.length,
  // The sizes of the smoothing tables: a letter's strokes and the dot or join.
  sizes = [32, 16, 11, 10, 8],
  PARTS = 3,
  noises = 8,
  counts = 4,
  // A little less chance than in training keeps the letters clear.
  calm = 0.6;

const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
let net;
function load() {
  if (net) return net;
  const all = bytes(weights),
    view = new DataView(all.buffer),
    step = new Float32Array(bytes(steps).buffer),
    tensors = [];
  let at = 0,
    row = 0;
  shapes.forEach((shape, t) => {
    const rows = shape.length > 1 ? shape[0] : 1,
      wide = shape.at(-1),
      data = new Float32Array(rows * wide);
    for (let i = 0; i < rows; i++, row++)
      for (let j = 0; j < wide; j++, at += t === fine ? 2 : 1)
        data[i * wide + j] = step[row] * (t === fine ? view.getInt16(at, true) : view.getInt8(at));
    tensors.push({ shape, data });
  });
  const [cur, prev, next, ...rest] = tensors;
  const layers = [];
  for (let i = 0; i < rest.length; i += 2) layers.push({ w: rest[i], b: rest[i + 1] });
  const table = new Int16Array(bytes(smoothers).buffer),
    smoother = new Map();
  let from = 0;
  for (const n of sizes) {
    smoother.set(n, Float32Array.from(table.subarray(from, from + n * n), (v) => v / 16384));
    from += n * n;
  }
  const flat = new Float32Array(bytes(between).buffer),
    spacing = [];
  from = 0;
  for (let i = 0; i < spaceShapes.length; i += 2) {
    const [rows, wide] = spaceShapes[i];
    spacing.push({
      w: { shape: [rows, wide], data: flat.subarray(from, (from += rows * wide)) },
      b: { data: flat.subarray(from, (from += rows)) },
    });
  }
  return (net = {
    smoother,
    spacing,
    cur,
    prev,
    next,
    layers,
    middle: new Float32Array(bytes(middle).buffer),
    spread: new Float32Array(bytes(spread).buffer),
  });
}

// One letter's numbers, in x heights.
function letter(hand, noise, c, before, after, exit) {
  const { cur, prev, next, layers, middle, spread } = load();
  const row = (t, i) => t.data.subarray(i * t.shape[1], (i + 1) * t.shape[1]);
  const many = Array.from({ length: counts }, (_, i) => +(i === +usual[c] - 1));
  const given = [
    ...row(cur, c),
    ...row(prev, before),
    ...row(next, after),
    ...hand,
    ...noise,
    ...exit,
    ...many,
  ];
  const out = run(layers, given, true);
  const v = out.map((q, i) => q * spread[i] + middle[i]);
  // What the pen draws is smooth: each stroke by itself, then dot and join.
  let at = 0;
  for (const n of shares(+usual[c])) {
    for (const from of [0, BODY]) tidy(v, from + at, n);
    at += n;
  }
  for (const from of [AT_MARK, AT_MARK + MARK, AT_JOIN, AT_JOIN + JOIN]) tidy(v, from, MARK);
  return v;
}

// A small network of leaky layers; with skips, every layer sees what was given.
function run(layers, given, skips) {
  let h = [],
    out;
  layers.forEach(({ w, b }, n) => {
    const x = n ? (skips ? [...h, ...given] : h) : given,
      wide = w.shape[1];
    out = new Float32Array(w.shape[0]);
    for (let i = 0, k = 0; i < out.length; i++) {
      let sum = b.data[i];
      for (let j = 0; j < wide; j++) sum += w.data[k++] * x[j];
      out[i] = n < layers.length - 1 && sum < 0 ? 0.2 * sum : sum;
    }
    h = out;
  });
  return out;
}

function tidy(v, from, n) {
  const m = load().smoother.get(n),
    was = v.slice(from, from + n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < n; j++) sum += m[i * n + j] * was[j];
    v[from + i] = sum;
  }
}

// How many points each stroke of a letter has.
const shares = (count) => Array.from({ length: count }, (_, i) => Math.floor(BODY / count) + (i < BODY % count));

// How far the ink stands back from a letter's right (or left) edge at some
// heights, and whether there is any there.
function side(v, count, right) {
  const starts = lifts(count),
    edge = (right ? Math.max : Math.min)(...v.slice(0, BODY)),
    none = right ? -1.5 : 1.5;
  const reach = heights.map(() => null);
  const see = (x, y) =>
    heights.forEach((h, k) => {
      if (Math.abs(y - h) < 0.2 && (reach[k] === null || (right ? x > reach[k] : x < reach[k]))) reach[k] = x;
    });
  for (let j = 0; j < BODY - 1; j++) {
    if (starts[j + 1]) continue;
    for (let s = 0; s <= 1; s += 1 / 3)
      see(v[j] + (v[j + 1] - v[j]) * s, v[BODY + j] + (v[BODY + j + 1] - v[BODY + j]) * s);
  }
  return [
    ...reach.map((x) => (x === null ? none : clamp(x - edge, -1.5, 1.5))),
    ...reach.map((x) => +(x !== null)),
  ];
}

// The space between two letters, drawn from p(gap | their two sides, hand).
function gapBetween(left, right, hand, chance, uniform) {
  const out = run(load().spacing, [...left, ...right, ...hand], false);
  const weight = [...out.subarray(0, PARTS)].map(Math.exp);
  let u = uniform() * weight.reduce((a, q) => a + q, 0),
    k = 0;
  while (k < PARTS - 1 && u > weight[k]) u -= weight[k++];
  const wide = Math.log1p(Math.exp(out[2 * PARTS + k])) * 0.2 + 0.03;
  return out[PARTS + k] + wide * chance();
}

const plain = (text) =>
  text
    .normalize('NFC')
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\s+/g, ' ')
    .trim();

// False when the network never learned a sign; such titles stay in type.
export const writable = (text) => [...plain(text)].every((c) => c === ' ' || signs.includes(c));

export function hashText(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}

const small = (c) => c >= 'a' && c <= 'z';
// Only small letters beside small letters were recorded together.
const beside = (c, other) => (other && small(c) && small(other) ? signs.indexOf(other) : space);
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

// The letters of one row, each told where the last one ended.
function letters(text, hand, chance) {
  const made = [];
  for (const word of text.split(' ')) {
    let exit = [0, 0];
    [...word].forEach((c, i) => {
      const v = letter(
        hand,
        Array.from({ length: noises }, chance),
        signs.indexOf(c),
        beside(c, word[i - 1]),
        beside(c, word[i + 1]),
        i ? exit : [0, 0],
      );
      let right = -Infinity;
      for (let k = 0; k < BODY; k++) right = Math.max(right, v[k]);
      exit = [v[BODY - 1] - right, v[2 * BODY - 1]];
      made.push(v);
    });
  }
  return made;
}

// Where the strokes of a letter begin among its points: each has as many.
function lifts(count) {
  const starts = new Array(BODY).fill(false);
  for (let i = 0, at = 0; i < count; i++) {
    starts[at] = true;
    at += Math.floor(BODY / count) + (i < BODY % count);
  }
  return starts;
}

// Strokes of one row, as lists of [x, y, seconds]: the letters along the line,
// joined where the hand joins them, the dots and crosses after each word.
function compose(text, made, clock, hand, chance, uniform, quantiles) {
  const strokes = [],
    letterGaps = [];
  let k = 0,
    cursor = 0,
    far = 0;
  const put = (x, y, fresh) => {
    if (fresh) strokes.push([]);
    strokes.at(-1).push([x, y, clock.now]);
    far = Math.max(far, x);
  };
  for (const word of text.split(' ')) {
    const marks = [];
    let right = 0,
      last = null,
      behind = null;
    [...word].forEach((c, i) => {
      const v = made[k++];
      const starts = lifts(+usual[signs.indexOf(c)]);
      const count = +usual[signs.indexOf(c)];
      const x = v.slice(0, BODY),
        y = v.slice(BODY, 2 * BODY);
      const low = i > 0 && small(c) && small(word[i - 1]);
      // A space between words, as some real writer left it.
      let gap = cursor;
      if (i) {
        const step = clamp(gapBetween(behind, side(v, count, false), hand, chance, uniform), -0.25, 0.9);
        gap = right + step;
        letterGaps.push(step);
      } else if (cursor) {
        const at = (0.4 + 0.45 * uniform()) * (quantiles.length - 1),
          q = Math.floor(at);
        // A hand which sets its letters apart sets its words farther apart still.
        const apart = letterGaps.length ? letterGaps.reduce((a, g) => a + g, 0) / letterGaps.length : 0.25;
        gap = cursor + Math.max(quantiles[q] + (at - q) * (quantiles[q + 1] - quantiles[q]), 2.2 * apart + 0.7);
      }
      behind = side(v, count, true);
      const least = Math.min(...x),
        left = gap - least;
      for (let j = 0; j < BODY; j++) x[j] += left;
      let joined = false;
      if (low && v[HAS_JOIN] > 0) {
        const dx = x[0] - last[0],
          dy = y[0] - last[1];
        if (dx > -0.35 && Math.hypot(dx, dy) < 1.5) {
          // How the join bows off a straight line from where the pen is.
          const path = Array.from({ length: JOIN }, (_, j) => {
            const t = j / (JOIN - 1),
              bow = j && j < JOIN - 1;
            return [
              last[0] + t * dx + (bow ? v[AT_JOIN + j] : 0),
              last[1] + t * dy + (bow ? v[AT_JOIN + JOIN + j] : 0),
            ];
          });
          let reach = 0;
          for (let j = 1; j < JOIN; j++)
            reach += Math.hypot(path[j][0] - path[j - 1][0], path[j][1] - path[j - 1][1]);
          for (let j = 1; j < JOIN; j++) {
            clock.now += reach / 6 / (JOIN - 1);
            put(path[j][0], path[j][1], false);
          }
          joined = true;
        }
      }
      const share = Array.from({ length: BODY }, (_, j) => (j ? clamp(v[3 * BODY + j], 0.05, 6) : 0));
      const all = share.reduce((a, b) => a + b, 0),
        seconds = Math.exp(clamp(v[LONG], Math.log(0.12), Math.log(1.6)));
      if (!joined) clock.now += 0.14;
      // The bar of a t waits until the word is written.
      const second = c === 't' && count > 1 ? starts.indexOf(true, 1) : -1,
        end = second > 0 ? second : BODY;
      for (let j = 0; j < end; j++) {
        if (j) clock.now += (share[j] / all) * seconds;
        put(x[j], y[j], j ? starts[j] : !joined);
      }
      last = [x[end - 1], y[end - 1]];
      if (end < BODY) {
        const points = Array.from({ length: BODY - end }, (_, j) => [x[end + j], y[end + j]]);
        const rest = share.slice(end + 1).reduce((a, b) => a + b, 0);
        marks.push({ points, seconds: (rest / all) * seconds });
      }
      right = Math.max(...x);
      // An i, j or t is never left bare; where the dot or bar goes is the hand's.
      if (c === 'i' || c === 'j' || c === 't' || (c === 'f' && v[HAS_MARK] > 0 && end === BODY))
        marks.push({
          points: Array.from({ length: MARK }, (_, j) => [v[AT_MARK + j] - least + left, v[AT_MARK + MARK + j]]),
          seconds: 0.16,
        });
    });
    for (const { points, seconds } of marks) {
      clock.now += 0.16;
      points.forEach(([x, y], j) => {
        if (j) clock.now += seconds / (points.length - 1);
        put(x, y, !j);
      });
    }
    cursor = far;
    clock.now += 0.18;
  }
  return strokes;
}

// rows: one or two strings. which: the hand. Returns null if it cannot be written.
export function handwrite(rows, which = 0, seed = hashText(rows.join(' '))) {
  rows = rows.map(plain).filter(Boolean);
  if (!rows.length || !rows.every(writable)) return null;
  const hand = hands[which % hands.length];
  // The writer whose word spaces this hand takes.
  const quantiles = spaces[which % hands.length];
  let state = seed || 1;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const chance = () => calm * Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
  const made = rows.map((text) => letters(text, hand, chance));
  // The lean belongs to the hand, not to a letter.
  const every = made.flat();
  // Held nearly upright: a steep slant smears when the sheet is seen from low.
  const lean = clamp(every.reduce((a, v) => a + v[SHEAR], 0) / every.length, -0.05, 0.2);
  const clock = { now: 0 };
  const set = rows.map((text, row) => {
    const strokes = compose(text, made[row], clock, hand, chance, random, quantiles);
    for (const s of strokes)
      for (const p of s) ((p[0] += lean * p[1]), (p[1] = clamp(p[1], -1.6, 3) - rowStep * row));
    let low = Infinity,
      high = -Infinity;
    for (const s of strokes) for (const [x] of s) ((low = Math.min(low, x)), (high = Math.max(high, x)));
    clock.now += 0.25;
    return { strokes, low, high };
  });
  // Rows stand centered on each other.
  const width = Math.max(...set.map(({ low, high }) => high - low));
  const out = [];
  for (const { strokes, low, high } of set) {
    const shift = (width - (high - low)) / 2 - low;
    for (const s of strokes)
      s.forEach(([x, y, t], i) => {
        if (out.length < 4 * most)
          out.push(
            Math.round((x + shift) * scale),
            Math.round(y * scale),
            Math.min(32767, Math.round((t * 1000) / tick)),
            +!i,
          );
      });
  }
  return { data: Int16Array.from(out), width, rows: rows.length };
}
