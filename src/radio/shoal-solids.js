import * as T from 'three';

// Many small solids as one, each with its color and its kind of surface:
// 0 plain, 1 painted planks, 2 wood, 3 hair, 4 oilskin, 5 skin, 6 an eye, 7 knitted wool.
export function solid(list) {
  const position = [],
    normal = [],
    tint = [],
    index = [];
  const v = new T.Vector3(),
    m3 = new T.Matrix3(),
    paint = new T.Color();
  for (const [geometry, matrix, color, kind = 0] of list) {
    const base = position.length / 3,
      { position: p, normal: n } = geometry.attributes;
    m3.getNormalMatrix(matrix);
    paint.set(color);
    for (let i = 0; i < p.count; i++) {
      position.push(...v.fromBufferAttribute(p, i).applyMatrix4(matrix));
      normal.push(...v.fromBufferAttribute(n, i).applyMatrix3(m3).normalize());
      tint.push(paint.r, paint.g, paint.b, kind);
    }
    if (geometry.index) for (const i of geometry.index.array) index.push(base + i);
    else for (let i = 0; i < p.count; i++) index.push(base + i);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('tint', new T.Float32BufferAttribute(tint, 4));
  g.setIndex(index);
  return g;
}
export const put = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) =>
  new T.Matrix4().compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
    new T.Vector3(sx, sy, sz),
  );

// A skin over two numbers from 0 to 1. It closes on itself in the first one.
export function surface(at, across, along) {
  const rows = [],
    index = [];
  for (let j = 0; j <= along; j++)
    for (let i = 0; i < across; i++) {
      rows.push(...at(i / across, j / along));
      if (j === along) continue;
      const a = j * across + i,
        b = j * across + ((i + 1) % across);
      index.push(a, b, a + across, b, b + across, a + across);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(rows, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
// A soft horn along a curve: fingers, whiskers, sleeves.
export function horn(points, girth, across = 10, along = 14, ridges = 0) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const frames = curve.computeFrenetFrames(along);
  const p = new T.Vector3();
  return surface(
    (u, v) => {
      const i = Math.round(v * along),
        a = 2 * Math.PI * u;
      const r = Math.max(1e-4, girth(v) * (1 + ridges * Math.abs(Math.sin(2.5 * a + 3 * v))));
      curve.getPointAt(v, p);
      p.addScaledVector(frames.normals[i], r * Math.cos(a)).addScaledVector(
        frames.binormals[i],
        r * Math.sin(a),
      );
      return p.toArray();
    },
    across,
    along,
  );
}
