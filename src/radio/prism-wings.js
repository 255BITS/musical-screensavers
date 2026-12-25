import { clamp, mix, smooth } from '../random.js';

// How the eight large birds carry themselves: a heavy bird comes round on a
// bank and at a bounded rate, its back stays where it was when it flies straight
// up, and none goes through another.
const { abs, sin, cos, min, max, hypot, exp, expm1 } = Math;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a, or = [0, 1, 0]) => {
  const l = hypot(...a);
  return l > 1e-6 ? a.map((v) => v / l) : or;
};
const upright = [0, 1, 0];

export class Wings {
  constructor(count) {
    this.birds = Array.from({ length: count }, () => ({
      face: [1, 0, 0],
      back: [0, 1, 0],
      spin: 0,
      lean: 0,
      off: [0, 0, 0],
      seen: false,
    }));
  }
  // Bird k means to look along `go`; rate: the most it turns, in radians a second.
  steer(k, go, dt, { rate = 3, sits = 0, seen = true, tip = 0.4 } = {}) {
    const b = this.birds[k],
      want = unit(go, b.face);
    if (!seen || !b.seen) {
      b.face = want;
      b.spin = b.lean = 0;
      b.back = unit([-want[0] * want[1], 1 - want[1] * want[1], -want[2] * want[1] + tip * abs(want[0])]);
    }
    b.seen = seen;
    const was = b.face,
      c = clamp(dot(was, want), -1, 1),
      left = Math.acos(c);
    b.spin += (min(rate, 9 * left) - b.spin) * -expm1(-8 * dt);
    const step = min(left, b.spin * dt);
    let turned = 0;
    if (step > 1e-6) {
      // Right round, it goes about its own back and not over it.
      const over = smooth(0.2, -0.7, c),
        side = cross(was, want),
        sense = dot(side, b.back) < 0 ? -1 : 1;
      const axis = unit(side.map((v, i) => v + 1.5 * over * sense * b.back[i]), b.back);
      // Rotate about the axis.
      const s = sin(step),
        q = cos(step),
        spun = (v) => {
          const w = cross(axis, v),
            d = dot(axis, v) * (1 - q);
          return v.map((x, i) => x * q + w[i] * s + axis[i] * d);
        };
      b.face = unit(spun(was));
      b.back = spun(b.back);
      turned = dot(cross(was, b.face), b.back) / dt;
    }
    b.lean += (clamp(0.42 * turned, -0.95, 0.95) * (1 - sits) - b.lean) * -expm1(-4 * dt);
    // Back to upright, tipped so that we see the back of a level wing.
    const f = b.face,
      out = cross(upright, f),
      to = [b.lean * out[0], 1, b.lean * out[2] + tip * (1 - sits) * abs(f[0])];
    const d = dot(to, f),
      flat = to.map((v, i) => v - d * f[i]),
      pull = hypot(...flat);
    if (pull > 1e-3) {
      const e = -expm1(-dt * (sits > 0.5 ? 9 : 4.5) * min(1, pull));
      b.back = b.back.map((v, i) => mix(v, flat[i] / pull, e));
    }
    const g = dot(b.back, f);
    b.back = unit(b.back.map((v, i) => v - g * f[i]), [-f[1], f[0], 0]);
    return { face: f, back: b.back, off: (1 - c) / 2 };
  }
  // at: for each bird x, y, z, whiteness, size, how firmly it holds to its way, which
  // leaves only what keeps bodies apart, and how nearly it has landed. Moves
  // them aside for one another, more and more as they come near; a wingspan is mostly
  // depth. there: how much of each there is.
  part(at, there, dt) {
    const goal = this.birds.map((b) => b.off.map((v) => v * exp(-1.1 * dt)));
    for (let turn = 0; turn < 4; turn++)
      for (let i = 0; i < at.length; i++)
        for (let j = i + 1; j < at.length; j++) {
          const a = at[i],
            b = at[j];
          if (there[i] * a[4] < 0.1 || there[j] * b[4] < 0.1) continue;
          const loose = 1 - a[6],
            free = 1 - b[6],
            firm = max(a[5], b[5]),
            deep = mix(0.36, 0.6, firm);
          if (loose + free < 0.05) continue;
          const reach = mix(0.78 * (a[4] + b[4]), 0.95, firm) * smooth(0.35, 0.95, min(there[i], there[j]));
          let x = a[0] + goal[i][0] - b[0] - goal[j][0],
            y = a[1] + goal[i][1] - b[1] - goal[j][1],
            z = deep * (a[2] + goal[i][2] - b[2] - goal[j][2]);
          const l = hypot(x, y, z);
          if (l >= reach) continue;
          if (l < 1e-3) [x, y, z] = [0, 0.4, 0.9];
          const push = (min(1, loose + free) * (reach - l)) / max(l, 0.12) / (loose + free);
          for (const [g, s] of [
            [goal[i], loose],
            [goal[j], -free],
          ]) {
            g[0] += 0.5 * push * s * x;
            g[1] += 0.5 * push * s * y;
            g[2] += 0.22 * push * s * z;
          }
        }
    this.birds.forEach((b, k) => {
      const l = hypot(...goal[k]),
        most = min(1, 2.2 / max(l, 1e-6)),
        e = -expm1(-9 * dt);
      goal[k][2] = clamp(goal[k][2], -1.3, 0.7);
      for (let i = 0; i < 3; i++) b.off[i] += (goal[k][i] * most - b.off[i]) * e;
      // Nothing moves one off its way through the glass, nor off its wire.
      const p = at[k],
        clear = smooth(0.9, 2.4, abs(p[0])),
        loose = (1 - p[6]) * min(1, mix(2.2, 0.8, p[5]) / max(hypot(...b.off), 1e-6)) * smooth(0.2, 0.7, there[k]);
      p[0] += b.off[0] * clear * loose;
      p[1] += b.off[1] * clear * loose;
      const z = p[2] + b.off[2] * loose;
      p[2] = mix(clamp(z, -0.6, 0.6), z, max(clear, smooth(0.9, 2, p[2])));
    });
  }
  // One that is coming round is still carried the way it was going.
  carry(k, amount) {
    const b = this.birds[k];
    for (let i = 0; i < 3; i++) b.off[i] += amount * b.face[i];
  }
}
