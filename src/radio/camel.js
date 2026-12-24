import * as T from 'three';

// A dromedary, about 2.5 high, walking toward +x. `bone` says what moves a
// point: 0 body, 1 neck and head, 2 to 5 the legs, 6 the rider. `cloth` is
// 0 for fur, 1 for the blanket, 2 for the rider, 3 for the load.
export function camel() {
  const position = [],
    normal = [],
    bone = [],
    cloth = [];
  const p = new T.Vector3(),
    m = new T.Matrix4();
  function add(geometry, b, k) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const at = g.attributes.position,
      n = g.attributes.normal;
    for (let i = 0; i < at.count; i++) {
      position.push(at.getX(i), at.getY(i), at.getZ(i));
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      bone.push(b);
      cloth.push(k);
    }
  }
  function ball([x, y, z], [a, b, c], turn, k, j = 0, cut = Math.PI) {
    const g = new T.SphereGeometry(1, 18, 12, 0, 2 * Math.PI, 0, cut);
    g.applyMatrix4(m.makeScale(a, b, c));
    g.applyMatrix4(m.makeRotationZ(turn));
    g.applyMatrix4(m.makeTranslation(x, y, z));
    g.computeVertexNormals();
    add(g, k, j);
  }
  // A tube through points of x, y, z, radius.
  function tube(points, k, j = 0, parts = 16) {
    const path = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z)));
    const g = new T.TubeGeometry(path, parts, 1, 9, false);
    const at = g.attributes.position;
    for (let i = 0; i <= parts; i++) {
      const u = (i / parts) * (points.length - 1),
        n = Math.min(points.length - 2, Math.floor(u));
      const r = points[n][3] + (points[n + 1][3] - points[n][3]) * (u - n);
      const c = path.getPointAt(i / parts);
      for (let s = 0; s <= 9; s++) {
        const id = i * 10 + s;
        p.fromBufferAttribute(at, id).sub(c).multiplyScalar(r).add(c);
        at.setXYZ(id, p.x, p.y, p.z);
      }
    }
    g.computeVertexNormals();
    add(g, k, j);
  }
  ball([0, 1.53, 0], [0.86, 0.36, 0.31], 0.04, 0);
  ball([0.55, 1.46, 0], [0.36, 0.37, 0.27], 0, 0);
  ball([-0.6, 1.57, 0], [0.34, 0.32, 0.29], 0, 0);
  ball([-0.06, 1.9, 0], [0.44, 0.43, 0.21], 0, 0);
  tube(
    [
      [0.66, 1.53, 0, 0.27],
      [1.0, 1.36, 0, 0.18],
      [1.29, 1.5, 0, 0.145],
      [1.42, 1.86, 0, 0.115],
      [1.47, 2.22, 0, 0.105],
    ],
    1,
  );
  ball([1.6, 2.3, 0], [0.22, 0.125, 0.105], -0.18, 1);
  ball([1.81, 2.23, 0], [0.15, 0.082, 0.078], -0.22, 1);
  for (const z of [-0.075, 0.075]) ball([1.45, 2.41, z], [0.032, 0.075, 0.026], 0.3, 1);
  tube(
    [
      [-0.9, 1.6, 0, 0.045],
      [-1.02, 1.36, 0, 0.026],
      [-1.0, 1.08, 0, 0.045],
    ],
    0,
    0,
    8,
  );
  // Fore legs first, then hind, near and far side.
  [
    [0.55, -0.16],
    [0.55, 0.16],
    [-0.62, -0.17],
    [-0.62, 0.17],
  ].forEach(([x, z], i) => {
    const hind = i > 1;
    tube(
      [
        [x, 1.44, z * 0.9, hind ? 0.21 : 0.15],
        [x + (hind ? 0.07 : 0), 1.05, z, hind ? 0.125 : 0.095],
        [x + (hind ? -0.05 : 0.02), 0.72, z, 0.074],
        [x + (hind ? -0.01 : 0), 0.38, z, 0.05],
        [x, 0.08, z, 0.052],
      ],
      2 + i,
      0,
      14,
    );
    ball([x + 0.045, 0.05, z], [0.125, 0.055, 0.085], 0, 2 + i);
  });
  // A blanket over the back with a saddle, and bags at the sides.
  ball([-0.05, 1.56, 0], [0.62, 0.43, 0.36], 0, 0, 1, Math.PI * 0.5);
  ball([-0.05, 1.93, 0], [0.4, 0.44, 0.245], 0, 0, 1, Math.PI * 0.55);
  for (const z of [-0.36, 0.36]) ball([-0.1, 1.42, z], [0.34, 0.27, 0.13], 0.05, 0, 3);
  // Somebody in a long robe, bent forward under a pointed hood.
  ball([-0.1, 2.38, 0], [0.24, 0.24, 0.24], 0, 6, 2);
  tube(
    [
      [-0.1, 2.36, 0, 0.25],
      [-0.09, 2.66, 0, 0.2],
      [-0.06, 2.9, 0, 0.1],
    ],
    6,
    2,
    8,
  );
  tube(
    [
      [0.1, 2.92, 0, 0.02],
      [0.08, 2.97, 0, 0.115],
      [-0.03, 3.06, 0, 0.135],
      [-0.13, 3.25, 0, 0.075],
      [-0.24, 3.44, 0, 0.008],
    ],
    6,
    3,
    12,
  );
  for (const z of [-0.2, 0.2])
    tube(
      [
        [0.0, 2.42, z * 0.6, 0.12],
        [0.16, 2.2, z * 1.4, 0.09],
        [0.12, 1.86, z * 1.7, 0.06],
      ],
      6,
      2,
      6,
    );
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('bone', new T.Float32BufferAttribute(bone, 1));
  g.setAttribute('cloth', new T.Float32BufferAttribute(cloth, 1));
  return g;
}
