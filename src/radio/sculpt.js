import * as T from 'three';

// Solids that are modeled as a distance, distance(x, y, z) < 0 inside, and
// turned into a mesh by surface nets. A generator: it yields between slices.
const { sqrt, hypot, max, min, abs } = Math;

export const join = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
export const cut = (a, b, k) => -join(-a, b, k);
// An egg about a point. Not a true distance, but close enough near its skin.
export function egg(x, y, z, cx, cy, cz, rx, ry, rz) {
  const a = (x - cx) / rx,
    b = (y - cy) / ry,
    c = (z - cz) / rz;
  const k = sqrt(a * a + b * b + c * c);
  const l = sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2);
  return l < 1e-6 ? -min(rx, ry, rz) : (k * (k - 1)) / l;
}
// A tapered rod between two points.
export function rod(x, y, z, [ax, ay, az], [bx, by, bz], r, s = r) {
  const dx = bx - ax,
    dy = by - ay,
    dz = bz - az;
  const px = x - ax,
    py = y - ay,
    pz = z - az;
  const t = max(0, min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return hypot(px - dx * t, py - dy * t, pz - dz * t) - r - (s - r) * t;
}

const block = 4;
export function* sculpt(distance, lo, hi, cell) {
  const [nx, ny, nz] = lo.map((a, i) => block * Math.ceil((hi[i] - a) / cell / block) + 1);
  const sy = nx,
    sz = nx * ny,
    field = new Float32Array(sz * nz).fill(1);
  const near = new Uint8Array(field.length);
  const wide = 0.87 * block * cell * 1.35;
  for (let k = 0; k < nz - 1; k += block) {
    yield;
    for (let j = 0; j < ny - 1; j += block)
      for (let i = 0; i < nx - 1; i += block) {
        const h = block / 2;
        const d = distance(lo[0] + (i + h) * cell, lo[1] + (j + h) * cell, lo[2] + (k + h) * cell);
        const known = abs(d) > wide;
        for (let c = 0; c <= block; c++)
          for (let b = 0; b <= block; b++)
            for (let a = 0; a <= block; a++) {
              const o = i + a + sy * (j + b) + sz * (k + c);
              if (near[o]) continue;
              if (known) field[o] = d;
              else {
                field[o] = distance(lo[0] + (i + a) * cell, lo[1] + (j + b) * cell, lo[2] + (k + c) * cell);
                near[o] = 1;
              }
            }
      }
  }
  const seat = new Int32Array(field.length).fill(-1),
    corner = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1],
    edges = [],
    position = [],
    normal = [],
    index = [];
  for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) edges.push([i, i | b]);
  const e = 0.35 * cell;
  for (let k = 0; k < nz - 1; k++) {
    if (k % 3 === 0) yield;
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = i + sy * j + sz * k;
        if (!near[o]) continue;
        let inside = 0;
        for (let q = 0; q < 8; q++) if (field[o + corner[q]] < 0) inside |= 1 << q;
        if (!inside || inside === 255) continue;
        let x = 0,
          y = 0,
          z = 0,
          n = 0;
        for (const [p, q] of edges) {
          if (!(((inside >> p) ^ (inside >> q)) & 1)) continue;
          const a = field[o + corner[p]],
            t = a / (a - field[o + corner[q]]);
          x += (p & 1) + t * ((q & 1) - (p & 1));
          y += ((p >> 1) & 1) + t * (((q >> 1) & 1) - ((p >> 1) & 1));
          z += (p >> 2) + t * ((q >> 2) - (p >> 2));
          n++;
        }
        x = lo[0] + (i + x / n) * cell;
        y = lo[1] + (j + y / n) * cell;
        z = lo[2] + (k + z / n) * cell;
        const d = distance(x, y, z);
        let a = distance(x + e, y, z) - d,
          b = distance(x, y + e, z) - d,
          c = distance(x, y, z + e) - d;
        const l = hypot(a, b, c) || 1;
        a /= l;
        b /= l;
        c /= l;
        const back = max(-0.5 * cell, min(0.5 * cell, d));
        seat[o] = position.length / 3;
        position.push(x - a * back, y - b * back, z - c * back);
        normal.push(a, b, c);
      }
  }
  yield;
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = i + sy * j + sz * k;
        if (!near[o]) continue;
        const here = field[o] < 0;
        const quad = (step, u, v) => {
          if (here === field[o + step] < 0) return;
          const p = seat[o],
            q = seat[o - u],
            r = seat[o - u - v],
            s = seat[o - v];
          if (here) index.push(p, q, r, p, r, s);
          else index.push(p, r, q, p, s, r);
        };
        quad(1, sy, sz);
        quad(sy, sz, 1);
        quad(sz, 1, sy);
      }
  return { position, normal, index };
}

// Several solids as one geometry. coat(x, y, z, nx, ny, nz, part) paints a point.
export function assemble(solids, coat) {
  const position = [],
    normal = [],
    index = [],
    paint = [];
  solids.forEach((solid, part) => {
    const first = position.length / 3;
    for (const x of solid.position) position.push(x);
    for (const x of solid.normal) normal.push(x);
    for (const i of solid.index) index.push(i + first);
    for (let i = 0; i < solid.position.length; i += 3)
      paint.push(...coat(...solid.position.slice(i, i + 3), ...solid.normal.slice(i, i + 3), part));
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  g.setAttribute('coat', new T.Float32BufferAttribute(paint, 4));
  g.setIndex(index);
  return g;
}

// A plain ball, for eyes.
export function ball([cx, cy, cz], r, n = 20) {
  const position = [],
    normal = [],
    index = [];
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= 2 * n; i++) {
      const a = (Math.PI * i) / n,
        b = (Math.PI * j) / n;
      const p = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)];
      normal.push(...p);
      position.push(cx + r * p[0], cy + r * p[1], cz + r * p[2]);
      if (i < 2 * n && j < n) {
        const o = j * (2 * n + 1) + i;
        index.push(o, o + 1, o + 2 * n + 1, o + 1, o + 2 * n + 2, o + 2 * n + 1);
      }
    }
  return { position, normal, index };
}
