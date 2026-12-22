// Where everything in the mirage is, and the way of the ship: over the lake,
// up the ring where it rises out of the water, once round the planet and home.
import * as T from 'three';
import { TAU, clamp, mix, smooth } from '../random.js';

export const cycle = 44;
const boards = 10.4,
  lands = 29.4,
  steps = 10;
export const inner = 1.27,
  outer = 2.16;

// The planet, its ring and the moon, laid out by the director.
export function layout(design) {
  const side = design[8] < 0 ? -1 : 1;
  const radius = 12 + 0.9 * clamp(design[4], -1, 1);
  const tilt = 0.6 + 0.06 * clamp(design[5], -1, 1),
    lean = side * (0.13 + 0.06 * clamp(design[9], -1, 1));
  const normal = new T.Vector3(0, 1, 0)
    .applyAxisAngle(new T.Vector3(1, 0, 0), tilt)
    .applyAxisAngle(new T.Vector3(0, 0, 1), lean);
  // Down the ring, and across it.
  const down = new T.Vector3(0, -1, 0).addScaledVector(normal, normal.y).normalize(),
    across = new T.Vector3().crossVectors(normal, down);
  // High enough that only the rim of the ring is under water.
  const height = -down.y * radius * outer * 0.87;
  const center = new T.Vector3(-side * (7 + 2 * clamp(design[6], -1, 1)), height, -66);
  return {
    side,
    radius,
    normal,
    down,
    across,
    center,
    moon: new T.Vector3(side * (25 + 3 * clamp(design[7], -1, 1)), 25 + 2 * clamp(design[10], -1, 1), -84),
  };
}

export class Voyage {
  constructor(plan) {
    this.plan = plan;
    const { side } = plan;
    const lake = (t, x, z) => [t, new T.Vector3(side * x, 0, z), 0];
    // Round the ring from the right of its lowest point to the left of it.
    const turn = 0.24,
      road = plan.radius * 1.62;
    const ring = [];
    for (let i = 0; i <= steps; i++) {
      const k = i / steps,
        a = mix(turn, TAU - turn, k);
      ring.push([
        mix(boards, lands, k),
        this.onRing(side * a, i && i < steps ? road : this.shoreAt(side * a)),
        1,
      ]);
    }
    this.keys = [
      lake(0, -4.6, -8.4),
      lake(3.2, -1.6, -11.5),
      lake(5.8, 1.7, -19),
      lake(8.2, 3.2, -30),
      ...ring,
      lake(31.8, 1.5, -29),
      lake(34.6, 3.6, -17.5),
      lake(38, 2.6, -9.6),
      lake(41.2, -2.2, -7.2),
    ];
    this.keys.forEach((key, i) => {
      const n = this.keys.length;
      const [t0, a] = this.keys[(i + n - 1) % n],
        [t1, b] = this.keys[(i + 1) % n];
      const span = t1 - t0 + (t1 < t0 ? cycle : 0);
      key.push(b.clone().sub(a).divideScalar(span));
    });
  }
  onRing(a, r) {
    const { center, down, across } = this.plan;
    return center
      .clone()
      .addScaledVector(down, r * Math.cos(a))
      .addScaledVector(across, r * Math.sin(a));
  }
  // How far from the planet the ring goes under at this angle.
  shoreAt(a) {
    const { center, down, across, radius } = this.plan;
    const drop = -(down.y * Math.cos(a) + across.y * Math.sin(a));
    return Math.min(center.y / Math.max(0.1, drop), radius * outer * 0.985);
  }
  // Place, way and mast of a ship at a time of the voyage.
  at(time, out) {
    const t = ((time % cycle) + cycle) % cycle,
      { keys } = this;
    let i = 0;
    while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
    const [t0, a, , va] = keys[i],
      next = keys[(i + 1) % keys.length];
    const span = (next[0] || cycle) - t0,
      x = (t - t0) / span,
      b = next[1],
      vb = next[3];
    const xx = x * x,
      xxx = xx * x;
    const h = [2 * xxx - 3 * xx + 1, (xxx - 2 * xx + x) * span, 3 * xx - 2 * xxx, (xxx - xx) * span];
    const d = [(6 * xx - 6 * x) / span, 3 * xx - 4 * x + 1, (6 * x - 6 * xx) / span, 3 * xx - 2 * x];
    out.at
      .set(0, 0, 0)
      .addScaledVector(a, h[0])
      .addScaledVector(va, h[1])
      .addScaledVector(b, h[2])
      .addScaledVector(vb, h[3]);
    out.way
      .set(0, 0, 0)
      .addScaledVector(a, d[0])
      .addScaledVector(va, d[1])
      .addScaledVector(b, d[2])
      .addScaledVector(vb, d[3]);
    out.speed = out.way.length();
    out.way.normalize();
    // 1 on the ring, 0 on the lake.
    const high = (out.high =
      smooth(boards - 0.9, boards + 1.3, t) * (1 - smooth(lands - 1.3, lands + 0.7, t)));
    const { normal, center } = this.plan;
    if (high > 0) {
      // Between two stops the curve cuts the corner. Keep to the surface.
      const off = normal.dot(out.at) - normal.dot(center);
      out.at.addScaledVector(normal, -off * high);
    }
    out.at.y = Math.max(out.at.y, 0);
    out.up.set(0, 1, 0).lerp(normal, high).normalize();
    out.t = t;
    return out;
  }
}
export const spot = () => ({
  at: new T.Vector3(),
  way: new T.Vector3(),
  up: new T.Vector3(),
  speed: 0,
  high: 0,
  t: 0,
});

// Seconds since the ship came down on the water, or -1.
export const touchdown = (t) => {
  const age = t - lands - 0.25;
  return age > 0 && age < 9 ? age : -1;
};
export const aboard = (t) =>
  smooth(boards - 3.4, boards + 2.6, t) * (1 - smooth(lands - 1.4, lands + 3.4, t));
