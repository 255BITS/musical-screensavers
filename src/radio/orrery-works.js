import * as T from 'three';
import { TAU } from '../random.js';

// The brass of the orrery, as one mesh. Every vertex knows which arm carries it
// and, if it belongs to a wheel on a side arbor, what it turns about and how
// fast. The machine is about 6 units in radius and stands at y = 0.
export const high = 2.1, // of the sun and all the planets
  rim = 6.2;
// Mercury to Neptune, then the moon of the third. orbit, radius.
export const orbits = [1.0, 1.42, 2.15, 2.88, 3.42, 4.42, 5.22, 5.74];
export const sizes = [0.11, 0.17, 0.48, 0.15, 0.42, 0.3, 0.21, 0.22];
// How far each arm stands up before a great moment, as a share of the whole way.
export const folds = [0.95, 0.68, 0, 0.88, 0.8, 0.7, 0.42, 0.26];
export const globe = 4.6;
export const ratio = globe / sizes[2];
const still = 8;
export const look = { brass: 0, bronze: 1, steel: 2, enamel: 3, ivory: 4, lamp: 5, dial: 6 };

class Kit {
  constructor() {
    this.lists = { position: [], normal: [], spin: [], look: [] };
    this.index = [];
    this.arm = still;
    this.wheel = [0, 0, 1];
    this.pitched = 0; // The pitch radius, while a wheel with teeth is cut
  }
  // thin: half the thickness of the piece, so that it never gets thinner than a pixel.
  add(geometry, material, tone = 0.5, place, thin = 9) {
    const { position, normal, spin, look: looks } = this.lists;
    if (place) geometry.applyMatrix4(place);
    const from = position.length / 3,
      p = geometry.attributes.position,
      n = geometry.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      spin.push(...this.wheel, this.arm);
      const [cx, cz] = this.wheel,
        out = Math.hypot(p.getX(i) - cx, p.getZ(i) - cz) - this.pitched;
      looks.push(material, tone, thin, this.pitched && out > -0.04 ? out : 0);
    }
    if (geometry.index) for (const i of geometry.index.array) this.index.push(from + i);
    else for (let i = 0; i < p.count; i++) this.index.push(from + i);
    geometry.dispose();
  }
  cyl(material, x, y, z, r, h, { top = r, sides = 32, tone } = {}) {
    this.add(new T.CylinderGeometry(top, r, h, sides).translate(x, y, z), material, tone);
  }
  ball(material, x, y, z, r, tone) {
    this.add(new T.SphereGeometry(r, 18, 12).translate(x, y, z), material, tone);
  }
  lathe(material, points, sides = 64, x = 0, y = 0, z = 0, tone) {
    const g = new T.LatheGeometry(
      points.map(([a, b]) => new T.Vector2(a, b)),
      sides,
    );
    this.add(g.translate(x, y, z), material, tone);
  }
  tube(material, points, r, steps = 24, sides = 8, closed = false, tone) {
    const path = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
      closed,
    );
    this.add(new T.TubeGeometry(path, steps, r, sides, closed), material, tone, undefined, r);
  }
  // A flat piece, cut from a sheet and laid level at height y.
  plate(material, shape, y, thick, bevel = 0.008, tone, place) {
    const g = new T.ExtrudeGeometry(shape, {
      depth: thick - 2 * bevel,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 1,
      curveSegments: 20,
    });
    g.rotateX(-TAU / 4).translate(0, y + bevel, 0);
    this.add(g, material, tone, place, 0.02);
  }
  build(n) {
    const g = new T.InstancedBufferGeometry();
    const wide = { position: 3, normal: 3, spin: 4, look: 4 };
    for (const [key, list] of Object.entries(this.lists))
      g.setAttribute(key, new T.Float32BufferAttribute(list, wide[key]));
    g.setIndex(this.index);
    g.instanceCount = n;
    return g;
  }
}

const pitch = 0.05;
// A wheel of n teeth, crossed out with spokes like the train of a clock.
function wheelShape(n, spokes) {
  const r = (n * pitch) / 2,
    shape = new T.Shape();
  for (let i = 0; i < n; i++)
    for (const [k, d] of [
      [-0.27, -0.55],
      [-0.11, 0.42],
      [0.11, 0.42],
      [0.27, -0.55],
    ]) {
      const a = (TAU * (i + k)) / n,
        q = r + d * pitch;
      if (i || k > -0.27) shape.lineTo(q * Math.cos(a), q * Math.sin(a));
      else shape.moveTo(q * Math.cos(a), q * Math.sin(a));
    }
  shape.closePath();
  const inner = 0.17 + 0.1 * r,
    outer = r - 0.13;
  if (spokes && outer > inner + 0.08)
    for (let s = 0; s < spokes; s++) {
      const hole = new T.Path(),
        a = (TAU * s) / spokes,
        b = a + TAU / spokes,
        thin = 0.034;
      const from = Math.asin(thin / inner),
        to = Math.asin(thin / outer);
      hole.absarc(0, 0, outer, a + to, b - to, false);
      hole.absarc(0, 0, inner, b - from, a + from, true);
      hole.closePath();
      shape.holes.push(hole);
    }
  return shape;
}

export function* works(n) {
  const kit = new Kit();
  const { brass, bronze, steel, enamel, ivory, lamp, dial } = look;
  // The foot: a turned drum of three steps, with a band of blue enamel.
  kit.lathe(
    brass,
    [
      [1.98, -0.2],
      [1.98, 0.02],
      [1.93, 0.06],
      [1.86, 0.07],
      [1.84, 0.11],
      [1.76, 0.13],
    ],
    96,
  );
  kit.lathe(
    enamel,
    [
      [1.76, 0.13],
      [1.74, 0.2],
    ],
    96,
  );
  kit.lathe(
    brass,
    [
      [1.74, 0.2],
      [1.79, 0.215],
      [1.79, 0.25],
      [1.74, 0.27],
      [0.3, 0.27],
    ],
    96,
  );
  for (let i = 0; i < 24; i++) {
    const a = (TAU * i) / 24;
    kit.ball(i % 2 ? ivory : lamp, 1.755 * Math.cos(a), 0.165, 1.755 * Math.sin(a), 0.024, (i % 12) / 12);
  }
  yield;
  // Two plates with the train of wheels between them.
  const low = 0.4,
    step = 0.068,
    reach = 1.5;
  const teeth = [19, 23, 27, 31, 35, 38, 41, 44];
  const arbors = [0.55, 0.55 + TAU / 3, 0.55 + (2 * TAU) / 3];
  const cage = new T.Shape();
  for (let i = 0; i <= 120; i++) {
    const a = (TAU * i) / 120,
      r =
        0.62 +
        1.06 * Math.max(0, Math.cos(1.5 * (a - 0.55))) ** 10 +
        1.06 * Math.max(0, -Math.cos(1.5 * (a - 0.55))) ** 10;
    cage[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), -r * Math.sin(a));
  }
  const eye = new T.Path();
  eye.absarc(0, 0, 0.3, 0, TAU, true);
  cage.holes.push(eye);
  kit.plate(brass, cage, 0.97, 0.05, 0.012, 0.75);
  for (const a of arbors) {
    const x = reach * Math.cos(a),
      z = reach * Math.sin(a);
    kit.cyl(steel, x, 0.64, z, 0.035, 0.74, { sides: 16 });
    kit.cyl(brass, x, 1.04, z, 0.075, 0.05, { top: 0.05, sides: 20 });
    kit.ball(ivory, x, 1.075, z, 0.032);
  }
  for (let k = 0; k < 8; k++) {
    // The slow planets have the large wheels, at the bottom.
    const y = low + (7 - k) * step,
      n = teeth[k],
      other = 60 - n;
    kit.arm = k;
    kit.wheel = [0, 0, 1];
    kit.pitched = (n * pitch) / 2;
    kit.plate(k % 3 === 1 ? bronze : brass, wheelShape(n, k < 2 ? 4 : 6), y, 0.034, 0.006, 0.3 + 0.08 * k);
    kit.pitched = (other * pitch) / 2;
    arbors.forEach((a, j) => {
      if ((k + j) % 3 === 2 && k > 1) return;
      const x = reach * Math.cos(a),
        z = reach * Math.sin(a);
      // Meet tooth to gap where the two circles touch.
      const turn = new T.Matrix4()
        .makeTranslation(x, 0, z)
        .multiply(new T.Matrix4().makeRotationY(-a + TAU / 2 + TAU / (2 * other) - (a * n) / other));
      kit.wheel = [x, z, -n / other];
      kit.plate((k + j) % 2 ? brass : bronze, wheelShape(other, 5), y, 0.034, 0.006, 0.6 - 0.05 * k, turn);
    });
    yield;
    // Its sleeve, one inside another, and the arm it carries.
    kit.wheel = [0, 0, 1];
    kit.pitched = 0;
    const level = 1.62 - 0.074 * k,
      wide = 0.085 + 0.022 * k,
      far = orbits[k];
    kit.cyl(k % 2 ? bronze : brass, 0, (y + level) / 2, 0, wide, level - y, { sides: 28 });
    kit.cyl(brass, 0, level, 0, wide + 0.05, 0.05, { sides: 36, tone: 0.8 });
    const bar = new T.Shape(),
      half = 0.05 + 0.004 * k,
      tail = 0.5 + 0.09 * k;
    bar.moveTo(-tail, 0.045);
    bar.lineTo(-wide - 0.05, half + 0.03);
    bar.lineTo(wide + 0.05, half + 0.03);
    bar.quadraticCurveTo(0.45 * far, 0.55 * half, far - 0.12, 0.024);
    bar.absarc(far, 0, 0.062, 2.8, -2.8, true);
    bar.lineTo(far - 0.12, -0.024);
    bar.quadraticCurveTo(0.45 * far, -0.55 * half, wide + 0.05, -half - 0.03);
    bar.lineTo(-wide - 0.05, -half - 0.03);
    bar.lineTo(-tail, -0.045);
    kit.plate(brass, bar, level - 0.018, 0.04, 0.008, 0.4 + 0.05 * k);
    // The weight that balances it: a turned half moon.
    kit.cyl(bronze, -tail, level, 0, 0.09 + 0.008 * k, 0.09, { sides: 28 });
    kit.cyl(brass, -tail, level + 0.05, 0, 0.05, 0.03, { sides: 20 });
    // Baluster and cup under the planet.
    const top = high - sizes[k] * 0.93,
      cup = 0.36 * sizes[k];
    kit.lathe(
      brass,
      [
        [0.05, level],
        [0.055, level + 0.03],
        [0.026, level + 0.055],
        [0.017, level + 0.5 * (top - level)],
        [0.03, top - 0.05 - 0.4 * cup],
        [0.02, top - 0.03 - 0.4 * cup],
        [cup, top],
        [cup * 1.06, top + 0.012],
      ],
      24,
      far,
      0,
      0,
      0.7,
    );
    kit.ball(lamp, far, level - 0.035, 0, 0.03, k / 12);
    yield;
  }
  kit.arm = still;
  kit.wheel = [0, 0, 1];
  kit.cyl(steel, 0, 0.95, 0, 0.055, 1.5, { sides: 20 });
  kit.lathe(
    brass,
    [
      [0.055, 1.5],
      [0.09, 1.53],
      [0.05, 1.57],
      [0.06, 1.6],
      [0.2, 1.68],
      [0.21, 1.7],
    ],
    32,
  );
  // The ring of the year: a broad engraved band on six curved legs.
  const y = high - 0.62,
    w = 0.3;
  kit.lathe(
    dial,
    [
      [rim - w, y],
      [rim - w, y + 0.05],
      [rim, y + 0.05],
      [rim, y - 0.07],
      [rim - 0.05, y - 0.09],
      [rim - w, y],
    ],
    192,
  );
  for (const r of [rim - w, rim])
    kit.add(new T.TorusGeometry(r, 0.022, 8, 192).rotateX(TAU / 4).translate(0, y + 0.05, 0), brass, 0.8, undefined, 0.022);
  for (let i = 0; i < 12; i++) {
    const a = (TAU * (i + 0.5)) / 12;
    kit.ball(lamp, (rim - 0.15) * Math.cos(a), y + 0.075, (rim - 0.15) * Math.sin(a), 0.045, i / 12);
  }
  for (let i = 0; i < 6; i++) {
    const a = (TAU * (i + 0.25)) / 6,
      c = Math.cos(a),
      s = Math.sin(a);
    const at = (r, h) => [r * c, h, r * s];
    const foot = 3.75,
      ground = Math.sqrt(globe * globe - foot * foot) - globe;
    kit.tube(
      brass,
      [
        at(foot - 0.1, ground - 0.1),
        at(foot + 0.1, ground + 0.55),
        at(4.6, 0.0),
        at(5.3, 0.45),
        at(5.7, 1.05),
        at(rim - w / 2, y - 0.04),
      ],
      0.052,
      36,
      10,
    );
    // A scroll where the leg opens.
    kit.tube(
      bronze,
      Array.from({ length: 14 }, (_, j) => {
        const q = 0.34 * (1 - j / 16),
          b = 0.6 * j - 0.6;
        return at(5.0 + q * Math.cos(b), 0.72 + q * Math.sin(b));
      }),
      0.028,
      40,
      8,
    );
    kit.cyl(brass, foot * c, ground + 0.02, foot * s, 0.2, 0.12, { top: 0.12, sides: 24 });
    kit.ball(brass, ...at(5.3, 0.45), 0.085, 0.9);
    yield;
  }
  return kit.build(n);
}
