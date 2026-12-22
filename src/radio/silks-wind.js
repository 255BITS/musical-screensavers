import { TAU, clamp, mix, smooth } from '../random.js';

// The ribbons as numbers: for every step along each one a point of its middle
// and the half width that leads to its hem.
export const ribbons = 40,
  steps = 160;
const { sin, cos, hypot, sqrt, max, min, abs, floor, atan2, PI } = Math;

export class Winding {
  constructor() {
    this.at = new Float32Array(ribbons * steps * 3);
    this.wide = new Float32Array(ribbons * steps * 3);
    // 1 where a ribbon is wound round something and has an inside.
    this.round = new Float32Array(ribbons);
    // 0 for those that only stream past, far behind.
    this.part = new Float32Array(ribbons);
    // The same two for every step, once a ribbon is under way.
    this.on = new Float32Array(ribbons * steps);
    this.near = new Float32Array(ribbons * steps);
    // 1 is undyed silk, 0 the dye at `tone` of the scene's three.
    this.pale = new Float32Array(ribbons);
    this.tone = new Float32Array(ribbons);
  }
  // Nothing is under way.
  still() {
    for (let i = 0; i < this.on.length; i++) {
      const k = floor(i / steps);
      this.on[i] = this.round[k];
      this.near[i] = this.part[k];
    }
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
  const pitch = (abs(till - from) / turns / starts / 2) * cover;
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

// From one figure to the next. A ribbon never changes its shape in the air: it
// runs along its own length like a train. Its front leaves the crown of the old
// figure, sweeps once round the stage and winds up the new one from the foot,
// while its end is still coming off the old one.
export const change = 5.4;
const late = 2.5;
const reach = 0.24;
const axis = -0.3; // of the sweep, on z
const p = [0, 0, 0],
  t = [0, 0, 0];

// Ribbon k of n that take part goes off in its turn, those at the foot first.
export const gone = (k, n, age) => {
  const x = clamp((age - (late * min(k, n)) / n) / (change - late));
  return x * x * x * (x * (6 * x - 15) + 10);
};

// Where the middle and the half width of a wound ribbon are at u from 0 to 1.
function along(from, k, u, at, wide) {
  const x = clamp(u) * (steps - 1),
    i = min(steps - 2, floor(x)),
    f = x - i,
    o = 3 * (k * steps + i);
  for (let j = 0; j < 3; j++) {
    at[j] = from.at[o + j] * (1 - f) + from.at[o + j + 3] * f;
    wide[j] = from.wide[o + j] * (1 - f) + from.wide[o + j + 3] * f;
  }
}
const slope = (from, k, u) => {
  const p = [0, 0, 0],
    q = [0, 0, 0];
  along(from, k, u ? 1 - 2 / steps : 0, p, b);
  along(from, k, u ? 1 : 2 / steps, q, b);
  const d = q.map((x, i) => x - p[i]),
    l = hypot(...d) || 1;
  return d.map((x) => x / l);
};
// The two directions across a ribbon that runs along t.
function across(t, u, v) {
  // Level ground is no help to a ribbon that goes straight up.
  const x = t[1] * t[1] > 0.9 ? 1 : 0,
    y = 1 - x;
  const dot = x * t[0] + y * t[1];
  u[0] = x - dot * t[0];
  u[1] = y - dot * t[1];
  u[2] = -dot * t[2];
  const l = hypot(...u) || 1;
  for (let j = 0; j < 3; j++) u[j] /= l;
  v[0] = t[1] * u[2] - t[2] * u[1];
  v[1] = t[2] * u[0] - t[0] * u[2];
  v[2] = t[0] * u[1] - t[1] * u[0];
}

const u = [0, 0, 0],
  v = [0, 0, 0],
  bridge = 72;
const sweep = { at: new Float32Array(3 * bridge), wide: new Float32Array(3 * bridge) };
// The way through the air, from the end of one winding to the start of the next.
function cross(from, to, k) {
  const start = [0, 0, 0],
    end = [0, 0, 0],
    wa = [0, 0, 0],
    wb = [0, 0, 0];
  along(from, k, 1, start, wa);
  along(to, k, 0, end, wb);
  const ta = slope(from, k, 1),
    tb = slope(to, k, 0);
  // Near the floor it comes and goes level, or it would have to fold.
  ta[1] *= smooth(0.2, 1.6, start[1]);
  tb[1] *= smooth(0.2, 1.6, end[1]);
  const r0 = hypot(start[0], start[2] - axis),
    r1 = hypot(end[0], end[2] - axis),
    a0 = atan2(start[2] - axis, start[0]),
    a1 = atan2(end[2] - axis, end[0]);
  // Always round the back first, so nothing comes too near to us.
  let turn = (((a1 - a0) % TAU) - TAU) % TAU || -TAU;
  if (turn > (-0.75 * TAU) / 2) turn -= TAU;
  // In the air all keep to one ring road, each in a lane above the last, and so
  // they look like the turns of a single ribbon that climbs as the figure grows.
  const lane = 1.75 + 2.7 * (k / ribbons),
    ring = 2.85 - 0.5 * (k / ribbons) - 0.13 * (k % 4);
  let long = 0;
  const { at, wide } = sweep;
  for (let i = 0; i < bridge; i++) {
    const s = i / (bridge - 1),
      e = 0.35 * s + 0.65 * s * s * (3 - 2 * s),
      up = smooth(0, 0.42, s),
      down = smooth(1, 0.58, s);
    // From far off it comes in quickly.
    const r =
        ring + (r0 - ring) * (1 - up) ** (r0 > 6 ? 2 : 1) + (r1 - ring) * (1 - down) ** (r1 > 6 ? 2 : 1),
      a = a0 + turn * e;
    p[0] = r * cos(a);
    p[1] = lane + (start[1] - lane) * (1 - up) + (end[1] - lane) * (1 - down);
    p[2] = axis + 0.85 * r * sin(a);
    // Leave and arrive in the direction of the windings.
    const h = 1 - smooth(0, reach, s),
      g = smooth(1 - reach, 1, s);
    for (let j = 0; j < 3; j++) {
      p[j] += h * (start[j] + 6 * s * ta[j] - p[j]);
      p[j] += g * (end[j] - 6 * (1 - s) * tb[j] - p[j]);
      at[3 * i + j] = j === 1 ? max(0.12, p[1]) : p[j];
    }
    if (i) long += hypot(p[0] - at[3 * i - 3], p[1] - at[3 * i - 2], p[2] - at[3 * i - 1]);
  }
  // It stands on edge while it is on the ring, and turns to that at either end.
  const lean = (t, w) => {
    across(t, u, v);
    return atan2(w[0] * v[0] + w[1] * v[1] + w[2] * v[2], w[0] * u[0] + w[1] * u[1] + w[2] * u[2]);
  };
  let f0 = 0,
    f1 = 0,
    level = 0;
  const big0 = hypot(...wa),
    big1 = hypot(...wb);
  for (let i = 0; i < bridge; i++) {
    const n = 3 * min(bridge - 1, i + 1),
      m = 3 * max(0, i - 1);
    for (let j = 0; j < 3; j++) t[j] = at[n + j] - at[m + j];
    const l = hypot(...t) || 1;
    for (let j = 0; j < 3; j++) t[j] /= l;
    if (!i) {
      f0 = lean(t, wa);
      const o = 3 * (bridge - 1);
      f1 = lean(
        [0, 1, 2].map((j) => (at[o + j] - at[o - 3 + j]) / 1),
        wb
      );
      level = PI * Math.round(f0 / PI);
      f1 -= TAU * Math.round((f1 - level) / TAU);
    }
    across(t, u, v);
    const s = i / (bridge - 1),
      f = level + (f0 - level) * smooth(0.38, 0, s) + (f1 - level) * smooth(0.62, 1, s),
      big = (big0 + (big1 - big0) * s) * (1 - sin(PI * s) ** 2) + 0.1 * sin(PI * s) ** 2;
    for (let j = 0; j < 3; j++) wide[3 * i + j] = big * (cos(f) * u[j] + sin(f) * v[j]);
  }
  return long;
}
const length = (from, k) => {
  let sum = 0;
  for (let i = 6; i < steps; i += 6) {
    const o = 3 * (k * steps + i);
    sum += hypot(
      from.at[o] - from.at[o - 18],
      from.at[o + 1] - from.at[o - 17],
      from.at[o + 2] - from.at[o - 16]
    );
  }
  return sum;
};

export function slide(from, to, out, k, g) {
  const own = max(3, 0.5 * (length(from, k) + length(to, k))),
    air = clamp(cross(from, to, k) / own, 0.6, 2.4);
  const wide = [0, 0, 0],
    at = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const s = i / (steps - 1) + g * (1 + air),
      o = 3 * (k * steps + i),
      n = k * steps + i;
    if (s <= 1) {
      along(from, k, s, at, wide);
      out.on[n] = from.round[k];
      out.near[n] = from.part[k];
    } else if (s >= 1 + air) {
      along(to, k, s - 1 - air, at, wide);
      out.on[n] = to.round[k];
      out.near[n] = to.part[k];
    } else {
      const f = (s - 1) / air,
        x = f * (bridge - 1),
        j = min(bridge - 2, floor(x)),
        e = x - j;
      for (let m = 0; m < 3; m++) {
        at[m] = sweep.at[3 * j + m] * (1 - e) + sweep.at[3 * j + 3 + m] * e;
        wide[m] = sweep.wide[3 * j + m] * (1 - e) + sweep.wide[3 * j + 3 + m] * e;
      }
      out.on[n] = mix(from.round[k], to.round[k], f) * abs(2 * f - 1) ** 6;
      out.near[n] = mix(from.part[k], to.part[k], smooth(0, 1, f));
    }
    // While it travels its ends are cut to a point.
    const m = i / (steps - 1),
      thin = mix(1, smooth(0, 0.09, min(m, 1 - m)), smooth(0, 0.12, g) * smooth(1, 0.88, g));
    for (let j = 0; j < 3; j++) {
      out.at[o + j] = at[j];
      out.wide[o + j] = wide[j] * thin;
    }
  }
  out.dye(k, mix(from.pale[k], to.pale[k], g), mix(from.tone[k], to.tone[k], g));
}
