// Who draws. An old clockwork stands behind the tray: an iron column with two
// jointed arms, each with an awl in its grip. The awls go where the drawing wants
// them (ebru-awls.js); the arms are worked out from there, elbows outward, so that
// an awl is never seen without what holds it.
import * as T from 'three';
import { Parts, metal, RIGHT } from '../craft.js';

const { cos, sin, atan2, acos, sqrt, max, min, hypot, PI, abs } = Math;

const column = [0, 1.5],
  upper = 1.75,
  fore = 1.5,
  // The two arms turn one above the other.
  shoulders = [0.9, 0.98];
export const size = 1.3;
const grip = 0.5 * size;

export function arms(w) {
  const b = new Parts(w, 8),
    iron = metal(0x565a62, 0.6),
    black = metal(0x25272c, 0.45),
    bronze = metal(0x6a5a30, 0.6),
    green = metal(0x35493f, 0.3);
  const stand = new T.Group();
  b.at(column[0], column[1], 0, null, () => {
    b.cyl(iron, 0, 0, 0.4, 0.034, 1.02, [RIGHT], 12);
    for (const [z, r, h] of [
      [-0.07, 0.17, 0.05],
      [-0.03, 0.12, 0.05],
      [0.02, 0.07, 0.07],
      [0.6, 0.05, 0.05],
      [0.78, 0.058, 0.04],
    ])
      b.cyl(z < 0.1 ? green : bronze, 0, 0, z, r, h, [RIGHT], 20);
    // A finial like a thorn.
    b.cyl(bronze, 0, 0, 1.06, 0.045, 0.03, [RIGHT], 16);
    b.cyl(iron, 0, 0, 1.13, 0.03, 0.13, [RIGHT], 10, 0.08);
    for (let k = 0; k < 4; k++) {
      const a = PI / 4 + (k * PI) / 2,
        c = cos(a),
        d = sin(a);
      b.curve(iron, [[0.03 * c, 0.03 * d, 0.32], [0.13 * c, 0.13 * d, 0.2], [0.16 * c, 0.16 * d, 0.02], [0.3 * c, 0.3 * d, -0.08]], 0.017);
    }
  });
  b.bake(stand);
  w.scene.add(stand);

  const all = shoulders.map((high, k) => {
    const first = new T.Group(),
      second = new T.Group();
    // The upper arm: two bars side by side, riveted together, with a toothed wheel
    // and a weight behind the pivot.
    for (const s of [-1, 1]) {
      b.soft(iron, upper / 2, 0.026 * s, 0, upper, 0.014, 0.034);
      b.rod(iron, [0, 0.03 * s, 0], [-0.3, 0.012 * s, 0], 0.01, 6);
    }
    for (let i = 1; i < 6; i++) {
      const x = (upper * i) / 6;
      b.cyl(bronze, x, 0, 0, 0.011, 0.075, null, 8);
      if (i < 5) b.rod(black, [x, -0.022, 0], [x + upper / 6, 0.022, 0], 0.006, 5);
    }
    b.ball(green, -0.34, 0, 0, 0.066, 0.066, 0.066, null, 14);
    b.ring(bronze, -0.34, 0, 0, 0.066, 0.01, [0, RIGHT], 20);
    b.cyl(black, 0, 0, 0, 0.115, 0.02, [RIGHT], 28);
    for (let i = 0; i < 18; i++) {
      const a = (i * PI) / 9;
      b.box(bronze, 0.122 * cos(a), 0.122 * sin(a), 0, 0.028, 0.017, 0.02, [0, 0, a]);
    }
    b.cyl(bronze, 0, 0, 0, 0.056, 0.05, [RIGHT], 16);
    b.cyl(bronze, upper, 0, 0, 0.05, 0.06, [RIGHT], 16);
    b.cyl(iron, upper, 0, 0.045, 0.022, 0.05, [RIGHT], 8);
    b.bake(first);
    // The forearm: a rod that a bow of iron keeps from bending.
    b.rod(iron, [0, 0, 0], [fore - 0.03, 0, 0], 0.0145, 8, 0.75);
    b.curve(black, [[0.06, 0, 0.012], [0.42, 0, 0.085], [0.9, 0, 0.075], [fore - 0.2, 0, 0.01]], 0.008);
    for (const [x, z] of [[0.42, 0.085], [0.9, 0.075]]) b.rod(bronze, [x, 0, 0], [x, 0, z], 0.007, 6);
    b.ball(bronze, 0, 0, 0, 0.038, 0.038, 0.038);
    b.cyl(bronze, fore - 0.1, 0, 0, 0.022, 0.07, [0, 0, RIGHT], 10);
    // Two fingers round the bone.
    for (const s of [-1, 1])
      b.curve(iron, [[fore - 0.07, 0.008 * s, 0], [fore - 0.045, 0.036 * s, 0], [fore + 0.005, 0.036 * s, 0], [fore + 0.034, 0.012 * s, 0]], 0.0085);
    b.bake(second);
    w.scene.add(first, second);
    first.position.set(...column, high);
    return { first, second, high, side: k ? -1 : 1 };
  });

  const x = new T.Vector3(),
    y = new T.Vector3(),
    z = new T.Vector3(),
    up = new T.Vector3(0, 0, 1),
    m = new T.Matrix4();
  // The point of awl k is at p. lean: filled with the way the awl leans, up its shaft.
  return (k, p, lean) => {
    const { first, second, high, side } = all[k];
    // The awl leans back toward the elbow, and the elbow stands by where the grip
    // is: two rounds settle both.
    let gx = p.x,
      gy = p.y,
      ex = 0,
      ey = 0;
    lean.set(0, 0.45, 0.89);
    for (let i = 0; i < 4; i++) {
      gx = p.x + grip * lean.x;
      gy = p.y + grip * lean.y;
      const down = high - p.z - grip * lean.z,
        flat = sqrt(max(0.2, fore * fore - down * down)),
        dx = gx - column[0],
        dy = gy - column[1],
        d = min(upper + flat - 0.001, max(abs(upper - flat) + 0.001, hypot(dx, dy))),
        a = atan2(dy, dx) + side * acos(max(-1, min(1, (upper * upper + d * d - flat * flat) / (2 * upper * d))));
      ex = column[0] + upper * cos(a);
      ey = column[1] + upper * sin(a);
      first.rotation.z = a;
      const l = hypot(ex - gx, ey - gy) || 1;
      lean.set((0.45 * (ex - gx)) / l, (0.45 * (ey - gy)) / l, 0.89).normalize();
    }
    second.position.set(ex, ey, high);
    x.set(p.x + grip * lean.x - ex, p.y + grip * lean.y - ey, p.z + grip * lean.z - high).normalize();
    y.crossVectors(up, x).normalize();
    z.crossVectors(x, y);
    second.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z));
  };
}
