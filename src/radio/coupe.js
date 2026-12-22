import * as T from 'three';

// A wedge from the eighties, a dozen flat panels a side. z runs backwards.
// Each slice: z, then the sill, the belt, the shoulder and the edge of the
// roof as x, y.
const slices = [
  [-2.25, 0.8, 0.26, 0.86, 0.36, 0.82, 0.47, 0.7, 0.49],
  [-1.15, 0.94, 0.22, 1.0, 0.52, 0.93, 0.74, 0.7, 0.79],
  [-0.35, 0.95, 0.2, 1.0, 0.56, 0.93, 0.8, 0.58, 1.17],
  [0.35, 0.95, 0.2, 1.01, 0.58, 0.94, 0.84, 0.57, 1.19],
  [1.35, 0.95, 0.21, 1.03, 0.6, 0.97, 0.9, 0.74, 0.97],
  [2.0, 0.93, 0.27, 1.01, 0.62, 0.97, 0.91, 0.86, 0.94],
  [2.13, 0.9, 0.33, 0.97, 0.6, 0.94, 0.86, 0.84, 0.88],
];
export const kinds = { paint: 0, glass: 1, tail: 2, rubber: 3, lamp: 4, plate: 5 };

export function coupe() {
  const position = [],
    normal = [],
    uv = [],
    kind = [];
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  function tri(p, q, r, k, s = [0, 0], t = [0, 0], v = [0, 0]) {
    a.set(...p);
    b.set(...q).sub(a);
    c.set(...r).sub(a);
    b.cross(c).normalize();
    position.push(...p, ...q, ...r);
    for (let i = 0; i < 3; i++) {
      normal.push(b.x, b.y, b.z);
      kind.push(k);
    }
    uv.push(...s, ...t, ...v);
  }
  // Seen from outside, p q r s run counterclockwise.
  function quad(p, q, r, s, k) {
    tri(p, q, r, k, [0, 0], [1, 0], [1, 1]);
    tri(p, r, s, k, [0, 0], [1, 1], [0, 1]);
  }
  function box(x0, x1, y0, y1, z0, z1, k) {
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], k);
    quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], k);
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], k);
    quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], k);
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], k);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], k);
  }
  const at = (slice, side, j) => [side * slice[1 + 2 * j], slice[2 + 2 * j], slice[0]];
  for (let i = 0; i < slices.length - 1; i++) {
    const front = slices[i],
      back = slices[i + 1];
    for (let j = 0; j < 3; j++) {
      // The windows, and the louvred glass that falls to the tail.
      const k = j === 2 && i > 0 && i < 4 ? kinds.glass : kinds.paint;
      quad(at(back, 1, j), at(front, 1, j), at(front, 1, j + 1), at(back, 1, j + 1), k);
      quad(at(front, -1, j), at(back, -1, j), at(back, -1, j + 1), at(front, -1, j + 1), k);
    }
    const k = i === 1 || i === 3 ? kinds.glass : kinds.paint;
    quad(at(back, -1, 3), at(back, 1, 3), at(front, 1, 3), at(front, -1, 3), k);
  }
  const tail = slices.at(-1),
    nose = slices[0];
  quad([-0.9, 0.33, 2.13], [0.9, 0.33, 2.13], [0.97, 0.6, 2.13], [-0.97, 0.6, 2.13], kinds.rubber);
  quad(at(tail, -1, 1), at(tail, 1, 1), at(tail, 1, 3), at(tail, -1, 3), kinds.tail);
  quad(at(nose, 1, 0), at(nose, -1, 0), at(nose, -1, 3), at(nose, 1, 3), kinds.rubber);
  // Nothing shows through the joints.
  box(-0.93, 0.93, 0.34, 0.85, 1.9, 2.11, kinds.rubber);
  // Wing, bumper, diffuser, mirrors.
  box(-0.95, 0.95, 1.17, 1.215, 1.72, 2.12, kinds.paint);
  for (const s of [-1, 1]) {
    box(s * 0.8 - 0.03, s * 0.8 + 0.03, 0.9, 1.18, 1.82, 2.06, kinds.paint);
    box(s * 1.05 - 0.09, s * 1.05 + 0.09, 0.8, 0.92, -0.62, -0.48, kinds.paint);
    box(s * 0.42 - 0.09, s * 0.42 + 0.09, 0.27, 0.35, 2.1, 2.24, kinds.lamp);
  }
  box(-0.98, 0.98, 0.3, 0.43, 2.08, 2.2, kinds.paint);
  quad([-0.2, 0.455, 2.15], [0.2, 0.455, 2.15], [0.2, 0.575, 2.15], [-0.2, 0.575, 2.15], kinds.plate);
  for (let i = -3; i <= 3; i++) box(i * 0.2 - 0.012, i * 0.2 + 0.012, 0.2, 0.32, 1.9, 2.12, kinds.rubber);
  // Tires.
  for (const s of [-1, 1])
    for (const [z, wide] of [
      [1.42, 0.31],
      [-1.42, 0.24],
    ]) {
      const n = 22,
        r = 0.335,
        x0 = s * 0.99 - (s > 0 ? wide : 0),
        x1 = x0 + wide;
      for (let i = 0; i < n; i++) {
        const p = (6.2832 * i) / n,
          q = (6.2832 * (i + 1)) / n;
        const y0 = r + r * Math.cos(p),
          z0 = z + r * Math.sin(p),
          y1 = r + r * Math.cos(q),
          z1 = z + r * Math.sin(q);
        quad([x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0], kinds.rubber);
        tri([x1, r, z], [x1, y0, z0], [x1, y1, z1], kinds.rubber);
        tri([x0, r, z], [x0, y1, z1], [x0, y0, z0], kinds.rubber);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('kind', new T.Float32BufferAttribute(kind, 1));
  return g;
}

// A coconut palm: a leaning trunk with rings, eleven split leaves. Height 1.
export function palm() {
  const position = [],
    uv = [];
  const put = (p, u, v) => {
    position.push(...p);
    uv.push(u, v);
  };
  const trunk = (t) => [0.13 * t * t, 0.86 * t, 0];
  const sides = 6,
    rows = 14;
  const ring = (i, j) => {
    const [x, y] = trunk(i / rows),
      r = 0.017 * (1.25 - 0.6 * (i / rows)) * (1 + 0.16 * (i % 2)),
      a = (6.2832 * j) / sides;
    return [x + r * Math.cos(a), y, r * Math.sin(a)];
  };
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < sides; j++)
      for (const [m, n] of [
        [0, 0],
        [0, 1],
        [1, 1],
        [0, 0],
        [1, 1],
        [1, 0],
      ])
        put(ring(i + m, j + n), 0, (i + m) / rows);
  const top = trunk(1);
  for (let k = 0; k < 13; k++) {
    const a = k * 2.39996,
      young = k / 13,
      reach = 0.4 - 0.1 * young;
    const rib = (t) => {
      // Up out of the crown, then down under its own weight.
      const r = reach * t * (1 - 0.18 * t * (1 - young));
      const y = reach * ((0.35 + 0.95 * young) * t - (1.25 - 0.35 * young) * t * t);
      return [top[0] + r * Math.cos(a), top[1] + y, r * Math.sin(a)];
    };
    const parts = 13;
    for (let i = 0; i < parts; i++) {
      const t0 = (i + 0.25) / parts,
        t1 = (i + 1.05) / parts;
      const p = rib(t0),
        q = rib(t1);
      const wide = 0.105 * Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * t0)) ** 0.7;
      for (const s of [-1, 1]) {
        // One leaflet a side, pointing out and down.
        const tip = [
          q[0] - s * wide * Math.sin(a) + 0.04 * Math.cos(a),
          q[1] - 0.62 * wide,
          q[2] + s * wide * Math.cos(a) + 0.04 * Math.sin(a),
        ];
        put(p, 1, t0);
        put(q, 1, t1);
        put(tip, 2, t1);
      }
      const r = [p[0], p[1] + 0.006, p[2]];
      put(p, 1, t0);
      put(q, 1, t1);
      put(r, 1, t0);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return g;
}
