import { clamp, mix } from '../random.js';
import { trace } from './marble-lines.js';

// One unbroken wire that is one drawing from the front and another from the
// side. Both drawings are a single line. Two travelers go along them, always
// at the same height, now and then going back a little so that the other one
// can pass a hill: every line can be followed like that from its lowest point
// to its highest. Where they are, together, is a point of the wire.
export const half = 3.35; // half the height of a drawing, its middle is the origin
export const most = 8192;

// The line from its lowest point to its highest, by way of all the rest. Every
// point keeps how broad the drawing is there.
function route(name, facing) {
  // The travelers know a place by its height, so nothing may be quite level.
  const list = trace(name, facing).map(([x, y, broad]) => [x, y + 0.0021 * x, broad]);
  // Yet both drawings must be equally high.
  let [least, top] = [Infinity, -Infinity];
  for (const [, y] of list) [least, top] = [Math.min(least, y), Math.max(top, y)];
  for (const p of list) p[1] = p[1] === top ? 1 : (2 * (p[1] - least)) / (top - least) - 1;
  const low = list.reduce((a, p, i) => (p[1] < list[a][1] ? i : a), 0),
    high = list.reduce((a, p, i) => (p[1] > list[a][1] ? i : a), 0);
  const out = [...list.slice(0, low + 1).reverse(), ...list.slice(1), ...list.slice(high, -1).reverse()];
  // Arcs that only go up or only go down.
  const arcs = [];
  let arc = [out[0]],
    way = 0;
  for (let i = 1; i < out.length; i++) {
    const turn = Math.sign(out[i][1] - out[i - 1][1]);
    if (!turn && out[i][0] === out[i - 1][0]) continue;
    if (turn && way && turn !== way) {
      arcs.push(arc);
      arc = [out[i - 1]];
    }
    if (turn) way = turn;
    arc.push(out[i]);
  }
  arcs.push(arc);
  return arcs.map((points) => {
    const down = points[0][1] > points[points.length - 1][1];
    if (down) points.reverse();
    // How long the arc is up to every point: a flat stroke goes a long way for a little height.
    let long = 0;
    points = points.map(([x, y, broad], i) => {
      if (i) long += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
      return [x, y, broad, long];
    });
    return { points, down, low: points[0][1], high: points[points.length - 1][1] };
  });
}
// Where an arc is at height y.
function level({ points }, y) {
  let a = 0,
    b = points.length - 1;
  if (y <= points[0][1]) return points[0];
  if (y >= points[b][1]) return points[b];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (points[m][1] <= y) a = m;
    else b = m;
  }
  const f = (y - points[a][1]) / (points[b][1] - points[a][1] || 1);
  return points[a].map((v, i) => mix(v, points[b][i], f));
}
// The shortest way for the two of them. A state is a pair of arcs, and whether
// they stand at the lower or the upper end of what the arcs have in common.
function climb(first, second) {
  const n = first.length,
    m = second.length,
    size = 2 * n * m;
  const cost = new Float32Array(size).fill(Infinity),
    from = new Int32Array(size).fill(-1),
    done = new Uint8Array(size);
  const long = (arc, y0, y1) => {
    const p = level(arc, y0),
      q = level(arc, y1);
    return q[3] - p[3];
  };
  // The next arc over the hill or through the valley at this end, if any.
  const over = (i, top, arcs) => {
    const next = i + (arcs[i].down === top ? -1 : 1);
    return next >= 0 && next < arcs.length ? next : -1;
  };
  cost[0] = 0;
  const goal = 2 * (n * m - 1) + 1;
  // The nearest first: a heap of states with what it cost to come there.
  const heap = [[0, 0]];
  const put = (it) => {
    let i = heap.length;
    for (let up; i && heap[(up = (i - 1) >> 1)][0] > it[0]; i = up) heap[i] = heap[up];
    heap[i] = it;
  };
  const take = () => {
    const first = heap[0],
      last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (let k; (k = 2 * i + 1) < heap.length; i = k) {
        if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
        if (heap[k][0] >= last[0]) break;
        heap[i] = heap[k];
      }
      heap[i] = last;
    }
    return first[1];
  };
  for (;;) {
    if (!heap.length) return null;
    const at = take();
    if (done[at]) continue;
    if (at === goal) break;
    done[at] = 1;
    const top = at % 2 === 1,
      i = (at >> 1) % n,
      j = Math.floor((at >> 1) / n);
    const a = first[i],
      b = second[j];
    const low = Math.max(a.low, b.low),
      high = Math.min(a.high, b.high);
    const go = (to, c) => {
      if (cost[at] + c < cost[to]) {
        cost[to] = cost[at] + c;
        from[to] = at;
        put([cost[to], to]);
      }
    };
    if (low <= high) go(at ^ 1, 0.02 + high - low + long(a, low, high) + long(b, low, high));
    const y = top ? high : low;
    const ends = [a, b].map((arc) => Math.abs((top ? arc.high : arc.low) - y) < 1e-9);
    if (ends[0]) {
      const k = over(i, top, first);
      if (k >= 0) go(2 * (j * n + k) + +top, 0.001);
    }
    if (ends[1]) {
      const k = over(j, top, second);
      if (k >= 0) go(2 * (k * n + i) + +top, 0.001);
    }
  }
  const path = [];
  for (let at = goal; at >= 0; at = from[at]) path.push(at);
  return path.reverse();
}

export class Sculpture {
  constructor(first, second) {
    const [front, side] = [route(first, -1), route(second, 1)];
    const n = front.length,
      line = [];
    const states = climb(front, side);
    states.forEach((at, k) => {
      if (!k || (at ^ 1) !== states[k - 1]) return;
      const a = front[(at >> 1) % n],
        b = side[Math.floor((at >> 1) / n)];
      const low = Math.max(a.low, b.low),
        high = Math.min(a.high, b.high);
      // Both drawings bend where they like: stop at the points of both.
      const stops = [low, high];
      for (const arc of [a, b]) for (const p of arc.points) if (p[1] > low && p[1] < high) stops.push(p[1]);
      stops.sort((p, q) => p - q);
      if (!(at & 1)) stops.reverse();
      for (const y of stops) {
        const p = level(a, y),
          q = level(b, y);
        line.push([p[0] * half, y * half, -q[0] * half, p[2], q[2]]);
      }
    });
    this.even(line);
  }
  // Points along the wire, close together where it bends and wider apart where it
  // runs straight. An entry of the line has a place, and how broad either drawing
  // is there.
  even(line) {
    const at = [0];
    this.long = 0;
    let before;
    for (let i = 1; i < line.length; i++) {
      const way = [0, 1, 2].map((j) => line[i][j] - line[i - 1][j]),
        far = Math.hypot(...way);
      this.long += far;
      let turn = 0;
      if (far > 1e-6) {
        const now = way.map((v) => v / far);
        if (before) turn = Math.hypot(...now.map((v, j) => v - before[j]));
        before = now;
      }
      at.push(at[i - 1] + 0.5 * far + 0.09 * turn);
    }
    const all = at[at.length - 1];
    this.points = new Float32Array(4 * most);
    this.marks = new Float32Array(4 * most);
    const put = (i, p, q, f) => {
      const o = 4 * i;
      for (let j = 0; j < 3; j++) this.points[o + j] = mix(p[j], q[j], f);
      this.points[o + 3] = 1;
      for (let j = 0; j < 2; j++) this.marks[o + j] = mix(p[3 + j], q[3 + j], f);
    };
    let k = 0;
    for (let i = 0; i < most; i++) {
      const s = (all * i) / (most - 1);
      while (k < line.length - 2 && at[k + 1] < s) k++;
      put(i, line[k], line[k + 1], clamp((s - at[k]) / (at[k + 1] - at[k] || 1)));
    }
  }
}
