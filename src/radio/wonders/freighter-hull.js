import * as T from 'three';
import { random } from '../../random.js';
import { fittings } from '../freighter-words.js';

// The ship, about ten units from the bow to the nozzles, which is +x to -x. Nothing on
// it matches: the cabin sits to port, one engine came off another ship, a radiator is
// broken and the cargo hangs where there was room.
export const stuff = {
  paint: 0,
  rust: 1,
  works: 2,
  crate: 3,
  throat: 4,
  window: 5,
  lamp: 6,
  fin: 7,
  bare: 8,
  board: 9,
  rig: 10,
  glow: 11,
};

const place = new T.Matrix4(),
  turned = new T.Quaternion(),
  angles = new T.Euler();

class Yard {
  constructor(seed) {
    this.rng = random(seed);
    this.at = [];
    this.normal = [];
    this.uv = [];
    this.trait = [];
    this.index = [];
  }
  face(points, uvs, trait) {
    const from = this.at.length / 3;
    const [a, b, c] = points;
    const n = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).normalize();
    points.forEach((p, i) => {
      this.at.push(p.x, p.y, p.z);
      this.normal.push(n.x, n.y, n.z);
      this.uv.push(...uvs[i]);
      this.trait.push(...trait);
    });
    for (let i = 2; i < points.length; i++) this.index.push(from, from + i - 1, from + i);
  }
  // A block with worn edges. `nose` and `tail` scale the ends in y and z.
  box(
    [x, y, z],
    [sx, sy, sz],
    kind,
    { turn = [0, 0, 0], edge = 0.03, nose = [1, 1], tail = [1, 1], lift = 0 } = {},
  ) {
    place.makeRotationFromQuaternion(turned.setFromEuler(angles.set(...turn))).setPosition(x, y, z);
    const seed = this.rng(),
      half = [sx / 2, sy / 2, sz / 2],
      e = Math.min(edge, ...half.map((v) => v * 0.6));
    const middle = new T.Vector3(x, y, z);
    // Corners are signs along the three axes. Each keeps its bevel except along `flat`.
    const quad = (corners, worn, [along, up]) => {
      const points = [],
        uvs = [];
      for (const [signs, flat] of corners) {
        const p = signs.map((s, axis) => s * (axis === flat ? half[axis] : half[axis] - e)),
          [gy, gz] = signs[0] > 0 ? nose : tail;
        uvs.push([p[along] + half[along], p[up] + half[up]]);
        points.push(
          new T.Vector3(p[0], p[1] * gy + (signs[0] > 0 ? lift : 0), p[2] * gz).applyMatrix4(place),
        );
      }
      // Whichever way round, a face looks away from the middle.
      const [a, b, c] = points,
        out = b.clone().sub(a).cross(c.clone().sub(a));
      if (out.dot(a.clone().add(c).multiplyScalar(0.5).sub(middle)) < 0) (points.reverse(), uvs.reverse());
      this.face(points, uvs, [kind, seed, worn]);
    };
    const maps = [
      [2, 1],
      [0, 2],
      [0, 1],
    ]; // lengths first, then heights
    for (let axis = 0; axis < 3; axis++) {
      const u = (axis + 1) % 3,
        v = (axis + 2) % 3;
      const signs = (s, a, b) => {
        const p = [0, 0, 0];
        p[axis] = s;
        p[u] = a;
        p[v] = b;
        return p;
      };
      for (const s of [-1, 1])
        quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [signs(s, a, b), axis]), 0, maps[axis]); // prettier-ignore
      if (e < 0.004) continue;
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          quad([[-1, u], [1, u], [1, v], [-1, v]].map(([end, flat]) => [signs(end, a, b), flat]), 1, [axis, u]); // prettier-ignore
    }
  }
  // A tube or a cone from one place to another.
  tube(from, to, r0, r1, kind, { sides = 14, caps = true, inside = false } = {}) {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to),
      way = b.clone().sub(a),
      long = way.length(),
      seed = this.rng();
    way.normalize();
    const u = new T.Vector3(0, 1, 0);
    if (Math.abs(way.y) > 0.9) u.set(1, 0, 0);
    u.cross(way).normalize();
    const v = way.clone().cross(u);
    const rim = (c, r, k) => {
      const q = (2 * Math.PI * k) / sides;
      return c
        .clone()
        .addScaledVector(u, r * Math.cos(q))
        .addScaledVector(v, r * Math.sin(q));
    };
    const start = this.at.length / 3;
    const round = Math.PI * (r0 + r1);
    for (let k = 0; k <= sides; k++)
      for (const [c, r, y] of [
        [a, r0, 0],
        [b, r1, long],
      ]) {
        const p = rim(c, r, k),
          n = rim(new T.Vector3(), 1, k)
            .addScaledVector(way, (r0 - r1) / long)
            .normalize();
        if (inside) n.negate();
        this.at.push(p.x, p.y, p.z);
        this.normal.push(n.x, n.y, n.z);
        this.uv.push(y, (k / sides) * round);
        this.trait.push(kind, seed, inside ? y / long : 0);
      }
    for (let k = 0; k < sides; k++) {
      const i = start + 2 * k;
      this.index.push(
        ...(inside ? [i, i + 1, i + 2, i + 1, i + 3, i + 2] : [i, i + 2, i + 1, i + 1, i + 2, i + 3]),
      );
    }
    if (caps)
      for (const [c, r, s] of [
        [a, r0, -1],
        [b, r1, 1],
      ]) {
        if (r < 0.01) continue;
        const ring = Array.from({ length: sides }, (_, k) => rim(c, r, s * k));
        this.face(
          ring,
          ring.map((_, k) => [
            r + r * Math.cos((2 * Math.PI * k) / sides),
            r + r * Math.sin((2 * Math.PI * k) / sides),
          ]),
          [kind, seed, 0.02],
        );
      }
  }
  ball([x, y, z], r, kind, seed = this.rng()) {
    const g = new T.SphereGeometry(r, r > 0.12 ? 18 : 8, r > 0.12 ? 12 : 6),
      from = this.at.length / 3,
      { position, normal, uv } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      this.at.push(position.getX(i) + x, position.getY(i) + y, position.getZ(i) + z);
      this.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.uv.push(uv.getX(i) * 6.3 * r, uv.getY(i) * 3.1 * r);
      this.trait.push(kind, seed, 0);
    }
    for (const i of g.index.array) this.index.push(from + i);
    g.dispose();
  }
  // Pipes that turn a corner once or twice.
  pipe(points, r, kind = stuff.works) {
    for (let i = 1; i < points.length; i++)
      this.tube(points[i - 1], points[i], r, r, kind, { sides: 7, caps: false });
    for (const p of points) this.ball(p, r * 1.25, kind);
  }
  // Boxes nobody remembers the purpose of, on one side of a wall.
  clutter([x, y, z], [sx, sy, sz], axis, side, count, size = 0.16) {
    const { rng } = this;
    for (let i = 0; i < count; i++) {
      const s = size * (0.35 + 1.3 * rng() ** 2),
        deep = s * (0.2 + 0.6 * rng());
      const dims = [s * (0.6 + 1.6 * rng()), s * (0.5 + rng()), s * (0.5 + rng())];
      const at = [x + sx * (rng() - 0.5), y + sy * (rng() - 0.5), z + sz * (rng() - 0.5)];
      dims[axis] = deep;
      at[axis] = [x, y, z][axis] + side * ([sx, sy, sz][axis] / 2 + deep / 2 - 0.005);
      const kind =
        rng() < 0.45 ? stuff.works : rng() < 0.6 ? stuff.paint : rng() < 0.5 ? stuff.rust : stuff.bare;
      if (rng() < 0.2) {
        const end = at.slice();
        end[axis] += side * deep;
        this.tube(at, end, dims[0] * 0.32, dims[0] * 0.28, kind, { sides: 9 });
      } else this.box(at, dims, kind, { edge: 0.012 });
    }
  }
}

// Lamps: place, color, how it blinks (0 steady, else beats of its own).
export const lamps = [
  [[4.55, 0.78, -1.02], [1, 0.05, 0.02], 1],
  [[3.42, -0.42, 1.14], [0.05, 1, 0.25], 1],
  [[-3.6, 2.92, -0.55], [1, 0.95, 0.9], 2],
  [[-4.9, -1.02, 0.1], [1, 0.06, 0.03], 2],
  [[0.6, 1.16, 0.95], [1, 0.55, 0.15], 0],
  [[-1.4, -1.34, 0.95], [1, 0.55, 0.15], 0],
  [[2.05, 1.12, -0.2], [1, 0.62, 0.25], 0],
  [[-2.5, -0.2, -1.85], [1, 0.06, 0.03], 1],
];
// Where the fire comes out: place, radius of the bell, length.
export const bells = [
  [[-6.1, 0.05, 0.12], 0.86, 1],
  [[-5.35, 1.12, -1.18], 0.4, 0.62],
  [[-5.2, -0.68, 0.98], 0.26, 0.5],
];

// Yields between its parts: nobody has to wait for all of it at once.
export function* hull(seed) {
  const y = new Yard(seed),
    { rng } = y,
    { paint, rust, works, crate, throat, window: pane, fin, bare } = stuff;

  yield;
  // The spine: four rails, a duct between them and struts across.
  for (const [a, b] of [
    [0.3, 0.3],
    [0.3, -0.3],
    [-0.3, 0.3],
    [-0.3, -0.3],
  ])
    y.box([-0.35, a, b], [6.1, 0.09, 0.09], works, { edge: 0.012 });
  y.tube([-3.4, 0, 0], [2.7, 0, 0], 0.17, 0.17, bare, { sides: 10 });
  for (let i = 0; i < 13; i++) {
    const x = -3.2 + i * 0.47,
      s = i % 2 ? 1 : -1;
    for (const z of [-0.3, 0.3])
      y.tube([x, -0.3 * s, z], [x + 0.47, 0.3 * s, z], 0.025, 0.025, works, { sides: 5, caps: false });
    for (const h of [-0.3, 0.3])
      y.tube([x, h, -0.3 * s], [x + 0.47, h, 0.3 * s], 0.025, 0.025, works, { sides: 5, caps: false });
    y.box([x, 0, 0], [0.05, 0.72, 0.72], works, { edge: 0.01 });
  }

  yield;
  // Engine house, patched on every side.
  y.box([-4.05, 0.05, 0.05], [1.9, 1.62, 1.66], paint, { edge: 0.09, tail: [0.86, 0.88] });
  y.box([-4.35, 0.12, 0.1], [0.55, 1.84, 1.86], rust, { edge: 0.06 });
  y.box([-3.3, 0.02, 0.05], [0.34, 1.3, 1.3], works, { edge: 0.05 });
  y.box([-4.0, 0.95, 0.32], [1.2, 0.3, 0.7], paint, { edge: 0.05 });
  y.box([-3.7, -0.86, -0.2], [1.3, 0.26, 0.9], rust, { edge: 0.05 });
  y.clutter([-4.05, 0.05, 0.05], [1.8, 1.62, 1.6], 1, 1, 30);
  yield;
  y.clutter([-4.05, 0.05, 0.05], [1.8, 1.62, 1.66], 2, 1, 34);
  yield;
  y.clutter([-4.05, 0.05, 0.05], [1.8, 1.62, 1.66], 2, -1, 30);
  yield;
  y.clutter([-4.05, 0.05, 0.05], [1.8, 1.62, 1.6], 1, -1, 22);
  yield;
  // The main bell: rings, a throat that glows, actuators.
  y.tube([-5.0, 0.05, 0.12], [-5.25, 0.05, 0.12], 0.62, 0.42, works, { sides: 26 });
  y.tube([-5.25, 0.05, 0.12], [-6.1, 0.05, 0.12], 0.44, 0.86, bare, { sides: 32, caps: false });
  y.tube([-5.22, 0.05, 0.12], [-6.1, 0.05, 0.12], 0.38, 0.84, throat, {
    sides: 32,
    caps: false,
    inside: true,
  });
  y.tube([-5.26, 0.05, 0.12], [-5.22, 0.05, 0.12], 0.42, 0.42, throat, { sides: 32 });
  for (let i = 0; i < 4; i++)
    y.tube(
      [-5.42 - 0.17 * i, 0.05, 0.12],
      [-5.47 - 0.17 * i, 0.05, 0.12],
      0.56 + 0.08 * i,
      0.58 + 0.08 * i,
      works,
      { sides: 32, caps: false },
    );
  for (let i = 0; i < 6; i++) {
    const q = (i / 6) * 6.283 + 0.3,
      c = Math.cos(q),
      s = Math.sin(q);
    y.tube(
      [-4.95, 0.05 + 0.68 * c, 0.12 + 0.68 * s],
      [-5.72, 0.05 + 0.72 * c, 0.12 + 0.72 * s],
      0.035,
      0.03,
      bare,
      { sides: 6 },
    );
  }
  yield;
  // An engine from another ship on a pylon to port.
  y.box([-4.15, 0.78, -0.95], [0.7, 0.24, 0.62], works, { turn: [0.65, 0, 0], edge: 0.03 });
  y.tube([-3.35, 1.12, -1.18], [-4.7, 1.12, -1.18], 0.36, 0.4, rust, { sides: 20 });
  y.tube([-3.0, 1.12, -1.18], [-3.35, 1.12, -1.18], 0.14, 0.36, bare, { sides: 20 });
  y.tube([-4.7, 1.12, -1.18], [-4.82, 1.12, -1.18], 0.42, 0.26, works, { sides: 20 });
  y.tube([-4.82, 1.12, -1.18], [-5.35, 1.12, -1.18], 0.24, 0.4, bare, { sides: 22, caps: false });
  y.tube([-4.82, 1.12, -1.18], [-5.35, 1.12, -1.18], 0.21, 0.385, throat, {
    sides: 22,
    caps: false,
    inside: true,
  });
  y.tube([-4.84, 1.12, -1.18], [-4.8, 1.12, -1.18], 0.24, 0.24, throat, { sides: 22 });
  for (const x of [-3.6, -4.0, -4.4])
    y.tube([x, 1.12, -1.18], [x - 0.07, 1.12, -1.18], 0.42, 0.42, works, { sides: 20 });
  yield;
  // And a small one that steers.
  y.tube([-4.2, -0.68, 0.98], [-4.85, -0.68, 0.98], 0.22, 0.22, paint, { sides: 14 });
  y.tube([-4.85, -0.68, 0.98], [-5.2, -0.68, 0.98], 0.13, 0.26, bare, { sides: 16, caps: false });
  y.tube([-4.85, -0.68, 0.98], [-5.2, -0.68, 0.98], 0.11, 0.25, throat, {
    sides: 16,
    caps: false,
    inside: true,
  });

  y.tube([-4.87, -0.68, 0.98], [-4.84, -0.68, 0.98], 0.125, 0.125, throat, { sides: 16 });

  yield;
  // Radiators: a whole one, one that lost its top, a small one below.
  const radiator = (x, z, h, lean, wide) => {
    const up = lean ? [Math.sin(lean), Math.cos(lean)] : [0, 1];
    y.box([x, 0.85 + (h / 2) * up[1], z + (h / 2) * up[0]], [wide, h, 0.045], fin, {
      turn: [lean, 0, 0],
      edge: 0.008,
    });
    for (const s of [-0.5, 0, 0.5])
      y.box([x + s * wide, 0.85 + (h / 2) * up[1], z + (h / 2) * up[0]], [0.05, h + 0.06, 0.09], works, {
        turn: [lean, 0, 0],
        edge: 0.01,
      });
  };
  radiator(-3.62, -0.46, 1.95, -0.05, 1.15);
  radiator(-3.9, 0.6, 0.82, 0.34, 0.95);
  y.box([-3.8, -1.45, -0.25], [0.8, 1.0, 0.05], fin, { turn: [0.12, 0, 0], edge: 0.008 });

  yield;
  // Cargo, clamped on wherever it went. Some places are empty.
  const rows = [-2.62, -1.62, -0.62, 0.38, 1.38];
  const load = (x, h, z, tall = 0.62, deep = 0.66) => {
    y.box([x, h, z], [0.92, tall, deep], crate, { edge: 0.022 });
    for (const s of [-0.36, 0.36])
      y.box([x + s, h, z], [0.045, tall + 0.05, deep + 0.05], works, { edge: 0.008 });
    if (rng() < 0.5) y.clutter([x, h, z], [0.7, tall, deep], rng() < 0.5 ? 1 : 2, z < 0 ? -1 : 1, 4, 0.1);
  };
  rows.forEach((x, i) => {
    if (i !== 3) load(x, 0.05, 0.78);
    if (i !== 1 && i !== 4) load(x, 0.02, -0.76);
    if (i !== 2) load(x, -0.74, 0.32, 0.66, 0.9);
    if (i === 1 || i === 2) load(x, -1.36 + 0.02 * i, 0.4, 0.5, 0.8);
    if (i === 0 || i === 2 || i === 3) load(x, 0.7, 0.1 + 0.12 * (i - 1), 0.56, 0.84);
    if (i === 2) load(x + 0.05, 0.12, 1.5, 0.74, 0.7);
  });
  yield;
  // Tanks to port in the gaps, tied down.
  for (const [i, x] of [-1.98, -1.3].entries()) {
    y.tube([x, -0.5, -0.92], [x, 0.44, -0.92], 0.3, 0.3, i ? rust : paint, { sides: 18 });
    y.ball([x, 0.44, -0.92], 0.3, i ? rust : paint);
    y.ball([x, -0.5, -0.92], 0.3, i ? rust : paint);
    for (const h of [-0.32, 0.26])
      y.tube([x, h, -0.92], [x, h + 0.05, -0.92], 0.325, 0.325, works, { sides: 18 });
  }
  y.tube([-2.95, -1.4, -1.34], [-1.9, -1.4, -1.34], 0.27, 0.27, bare, { sides: 16 });
  y.ball([-2.95, -1.4, -1.34], 0.27, bare);
  y.ball([-1.9, -1.4, -1.34], 0.27, bare);
  y.pipe(
    [
      [-2.4, -0.3, -1.4],
      [-2.4, 0.2, -0.9],
      [-3.3, 0.2, -0.7],
    ],
    0.045,
  );
  y.pipe(
    [
      [-1.6, 0.7, -0.92],
      [-1.6, 0.98, -0.5],
      [0.9, 0.98, -0.42],
      [2.2, 0.6, -0.42],
    ],
    0.05,
    rust,
  );
  y.pipe(
    [
      [2.4, -0.5, 0.35],
      [0.2, -0.42, -0.42],
      [-3.2, -0.42, -0.42],
    ],
    0.055,
    bare,
  );

  yield;
  // The drum where the crew sleeps.
  y.tube([1.92, 0.12, -0.05], [2.72, 0.12, -0.05], 0.94, 0.94, paint, { sides: 40 });
  for (const x of [1.88, 2.2, 2.44, 2.76])
    y.tube([x - 0.035, 0.12, -0.05], [x + 0.035, 0.12, -0.05], 0.985, 0.985, works, { sides: 40 });
  for (const x of [2.06, 2.31, 2.56])
    y.tube([x, 0.12, -0.05], [x + 0.045, 0.12, -0.05], 0.947, 0.947, pane, { sides: 40, caps: false });
  y.tube([2.76, 0.12, -0.05], [3.05, 0.12, -0.05], 0.7, 0.46, rust, { sides: 24 });
  y.tube([1.6, 0.12, -0.05], [1.88, 0.12, -0.05], 0.4, 0.72, rust, { sides: 24 });
  y.clutter([2.55, 0.95, 0], [0.5, 0.3, 0.8], 1, 1, 8, 0.12);

  yield;
  // The cabin, to port and a little high, blunt as a boot.
  y.tube([2.95, 0.12, -0.05], [3.5, 0.24, -0.3], 0.36, 0.34, works, { sides: 14 });
  y.box([4.0, 0.3, -0.42], [1.3, 0.92, 1.12], paint, {
    edge: 0.09,
    nose: [0.82, 0.86],
    lift: -0.05,
  });
  y.box([4.86, 0.18, -0.42], [0.62, 0.7, 0.92], paint, {
    edge: 0.07,
    nose: [0.42, 0.62],
    lift: -0.13,
  });
  y.box([3.72, 0.84, -0.46], [0.7, 0.24, 0.72], rust, { edge: 0.05, nose: [0.7, 0.8] });
  y.box([4.14, -0.24, -0.4], [1.0, 0.24, 0.72], works, { edge: 0.04, nose: [0.7, 0.8] });
  yield;
  // Windows: a brow over the nose and a row of small ones on each side.
  y.box([4.63, 0.48, -0.42], [0.08, 0.09, 0.74], pane, { turn: [0, 0, 0.32], edge: 0.01 });
  for (const z of [-0.98, 0.135]) {
    y.box([3.95, 0.46, z], [0.78, 0.042, 0.05], pane, { edge: 0.004 });
    y.box([3.85, 0.3, z], [0.5, 0.036, 0.05], pane, { edge: 0.004 });
  }
  y.box([4.68, 0.6, -0.42], [0.34, 0.05, 0.98], works, { turn: [0, 0, -0.22], edge: 0.01 });
  y.clutter([4.0, 0.3, -0.42], [1.2, 0.92, 1.0], 1, 1, 16, 0.11);
  yield;
  y.clutter([4.0, 0.2, -0.42], [1.2, 0.6, 1.12], 2, 1, 12, 0.1);
  yield;
  y.clutter([4.0, 0.2, -0.42], [1.2, 0.6, 1.12], 2, -1, 12, 0.1);
  yield;
  // The dock to starboard, and the arm that loads.
  y.tube([3.1, 0, 0.1], [3.3, -0.14, 0.72], 0.17, 0.17, works, { sides: 10 });
  y.ball([3.36, -0.18, 0.86], 0.32, rust);
  y.tube([3.42, -0.2, 1.05], [3.5, -0.26, 1.3], 0.2, 0.22, bare, { sides: 16 });
  y.box([0.5, 1.06, 0.55], [0.34, 0.2, 0.34], works, { edge: 0.03 });
  y.tube([0.5, 1.1, 0.55], [1.55, 1.95, 0.75], 0.06, 0.05, rust, { sides: 8 });
  y.tube([1.55, 1.95, 0.75], [3.05, 1.5, 0.95], 0.045, 0.035, rust, { sides: 8 });
  y.ball([1.55, 1.95, 0.75], 0.09, works);
  y.box([3.1, 1.4, 0.96], [0.12, 0.26, 0.12], works, { edge: 0.02 });
  y.pipe(
    [
      [0.6, 1.3, 0.62],
      [1.5, 1.78, 0.75],
    ],
    0.018,
    bare,
  );

  yield;
  // The small things that tell how large the rest is.
  y.clutter([-4.05, 0.05, 0.05], [1.8, 1.62, 1.66], 2, 1, 70, 0.07);
  yield;
  y.clutter([-4.05, 0.05, 0.05], [1.8, 1.62, 1.66], 2, -1, 60, 0.07);
  yield;
  y.clutter([-4.05, 0.05, 0.05], [1.8, 1.62, 1.6], 1, 1, 60, 0.07);
  yield;
  y.clutter([4.0, 0.3, -0.42], [1.25, 0.9, 1.0], 1, 1, 50, 0.05);
  yield;
  y.clutter([4.0, 0.3, -0.42], [1.25, 0.8, 1.12], 2, 1, 40, 0.045);
  yield;
  y.clutter([4.0, 0.3, -0.42], [1.25, 0.8, 1.12], 2, -1, 40, 0.045);
  yield;
  y.clutter([-0.3, 0, 0], [5.6, 0.6, 0.6], 1, 1, 60, 0.09);
  yield;
  y.clutter([-0.3, 0, 0], [5.6, 0.6, 0.6], 2, 1, 50, 0.09);
  yield;
  y.clutter([-0.3, 0, 0], [5.6, 0.6, 0.6], 2, -1, 50, 0.09);
  for (let i = 0; i < 46; i++) {
    // Boxes and rails round the drum.
    const q = 6.283 * rng(),
      x = 1.98 + 0.7 * rng(),
      r = 0.955;
    y.box(
      [x, 0.12 + r * Math.cos(q), -0.05 + r * Math.sin(q)],
      [0.05 + 0.14 * rng(), 0.03 + 0.05 * rng(), 0.04 + 0.1 * rng()],
      rng() < 0.6 ? works : bare,
      { turn: [q, 0, 0], edge: 0.006 },
    );
  }

  yield;
  fittings(y, stuff);

  yield;
  // Masts and a dish.
  y.tube([3.55, 0.9, -0.62], [3.35, 2.1, -0.66], 0.022, 0.008, bare, { sides: 5 });
  y.tube([3.75, 0.9, -0.3], [3.72, 1.62, -0.28], 0.018, 0.008, bare, { sides: 5 });
  y.tube([5.1, 0.05, -0.35], [6.0, -0.02, -0.3], 0.02, 0.006, bare, { sides: 5 });
  y.tube([-0.62, 0.95, -0.1], [-0.72, 1.35, -0.16], 0.04, 0.04, works, { sides: 6 });
  y.tube([-0.72, 1.35, -0.16], [-0.6, 1.5, -0.24], 0.05, 0.4, paint, { sides: 22, caps: false });
  y.tube([-0.72, 1.35, -0.16], [-0.6, 1.5, -0.24], 0.05, 0.4, works, {
    sides: 22,
    caps: false,
    inside: true,
  });
  y.tube([-0.7, 1.37, -0.17], [-0.46, 1.68, -0.33], 0.012, 0.012, bare, { sides: 5 });

  for (const [i, [at, , blink]] of lamps.entries())
    y.ball(at, blink ? 0.045 : 0.06, stuff.lamp, (i + 0.5) / lamps.length);
  const g = new T.BufferGeometry();
  for (const [key, data, size] of [
    ['position', y.at, 3],
    ['normal', y.normal, 3],
    ['uv', y.uv, 2],
    ['trait', y.trait, 3],
  ])
    g.setAttribute(key, new T.Float32BufferAttribute(data, size));
  g.setIndex(y.index);
  return g;
}
