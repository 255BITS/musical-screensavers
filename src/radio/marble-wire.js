import { clamp, mix } from '../random.js';
import { trace } from './marble-lines.js';

// Bent wire that is one animal from the front and another from the side. A
// point of it lies at some height on the line of the first drawing and at the
// same height on the line of the second, so it is right for both.
export const away = 90, // how far off the eye stands
  half = 3.35, // half the height of an animal
  middle = 4.75; // and the height of its middle
export const most = 3072;

// Cut a drawing where its line turns up or down. s runs along all of it.
function arcs(lines) {
  let long = 0;
  const all = [];
  for (const line of lines) {
    let arc = null,
      way = 0;
    line.forEach(([x, y], i) => {
      if (i) long += Math.hypot(x - line[i - 1][0], y - line[i - 1][1]);
      const turn = i ? Math.sign(y - line[i - 1][1]) : 0;
      if (!arc || (turn && way && turn !== way)) {
        if (arc) all.push({ way, points: arc });
        arc = arc ? [arc[arc.length - 1]] : [];
        way = turn;
      }
      way ||= turn;
      arc.push([x, y, long]);
    });
    all.push({ way, points: arc });
  }
  return all
    .filter(({ points }) => points.length > 1)
    .map(({ way, points }) => {
      const list = points.map(([x, y, s]) => [x, y, s / long]);
      if (way < 0) list.reverse();
      const [from, to] = [list[0], list[list.length - 1]];
      return { points: list, down: way < 0, low: from[1], high: to[1], ends: [from[2], to[2]], seen: [] };
    });
}
// Where an arc is at height y, or, with k = 2, at a share s of the line.
function level({ points, down }, y, k = 1) {
  const sign = k === 2 && down ? -1 : 1;
  let a = 0,
    b = points.length - 1;
  if (sign * (y - points[0][k]) <= 0) return points[0];
  if (sign * (y - points[b][k]) >= 0) return points[b];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (sign * (y - points[m][k]) >= 0) a = m;
    else b = m;
  }
  const [p, q] = [points[a], points[b]],
    f = (y - p[k]) / (q[k] - p[k] || 1);
  return p.map((v, i) => mix(v, q[i], f));
}
// The parts of an arc that no wire shows yet, from its lower end.
function bare({ ends, seen, down }) {
  const way = down ? -1 : 1;
  let at = ends[0];
  const out = [];
  for (const [a, b] of seen
    .map(([p, q]) => (way * (q - p) < 0 ? [q, p] : [p, q]))
    .sort((p, q) => way * (p[0] - q[0]))) {
    if (way * (a - at) > 0.0025) out.push([at, a]);
    if (way * (b - at) > 0) at = b;
  }
  if (way * (ends[1] - at) > 0.0025) out.push([at, ends[1]]);
  return out;
}
// The wire that is this point in one drawing and some point of the partner in
// the other: x = u(1 - z/away) from the front, -z = w(1 - x/away) from the side.
function meet(own, partner, swap) {
  const far = away / half;
  let x = 0,
    y = own[1],
    z = 0,
    other;
  for (let i = 0; i < 6; i++) {
    const front = 1 - z / far,
      side = 1 - x / far;
    y = own[1] * (swap ? side : front);
    other = level(partner, y / (swap ? front : side));
    x = (swap ? other : own)[0] * front;
    z = -(swap ? own : other)[0] * side;
  }
  const v = y / (swap ? 1 - z / far : 1 - x / far);
  return {
    off: Math.max(partner.low - v, v - partner.high),
    s: other[2],
    place: [x * half, middle + y * half, z * half, ...(swap ? [other[2], own[2]] : [own[2], other[2]])],
  };
}

// Follow an arc from s to s, and give it a partner from the other drawing: the
// one that goes on longest and shows the most that is still missing.
function follow(arc, from, to, others, swap, out) {
  const way = arc.down ? -1 : 1,
    tiny = 1e-4,
    top = level(arc, to, 2)[1];
  const stops = arc.points.map((p) => p[2]);
  let at = from;
  while (way * (to - at) > tiny / 2) {
    const ahead = at + way * Math.min(2 * tiny, Math.abs(to - at));
    const point = level(arc, ahead, 2);
    let best,
      score = -Infinity;
    for (const other of others) {
      const { off } = meet(point, other, swap);
      const fresh = bare(other).reduce((sum, [a, b]) => sum + Math.abs(b - a), 0);
      const value = off > 0.003 ? -1 - off : Math.min(top, other.high) - point[1] + Math.min(0.5, 6 * fresh);
      if (value > score) [best, score] = [other, value];
    }
    const begin = at,
      first = meet(level(arc, at, 2), best, swap),
      run = [first.place];
    let last = first,
      next = null;
    while (way * (to - at) > tiny / 2) {
      next ??= stops.find((s) => way * (s - at) > tiny / 4 && way * (to - s) > 0) ?? to;
      const now = meet(level(arc, next, 2), best, swap),
        out2 = now.off > 0.003 && score > -1;
      // Small steps, so that the line of the partner is followed as well.
      if ((out2 || Math.abs(now.s - last.s) > 0.004) && Math.abs(next - at) > tiny) {
        next = (at + next) / 2;
        continue;
      }
      if (out2) break;
      run.push(now.place);
      at = next;
      last = now;
      next = null;
      if (score <= -1) break;
    }
    if (at === begin) at = ahead;
    best.seen.push([first.s, last.s]);
    if (run.length < 2) continue;
    if (arc.down) run.reverse();
    // Too high or too low for the other drawing, which must not show it.
    run.only = score > -1 ? 0 : swap ? 2 : 1;
    out.push(run);
  }
}

export class Sculpture {
  constructor(first, second) {
    const [front, side] = [first, second].map((name) => arcs(trace(name)));
    const wires = [],
      rest = [];
    for (const arc of front) follow(arc, ...arc.ends, side, false, wires);
    for (const arc of side) for (const [a, b] of bare(arc)) follow(arc, a, b, front, true, rest);
    this.points = new Float32Array(4 * most);
    this.marks = new Float32Array(4 * most);
    this.ways = new Float32Array(4 * most);
    this.count = 0;
    // One can also go along the first drawing from its beginning to its end.
    this.steps = [];
    for (const run of wires.sort((a, b) => a[0][3] - b[0][3])) {
      const from = this.count + 1;
      this.put(run);
      for (let i = 0; i < run.length; i++) this.steps.push(from + i);
    }
    for (const run of rest) this.put(run);
  }
  // A bit of wire, with an end that has no width on either side.
  put(run) {
    const last = run.length - 1;
    for (let i = -1; i <= last + 1; i++) {
      if (this.count >= most) return;
      const k = clamp(i, 0, last),
        p = run[k],
        a = run[Math.max(0, k - 1)],
        b = run[Math.min(last, k + 1)];
      const at = 4 * this.count++;
      this.marks.set([p[3], p[4], k / last, run.only], at);
      const way = [0, 1, 2].map((j) => b[j] - a[j]),
        long = Math.hypot(...way) || 1;
      this.ways.set([...way.map((v) => v / long), 0], at);
      // The ends reach into one another a little, or a joint would show.
      const tip = way.map((v, j) => p[j] + ((i - k) * 0.03 * v) / long);
      this.points.set([...tip, i === k ? 1 : 0], at);
    }
  }
  // The place on the wire where the first drawing is after a share s of its line.
  at(s, out = [0, 0, 0]) {
    const { steps, marks, points } = this;
    let a = 0,
      b = steps.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (marks[4 * steps[m]] <= s) a = m;
      else b = m;
    }
    const [i, j] = [4 * steps[a], 4 * steps[b]],
      f = clamp((s - marks[i]) / (marks[j] - marks[i] || 1));
    for (let k = 0; k < 3; k++) out[k] = mix(points[i + k], points[j + k], f);
    return out;
  }
  // A smooth way to travel along it: where the wire changes, it leaps.
  way(n = 480, wide = 7) {
    let list = Array.from({ length: n + 1 }, (_, i) => this.at(i / n, [0, 0, 0]));
    for (let pass = 0; pass < 3; pass++)
      list = list.map((_, i) => {
        const sum = [0, 0, 0];
        for (let k = -wide; k <= wide; k++) {
          const p = list[clamp(i + k, 0, n)];
          for (let j = 0; j < 3; j++) sum[j] += p[j] / (2 * wide + 1);
        }
        return sum;
      });
    return list;
  }
}
// As the eye at a quarter q sees a point: the drawing, or its neighbor.
export function seen([x, y, z], q) {
  const [u, deep] = q ? [-z, x] : [x, z];
  const k = 1 - deep / away;
  return [u / k / half, (y - middle) / k / half];
}
