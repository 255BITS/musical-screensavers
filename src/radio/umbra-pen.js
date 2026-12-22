import { ShapeUtils, Vector2 } from 'three';

const { cos, sin, hypot, min, max, floor, ceil, sqrt, PI } = Math;

// Between two points of a curve through a, b, c, d.
const spline = (a, b, c, d, t) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

// A curve through the points. A third number that is not 0 makes a sharp corner.
export function flow(points, closed = false, steps = 5) {
  const n = points.length,
    out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const b = points[i],
      c = points[(i + 1) % n];
    const a = b[2] ? b : closed ? points[(i + n - 1) % n] : points[max(0, i - 1)];
    const d = c[2] ? c : closed ? points[(i + 2) % n] : points[min(n - 1, i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push([spline(a[0], b[0], c[0], d[0], t), spline(a[1], b[1], c[1], d[1], t)]);
    }
  }
  if (!closed) out.push(points[n - 1].slice(0, 2));
  return out;
}

// Cuts figures out of black card as triangles. Later pieces lie on top of
// earlier ones, so a piece with no ink is a hole and half ink is gauze.
export class Pen {
  constructor(room = 60000) {
    this.data = new Float32Array(room * 4);
    this.clear();
  }
  clear() {
    this.count = 0;
    this.ink = 1;
    this.stain = 0;
    this.m = [1, 0, 0, 1, 0, 0];
    this.stack = [];
    return this;
  }
  // Move, turn (in degrees) and scale everything drawn inside.
  at(x, y, angle, scale, draw) {
    const [a, b, c, d, e, f] = this.m;
    const [sx, sy] = Array.isArray(scale) ? scale : [scale, scale];
    const p = cos((angle * PI) / 180),
      q = sin((angle * PI) / 180);
    this.stack.push(this.m);
    this.m = [
      (a * p + c * q) * sx,
      (b * p + d * q) * sx,
      (c * p - a * q) * sy,
      (d * p - b * q) * sy,
      a * x + c * y + e,
      b * x + d * y + f,
    ];
    draw();
    this.m = this.stack.pop();
  }
  // Where a point of the present frame lies on the wall.
  place([x, y]) {
    const [a, b, c, d, e, f] = this.m;
    return [a * x + c * y + e, b * x + d * y + f];
  }
  with(ink, draw, stain = 0) {
    const old = [this.ink, this.stain];
    this.ink = ink;
    this.stain = stain;
    draw();
    [this.ink, this.stain] = old;
  }
  hole(draw) {
    this.with(0, draw);
  }
  point([x, y]) {
    const o = 4 * this.count++;
    if (o + 4 > this.data.length) throw Error('The card is full');
    const [a, b, c, d, e, f] = this.m;
    this.data[o] = a * x + c * y + e;
    this.data[o + 1] = b * x + d * y + f;
    this.data[o + 2] = this.ink;
    this.data[o + 3] = this.stain;
  }
  triangle(a, b, c) {
    this.point(a);
    this.point(b);
    this.point(c);
  }
  // Straight edges.
  card(points) {
    const flat = points.map(([x, y]) => new Vector2(x, y));
    for (const [a, b, c] of ShapeUtils.triangulateShape(flat, []))
      this.triangle(points[a], points[b], points[c]);
  }
  shape(points, steps) {
    this.card(flow(points, true, steps));
  }
  fan(points, [x, y]) {
    for (let i = 0; i < points.length; i++) this.triangle([x, y], points[i], points[(i + 1) % points.length]);
  }
  disc(x, y, rx, ry = rx, angle = 0) {
    const n = max(10, min(48, ceil(90 * sqrt(max(rx, ry))))),
      c = cos((angle * PI) / 180),
      s = sin((angle * PI) / 180);
    this.fan(
      Array.from({ length: n }, (_, i) => {
        const a = (2 * PI * i) / n;
        return [x + c * rx * cos(a) - s * ry * sin(a), y + s * rx * cos(a) + c * ry * sin(a)];
      }),
      [x, y],
    );
  }
  // A round stroke whose width follows the list.
  limb(points, widths, steps = 6) {
    const p = flow(points, false, steps),
      n = p.length;
    const wide = (i) => {
      const s = (i / (n - 1)) * (widths.length - 1),
        k = min(widths.length - 2, floor(s));
      const t = s - k;
      return (widths[k] + (widths[k + 1] - widths[k]) * t * t * (3 - 2 * t)) / 2;
    };
    let last = null;
    for (let i = 0; i < n; i++) {
      const a = p[max(0, i - 1)],
        b = p[min(n - 1, i + 1)],
        long = hypot(b[0] - a[0], b[1] - a[1]) + 1e-9,
        w = wide(i);
      const x = (-(b[1] - a[1]) / long) * w,
        y = ((b[0] - a[0]) / long) * w;
      const sides = [
        [p[i][0] + x, p[i][1] + y],
        [p[i][0] - x, p[i][1] - y],
      ];
      if (last) {
        this.triangle(last[0], last[1], sides[0]);
        this.triangle(sides[0], last[1], sides[1]);
      }
      last = sides;
    }
    const tip = (at, w) => w > 0.004 && this.disc(at[0], at[1], w);
    tip(p[0], wide(0));
    tip(p[n - 1], wide(n - 1));
  }
  line(points, width) {
    this.limb(points, [width, width], 1);
  }
  // Pointed tufts of hair, side by side along a curve. They hang to the right
  // of the way it goes when `long` is above 0, and lean with it.
  fur(points, count, long, lean = 0.6, steps = 6) {
    const p = flow(points, false, steps),
      last = p.length - 1;
    const on = (t) => {
      const s = min(last - 1e-4, max(0, t * last)),
        k = floor(s);
      return [p[k][0] + (p[k + 1][0] - p[k][0]) * (s - k), p[k][1] + (p[k + 1][1] - p[k][1]) * (s - k)];
    };
    for (let i = 0; i < count; i++) {
      const a = on((i - 0.35) / count),
        b = on((i + 1.35) / count),
        m = on((i + 0.5) / count);
      const x = b[0] - a[0],
        y = b[1] - a[1],
        d = hypot(x, y) + 1e-9;
      const w = long * (0.75 + 0.5 * ((i * 0.618) % 1)) * min(1, 2.6 * sin((PI * (i + 0.6)) / (count + 0.2)));
      const tip = [m[0] + (w * (y + lean * x)) / d, m[1] + (w * (-x + lean * y)) / d];
      this.fan(
        [
          a,
          [(a[0] + tip[0]) / 2 + (0.1 * w * y) / d, (a[1] + tip[1]) / 2 - (0.1 * w * x) / d],
          tip,
          [(b[0] + tip[0]) / 2 - (0.07 * w * y) / d, (b[1] + tip[1]) / 2 + (0.07 * w * x) / d],
          b,
        ],
        m,
      );
    }
  }
}
