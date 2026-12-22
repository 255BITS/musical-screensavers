import { clamp, mix } from '../random.js';
import { trace } from './marble-lines.js';

// One unbroken wire that is one animal from the front and another from the
// side. Both drawings are a single line. Two travelers go along them, always
// at the same height, now and then going back a little so that the other one
// can pass a hill: every line can be followed like that from its lowest point
// to its highest. Where they are, together, is a point of the wire.
export const half = 3.35, // half the height of an animal
  middle = 4.6; // and the height of its middle
export const most = 6144;

// Points of a drawing, each with the way the pen goes there.
const drawn = (points) =>
  points.map(([x, y], i) => {
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(points.length - 1, i + 1)],
      long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [x, y, 0, (b[0] - a[0]) / long, (b[1] - a[1]) / long];
  });

// The line from its lowest point to its highest, by way of all the rest. s
// says how far along the drawing a point is, h where it lies after dodging:
// no two hills may be equally high.
function route(name) {
  const { points, eye } = trace(name);
  let long = 0;
  const list = drawn(points);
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

// Where marbles can sit on it as one sees it now: high up, side by side.
function seats(thread, side) {
  const { points, marks, count } = thread;
  const flat = (i) => (side ? -points[4 * i + 2] : points[4 * i]);
  let left = 99,
    right = -99;
  for (let i = 0; i < count; i++) {
    left = Math.min(left, flat(i));
    right = Math.max(right, flat(i));
  }
  return Array.from({ length: seated }, (_, k) => {
    const x = mix(left, right, (k + 0.65) / (seated + 0.3));
    let best = 0,
      top = -99;
    for (let i = 0; i < count; i += 2)
      if (Math.abs(flat(i) - x) < 0.06 && points[4 * i + 1] > top) [best, top] = [i, points[4 * i + 1]];
    return { at: best, s: marks[4 * best + (side ? 1 : 0)] };
  });
}
export const seated = 12;

// Points at the same distance from one another, all along a wire.
class Thread {
  // An entry of the line has a place, how far along either drawing it is, and
  // which way the pen goes in both.
  even(line) {
    const at = [0];
    for (let i = 1; i < line.length; i++)
      at.push(at[i - 1] + Math.hypot(...[0, 1, 2].map((j) => line[i][j] - line[i - 1][j])));
    this.long = at[at.length - 1];
    const n = (this.count = most);
    this.points = new Float32Array(4 * most);
    this.marks = new Float32Array(4 * most);
    this.ways = new Float32Array(4 * most);
    const { points, marks, ways } = this;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const s = (this.long * i) / (n - 1);
      while (k < line.length - 2 && at[k + 1] < s) k++;
      const f = clamp((s - at[k]) / (at[k + 1] - at[k] || 1));
      const p = line[k],
        q = line[k + 1],
        o = 4 * i;
      for (let j = 0; j < 3; j++) points[o + j] = mix(p[j], q[j], f);
      points[o + 3] = 1;
      for (let j = 0; j < 2; j++) {
        marks[o + j] = p[3 + j] === null ? i / (n - 1) : mix(p[3 + j], q[3 + j], f);
        marks[o + 2 + j] = Math.atan2(mix(p[6 + 2 * j], q[6 + 2 * j], f), mix(p[5 + 2 * j], q[5 + 2 * j], f));
      }
    }
    for (let i = 0; i < n; i++) {
      const a = 4 * Math.max(0, i - 1),
        b = 4 * Math.min(n - 1, i + 1);
      const x = points[b] - points[a],
        y = points[b + 1] - points[a + 1],
        z = points[b + 2] - points[a + 2];
      const size = Math.sqrt(x * x + y * y + z * z) || 1;
      ways[4 * i] = x / size;
      ways[4 * i + 1] = y / size;
      ways[4 * i + 2] = z / size;
    }
  }
  // The place after so many points of it.
  at(i) {
    const k = clamp(i, 0, this.count - 1.001),
      a = 4 * Math.floor(k),
      f = k - Math.floor(k);
    return [0, 1, 2].map((j) => mix(this.points[a + j], this.points[a + 4 + j], f));
  }
}

export class Sculpture extends Thread {
  constructor(first, second) {
    super();
    const [front, side] = [route(first), route(second)];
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
        line.push([p[0] * half, middle + y * half, -q[0] * half, p[2], q[2], p[3], p[4], q[3], q[4]]);
      }
    });
    this.eyes = [
      [front.eye[0] * half, middle + front.eye[1] * half, 0],
      [0, middle + side.eye[1] * half, -side.eye[0] * half],
    ];
    this.even(line);
    this.seats = [seats(this, 0), seats(this, 1)];
    // The first drawing in the order of the pen.
    const order = Float64Array.from({ length: most }, (_, i) => this.marks[4 * i]);
    this.pen = Uint16Array.from({ length: most }, (_, i) => i).sort((a, b) => order[a] - order[b]);
  }
  // The point of the first drawing after a share s of its line.
  drawnTo(s) {
    let a = 0,
      b = most - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (this.marks[4 * this.pen[m]] <= s) a = m;
      else b = m;
    }
    return this.at(this.pen[a]);
  }
}

// Several animals beside one another, still one line: from the lowest point of
// each it goes along the ground to the next.
export class Row extends Thread {
  constructor(names) {
    super();
    const line = [];
    this.stops = [];
    let x = 0,
      before = 0;
    names.forEach((name, i) => {
      const { points, eye } = trace(name),
        wide = Math.max(...points.map((p) => p[0]));
      if (i) x += (before + wide) * half + 1.5;
      before = wide;
      const low = points.reduce((a, p, k) => (p[1] < points[a][1] ? k : a), 0);
      const put = ([u, v, , p, q]) => [x + u * half, middle + v * half, 0, null, null, p, q, p, q];
      const list = drawn(points),
        way = [...list.slice(0, low + 1).reverse(), ...list.slice(1), ...list.slice(low, -1).reverse()];
      if (i)
        line.push(
          put([(line[line.length - 1][0] - x) / half + 0.001, -1, 0, 1, 0]),
          put([way[0][0] - 0.001, -1, 0, 1, 0]),
        );
      for (const p of way) line.push(put(p));
      this.stops.push({ x, wide: wide * half, eye: put(eye).slice(0, 3), end: line.length });
    });
    const steps = [0];
    for (let i = 1; i < line.length; i++)
      steps.push(steps[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    for (const stop of this.stops) stop.end = steps[stop.end - 1] / steps[steps.length - 1];
    this.even(line);
  }
}
