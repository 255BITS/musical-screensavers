// One ribbon, as a list of places. For every step a point of its middle and the half width
// that leads to its hem; how loose it hangs; what it belongs to; its dye.
import { TAU, clamp, mix, smooth } from '../random.js';

const { sin, cos, hypot, max, min, floor, atan2, PI } = Math;
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a) => {
  const l = hypot(...a) || 1;
  return a.map((x) => x / l);
};
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// A smooth line through points, u from 0 to 1.
export function through(points, u) {
  const n = points.length - 1,
    x = clamp(u) * n,
    i = min(n - 1, floor(x)),
    f = x - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[clamp(i + k, 0, n)]);
  return b.map(
    (v, k) =>
      v +
      0.5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + f * (3 * (v - c[k]) + d[k] - a[k]))),
  );
}

// A limb: a tube through joints. profile rows: how far along, radius to the side, radius
// to the front; front is the way it faces.
export class Limb {
  constructor(joints, profile, front = [0, 0, 1]) {
    Object.assign(this, { joints, profile, front });
  }
  frame(v) {
    const c = through(this.joints, v),
      t = unit(less(through(this.joints, min(1, v + 0.02)), through(this.joints, max(0, v - 0.02)))),
      side = unit(cross(t, this.front));
    return { c, side, ahead: cross(side, t) };
  }
  size(v) {
    const { profile } = this;
    let i = 0;
    while (i < profile.length - 2 && profile[i + 1][0] < v) i++;
    const k = smooth(profile[i][0], profile[i + 1][0], v);
    return [1, 2].map((j) => mix(profile[i][j], profile[i + 1][j], k));
  }
  at(v, angle) {
    const { c, side, ahead } = this.frame(clamp(v)),
      [a, b] = this.size(clamp(v));
    return { p: add(add(c, side, a * cos(angle)), ahead, b * sin(angle)), c };
  }
}

export class Path {
  constructor() {
    this.at = [];
    this.wide = [];
    // Loose 0..1, which joint it hangs on, wound 0..1, how much it turns with the joint, and
    // how high its middle stands over its hems.
    this.kind = [];
    // Tone of the dye, and how pale.
    this.dye = [];
    this.tint = [0.5, 0];
  }
  get size() {
    return this.at.length;
  }
  push(p, w, wound = 0, loose = 0, cup = 0.1) {
    this.at.push(p);
    this.wide.push(w);
    this.kind.push([loose, 0, wound, 0, cup]);
    this.dye.push(this.tint);
  }
  dyed(tone, pale = 0) {
    this.tint = [tone, pale];
    return this;
  }
  // All from there on hangs on a joint: not yet at near, wholly at far from its pivot.
  tie(start, joint, pivot, near, far) {
    for (let i = start; i < this.size; i++) {
      this.kind[i][1] = joint;
      this.kind[i][3] = smooth(near, far, lengthOf(this.at[i], pivot));
    }
  }
  // Wound round a surface from v = from to till. surface(v, angle) gives a point and the
  // middle it goes round.
  coil(
    surface,
    turns,
    per,
    { from = 0, till = 1, phase = 0, cover = 1.14, hand = 1, lap = 0.1, dye = null } = {},
  ) {
    const n = Math.round(turns * per),
      wide = (v) => (0.5 * (cover.call ? cover(v) : cover) * (till - from)) / turns;
    let was = null;
    for (let i = 0; i <= n; i++) {
      const s = i / n,
        v = from + (till - from) * s,
        a = phase + hand * turns * TAU * s,
        half = wide(v),
        one = surface(v - half, a),
        two = surface(v + half, a);
      // Every turn lies on the hem of the one before.
      if (cover > 1) one.p = add(one.p, less(one.p, one.c), lap);
      if (dye) this.tint = dye(v);
      const p = one.p.map((x, j) => 0.5 * (x + two.p[j])),
        w = one.p.map((x, j) => 0.5 * (two.p[j] - x));
      if (!was) was = surface(v, a - 0.1).p;
      const out = less(
        p,
        one.c.map((x, j) => 0.5 * (x + two.c[j])),
      );
      // Its right side looks out.
      const flip = dot(cross(less(p, was), w), out) < 0 ? -1 : 1;
      was = p;
      this.push(
        p,
        w.map((x) => x * flip),
        1,
      );
    }
  }
  // Along a limb, pointed at both ends, like the peel of an orange cut from stem to stem.
  gore(limb, angle, { from = 0, till = 1, half = 0.5, twist = 0, steps = 40, tip = 0.1, dye = null } = {}) {
    const at = (v, a) => limb.at(v, a).p;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps,
        v = mix(from, till, u),
        a = angle + twist * v,
        h = half * mix(0.06, 1, smooth(0, tip, min(u, 1 - u)) ** 0.7),
        one = at(v, a - h),
        two = at(v, a + h),
        top = at(v, a),
        p = one.map((x, j) => 0.5 * (x + two[j])),
        w = one.map((x, j) => 0.5 * (two[j] - x)),
        e = 0.01 * Math.sign(till - from),
        way = less(at(clamp(v + e), a), at(clamp(v - e), a)),
        flip = dot(cross(way, w), less(top, limb.at(v, a).c)) < 0 ? -1 : 1;
      if (dye) this.tint = dye.call ? dye(v) : dye;
      this.push(
        p,
        w.map((x) => x * flip),
        1,
        0,
        clamp(lengthOf(top, p) / max(1e-4, hypot(...w)), 0.05, 0.95),
      );
    }
  }
  // As many of them side by side, there and back in one line. dyes(i) gives the dye of each,
  // or how it changes along the limb.
  gores(limb, n, { from = 0, till = 1, fill = 0.76, phase = 0, dyes = null, hand = 1, ...rest } = {}) {
    for (let i = 0; i < n; i++) {
      const back = i % 2;
      this.gore(limb, phase + (hand * TAU * i) / n, {
        ...rest,
        half: (fill * PI) / n,
        from: back ? till : from,
        till: back ? from : till,
        dye: dyes?.(i),
      });
    }
  }
  // Another figure, smaller and elsewhere, as a part of this one.
  join(other, size, [x, y, z], from = 0, till = other.size) {
    for (let i = from; i < till; i++) {
      const p = other.at[i];
      this.at.push([x + size * p[0], y + size * p[1], z + size * p[2]]);
      this.wide.push(other.wide[i].map((k) => k * size));
      this.kind.push(other.kind[i].slice());
      this.dye.push(other.dye[i]);
    }
  }
  // Unseen, inside, from here to a point.
  hop(to, over = []) {
    const from = this.at.at(-1),
      w = unit(this.wide.at(-1));
    const line = [from, ...over, to];
    for (let i = 1; i < 12; i++)
      this.push(
        through(line, i / 12),
        w.map((x) => 0.002 * x),
        1,
      );
  }
  // Flat on a face: it follows line(s) and shows the side that looks along normal(s).
  lay(line, n, normal, wide, loose = 0) {
    for (let i = 0; i <= n; i++) {
      const s = i / n,
        way = less(line(min(1, s + 0.3 / n)), line(max(0, s - 0.3 / n)));
      const w = unit(cross(normal(s), way)),
        b = wide(s);
      this.push(
        line(s),
        w.map((x) => x * b),
        0,
        typeof loose === 'function' ? loose(s) : loose,
      );
    }
  }
  // Between two edges, as in the wings.
  band(edges, n) {
    for (let i = 0; i <= n; i++) {
      const [a, b] = edges(i / n);
      this.push(
        a.map((x, j) => 0.5 * (x + b[j])),
        a.map((x, j) => 0.5 * (b[j] - x)),
      );
    }
  }
  // Through the air along points, from the hem it has now to one it should have at the end.
  fly(points, n, { end = null, wide = 0.15, twists = 1, tones = null, open = 0.18, loose = () => 1 } = {}) {
    const at = [],
      from = this.at.at(-1),
      first = this.wide.at(-1) ?? [0, wide, 0],
      line = from ? [from, ...points] : points;
    for (let i = 0; i <= n; i++) at.push(through(line, i / n));
    const way = (i) => unit(less(at[min(n, i + 1)], at[max(0, i - 1)]));
    const flat = (w, t) => unit(add(w, t, -dot(w, t)));
    const hems = [flat(first, way(0))];
    for (let i = 1; i <= n; i++) hems.push(flat(hems[i - 1], way(i)));
    let last = 0;
    if (end) {
      const t = way(n),
        b = cross(t, hems[n]),
        e = flat(end, t);
      last = atan2(dot(e, b), dot(e, hems[n]));
    }
    const a = hypot(...first),
      z = end ? hypot(...end) : wide,
      tint = this.tint;
    for (let i = from ? 1 : 0; i <= n; i++) {
      const s = i / n,
        t = way(i),
        b = cross(t, hems[i]),
        turn = last * smooth(0.25, 1, s) + twists * TAU * smooth(0.08, 0.92, s),
        size = mix(mix(a, wide, smooth(0, open, s)), z, end ? smooth(0.82, 1, s) : 0);
      if (tones) this.tint = tones(s);
      this.push(
        at[i],
        hems[i].map((x, j) => size * (cos(turn) * x + sin(turn) * b[j])),
        0,
        loose(s),
      );
    }
    this.tint = tint;
  }
}

// The same figure looking the other way.
export function mirrored(path) {
  const m = new Path();
  m.at = path.at.map(([x, y, z]) => [-x, y, z]);
  m.wide = path.wide.map(([x, y, z]) => [x, -y, -z]);
  m.kind = path.kind;
  m.dye = path.dye;
  return m;
}
export const lengthOf = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// The show. Stands are so far apart; so many steps lead to a figure, and the end of the
// ribbon stays on the floor beside it.
export const apart = 9.6,
  leads = 230,
  left = 64,
  act = { fly: 2, drawn: 4.6, wound: 6.8, early: 10.8, late: 13 };
export function flight(from, to) {
  const path = new Path(),
    [x, y, z] = from ? from.end : [2.2, 3.4, 0.6],
    x0 = x - apart,
    [a, b, c] = to.start,
    // It goes on as it was going.
    on = from ? unit(less(from.end, from.path.at.at(-4))) : [1, 0, 0];
  const tint = from ? from.path.dye.at(-1) : [0.2, 0],
    // Closed or not, it comes as a plain ribbon.
    goal = to.path.dye[0].map((x, i) => (i ? x % 2 : x)),
    free = from ? from.path.kind.at(-1)[0] : 1;
  path.at.push([x0, y, z]);
  path.wide.push(from ? from.path.wide.at(-1) : [0, 0.12, 0]);
  path.kind.push([free, 0, 0, 0, 0.1]);
  path.dye.push(tint);
  // One loop in the air, then along the floor to the foot.
  path.fly(
    [
      [x0 + 0.5 * on[0], y + 0.5 * on[1], z + 0.5 * on[2]],
      [mix(x0, -4, 0.42), y + 0.3, z + 0.5],
      [mix(x0, -4, 0.75), mix(y, 4.4, 0.6), 1.1],
      [-3.1, 3.2, 1.5],
      [-3.3, 1.9, 1.3],
      [-4.3, 1.9, 0.9],
      [-4.5, 3.0, 0.7],
      [-3.6, 3.5, 0.9],
      [-2.7, 2.2, 1.3],
      [-2.2, 0.75, 1.7],
      [-1.6, 0.2, 1.8],
      [a - 0.95, max(0.17, 0.3 * b), c + 1.0],
      [a - 0.35, max(0.15, 0.7 * b), c + 0.7],
      [a, b, c],
    ],
    leads - 1,
    {
      end: to.path.wide[0],
      wide: 0.19,
      twists: from?.twists ?? 1.5,
      tones: (s) => tint.map((v, i) => mix(v, goal[i], smooth(0.15, 0.85, s))),
      loose: (s) => mix(free, 1, smooth(0, 0.2, s)) * (1 - smooth(0.55, 0.8, s)),
    },
  );
  return path;
}
// Between which steps the ribbon is, in the figure it winds and in the one it leaves.
export function reach(age, many) {
  const out = leads * clamp(age / act.fly) ** 1.25,
    k = clamp((age - act.fly) / (act.drawn - act.fly));
  return [
    (leads - left) * smooth(6.2, 8.6, age),
    age < act.fly ? out : leads + (many - 1) * mix(k, smooth(0, 1, k), 0.4),
  ];
}
export function leave(age, many) {
  const k = clamp((age - 1.4) / 4.8) ** 1.2;
  return leads - left + (many + left) * mix(k, k * k * (3 - 2 * k), 0.7);
}
// Nobody shall see half a face: the end of the ribbon hurries over it. quick is where it
// lies in the path, x how far the end would be without it.
export function hurried(x, { path: { size }, quick }) {
  if (!quick || x <= 0) return x;
  const [a, b] = quick,
    spare = 0.88 * (b - a),
    s = (x * (size - spare)) / size;
  return s < a ? s : s < b - spare ? a + (s - a) / 0.12 : s + spare;
}
// It draws a figure as a thin line and grows broad behind its end. It is broad up to this
// step, in parts of the figure, and grows over `slow` of it.
export const slow = 0.8;
// The one it leaves is a thin line again before it goes.
export const thin = (age) => -slow + (1 + slow) * smooth(1.8, 5, age);
export const swell = (age) => (1 + slow) * clamp((age - act.fly) / (act.wound - act.fly));
