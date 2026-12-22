// The ring for `match`, in units of its inner radius. Its axis is z and the
// stone stands on top, at +y.
const TAU = Math.PI * 2;
const steps = 160,
  around = 22;
export const stone = { size: 0.33, y: 1.44 };

// The facets of a brilliant as planes [normal, distance]: a table, eight and
// eight on the crown, eight and eight on the pavilion.
export function facets() {
  const list = [[0, 1, 0, 0.34]];
  const row = (angle, turn, up) => {
    const [c, s] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
    for (let i = 0; i < 8; i++) {
      const a = ((i + turn) * TAU) / 8;
      list.push([s * Math.cos(a), up * c, s * Math.sin(a), s]);
    }
  };
  row(33, 0, 1);
  row(41, 0.5, 1);
  row(40.5, 0.5, -1);
  row(43, 0, -1);
  return list;
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(...a);
  return a.map((v) => v / l);
};

// The solid that a set of planes encloses, as flat triangles.
export function hull(planes) {
  const corners = planes.map(() => []);
  for (let i = 0; i < planes.length; i++)
    for (let j = i + 1; j < planes.length; j++)
      for (let k = j + 1; k < planes.length; k++) {
        const [a, b, c] = [planes[i], planes[j], planes[k]];
        const bc = cross(b, c),
          volume = dot(a, bc);
        if (Math.abs(volume) < 1e-6) continue;
        const ca = cross(c, a),
          ab = cross(a, b);
        const p = [0, 1, 2].map((n) => (a[3] * bc[n] + b[3] * ca[n] + c[3] * ab[n]) / volume);
        if (planes.every((f) => dot(f, p) < f[3] + 1e-7)) for (const n of [i, j, k]) corners[n].push(p);
      }
  const position = [],
    normal = [];
  corners.forEach((list, i) => {
    if (list.length < 3) return;
    const n = planes[i],
      x = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)),
      y = cross(n, x);
    const middle = [0, 1, 2].map((k) => list.reduce((sum, p) => sum + p[k], 0) / list.length);
    const angle = (p) => {
      const d = p.map((v, k) => v - middle[k]);
      return Math.atan2(dot(d, y), dot(d, x));
    };
    list.sort((p, o) => angle(p) - angle(o));
    list.forEach((p, k) => {
      position.push(...middle, ...p, ...list[(k + 1) % list.length]);
      for (let v = 0; v < 3; v++) normal.push(...n.slice(0, 3));
    });
  });
  return { position, normal };
}

export function gem(T) {
  const { position, normal } = hull(facets());
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  return g;
}

// The band, a collar under the stone and six claws. `place(u, v)` gives a point
// and its normal; `late` is 1 for the parts that come with the stone.
export function band(T) {
  const position = [],
    normal = [],
    late = [],
    index = [];
  const surface = (n, m, part, place) => {
    const base = late.length;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        const [p, o] = place(i / n, j / m);
        position.push(...p);
        normal.push(...unit(o));
        late.push(part);
        if (i < n && j < m) {
          const a = base + i * (m + 1) + j,
            b = a + m + 1;
          index.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
  };
  const root = (v, p) => Math.sign(v) * Math.abs(v) ** p;
  surface(steps, around, 0, (u, v) => {
    const [a, b] = [u * TAU, v * TAU];
    // Flat on the finger, domed outside, and slimmer towards the stone.
    const wide = 0.15 - 0.045 * Math.max(0, Math.sin(a)) ** 3,
      thick = 0.068;
    const [r, z] = [1 + thick + thick * root(Math.cos(b), 0.8), wide * root(Math.sin(b), 0.8)];
    const [or, oz] = [root(Math.cos(b), 1.2) / thick, root(Math.sin(b), 1.2) / wide];
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [
      [r * c, r * s, z],
      [or * c, or * s, oz],
    ];
  });
  const tube = (path, radius, n) =>
    surface(n, 10, 1, (u, v) => {
      const at = path(u),
        ahead = path(u + 1e-3),
        t = unit(ahead.map((x, k) => x - at[k]));
      const x = unit(cross(t, Math.abs(t[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])),
        y = cross(t, x);
      const o = x.map((e, k) => e * Math.cos(v * TAU) + y[k] * Math.sin(v * TAU));
      return [at.map((e, k) => e + radius(u) * o[k]), o];
    });
  const { size, y } = stone;
  const collar = 0.56 * size;
  tube(
    (u) => [collar * Math.cos(u * TAU), y - 0.17, collar * Math.sin(u * TAU)],
    () => 0.018,
    40,
  );
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * TAU) / 6;
    tube(
      (u) => {
        // Up along the pavilion, and over the edge.
        const over = Math.max(0, u - 0.8) / 0.2;
        const r = (0.12 + 0.95 * Math.min(1, u / 0.8) - 0.17 * over) * size;
        return [r * Math.cos(a), 1.1 + u * (y + 0.055 - 1.1), r * Math.sin(a)];
      },
      (u) => (u > 0.99 ? 0.002 : 0.026 - 0.006 * u),
      18,
    );
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('late', new T.Float32BufferAttribute(late, 1));
  g.setIndex(index);
  return g;
}
