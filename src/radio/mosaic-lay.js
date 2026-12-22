// How a mosaicist lays stones. A drawing is a list of shapes, the top one first.
// Rows of stones follow the outline of each shape, then the row before, until the
// shape is full; the last gaps take small pieces.
const { hypot, atan2, max, min, abs, PI, cos, sin, floor } = Math;

// A smooth line through points. A third number in a point makes it a corner.
export function curve(points, closed = false, step = 0.02) {
  const n = points.length,
    out = [];
  const at = (i) => points[closed ? (i + n) % n : max(0, min(n - 1, i))];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const b = at(i),
      c = at(i + 1),
      a = b[2] ? b : at(i - 1),
      d = c[2] ? c : at(i + 2);
    const many = max(2, Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < many; k++) {
      const t = k / many;
      out.push(
        [0, 1].map(
          (j) =>
            b[j] +
            0.5 *
              t *
              (c[j] -
                a[j] +
                t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (3 * (b[j] - c[j]) + d[j] - a[j]))),
        ),
      );
    }
  }
  if (!closed) out.push(points[n - 1].slice(0, 2));
  return out;
}
// A limb: a line with a width that changes along the way.
export function limb(points, widths, step) {
  const line = curve(points, false, step),
    left = [],
    right = [];
  line.forEach(([x, y], i) => {
    const a = line[max(0, i - 1)],
      b = line[min(line.length - 1, i + 1)],
      l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
      k = (i / (line.length - 1)) * (widths.length - 1),
      j = min(widths.length - 2, floor(k)),
      r = widths[j] + (widths[j + 1] - widths[j]) * (k - j);
    left.push([x - ((b[1] - a[1]) / l) * r, y + ((b[0] - a[0]) / l) * r]);
    right.unshift([x + ((b[1] - a[1]) / l) * r, y - ((b[0] - a[0]) / l) * r]);
  });
  return [...left, ...right];
}
function inside(edge, x, y) {
  let odd = false;
  for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) {
    const [ax, ay] = edge[i],
      [bx, by] = edge[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}
function nearest(edge, x, y) {
  let best = 1e9,
    way = 0;
  for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) {
    const [ax, ay] = edge[j],
      ux = edge[i][0] - ax,
      uy = edge[i][1] - ay,
      k = max(0, min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1))),
      d = hypot(x - ax - k * ux, y - ay - k * uy);
    if (d < best) {
      best = d;
      way = atan2(uy, ux);
    }
  }
  return [best, way];
}

// Stones that are already down, by place.
class Bed {
  constructor(size) {
    this.size = size;
    this.cells = new Map();
  }
  free(x, y, r) {
    const { size, cells } = this,
      i = floor(x / size),
      j = floor(y / size);
    for (let b = j - 2; b <= j + 2; b++)
      for (let a = i - 2; a <= i + 2; a++)
        for (const s of cells.get(a * 4096 + b) ?? [])
          if (hypot(s[0] - x, s[1] - y) < 0.94 * (s[2] + r)) return false;
    return true;
  }
  add(x, y, r) {
    const key = floor(x / this.size) * 4096 + floor(y / this.size);
    if (!this.cells.has(key)) this.cells.set(key, []);
    this.cells.get(key).push([x, y, r]);
  }
}

// One stone: x, y, angle, length, width, color, light, joint, height.
export const stride = 9;

// shapes: { edge, tones, joint } filled, { line, tone, width, joint } a single row,
// { eye: [x, y], r, tones: [pupil, iris, glint] }. A loose shape lies over the others,
// so that it can move. Yields between shapes.
export function* lay(shapes, size, rng) {
  const down = new Bed(size),
    above = new Bed(size),
    out = [];
  const put = (x, y, way, l, w, tone, light, shape, high = 0) =>
    out.push(x, y, way, l, w, tone, light, shape.joint ?? 0, high + (shape.loose ? 1 : 0));
  const tones = (s, row) => s.tones[min(s.tones.length - 1, row)];
  for (let n = 0; n < shapes.length; n++) {
    const s = shapes[n],
      bed = s.loose ? above : down;
    if (s.eye) {
      const [x, y] = s.eye,
        r = s.r,
        many = max(6, Math.round((2 * PI * r) / size));
      put(x, y, 0, 1.25 * r, (s.slit ?? 1.25) * r, s.tones[0], 1, s, 2);
      put(x - 0.3 * r, y + 0.36 * r, 0.5, 0.5 * r, 0.5 * r, s.tones[2], 1.3, s, 3);
      bed.add(x, y, 1.3 * r);
      for (let i = 0; i < many; i++) {
        const a = (2 * PI * (i + 0.5)) / many,
          d = 1.05 * r;
        put(x + d * cos(a), y + d * sin(a), a + PI / 2, (2 * PI * d) / many, 0.8 * r, s.tones[1], 1.1, s, 1);
      }
      if (s.lid !== undefined) {
        const m = many + 3;
        for (let i = 0; i < m; i++) {
          const a = (2 * PI * (i + 0.5)) / m,
            d = 1.05 * r + 0.8 * size;
          put(x + d * cos(a), y + d * sin(a), a + PI / 2, (2 * PI * d) / m, 0.7 * size, s.lid, 1, s, 1);
        }
        bed.add(x, y, 1.05 * r + 1.1 * size);
      }
      continue;
    }
    if (s.line) {
      const w = s.width ?? 0.7 * size;
      let last;
      for (const [i, p] of s.line.entries()) {
        if (last && hypot(p[0] - last[0], p[1] - last[1]) < 0.96 * size) continue;
        last = p;
        const q = s.line[min(s.line.length - 1, i + 2)],
          o = s.line[max(0, i - 2)];
        if (!s.over && !bed.free(p[0], p[1], 0.36 * size)) continue;
        put(
          p[0],
          p[1],
          atan2(q[1] - o[1], q[0] - o[0]),
          0.97 * size,
          w,
          s.tone,
          s.light ?? 1,
          s,
          s.high ?? 0,
        );
        bed.add(p[0], p[1], 0.5 * (s.over ? size : w));
      }
      continue;
    }
    const { edge } = s,
      m = edge.length;
    let area = 0,
      deep = 0;
    for (let i = 0; i < m; i++) {
      const a = edge[i],
        b = edge[(i + 1) % m];
      area += a[0] * b[1] - a[1] * b[0];
    }
    const hand = area > 0 ? 1 : -1;
    // Light falls from the upper left on to the first rows of every shape.
    const lit = (x, y, way, row) => {
      const nx = hand * sin(way),
        ny = -hand * cos(way);
      return 1 + 0.26 * max(0, 1 - row / 4) * (0.8 * ny - 0.5 * nx);
    };
    for (let row = 0; row < 60; row++) {
      const level = (row + 0.5) * size;
      let laid = 0,
        lx = 1e9,
        ly = 1e9;
      for (let i = 0; i < m; i++) {
        const a = edge[(i + m - 1) % m],
          b = edge[(i + 1) % m],
          l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
          x = edge[i][0] - ((hand * (b[1] - a[1])) / l) * level,
          y = edge[i][1] + ((hand * (b[0] - a[0])) / l) * level;
        if (hypot(x - lx, y - ly) < 0.98 * size) continue;
        const [d, way] = nearest(edge, x, y);
        if (abs(d - level) > 0.12 * size || !inside(edge, x, y)) continue;
        laid++;
        if (!bed.free(x, y, 0.49 * size)) continue;
        lx = x;
        ly = y;
        deep = row;
        put(x, y, way, size * (0.93 + 0.1 * rng()), 0.97 * size, tones(s, row), lit(x, y, way, row), s);
        bed.add(x, y, 0.5 * size);
      }
      if (!laid && row > deep + 1) break;
      if (row % 3 === 2) yield;
    }
    // Odd corners take small pieces, the largest that fits.
    const xs = edge.map((p) => p[0]),
      ys = edge.map((p) => p[1]),
      [x0, x1, y0, y1] = [min(...xs), max(...xs), min(...ys), max(...ys)];
    for (const k of [0.8, 0.6, 0.44]) {
      yield;
      const g = 0.34 * size;
      for (let y = y0; y < y1; y += g)
        for (let x = x0; x < x1; x += g) {
          if (!bed.free(x, y, 0.5 * k * size) || !inside(edge, x, y)) continue;
          const [d, way] = nearest(edge, x, y);
          if (d < 0.42 * k * size) continue;
          const row = floor(d / size);
          put(x, y, way, k * size * 1.06, k * size * 1.06, tones(s, row), lit(x, y, way, row), s);
          bed.add(x, y, 0.5 * k * size);
        }
    }
    yield;
  }
  return Float32Array.from(out);
}
