import { clamp, mix } from '../random.js';
import { trace } from './marble-lines.js';

// One unbroken wire that is one animal from the front and another from the
// side. Both drawings are a single line. Two travelers go along them, always
// at the same height, now and then going back a little so that the other one
// can pass a hill: every line can be followed like that from its lowest point
// to its highest. Where they are, together, is a point of the wire.
export const half = 3.35; // half the height of an animal, its middle is the origin
export const most = 4096;

// The line from its lowest point to its highest, by way of all the rest. s
// says how far along the drawing a point is, h where it lies after dodging:
// no two hills may be equally high.
function route(name, facing) {
  const { points, eye, nose } = trace(name, facing);
  let long = 0;
  const list = points.map(([x, y]) => [x, y, 0]);
  list.forEach((p, i) => {
    if (i) long += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]);
    p[2] = long;
  });
  for (const p of list) p[2] /= long;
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
  return {
    eye,
    nose,
    arcs: arcs.map((points) => {
      const down = points[0][1] > points[points.length - 1][1];
      if (down) points.reverse();
      return { points, down, low: points[0][1], high: points[points.length - 1][1] };
    }),
  };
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
    return Math.abs(p[0] - q[0]);
  };
  // The next arc over the hill or through the valley at this end, if any.
  const over = (i, top, arcs) => {
    const next = i + (arcs[i].down === top ? -1 : 1);
    return next >= 0 && next < arcs.length ? next : -1;
  };
  cost[0] = 0;
  const goal = 2 * (n * m - 1) + 1;
  for (;;) {
    let at = -1;
    for (let i = 0; i < size; i++) if (!done[i] && cost[i] < (at < 0 ? Infinity : cost[at])) at = i;
    if (at < 0) return null;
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
    const n = front.arcs.length,
      line = [];
    const states = climb(front.arcs, side.arcs);
    states.forEach((at, k) => {
      if (!k || (at ^ 1) !== states[k - 1]) return;
      const a = front.arcs[(at >> 1) % n],
        b = side.arcs[Math.floor((at >> 1) / n)];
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
    // The eye of one is on a line of the other, where nobody notices it.
    const behind = (height, axis) => {
      let best = 0;
      for (let i = 0; i < most; i++) {
        const off = Math.abs(this.points[4 * i + 1] - height) + 0.02 * Math.abs(this.points[4 * i + axis]);
        const old =
          Math.abs(this.points[4 * best + 1] - height) + 0.02 * Math.abs(this.points[4 * best + axis]);
        if (off < old) best = i;
      }
      return this.points[4 * best + axis];
    };
    const [a, b] = [front.eye, side.eye].map(([x, y]) => [x * half, y * half]);
    this.eyes = [
      [a[0], a[1], behind(a[1], 2)],
      [behind(b[1], 0), b[1], -b[0]],
    ];
    // Where the noses are, each on its own drawing.
    this.noses = [front.nose, side.nose].map(([x, y]) => [x * half, y * half]);
  }
  // Points at the same distance from one another, all along the wire. An entry
  // of the line has a place, and how far along either drawing it is.
  even(line) {
    const at = [0];
    for (let i = 1; i < line.length; i++)
      at.push(at[i - 1] + Math.hypot(...[0, 1, 2].map((j) => line[i][j] - line[i - 1][j])));
    this.long = at[at.length - 1];
    this.points = new Float32Array(4 * most);
    this.marks = new Float32Array(4 * most);
    let k = 0;
    for (let i = 0; i < most; i++) {
      const s = (this.long * i) / (most - 1);
      while (k < line.length - 2 && at[k + 1] < s) k++;
      const f = clamp((s - at[k]) / (at[k + 1] - at[k] || 1));
      const p = line[k],
        q = line[k + 1],
        o = 4 * i;
      for (let j = 0; j < 3; j++) this.points[o + j] = mix(p[j], q[j], f);
      this.points[o + 3] = 1;
      for (let j = 0; j < 2; j++) this.marks[o + j] = mix(p[3 + j], q[3 + j], f);
    }
  }
}
