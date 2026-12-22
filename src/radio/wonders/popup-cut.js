import * as T from 'three';

// Scissors. An outline goes in; a piece of card comes out, with a printed face,
// a back, and a cut edge that shows the white core.
const { PI, sin, cos, abs, max, min } = Math;
export const card = 0.018;

export const prints = [
  'card',
  'wash',
  'halftone',
  'brick',
  'scales',
  'wood',
  'leaves',
  'tissue',
  'cloth',
  'page',
  'block',
  'night',
  'water',
  'moon',
  'paper',
  'brass',
  'script',
  'plank',
  'stripe',
  'fur',
  'needles',
];

// One closed outline from an SVG path: M L H V Q C Z, y pointing up.
export function path(d, scale = 1, steps = 9) {
  const words = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g),
    out = [];
  let i = 0,
    op = 'M',
    x = 0,
    y = 0;
  const num = () => Number(words[i++]);
  while (i < words.length) {
    if (/[a-zA-Z]/.test(words[i])) op = words[i++];
    const O = op.toUpperCase(),
      rx = op === O ? 0 : x,
      ry = op === O ? 0 : y;
    if (O === 'Z') continue;
    if (O === 'M' || O === 'L') {
      x = rx + num();
      y = ry + num();
      out.push([x, y]);
    } else if (O === 'H' || O === 'V') {
      if (O === 'H') x = rx + num();
      else y = ry + num();
      out.push([x, y]);
    } else {
      const n = O === 'Q' ? 2 : 3,
        p = [[x, y]];
      for (let k = 0; k < n; k++) p.push([rx + num(), ry + num()]);
      for (let k = 1; k <= steps; k++) {
        const t = k / steps,
          u = 1 - t;
        const w = n === 2 ? [u * u, 2 * u * t, t * t] : [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        out.push([w.reduce((s, v, j) => s + v * p[j][0], 0), w.reduce((s, v, j) => s + v * p[j][1], 0)]);
      }
      [x, y] = p[n];
    }
  }
  return out.map(([a, b]) => [a * scale, b * scale]);
}
export const poly = (...n) => Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i], n[2 * i + 1]]);
export const rect = (x, y, w, h) => poly(x, y, x + w, y, x + w, y + h, x, y + h);
export const disc = (x, y, r, n = 36, ry = r) =>
  Array.from({ length: n }, (_, i) => [x + r * cos((2 * PI * i) / n), y + ry * sin((2 * PI * i) / n)]);
export const place = (points, x, y, s = 1, a = 0, sx = s) =>
  points.map(([p, q]) => [x + sx * p * cos(a) - s * q * sin(a), y + sx * p * sin(a) + s * q * cos(a)]);
export const flip = (points) => points.map(([x, y]) => [-x, y]);
export const star = (x, y, r, n = 5, deep = 0.45, a = PI / 2) =>
  Array.from({ length: 2 * n }, (_, i) => {
    const k = i % 2 ? r * deep : r;
    return [x + k * cos(a + (PI * i) / n), y + k * sin(a + (PI * i) / n)];
  });
export function gear(r, teeth, deep) {
  const out = [];
  for (let i = 0; i < teeth; i++)
    for (const [f, k] of [
      [-0.25, 0],
      [-0.14, 1],
      [0.14, 1],
      [0.25, 0],
    ]) {
      const a = (2 * PI * (i + f)) / teeth;
      out.push([(r + deep * k) * cos(a), (r + deep * k) * sin(a)]);
    }
  return out;
}
// A smooth closed line through points. A third number of 1 keeps a corner.
export function smoothly(points, steps = 6) {
  const n = points.length,
    out = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[(i + k + n) % n]);
    const slope = (p, q, corner) => (corner ? [0, 0] : [(q[0] - p[0]) / 2, (q[1] - p[1]) / 2]);
    const m = slope(a, c, b[2]),
      k = slope(b, d, c[2]);
    for (let j = 0; j < steps; j++) {
      const t = j / steps,
        t2 = t * t,
        t3 = t2 * t;
      out.push(
        [0, 1].map(
          (e) =>
            (2 * t3 - 3 * t2 + 1) * b[e] +
            (t3 - 2 * t2 + t) * m[e] +
            (3 * t2 - 2 * t3) * c[e] +
            (t3 - t2) * k[e],
        ),
      );
      if (b[2] && c[2]) break;
    }
  }
  return out;
}
// The region under a line of heights, down to y = low.
export function under(line, low) {
  return [[line[0][0], low], ...line, [line.at(-1)[0], low]].reverse();
}

// Keep the part of an outline where a x + b y >= c.
function clip(points, a, b, c) {
  const out = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    const f = a * p[0] + b * p[1] - c,
      g = a * q[0] + b * q[1] - c;
    if (f >= 0) out.push(p);
    if (f >= 0 !== g >= 0) {
      const t = f / (f - g);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  });
  return out;
}
const tidy = (points) =>
  points.filter((p, i) => {
    const q = points[(i + 1) % points.length];
    return abs(p[0] - q[0]) + abs(p[1] - q[1]) > 1e-5;
  });

const tint = new T.Color();
const linear = (hex) => {
  tint.set(hex);
  return [tint.r, tint.g, tint.b];
};
const cream = [0.8, 0.74, 0.63];

export class Scissors {
  constructor() {
    this.data = { position: [], dir: [], inkA: [], inkB: [], spot: [], part: [] };
    this.index = [];
    this.ranges = {};
    this.size = 0;
    this.serial = 0;
  }
  begin(name) {
    this.ranges[name] = [this.index.length, 0];
    this.now = this.ranges[name];
  }
  vertex(x, y, z, dir, a, b, t, edge) {
    const d = this.data;
    d.position.push(x, y, z);
    d.dir.push(...dir);
    d.inkA.push(...a);
    d.inkB.push(...b);
    d.spot.push(x, y, t, edge);
    d.part.push(this.panel, this.seed);
    return this.size++;
  }
  // sheet: a folded sheet { left, right } or the number of a single panel.
  // ink: one or two colors. holes: outlines. flat: a print without thickness.
  cut(
    sheet,
    outline,
    {
      ink = 0xffffff,
      print = 'card',
      lift = 0,
      holes = [],
      param = 0,
      flat = false,
      both = false,
      span,
      thick = card,
      core,
    } = {},
  ) {
    const [a, b = a] = [ink].flat().map(linear);
    const A = [...a, prints.indexOf(print)],
      B = [...b, param];
    this.seed = ((this.serial++ * 0.61803) % 1) + 0.001;
    let low = Infinity,
      high = -Infinity;
    for (const [, y] of outline) {
      low = min(low, y);
      high = max(high, y);
    }
    if (span) [low, high] = span;
    const style = {
      A,
      B,
      lift,
      flat,
      both,
      thick,
      low,
      tall: max(1e-4, high - low),
      core: core ? [...linear(core), prints.indexOf('block')] : [0.86, 0.82, 0.74, 0],
    };
    if (typeof sheet === 'number') {
      this.panel = sheet;
      this.half(outline, holes, style, []);
      return;
    }
    for (const side of [-1, 1]) {
      this.panel = side < 0 ? sheet.left : sheet.right;
      const lines = [[side, 0, 0]];
      if (sheet.cot !== null) lines.push([-side * sheet.cot, 1, 0]);
      let part = outline;
      for (const line of lines) part = clip(part, ...line);
      const mine = holes.filter((h) => h.every(([x]) => x * side > 0));
      if (part.length > 2) this.half(part, mine, style, lines);
    }
    this.now[1] = this.index.length - this.now[0];
  }
  half(outline, holes, { A, B, lift, flat, both, thick, low, tall, core }, lines) {
    const trace = (points, solid) => {
      const p = tidy(points).map(([x, y]) => new T.Vector2(x, y));
      return T.ShapeUtils.area(p) > 0 === solid ? p : p.reverse();
    };
    const edge = trace(outline, true);
    if (edge.length < 3) return;
    const cuts = holes.map((h) => trace(h, false));
    const all = [edge, ...cuts].flat();
    const faces = T.ShapeUtils.triangulateShape(edge, cuts);
    const top = lift + (flat ? 0 : thick);
    const t = (y) => (y - low) / tall;
    const from = this.size;
    for (const { x, y } of all) this.vertex(x, y, top, [0, 0, 1], A, B, t(y), 1);
    for (const [i, j, k] of faces) this.index.push(from + i, from + j, from + k);
    if (!flat) {
      const back = this.size;
      const plain = both ? A : [...cream.map((v, i) => 0.4 * v + 0.45 * A[i]), 0];
      for (const { x, y } of all) this.vertex(x, y, lift, [0, 0, -1], plain, B, t(y), 1);
      for (const [i, j, k] of faces) this.index.push(back + i, back + k, back + j);
    }
    if (!flat) for (const ring of [edge, ...cuts]) this.border(ring, { A, B, lift, top, t, lines, core });
    this.now[1] = this.index.length - this.now[0];
  }
  border(ring, { A, B, lift, top, t, lines, core }) {
    const n = ring.length;
    const glued = (p) => lines.some(([a, b, c]) => abs(a * p.x + b * p.y - c) < 2e-4);
    const normals = ring.map((p, i) => {
      const q = ring[(i + 1) % n];
      const k = 1 / (Math.hypot(q.x - p.x, q.y - p.y) || 1);
      return [(q.y - p.y) * k, (p.x - q.x) * k];
    });
    const wide = 0.011;
    for (let i = 0; i < n; i++) {
      const p = ring[i],
        q = ring[(i + 1) % n];
      if (glued(p) && glued(q)) continue;
      const m = normals[i];
      const w = this.size;
      for (const [v, z] of [
        [p, lift],
        [q, lift],
        [q, top],
        [p, top],
      ])
        this.vertex(v.x, v.y, z, [...m, 0], core, B, t(v.y), -1);
      this.index.push(w, w + 1, w + 2, w, w + 2, w + 3);
      const inner = (v, a, b) => {
        const x = a[0] + b[0],
          y = a[1] + b[1],
          k = wide / max(0.35, (x * x + y * y) / 2);
        return [v.x - x * k, v.y - y * k];
      };
      const a = inner(p, normals[(i + n - 1) % n], m),
        b = inner(q, m, normals[(i + 1) % n]);
      const o = this.size,
        z = top + 0.0016;
      this.vertex(p.x, p.y, z, [0, 0, 1], A, B, t(p.y), 0);
      this.vertex(q.x, q.y, z, [0, 0, 1], A, B, t(q.y), 0);
      this.vertex(...b, z, [0, 0, 1], A, B, t(b[1]), 1);
      this.vertex(...a, z, [0, 0, 1], A, B, t(a[1]), 1);
      this.index.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  geometry() {
    const g = new T.BufferGeometry();
    const sizes = { position: 3, dir: 3, inkA: 4, inkB: 4, spot: 4, part: 2 };
    for (const [key, size] of Object.entries(sizes))
      g.setAttribute(key, new T.BufferAttribute(new Float32Array(this.data[key]), size));
    g.setIndex(new T.BufferAttribute(new Uint32Array(this.index), 1));
    this.data = null;
    return g;
  }
}
