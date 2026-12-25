import * as T from 'three';

// What is built onto the eight ribs of the vault (comb-glsl.js): pinnacles on the
// gallery, arches that spring from them to the spire, and lamps under the hem.
// Parts: 1 iron and stone, 2 light.
export function buttresses() {
  const position = [],
    normal = [],
    uv = [],
    part = [],
    index = [];
  const add = (g, kind, turn, x = 0, y = 0) => {
    const from = position.length / 3;
    g.translate(x, y, 0).rotateY(turn);
    const { position: p, normal: n, uv: t } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(t.getX(i), t.getY(i));
      part.push(kind);
    }
    for (const i of g.index.array) index.push(from + i);
    g.dispose();
  };
  const flat = (x, y) => new T.Vector3(x, y, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI;
    add(new T.CylinderGeometry(0.03, 0.042, 0.7, 5, 1), 1, a, 1.13, 0.2);
    add(new T.CylinderGeometry(0.0, 0.05, 1.05, 5, 1), 1, a, 1.13, 1.07);
    add(new T.CylinderGeometry(0.04, 0.0, 0.5, 5, 1), 1, a, 1.13, -0.4);
    // Two arches to a rib, one over the other, and the strut out from the wall.
    const arch = (points, r) => add(new T.TubeGeometry(new T.CatmullRomCurve3(points), 9, r, 4), 1, a);
    arch([flat(1.12, 0.5), flat(1.04, 0.95), flat(0.8, 1.36), flat(0.46, 1.72), flat(0.08, 2.2)], 0.012);
    arch([flat(1.12, 0.2), flat(1.05, 0.55), flat(0.86, 0.84), flat(0.66, 0.95)], 0.01);
    add(new T.TubeGeometry(new T.LineCurve3(flat(0.9, 0.05), flat(1.13, 0.05)), 1, 0.014, 4), 1, a);
    add(new T.CylinderGeometry(0.005, 0.005, 0.3, 4, 1), 1, a, 0.86, -1.86);
    add(new T.SphereGeometry(0.026, 6, 6).scale(1, 1.7, 1), 2, a, 0.86, -2.0);
  }
  // The long lamp in the middle, where the throat was.
  const lamp = [[0.015, -0.6], [0.05, -1.0], [0.02, -1.12], [0.036, -1.22], [0.012, -1.5], [0.003, -1.9]];
  add(new T.LatheGeometry(lamp.map(([r, y]) => new T.Vector2(r, y)).reverse(), 8), 2, 0);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('part', new T.Float32BufferAttribute(part, 1));
  g.setIndex(index);
  return g;
}
