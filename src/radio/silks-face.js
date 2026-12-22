import { TAU, clamp, mix, smooth } from '../random.js';
import { hang, steps, wind } from './silks-wind.js';
import { Spring, rest } from './silks-shapes.js';
import { cut, egg, join, rod } from './sculpt.js';

// A woman's head, larger than the stage, wound of one peel with nobody inside.
// She is modeled as a solid first: x to her left, y up, z ahead. The peel is laid
// on that solid once, in the wings, and only turned after that.
const { sin, cos, max, min, hypot, acos, PI } = Math;
export const FACE = 1.55;

function bust(x, y, z) {
  x = Math.abs(x);
  let d = egg(x, y, z, 0, 0.4, -0.12, 0.68, 0.76, 0.84);
  // The oval of the face, narrow at the chin.
  d = join(d, egg(x, y, z, 0, 0.12, 0.14, 0.53, 0.8, 0.56), 0.16);
  d = join(d, rod(x, y, z, [0.41, -0.2, 0.0], [0.13, -0.58, 0.5], 0.15, 0.1), 0.2);
  d = join(d, egg(x, y, z, 0, -0.6, 0.56, 0.13, 0.12, 0.13), 0.14);
  d = join(d, egg(x, y, z, 0.35, -0.02, 0.44, 0.17, 0.14, 0.16), 0.16);
  // A long neck, its two tendons, and the slope of the shoulders.
  if (y < 0.1) {
    d = join(d, rod(x, y, z, [0, -0.4, -0.24], [0, -1.5, -0.2], 0.27, 0.28), 0.14);
    d = join(d, rod(x, y, z, [0.36, -0.2, -0.22], [0.07, -1.5, 0.1], 0.06, 0.06), 0.14);
    d = join(d, rod(x, y, z, [0.0, -1.95, -0.2], [1.0, -2.05, -0.22], 0.4, 0.26), 0.34);
  }
  if (z > 0.2 && y > -0.75 && y < 0.65) {
    d = cut(d, egg(x, y, z, 0.255, 0.19, 0.83, 0.17, 0.095, 0.2), 0.12);
    d = join(d, rod(x, y, z, [0.13, 0.36, 0.63], [0.4, 0.35, 0.47], 0.05, 0.03), 0.1);
    // Lids that are shut, a little fuller above.
    d = join(d, egg(x, y, z, 0.262, 0.165, 0.535, 0.135, 0.09, 0.125), 0.035);
    d = cut(d, rod(x, y, z, [0.13, 0.15, 0.69], [0.26, 0.1, 0.685], 0.012), 0.02);
    d = cut(d, rod(x, y, z, [0.26, 0.1, 0.685], [0.4, 0.165, 0.6], 0.012), 0.02);
    // The nose, straight and fine.
    d = join(d, rod(x, y, z, [0, 0.33, 0.64], [0, -0.05, 0.86], 0.042, 0.048), 0.12);
    d = join(d, egg(x, y, z, 0, -0.065, 0.865, 0.062, 0.052, 0.066), 0.05);
    d = join(d, egg(x, y, z, 0.068, -0.09, 0.785, 0.042, 0.038, 0.06), 0.035);
    // The mouth.
    d = join(d, egg(x, y, z, 0, -0.34, 0.54, 0.22, 0.2, 0.18), 0.12);
    d = join(d, rod(x, y, z, [0.03, -0.305, 0.735], [0.19, -0.34, 0.62], 0.05, 0.014), 0.03);
    d = join(d, rod(x, y, z, [0, -0.385, 0.725], [0.15, -0.365, 0.64], 0.064, 0.02), 0.03);
    d = cut(d, rod(x, y, z, [0, -0.345, 0.79], [0.18, -0.345, 0.665], 0.012), 0.02);
    d = cut(d, egg(x, y, z, 0, -0.475, 0.72, 0.12, 0.035, 0.05), 0.07);
  }
  return d;
}
// How far the skin is from a point inside, in one direction.
function skin(o, dx, dy, dz) {
  let r = 1.45;
  for (let i = 0; i < 26; i++) {
    const d = bust(o[0] + r * dx, o[1] + r * dy, o[2] + r * dz);
    r -= 0.8 * d;
    if (d < 0.0015 || r < 0.05) break;
  }
  return max(0.05, r);
}
const inner = [0, 0, 0];
function headAt(v, angle, out) {
  // Every turn of the peel dips a little toward the face.
  const c = cos(angle),
    s = sin(angle);
  inner[1] = mix(-1.72, 1.2, v) - 0.07 * s;
  inner[2] = -0.16 * smooth(0.1, -0.7, inner[1]);
  const r = skin(inner, c, 0, s);
  out[0] = r * c;
  out[1] = inner[1];
  out[2] = inner[2] + r * s;
}

const bands = 16,
  locks = 20,
  tight = 100;
const heart = [0, 0.3, -0.12],
  knot = [0, 0.02, -1.13];
const wing = [0, 0, 0];

// From behind one ear over the temple and the forehead to the other, h -1 to 1.
function hairline(h) {
  const side = Math.abs(h),
    a = side * 2.02;
  return [Math.sign(h) * sin(a) * 0.74, mix(0.86, -0.32, side ** 1.8), 0.72 * cos(a) - 0.02];
}

export class Face {
  constructor(design) {
    this.hand = design[4] < 0 ? -1 : 1;
    this.peel = {
      at: new Float32Array(bands * steps * 3),
      wide: new Float32Array(bands * steps * 3),
      round: [],
      part: [],
    };
    this.hair = { at: new Float32Array(locks * tight * 3), wide: new Float32Array(locks * tight * 3) };
    this.kept = 0;
    this.yaw = 0;
    this.high = 2.32;
    this.gap = new Spring([1], 20);
  }
  // The face gets most of the steps, for it has the most to tell.
  prepare() {
    const n = this.kept;
    if (n > bands + locks) return true;
    if (n < bands) {
      const even = (v, angle, out) => headAt(v, angle - 0.5 * cos(angle), out);
      wind(this.peel, n, even, {
        turns: 2.3,
        from: 0.06,
        till: 0.93,
        phase: (TAU * n) / bands,
        starts: bands,
        cover: 0.965,
      });
    } else if (n < bands + locks) this.comb(n - bands);
    else this.plait();
    return ++this.kept > bands + locks;
  }
  // A lock of hair: from the hairline over the skull to the knot behind.
  comb(i) {
    const from = hairline((i / (locks - 1)) * 2 - 1);
    const unit = (p) => {
      const d = p.map((x, j) => x - heart[j]),
        l = hypot(...d);
      return d.map((x) => x / l);
    };
    const p = unit(from),
      q = unit(knot),
      arc = acos(clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1));
    const cross = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
      l = hypot(...cross) || 1;
    for (let k = 0; k < tight; k++) {
      const s = k / (tight - 1),
        e = arc * s;
      const put = (offset) => {
        const d = p.map(
          (x, j) =>
            (x * sin(arc - e) + q[j] * sin(e)) / sin(arc) +
            (cross[j] / l) * (offset + 0.05 * sin(PI * s) * sin(3 * s + i)),
        );
        const m = hypot(...d);
        for (let j = 0; j < 3; j++) d[j] /= m;
        const r = skin(heart, ...d) + 0.05 + 0.06 * sin(PI * min(1, 1.6 * s)) + 0.012 * (i % 2);
        return d.map((x, j) => heart[j] + r * x);
      };
      const wide = 0.13 * smooth(-0.4, 0.12, s) * (1 - 0.72 * smooth(0.45, 1, s));
      const c = put(wide),
        d = put(-wide);
      for (let j = 0; j < 3; j++) {
        this.hair.at[3 * (i * tight + k) + j] = 0.5 * (c[j] + d[j]);
        this.hair.wide[3 * (i * tight + k) + j] = 0.5 * (c[j] - d[j]);
      }
    }
  }
  // Two ribbons twisted along the hairline.
  plait() {
    this.crown = { at: new Float32Array(2 * steps * 3), wide: new Float32Array(2 * steps * 3) };
    const seat = (h) => {
      const d = hairline(h).map((x, j) => x - heart[j]),
        l = hypot(...d),
        r = skin(heart, d[0] / l, d[1] / l, d[2] / l) + 0.07;
      return [d.map((x, j) => heart[j] + (r * x) / l), d.map((x) => x / l)];
    };
    for (let i = 0; i < steps; i++) {
      const s = i / (steps - 1),
        h = 2 * s - 1;
      const [p, out] = seat(1.04 * h),
        [q] = seat(1.04 * h + 0.01);
      const t = q.map((x, j) => x - p[j]),
        l = hypot(...t);
      const side = [
        t[1] * out[2] - t[2] * out[1],
        t[2] * out[0] - t[0] * out[2],
        t[0] * out[1] - t[1] * out[0],
      ];
      for (let k = 0; k < 2; k++) {
        const a = 11 * PI * s + PI * k,
          o = 3 * (k * steps + i),
          thin = smooth(0, 0.05, s) * smooth(1, 0.95, s);
        for (let j = 0; j < 3; j++) {
          const n = side[j] / l;
          this.crown.at[o + j] = p[j] + 0.045 * (cos(a) * n + sin(a) * out[j]);
          this.crown.wide[o + j] = 0.08 * thin * (cos(a + 1.2) * n + 0.5 * sin(a + 1.2) * out[j]);
        }
      }
    }
  }
  step(dt, { hit }) {
    this.gap.step(dt, [1 - 0.28 * hit]);
  }
  draw(to, s) {
    while (!this.prepare());
    const { t, f } = s;
    const wide = this.gap.read(f)[0],
      size = FACE,
      y0 = 2.32 + 0.04 * sin(0.7 * t),
      yaw = this.hand * (0.62 + 0.42 * sin(0.33 * t + 0.6)),
      cy = cos(yaw),
      sy = sin(yaw);
    this.yaw = yaw;
    this.high = y0;
    const stand = (from, i, p, w, k, open) => {
      const o = 3 * i;
      const [x, y, z] = [from.at[o], from.at[o + 1], from.at[o + 2]],
        [a, b, c] = [from.wide[o], from.wide[o + 1], from.wide[o + 2]];
      p[k] = size * (x * cy + z * sy);
      p[k + 1] = y0 + size * y;
      p[k + 2] = size * (z * cy - x * sy) - 0.8;
      w[k] = size * open * (a * cy + c * sy);
      w[k + 1] = size * open * b;
      w[k + 2] = size * open * (c * cy - a * sy);
    };
    for (let i = 0; i < bands * steps; i++) stand(this.peel, i, to.at, to.wide, 3 * i, wide);
    let k = 0;
    for (; k < bands; k++) {
      to.round[k] = to.part[k] = 1;
      to.dye(k, 0.78, 0.94);
    }
    // Half the locks go round the knot, the others stream from it.
    const bun = [size * (knot[2] - 0.2) * sy, y0 + size * knot[1], size * (knot[2] - 0.2) * cy - 0.8];
    for (let i = 0; i < locks; i++, k++) {
      const free = i % 2,
        long = 3.6 + 1.3 * sin(i * 2.4);
      to.dye(k, 0, 0.06 + (0.9 * i) / (locks - 1));
      const share = free ? 0.45 : 0.6;
      hang(to, k, (q, p, w) => {
        const on = min(tight - 1, (q / share) * (tight - 1));
        const g = min(tight - 2, Math.floor(on)),
          u = on - g;
        stand(this.hair, i * tight + g, p, w, 0, 1);
        const px = p[0],
          py = p[1],
          pz = p[2],
          wx = w[0],
          wy = w[1],
          wz = w[2];
        stand(this.hair, i * tight + g + 1, p, w, 0, 1);
        p[0] = mix(px, p[0], u);
        p[1] = mix(py, p[1], u);
        p[2] = mix(pz, p[2], u);
        w[0] = mix(wx, w[0], u);
        w[1] = mix(wy, w[1], u);
        w[2] = mix(wz, w[2], u);
        if (q <= share) return;
        const e = (q - share) / (1 - share),
          join_ = smooth(0, 0.16, e);
        const o = [p[0], p[1], p[2]],
          h = [w[0], w[1], w[2]];
        if (free) {
          const wave = sin(5 * e - 2.1 * t + i * 0.45);
          wing[0] = bun[0] - this.hand * long * e + 0.16 * wave * e;
          wing[1] = max(
            0.15,
            bun[1] + 0.035 * (i - 10) + (1.0 * sin(2 * e + 0.03 * i) - 1.2 * e) * e + 0.4 * wave * e,
          );
          wing[2] = bun[2] - 0.7 * e + 0.25 * e * cos(4 * e - 1.7 * t + 0.6 * i) - 0.15;
          const broad = 0.2 * smooth(0, 0.3, e) * (1 - 0.7 * e * e) * smooth(1, 0.86, e) + 0.04 * (1 - e);
          w[0] = 0.2 * broad;
          w[1] = broad * cos(0.8 * wave);
          w[2] = broad * sin(0.8 * wave + 0.3);
        } else {
          // A ball of wound silk.
          const a = 2.4 * i + 2.2 * TAU * e,
            tilt = 1.1 * i,
            r = 0.4 * (1 + 0.006 * i);
          const x = r * cos(a),
            y = r * sin(a) * cos(tilt),
            z = r * sin(a) * sin(tilt);
          wing[0] = bun[0] + x;
          wing[1] = bun[1] + y;
          wing[2] = bun[2] + z;
          w[0] = 0;
          w[1] = -0.085 * sin(tilt);
          w[2] = 0.085 * cos(tilt);
        }
        for (let j = 0; j < 3; j++) {
          p[j] = mix(o[j], wing[j], join_);
          w[j] = mix(h[j], w[j], join_);
        }
      });
    }
    for (let i = 0; i < 2; i++, k++) {
      to.round[k] = 0;
      to.part[k] = 1;
      to.dye(k, 0.25 * i, 0.98 - 0.9 * i);
      for (let j = 0; j < steps; j++)
        stand(this.crown, i * steps + j, to.at, to.wide, 3 * (k * steps + j), 1);
    }
    rest(to, k, s);
    return { lantern: [0, y0 + 0.15, -0.95], centre: [0, y0 - 0.1, -0.8], radius: 1.75, many: k };
  }
}
