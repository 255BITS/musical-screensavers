import { smooth, mix } from '../random.js';
import { knots } from './octopus-body.js';
import { Arms } from './octopus-arms.js';
import { radiusAt } from './octopus-pots.js';

const { sin, cos, hypot, min, max, round, atan2, PI } = Math;

// Where the walk lets an arm leave the clay. From there on it is free and has its
// foot on the sand, and nothing here may touch it.
const free = 51 / 96;
// How far round the pot an arm has wound itself at u.
const wind = (i, u) => (0.34 + 0.12 * sin(2.4 * i)) * sin(PI * min(1, max(0, (u - 0.1) / (free - 0.1))));

// How it takes hold of its pot: curled arms well up out of the neck and unroll
// down the clay, and then lie round it, under the belly, where they can lift.
export class Grip extends Arms {
  constructor(...given) {
    super(...given);
    const sides = () => Array.from({ length: 8 }, () => new Float32Array(3 * knots));
    this.painted = sides();
    this.loose = sides();
    this.turned = new Float32Array(8);
  }
  print(i, place, cup, wide, s) {
    super.print(i, place, cup, wide, s);
    this.painted[i].set(cup);
  }
  free(i, place, cup, wide, s, thin) {
    super.free(i, place, cup, wide, s, thin);
    this.loose[i].set(cup);
  }
  write(s, ...rest) {
    super.write(s, ...rest);
    for (let i = 0; i < 8; i++)
      if (s.way[i][0] === 'print' && s.way[i][1] === 'free' && s.k[i] < 1) this.roll(i);
      else this.turned[i] = 0;
  }
  // Coming off the clay an arm turns its cups about its own length. Mixed
  // straight from one side to the other it would flip over within one step.
  roll(i) {
    const { cords, turned } = this,
      from = this.painted[i],
      to = this.loose[i],
      way = (3 * i + 1) * knots * 4,
      cup = way + knots * 4;
    // Always the same way round as along the rest of the arm, and as just before.
    let last = turned[i];
    for (let k = knots - 1; k >= 0; k--) {
      const w = way + 4 * k,
        c = cup + 4 * k,
        x = cords[w],
        y = cords[w + 1],
        z = cords[w + 2],
        q = cords[w + 3];
      // Both sides, square to the arm.
      const d = from[3 * k] * x + from[3 * k + 1] * y + from[3 * k + 2] * z,
        ax = from[3 * k] - d * x,
        ay = from[3 * k + 1] - d * y,
        az = from[3 * k + 2] - d * z,
        l = 1 / max(1e-6, hypot(ax, ay, az)),
        bx = y * az - z * ay,
        by = z * ax - x * az,
        bz = x * ay - y * ax,
        tx = to[3 * k],
        ty = to[3 * k + 1],
        tz = to[3 * k + 2];
      let a = atan2(bx * tx + by * ty + bz * tz, ax * tx + ay * ty + az * tz);
      a += 2 * PI * round((last - a) / (2 * PI));
      last = a;
      if (k === knots - 1) turned[i] = a;
      const e = cos(q * a) * l,
        t = sin(q * a) * l;
      cords[c] = e * ax + t * bx;
      cords[c + 1] = e * ay + t * by;
      cords[c + 2] = e * az + t * bz;
    }
  }
  carry(i, place, cup, wide, s) {
    super.carry(i, place, cup, wide, s);
    for (let k = 0; k < knots; k++) {
      const u = k / (knots - 1),
        hold = smooth(0.24, 0.34, u) * (1 - smooth(0.42, free, u));
      if (u >= free) break;
      const x = place[3 * k],
        y = place[3 * k + 1],
        z = place[3 * k + 2];
      const l = max(0.001, hypot(x, z)),
        f = mix(1, (radiusAt(s.kind, y) + 0.75 * wide[k]) / l, hold);
      const a = wind(i, u),
        c = cos(a),
        t = sin(a),
        ox = cup[3 * k],
        oz = cup[3 * k + 2];
      place[3 * k] = f * (c * x - t * z);
      place[3 * k + 2] = f * (c * z + t * x);
      cup[3 * k] = c * ox - t * oz;
      cup[3 * k + 2] = c * oz + t * ox;
    }
  }
  hang(i, cup) {
    super.hang(i, cup);
    for (let k = 0; k < 0.3 * knots; k++) {
      const a = wind(i, k / (knots - 1)),
        c = cos(a),
        t = sin(a),
        x = cup[3 * k],
        z = cup[3 * k + 2];
      cup[3 * k] = c * x - t * z;
      cup[3 * k + 2] = c * z + t * x;
    }
  }
  // e: 0 to 1. What has not yet found its place on the clay is a coil at the
  // front, as thick as it will be: nothing grows, it only unrolls.
  pour(place, cup, wide, e) {
    const { place2, cup2, wide2 } = this;
    const out = smooth(0, 0.34, e),
      front = 0.13 + 0.87 * smooth(0.16, 1, e) ** 1.15,
      x = front * (knots - 1),
      i = min(knots - 2, Math.floor(x)),
      f = x - i;
    const at = (list, j) => mix(list[3 * i + j], list[3 * i + 3 + j], f);
    // The frame of the coil: the way the arm goes here, and away from the clay.
    const m = max(0, i - 2),
      n = min(knots - 1, i + 3);
    let tx = place2[3 * n] - place2[3 * m],
      ty = place2[3 * n + 1] - place2[3 * m + 1],
      tz = place2[3 * n + 2] - place2[3 * m + 2];
    const lt = 1 / max(1e-6, hypot(tx, ty, tz));
    tx *= lt;
    ty *= lt;
    tz *= lt;
    const px = at(place2, 0),
      py = at(place2, 1),
      pz = at(place2, 2);
    const la = 1 / max(0.05, hypot(px, pz));
    let nx = px * la,
      ny = 0.35,
      nz = pz * la;
    const d = nx * tx + ny * ty + nz * tz;
    nx -= d * tx;
    ny -= d * ty;
    nz -= d * tz;
    const ln = 1 / max(1e-6, hypot(nx, ny, nz));
    nx *= ln;
    ny *= ln;
    nz *= ln;
    // Length of one step of the arm along its course.
    let step = 0;
    for (let k = i; k < knots - 1; k++)
      step += hypot(
        place2[3 * k + 3] - place2[3 * k],
        place2[3 * k + 4] - place2[3 * k + 1],
        place2[3 * k + 5] - place2[3 * k + 2],
      );
    step /= max(1, knots - 1 - i);
    const rest = (1 - front) * (knots - 1) * step;
    // Tighter while it comes through the neck. The windings share the space.
    const size = mix(0.45, 1, out),
      r0 = min(0.3, 0.05 + 0.155 * Math.sqrt(rest)) * size,
      turns = rest / (PI * 1.25 * max(0.02, r0 / size));
    const starts = smooth(0, 0.12, e),
      sink = 0.75 * (1 - out);
    for (let k = 0; k < knots; k++) {
      const over = k - x;
      let q0, q1, q2, c0, c1, c2;
      if (over <= 0) {
        q0 = place2[3 * k];
        q1 = place2[3 * k + 1];
        q2 = place2[3 * k + 2];
        c0 = cup2[3 * k];
        c1 = cup2[3 * k + 1];
        c2 = cup2[3 * k + 2];
      } else {
        // Radius falls to a quarter; the angle follows from the length used up.
        const v = over / max(1e-6, knots - 1 - x),
          r = r0 * (1 - 0.75 * v),
          a = (2 * PI * turns * -Math.log(1 - 0.75 * v)) / 1.386;
        const s = sin(a) * r,
          h = r0 - cos(a) * r;
        q0 = px + tx * s + nx * h;
        q1 = py + ty * s + ny * h;
        q2 = pz + tz * s + nz * h;
        // The cups are inside the coil.
        const ca = cos(a),
          sa = sin(a);
        const g = smooth(0, 6, over);
        c0 = mix(at(cup2, 0), nx * ca - tx * sa, g);
        c1 = mix(at(cup2, 1), ny * ca - ty * sa, g);
        c2 = mix(at(cup2, 2), nz * ca - tz * sa, g);
      }
      // Through the neck, all of it narrow and low.
      const slim = mix(0.4, 1, out);
      place[3 * k] = mix(place[3 * k], q0 * slim, starts);
      place[3 * k + 1] = mix(place[3 * k + 1], q1 - sink, starts);
      place[3 * k + 2] = mix(place[3 * k + 2], q2 * slim, starts);
      cup[3 * k] = mix(cup[3 * k], c0, starts);
      cup[3 * k + 1] = mix(cup[3 * k + 1], c1, starts);
      cup[3 * k + 2] = mix(cup[3 * k + 2], c2, starts);
      wide[k] = mix(wide[k], wide2[k] * mix(0.55, 1, out), starts);
    }
  }
}
