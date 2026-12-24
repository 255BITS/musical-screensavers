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
  [0, -1.22, -0.35, 0.67],
  [0, -0.92, 0.42, 0.66],
  [0, -0.16, 0.84, 0.36],
  [0, 0.72, 0.56, 0.185],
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
    this.want = [0.5 * this.hand, 0];
    this.glance = 0;
    this.bow = this.shake = this.ring = 0;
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
    if (at === 1) this.eyes = min(1, max(this.eyes, clamp((age - 0.5) / 7)) + (beat ? 0.012 : 0));
    else this.eyes = at === 0 ? 0 : at === 8 ? 1 - up(1.6, 4.4) : 1;
    this.rise = at === 2 ? up(0.5, 3.7) : bird ? 1 : 0;
    this.fan = at === 2 ? up(0.2, 2.8) : bird ? 1 : 0;
    this.fold = at === 5 ? up(0, 2.3) : at === 6 || at === 7 ? 1 : 0;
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
    this.stalk = at === 2 ? 1 - up(0.2, 2.6) : bird ? 0 : at === 8 ? up(0, 1.5) : 1;
    this.dress += ((this.lap % 2) - this.dress) * min(1, (at === 8 || at === 0 ? 0.9 : 0) * dt);
    this.grow += dt * (at === 0 ? 1 : at === 8 ? 1 : at === 1 ? 1 - up(0, 1.2) : 0);
    this.glance -= dt;
    if (this.glance < 0 && (beat || this.glance < -1.2)) {
      this.glance = 1.3 + 1.6 * this.rng();
      const side = this.want[0] > 0 ? -1 : 1;
      this.want =
        at === 6 || at === 7
          ? [this.rng() < 0.4 ? -0.95 * this.hand : 0.2 * side, 0.1]
          : [side * (0.55 + 0.75 * this.rng()), 0.35 * (this.rng() - 0.4)];
    }
    for (const i of [0, 1]) this.look[i] += (this.want[i] - this.look[i]) * min(1, (still ? 2.5 : 5.5) * dt);
    if (beat) this.bow = max(this.bow, 0.4 + 0.6 * hit);
    this.bow *= Math.exp(-3.2 * dt);
    this.ring = beat ? 0 : this.ring + dt;
    this.shake += ((at === 3 && age > 1 ? 1 : 0.12) - this.shake) * min(1, 3 * dt);
    this.all += (rare * (at > 2 && at < 7 ? 1 : 0) - this.all) * min(1, 1.3 * dt);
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
  // Two legs with three toes: pairs of points and widths.
  legs(out) {
    const { way, speed, rise } = this,
      show = smooth(0.75, 1, rise);
    let n = 0;
    const put = (a, b, r, s = 0.75 * r) => {
      out[n++].set(a[0], a[1], a[2], r * show);
      out[n++].set(b[0], b[1], b[2], s * show);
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
      put(hip, knee, 0.27, 0.075);
      put(knee, foot, 0.05);
      for (const a of [-0.55, 0, 0.55])
        put(foot, [foot[0] + 0.34 * sin(a), foot[1] - 0.04 - 0.3 * lift, foot[2] + 0.36 * cos(a)], 0.035);
      put(foot, [foot[0], foot[1] - 0.04, foot[2] - 0.18], 0.03);
    }
  }
}
