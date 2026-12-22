import { clamp, mix, smooth } from '../random.js';

// A dahlia opens its eyes: it is the fan of a peacock. The bird shows itself, folds
// the flower into a train, walks on along the hedge and becomes the next flower.
const { sin, cos, PI, min, max, hypot } = Math;
const lengths = {
  flower: 6.4,
  wake: 3.8,
  show: 7,
  portrait: 7.2,
  fold: 3.4,
  stroll: 9.5,
  open: 3,
  dance: 6.5,
  close: 4.4,
};
const order = Object.keys(lengths);
export const ground = -2.9;

const unit = (v) => {
  const l = hypot(...v) || 1;
  return v.map((x) => x / l);
};

// Rump, belly, breast, foot of the neck, neck, throat, head: place and girth, and
// the same as the heart of a flower, looking at us.
const bird = [
  [0, -1.0, -1.7, 0.02],
  [0, -1.05, -1.05, 0.34],
  [0, -1.2, -0.3, 0.8],
  [0, -0.82, 0.5, 0.74],
  [0, 0.02, 0.8, 0.39],
  [0, 0.82, 0.62, 0.205],
  [0, 1.55, 0.86, 0.17],
  [0, 1.95, 1.25, 0.17],
];
const heart = [
  [0, 0, -0.4, 0.2],
  [0, 0, -0.1, 0.62],
  [0, 0, 0.16, 0.58],
  [0, 0, 0.38, 0.48],
  [0, 0, 0.55, 0.36],
  [0, 0, 0.67, 0.22],
  [0, 0, 0.74, 0.1],
  [0, 0, 0.78, 0.02],
];

export class Tale {
  constructor(rng, design, still) {
    this.rng = rng;
    this.pace = still ? 0.65 : 1;
    this.still = still;
    this.hand = design[5] > 0 ? 1 : -1;
    this.act = 'flower';
    this.t = this.age = 0;
    this.eyes = this.fan = this.rise = this.fold = this.yaw = 0;
    this.way = this.speed = 0;
    this.lap = 0;
    this.look = [0, 0];
    this.want = [0.5 * this.hand, 0];
    this.glance = 0;
    this.bow = this.shake = this.ring = 0;
    this.grow = 0;
    this.all = 0;
    this.close = this.dress = this.round = 0;
  }
  step(dt, { hit = 0, beat = false, rare = 0 } = {}) {
    dt *= this.pace;
    this.t += dt;
    this.age += dt;
    const { act, age, still } = this,
      long = lengths[act];
    if (age > long * 0.86 && (beat || age > long)) {
      const i = (order.indexOf(act) + 1) % order.length;
      this.act = order[i];
      this.age = 0;
      if (this.act === 'fold') this.hand = this.rng() < 0.5 ? -1 : 1;
      if (this.act === 'close') this.lap++;
      return;
    }
    const at = order.indexOf(act),
      ease = (k) => k * k * (3 - 2 * k),
      up = (from, to) => ease(clamp((age - from) / (to - from)));
    this.eyes =
      at === 0 ? up(4.6, 6.2) * 0.35 : at === 1 ? max(0.35, up(0, 1.7)) : at === 8 ? 1 - up(1.8, 4) : 1;
    this.rise = at === 0 ? 0 : at === 1 ? up(0.7, 3.5) : at === 8 ? 1 - up(0.5, 3.1) : 1;
    this.fan = at === 0 ? 0 : at === 1 ? up(0.5, 3) : at === 8 ? 1 - up(1.4, 4) : 1;
    this.fold = at === 4 ? up(0, 2.3) : at === 5 ? 1 : at === 6 ? 1 - up(0.7, 2) : 0;
    this.yaw = this.hand * 1.36 * (at === 4 ? up(1.2, 3.2) : at === 5 ? 1 : at === 6 ? 1 - up(0, 1.3) : 0);
    const go = at === 5 ? up(0, 1) * (1 - up(8.4, 9.4)) : 0;
    this.speed += (go * (0.95 + 0.4 * hit) - this.speed) * min(1, 5 * dt);
    this.way += this.speed * dt;
    this.dress += ((this.lap % 2) - this.dress) * min(1, 0.6 * dt);
    this.close = at === 3 ? up(0, 1.6) * (1 - up(5.7, 7.2)) : 0;
    this.round = at === 7 ? this.hand * sin(PI * up(0, lengths.dance)) : 0;
    this.grow += dt * (at === 0 ? 1 : at === 8 ? up(2.5, 4.4) : at === 1 ? 1 - up(0, 1.5) : 0);
    this.glance -= dt;
    if (this.glance < 0 && (beat || this.glance < -1.2)) {
      this.glance = 1.3 + 1.6 * this.rng();
      const side = this.want[0] > 0 ? -1 : 1;
      this.want =
        at === 5
          ? [this.rng() < 0.4 ? -0.95 * this.hand : 0.2 * side, 0.1]
          : [side * (0.55 + 0.75 * this.rng()), 0.35 * (this.rng() - 0.4)];
    }
    for (const i of [0, 1]) this.look[i] += (this.want[i] - this.look[i]) * min(1, (still ? 2.5 : 5.5) * dt);
    if (beat) this.bow = max(this.bow, 0.4 + 0.6 * hit);
    this.bow *= Math.exp(-3.2 * dt);
    this.ring = beat ? 0 : this.ring + dt;
    this.shake += ((at === 7 || (at === 2 && age > 4.6) ? 1 : 0.12) - this.shake) * min(1, 3 * dt);
    this.all += (rare * (at > 1 && at < 8 ? 1 : 0) - this.all) * min(1, 1.3 * dt);
  }
  // Points of the back and neck, and the head on top.
  spine(out) {
    const { t, look, rise, bow, speed, way } = this,
      nod = 0.13 * sin(2 * PI * way * 0.9) * min(1, speed),
      s = 0.07 * sin(0.9 * t);
    const line = bird.map(([x, y, z, r], i) => {
      const k = smooth(2.4, 7, i);
      return [
        x + 0.3 * k * sin(look[0]) + (s - 0.2 * sin(look[0])) * sin(1.15 * max(0, i - 2)),
        y -
          0.16 * bow * k +
          0.03 * sin(1.7 * t) * (i > 1) +
          0.04 * Math.abs(sin(2 * PI * way * 0.9)) * min(1, speed),
        z + (nod + 0.22 * bow) * k + 0.05 * sin(1.1 * t + i),
        r * (1 + 0.03 * sin(1.7 * t + 0.5) * (i < 4)),
      ];
    });
    // The neck climbs out of the heart, the head first.
    line.forEach((p, i) => {
      const k = smooth(0.42 * (1 - i / 7), 0.62 + 0.38 * (1 - i / 7), rise),
        h = heart[i];
      out[i].set(...p.map((x, j) => mix(h[j], x, k) + (j === 2 ? 0.7 * sin(PI * k) * (i / 7) : 0)));
    });
    const a = out[6],
      b = out[7],
      dir = unit([
        sin(look[0]) * cos(look[1]),
        sin(look[1]) - 0.08 - 0.25 * bow,
        cos(look[0]) * cos(look[1]),
      ]);
    return { at: [mix(a.x, b.x, 0.25), mix(a.y, b.y, 0.25) + 0.03, mix(a.z, b.z, 0.25)], dir };
  }
  // Two legs with three toes: pairs of points and widths.
  legs(out) {
    const { way, speed, rise } = this,
      show = smooth(0.75, 1, rise);
    let n = 0;
    const put = (a, b, r) => {
      out[n++].set(a[0], a[1], a[2], r * show);
      out[n++].set(b[0], b[1], b[2], r * show);
    };
    for (const side of [-1, 1]) {
      const f = way * 0.9 + (side > 0 ? 0.5 : 0),
        q = f - Math.floor(f),
        stand = q < 0.6,
        k = stand ? q / 0.6 : (q - 0.6) / 0.4,
        step = min(1, speed) * 0.55,
        z = 0.02 + step * (stand ? 0.5 - k : -0.5 + smooth(0, 1, k)),
        lift = stand ? 0 : min(1, speed) * 0.4 * sin(PI * k);
      const hip = [0.34 * side, -1.62, -0.12],
        foot = [0.33 * side, ground + 0.07 + lift, z],
        knee = [0.36 * side, -2.16 + 0.4 * lift, -0.36 + 0.5 * z];
      put(hip, knee, 0.085);
      put(knee, foot, 0.05);
      for (const a of [-0.55, 0, 0.55])
        put(foot, [foot[0] + 0.34 * sin(a), foot[1] - 0.04 - 0.3 * lift, foot[2] + 0.36 * cos(a)], 0.035);
      put(foot, [foot[0], foot[1] - 0.04, foot[2] - 0.18], 0.03);
    }
  }
}
