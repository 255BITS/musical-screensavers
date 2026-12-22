import * as T from 'three';

// The basket under a balloon, with two people in it, and the flame. Parts:
// 1 wicker, 2 rope and iron, 3 and a bit people, 4 fire.
export function gondola() {
  const position = [],
    normal = [],
    uv = [],
    part = [],
    index = [];
  const add = (g, kind, x = 0, y = 0, z = 0) => {
    const from = position.length / 3,
      { position: p, normal: n, uv: t } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(t.getX(i), t.getY(i));
      part.push(kind);
    }
    for (const i of g.index.array) index.push(from + i);
    g.dispose();
  };
  add(new T.CylinderGeometry(0.185, 0.15, 0.26, 20, 1), 1, 0, -1.98);
  for (const y of [-1.86, -2.1]) {
    const ring = new T.TorusGeometry(y < -2 ? 0.155 : 0.187, 0.014, 6, 20);
    ring.rotateX(Math.PI / 2);
    add(ring, 2, 0, y);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 2 * Math.PI,
      rope = new T.CylinderGeometry(0.006, 0.006, 0.52, 5, 1);
    add(rope, 2, 0.183 * Math.cos(a), -1.6, 0.183 * Math.sin(a));
  }
  [-0.07, 0.075].forEach((x, i) => {
    add(new T.CylinderGeometry(0.03, 0.05, 0.15, 10, 1), 3 + 0.26 * i, x, -1.8);
    add(new T.SphereGeometry(0.036, 12, 8), 2, x, -1.7);
  });
  add(new T.CylinderGeometry(0.03, 0.04, 0.05, 10, 1), 2, 0, -1.6);
  add(new T.SphereGeometry(0.05, 10, 14).scale(0.7, 3, 0.7), 4, 0, -1.45);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('part', new T.Float32BufferAttribute(part, 1));
  g.setIndex(index);
  return g;
}
