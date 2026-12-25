import { clamp, mix, smooth } from '../random.js';

// The petals of a dahlia turn to feathers, one by one, and it was a peacock. The bird
// shows itself, folds the flower into a train and walks on. It drops one feather;
// it stands where the next dahlia comes up, until the wind takes it.
const { sin, cos, PI, min, max, hypot } = Math;
const lengths = {
  flower: 4,
  turn: 8.4,
  rise: 4.4,
  show: 6.4,
  portrait: 5.6,
  fold: 3,
  stroll: 7.6,
  plant: 4.4,
  grow: 5.6,
};
const order = Object.keys(lengths);
export const ground = -2.9;
// From the hips to the feet.
export const legLength = -1.62 - (ground + 0.07);

const unit = (v) => {
  const l = hypot(...v) || 1;
  return v.map((x) => x / l);
};

// Rump, belly, breast, foot of the neck, neck, throat, head: place and girth, and
// the same as the heart of a flower, looking at us.
export const bird = [
  [0, -1.0, -1.7, 0.02],
  [0, -1.08, -1.05, 0.32],
  [0, -1.2, -0.35, 0.6],
  [0, -0.92, 0.4, 0.55],
  [0, -0.14, 0.8, 0.31],
  [0, 0.72, 0.52, 0.17],
  [0, 1.5, 0.74, 0.13],
  [0, 1.95, 1.15, 0.13],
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

// Where the dropped feather comes down, and how high its eye stands.
export const spot = 2.35;
const tall = 1.55;
// The flower stands on its stalk, a little above where the bird will.
const lifted = 0.35;

export class Tale {
  constructor(rng, design, still) {
    this.rng = rng;
    this.pace = still ? 0.65 : 1;
    this.still = still;
    this.hand = design[5] > 0 ? 1 : -1;
    this.act = 'flower';
    this.t = this.age = 0;
    this.eyes = this.fan = this.rise = this.fold = this.yaw = 0;
    // What the bird has walked, and how far the garden has gone by.
    this.way = this.speed = this.travel = 0;
    this.lap = 0;
    this.look = [0, 0];
    this.turning = [0, 0];
    // The eyes in the fan: how far they are open, the age of the last blink, and the
    // one in the feather that was lost.
    this.watch = this.wink = 0;
    this.blink = 9;
    this.stem = 1;
    this.want = [0.5 * this.hand, 0];
    this.glance = 0;
    this.bow = this.shake = this.ring = 0;
    this.push = this.pushed = 0;
    this.grow = 0;
    this.all = 0;
    this.dress = 0;
    this.open = this.size = this.stalk = 1;
    this.up = this.leave = 0;
    this.drop = 0;
    this.shift = 0;
    this.long = lengths.flower;
    // Recorded strides for the legs (src/radio/gaits.js); none on paper.
    this.walker = null;
    this.bob = 0;
  }
  step(dt, { hit = 0, beat = false, rare = 0 } = {}) {
    dt *= this.pace;
    this.t += dt;
    const { act, still } = this,
      at = order.indexOf(act),
      long = (this.long = lengths[act]);
    this.shift = 0;
    // It goes on showing itself while the whole hedge does.
    if (!(act === 'show' && rare > 0 && this.age > 4)) this.age += dt;
    const { age } = this;
    // The flower does not start to grow until the whole train has left the picture.
    if (age > long * 0.9 && (beat || age > long) && !(act === 'plant' && Math.abs(this.leave) < 8.8)) {
      const next = order[(at + 1) % order.length];
      this.act = next;
      this.age = 0;
      if (next === 'fold') this.hand = this.rng() < 0.5 ? -1 : 1;
      if (next === 'grow') {
        // From here on the feather is the middle of the garden.
        this.lap++;
        this.shift = -this.hand * spot;
        this.travel += this.shift;
      }
      return;
    }
    const ease = (k) => k * k * (3 - 2 * k),
      up = (from, to) => ease(clamp((age - from) / (to - from)));
    const bird = at > 2 && at < 8;
    if (at === 1) {
      // A beat pushes the change on, gently: several petals are in it at once.
      if (beat) this.push += 0.02;
      this.pushed += (this.push - this.pushed) * min(1, 4 * dt);
      this.eyes = min(1, max(this.eyes, clamp((age - 0.5) / 7.2) + this.pushed));
    }
    else this.push = this.pushed = 0;
    if (at !== 1) this.eyes = at === 0 ? 0 : at === 8 ? 1 - up(1.6, 4.4) : 1;
    this.rise = at === 2 ? up(0.5, 3.7) : bird ? 1 : 0;
    this.fan = at === 2 ? up(0.2, 2.8) : bird ? 1 : 0;
    this.fold = at === 5 ? up(0.35, 2.6) : at === 6 || at === 7 ? 1 : 0;
    this.yaw = this.hand * 1.36 * (at === 5 ? up(1, 3) : at === 6 || at === 7 ? 1 : 0);
    const go = at === 6 ? up(0, 1) * (1 - up(4.7, 6)) : at === 7 ? up(0.9, 1.8) : 0;
    this.speed += (go * (0.95 + 0.4 * hit) - this.speed) * min(1, 5 * dt);
    this.way += this.speed * dt;
    if (at === 6) this.travel += 1.6 * this.speed * this.hand * dt;
    // It walks out of the picture while we stay with the feather.
    this.leave = at === 7 ? this.leave + 2.6 * this.speed * this.hand * dt : 0;
    if (this.walker) {
      // Its feet go by the ground it has covered, nothing else.
      this.walker.advance(((at === 6 ? 1.6 : at === 7 ? 2.6 : 0) * this.speed * dt) / this.size);
      // It sinks onto each foot and rises over it.
      this.bob = 2.5 * this.walker.pose().rise * legLength * min(1, this.speed);
    }
    this.drop = at === 6 ? up(4.9, 7.6) : at === 7 ? 1 : at === 8 ? 1 : 0;
    // The next flower: a bud where the eye of the feather was.
    this.open = at === 8 ? up(0.8, 5.2) : 1;
    const settle = at === 2 ? up(0.2, 3) : bird ? 1 : 0;
    this.size = at === 8 ? 0.02 + 0.88 * up(0.9, 5.2) : 0.9 + 0.1 * settle;
    this.up = at === 8 ? mix(ground + tall, lifted, up(0.9, 5.2)) : lifted * (1 - settle);
    // The stalk stands until the legs that grow out of it carry the bird.
    this.stalk = at === 8 ? up(0, 1.5) : 1;
    this.stem = at === 2 ? 1 - up(1, 2.6) : bird ? 0 : 1;
    const open = at === 3 ? up(1.2, 5) : at === 4 ? 1 : at === 5 ? 1 - 0.45 * up(0.4, 2) : at === 6 || at === 7 ? 0.55 : 0;
    this.watch += (open - this.watch) * min(1, 4 * dt);
    this.blink += dt;
    if (beat && this.watch > 0.4 && this.blink > 3.4) this.blink = 0;
    this.wink = at === 7 ? up(1.4, 2.8) : at === 8 ? 1 - up(0.1, 0.7) : 0;
    this.dress += ((this.lap % 2) - this.dress) * min(1, (at === 8 || at === 0 ? 0.9 : 0) * dt);
    this.grow += dt * (at === 0 ? 1 : at === 8 ? 1 : at === 1 ? 1 - up(0, 1.2) : 0);
    this.glance -= dt;
    if (this.glance < 0 && (beat || this.glance < -1.2)) {
      this.glance = 1.9 + 1.9 * this.rng();
      const side = this.want[0] > 0 ? -1 : 1;
      this.want =
        at === 6 || at === 7
          ? [this.rng() < 0.4 ? -0.95 * this.hand : 0.2 * side, 0.1]
          : [side * (0.55 + 0.75 * this.rng()), 0.35 * (this.rng() - 0.4)];
    }
    // It turns its head slowly, never faster than a bird that has seen you.
    for (const i of [0, 1]) {
      const pace = clamp((still ? 1.6 : 3.2) * (this.want[i] - this.look[i]), -1.25, 1.25);
      this.turning[i] += (pace - this.turning[i]) * min(1, 6 * dt);
      this.look[i] += this.turning[i] * dt;
    }
    if (beat) this.bow = max(this.bow, 0.4 + 0.6 * hit);
    this.bow *= Math.exp(-3.2 * dt);
    this.ring = beat ? 0 : this.ring + dt;
    this.shake += ((at === 3 && age > 1 ? 1 : 0.12) - this.shake) * min(1, 3 * dt);
    this.all += (rare * (at > 2 && at < 7 ? 1 : 0) - this.all) * min(1, 1.3 * dt);
  }
  // The bird calls the garden.
  call() {
    this.bow = 1;
    this.ring = 0;
    this.shake = 2.6;
  }
  // Points of the back and neck, and the head on top.
  spine(out) {
    const { t, look, rise, bow, speed, way } = this,
      nod = this.walker ? this.thrust() : 0.13 * sin(2 * PI * way * 0.9) * min(1, speed),
      s = 0.07 * sin(0.9 * t);
    const line = bird.map(([x, y, z, r], i) => {
      const k = smooth(2.4, 7, i);
      return [
        x + 0.3 * k * sin(look[0]) + (s - 0.2 * sin(look[0])) * sin(1.15 * max(0, i - 2)),
        y -
          0.16 * bow * k +
          0.03 * sin(1.7 * t) * (i > 1) +
          (this.walker ? 0 : 0.04 * Math.abs(sin(2 * PI * way * 0.9)) * min(1, speed)),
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
  // A walking peacock holds its head still over the ground while the body goes
  // on under it, then throws it forward: once for every step.
  thrust() {
    const q = (2 * this.walker.phase + 0.3) % 1,
      held = 0.65;
    const wave = q < held ? 0.5 - q / held : smooth(0, 1, (q - held) / (1 - held)) - 0.5;
    return 0.34 * wave * min(1, this.speed);
  }
  // Two legs with three toes: pairs of points and widths. They begin inside the stalk
  // and step out of it, so that the bird is never without anything to stand on.
  legs(out) {
    const { way, speed, rise } = this,
      grown = smooth(0.02, 0.8, rise),
      toes = smooth(0.25, 0.85, rise),
      top = this.up - 0.1,
      base = ground - 0.1;
    const bark = ([x, y, z]) => {
      if (grown >= 1) return [x, y, z];
      const high = y * this.size + this.up,
        s = clamp((high - base) / (top - base)),
        b = [0.25 * (1 - s) + 0.28 * sin(PI * s), high, -0.9 + 0.55 * s - 0.35 * sin(PI * s)];
      return [mix(b[0] / this.size, x, grown), y, mix(b[2] / this.size, z, grown)];
    };
    let n = 0;
    const put = (a, b, r, s = 0.75 * r) => {
      if (rise <= 0) r = s = 0;
      out[n++].set(a[0], a[1], a[2], r);
      out[n++].set(b[0], b[1], b[2], s);
    };
    const stride = this.walker?.pose().legs,
      // the way it goes, seen from the turned bird
      dx = this.walker ? cos(this.yaw) * this.hand : 0,
      dz = this.walker ? sin(this.yaw) * this.hand : 1,
      sunk = this.bob / this.size;
    for (const side of [-1, 1]) {
      // the hind legs of the recorded walk, half a stride apart
      const leg = stride?.[side < 0 ? 0 : 2];
      const f = way * 0.9 + (side > 0 ? 0.5 : 0),
        q = f - Math.floor(f),
        stand = q < 0.6,
        k = stand ? q / 0.6 : (q - 0.6) / 0.4,
        step = min(1, speed) * 0.55,
        z = 0.02 + (leg ? leg.x * legLength : step * (stand ? 0.5 - k : -0.5 + smooth(0, 1, k))),
        // a bird picks its feet up higher than a horse does
        lift = leg ? 3.5 * leg.y * legLength : stand ? 0 : min(1, speed) * 0.4 * sin(PI * k);
      const hip = [0.34 * side, -1.62, -0.12],
        foot = [0.33 * side + dx * z, ground + 0.07 + lift - sunk, 0.02 + dz * (z - 0.02)],
        knee = [0.36 * side + 0.5 * dx * z, -2.16 + 0.4 * lift - 0.5 * sunk, -0.36 + 0.5 * foot[2]];
      const h = bark(hip),
        j = bark(knee),
        f_ = bark(foot),
        toe = (x, y, z) => [f_[0] + x * toes, f_[1] + y, f_[2] + z * toes];
      put(h, j, mix(0.1, 0.25, grown), 0.075);
      put(j, f_, 0.062);
      for (const a of [-0.55, 0, 0.55]) put(f_, toe(0.38 * sin(a), -0.04 - 0.3 * lift, 0.4 * cos(a)), 0.045 * toes, 0.012);
      put(f_, toe(0, -0.04, -0.24), 0.04 * toes, 0.01);
    }
  }
}
