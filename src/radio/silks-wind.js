import { TAU, clamp, mix, smooth } from '../random.js';

// The ribbons as numbers: for every step along each one a point of its middle
// and the half width that leads to its hem.
export const ribbons = 40,
  steps = 160;
const { sin, cos, hypot, sqrt, max } = Math;

export class Winding {
  constructor() {
    this.at = new Float32Array(ribbons * steps * 3);
    this.wide = new Float32Array(ribbons * steps * 3);
    // 1 where a ribbon is wound round something and has an inside.
    this.round = new Float32Array(ribbons);
    // 0 for those that only stream past, far behind.
    this.part = new Float32Array(ribbons);
    // 1 is undyed silk, 0 the dye at `tone` of the scene's three.
    this.pale = new Float32Array(ribbons);
    this.tone = new Float32Array(ribbons);
  }
  dye(k, pale, tone) {
    this.pale[k] = pale;
    this.tone[k] = tone;
  }
}

const a = [0, 0, 0],
  b = [0, 0, 0];

// Wind ribbon k round a surface: surface(v, angle, out) with v from 0 to 1.
// The half width is turned so that way x width points out of it. With `starts` ribbons side by side `cover` tells how much of it they hide.
export function wind(
  to,
  k,
  surface,
  { turns = 5, phase = 0, from = 0, till = 1, starts = 1, cover = 0.78, hand = 1 }
) {
  const pitch = ((till - from) / turns / starts / 2) * cover;
  let o = 3 * k * steps;
  for (let i = 0; i < steps; i++, o += 3) {
    const s = i / (steps - 1),
      v = from + (till - from) * s,
      angle = hand * (phase + turns * TAU * s);
    surface(clamp(v - pitch), angle, a);
    surface(clamp(v + pitch), angle, b);
    for (let j = 0; j < 3; j++) {
      to.at[o + j] = 0.5 * (a[j] + b[j]);
      to.wide[o + j] = 0.5 * hand * (a[j] - b[j]);
    }
  }
  to.round[k] = 1;
  to.part[k] = 1;
}

// Let ribbon k hang free: path(s, middle, half width).
export function hang(to, k, path) {
  let o = 3 * k * steps;
  for (let i = 0; i < steps; i++, o += 3) {
    path(i / (steps - 1), a, b);
    for (let j = 0; j < 3; j++) {
      to.at[o + j] = a[j];
      to.wide[o + j] = b[j];
    }
  }
  to.round[k] = 0;
  to.part[k] = 1;
}

// A limb is a smooth tube through a few joints. Each ring of it is an ellipse.
const rings = 25;
export class Limb {
  // Each row: where along the limb (0..1), radius to the side, radius to the front.
  constructor(profile) {
    this.radii = new Float32Array(rings * 2);
    for (let i = 0; i < rings; i++) {
      const v = i / (rings - 1);
      let j = 0;
      while (j < profile.length - 2 && profile[j + 1][0] < v) j++;
      const p = profile[j],
        q = profile[j + 1],
        u = clamp((v - p[0]) / (q[0] - p[0])),
        e = u * u * (3 - 2 * u);
      this.radii[2 * i] = p[1] + (q[1] - p[1]) * e;
      this.radii[2 * i + 1] = p[2] + (q[2] - p[2]) * e;
    }
    this.frame = new Float32Array(rings * 9);
    this.surface = (v, angle, out) => {
      const f = clamp(v) * (rings - 1),
        i = Math.min(rings - 2, Math.floor(f)),
        u = f - i,
        o = 9 * i,
        c = cos(angle) * (this.radii[2 * i] * (1 - u) + this.radii[2 * i + 2] * u),
        s = sin(angle) * (this.radii[2 * i + 1] * (1 - u) + this.radii[2 * i + 3] * u),
        { frame } = this;
      for (let j = 0; j < 3; j++) {
        const p = o + j;
        out[j] =
          frame[p] * (1 - u) +
          frame[p + 9] * u +
          c * (frame[p + 3] * (1 - u) + frame[p + 12] * u) +
          s * (frame[p + 6] * (1 - u) + frame[p + 15] * u);
      }
    };
  }
  // Joints with their share of the length, and the way the limb faces.
  set(joints, front) {
    const { frame } = this,
      n = joints.length - 1;
    for (let i = 0; i < rings; i++) {
      const f = (i / (rings - 1)) * n,
        j = Math.min(n - 1, Math.floor(f)),
        u = f - j;
      const p0 = joints[max(0, j - 1)],
        p1 = joints[j],
        p2 = joints[j + 1],
        p3 = joints[Math.min(n, j + 2)];
      for (let m = 0; m < 3; m++) {
        const d1 = 0.36 * (p2[m] - p0[m]),
          d2 = 0.36 * (p3[m] - p1[m]);
        frame[9 * i + m] =
          p1[m] * (1 + u * u * (2 * u - 3)) +
          p2[m] * u * u * (3 - 2 * u) +
          d1 * u * (1 - u) * (1 - u) -
          d2 * u * u * (1 - u);
      }
    }
    for (let i = 0; i < rings; i++) {
      const p = 9 * max(0, i - 1),
        q = 9 * Math.min(rings - 1, i + 1),
        o = 9 * i;
      const x = frame[q] - frame[p],
        y = frame[q + 1] - frame[p + 1],
        z = frame[q + 2] - frame[p + 2];
      // side = along x front, ahead = side x along
      let sx = y * front[2] - z * front[1],
        sy = z * front[0] - x * front[2],
        sz = x * front[1] - y * front[0];
      const l = hypot(sx, sy, sz) || 1;
      sx /= l;
      sy /= l;
      sz /= l;
      const m = hypot(x, y, z) || 1;
      frame[o + 3] = sx;
      frame[o + 4] = sy;
      frame[o + 5] = sz;
      frame[o + 6] = (sy * z - sz * y) / m;
      frame[o + 7] = (sz * x - sx * z) / m;
      frame[o + 8] = (sx * y - sy * x) / m;
    }
  }
  point(v, out = [0, 0, 0]) {
    const o = 9 * Math.round(clamp(v) * (rings - 1));
    for (let j = 0; j < 3; j++) out[j] = this.frame[o + j];
    return out;
  }
}

// Knee or elbow: two bones from a to b that bend toward a hint.
export function bend(p, q, one, two, hint) {
  const d = [0, 1, 2].map((i) => q[i] - p[i]);
  const far = hypot(...d) || 1e-6,
    reach = Math.min(far, 0.995 * (one + two));
  const along = (reach * reach + one * one - two * two) / (2 * reach),
    out = sqrt(max(0, one * one - along * along));
  const dir = d.map((x) => x / far),
    dot = dir.reduce((sum, x, i) => sum + x * hint[i], 0);
  const side = hint.map((x, i) => x - dot * dir[i]),
    l = hypot(...side) || 1;
  return {
    joint: p.map((x, i) => x + dir[i] * along + (side[i] / l) * out),
    end: p.map((x, i) => x + dir[i] * reach),
  };
}

// From one figure to the next by way of a third. One end of a ribbon goes
// first and pulls the rest behind it. The answer is left in `to`.
export const change = 3.5;
export function tie(from, by, to, k, age) {
  const late = 0.72 * ((k * 0.618) % 1),
    { at, wide } = to;
  for (let i = 0, o = 3 * k * steps; i < steps; i++, o += 3) {
    const v = smooth(0, 1, (age - late - (0.8 * i) / steps) / (change - 1.2));
    const p = (1 - v) * (1 - v),
      q = 2 * v * (1 - v),
      r = v * v;
    for (let j = o; j < o + 3; j++) {
      at[j] = p * from.at[j] + q * by.at[j] + r * at[j];
      wide[j] = p * from.wide[j] + q * by.wide[j] + r * wide[j];
    }
  }
  const u = smooth(0.5, 2.4, age);
  to.round[k] = mix(from.round[k], to.round[k], smooth(1, change, age));
  to.part[k] = mix(from.part[k], to.part[k], smooth(0.2, 1.6, age));
  to.dye(k, mix(from.pale[k], to.pale[k], u), mix(from.tone[k], to.tone[k], u));
}
