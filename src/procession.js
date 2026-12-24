import { TAU, clamp, mix, random, smooth } from './random.js';
import { Firdeer, YOUNG, girth } from './firdeer.js';

const { sin, cos, PI, atan2, hypot, max, min } = Math;
// A bump with a flat top.
const during = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));

// When everything happens after he wakes, in seconds.
const acts = {
  // The tree parts first, down to the ice, and what then comes up between is
  // his head. He goes down the same way, so he never wears a whole tree.
  open: [0.3, 3.7],
  rise: [1.9, 5.3],
  shake: [5.5, 7.4],
  walk: [8.2, 14.8],
  bow: [14.9, 15.9, 16.6, 18.5],
  sink: [18.4, 21.4],
  close: [20.3, 23.4],
  over: 24.4,
};
// On rare nights he does not walk. He takes the whole family round the sky.
const flight = {
  ...acts,
  walk: [8.2, 20],
  bow: [30, 31, 32, 33],
  sink: [20.4, 23.4],
  close: [22.3, 25.4],
  over: 27.5,
};
const round = 11.5; // seconds of the dance about the tree

// What the great fir and the young ones do, as a function of time. One young
// one for each day that is left; on the day itself all eight are there.
export class Procession {
  // strides: deerStrides(w.gaits).
  constructor(control, days, seed, strides) {
    this.strides = strides;
    control.striding.value = strides.table;
    this.deer = Array.from({ length: YOUNG + 1 }, (_, i) => new Firdeer(i, control));
    this.many = days > 0 ? min(YOUNG, days) : YOUNG;
    this.rng = random(seed ^ 0x3c1f);
    // Few of them may be larger, and all must fit beside him.
    for (const d of this.deer.slice(1)) d.size = this.many > 5 ? 0.215 : this.many > 3 ? 0.25 : 0.28;
    this.whims = this.deer.map(() => [this.rng(), this.rng(), this.rng()]);
    this.begin(0, 1);
  }
  // `angle` is where the camera stands, `side` which half the words will take.
  begin(angle, side) {
    this.angle = angle;
    this.side = side;
    this.x = this.z = 0;
    this.sprung = this.woke = this.danced = Infinity;
    this.stretch = 1;
    this.left = Infinity; // when they left their row
    this.met = false; // whether they have danced
    this.wing = side;
    this.homes = this.whims.map((_, i) => this.row(i));
    for (const d of this.deer) d.snow = 1;
    this.aim();
  }
  // A place in the picture: to the side of the words, and towards the camera.
  spot(across, near) {
    const { angle, side } = this;
    return [across * side * cos(angle) + near * sin(angle), near * cos(angle) - across * side * sin(angle)];
  }
  // The young ones in a row, from one end to the other.
  row(i, walking = false) {
    if (!i) return [0, 0];
    // The end stays in the picture, and fewer stand further apart.
    const gap = min(2.5, (walking ? 11.2 : 9.1) / this.many);
    const off = i - (this.many + 1) / 2;
    // In a shallow bow about whoever is watching.
    const middle = this.many < 4 ? 6.6 : walking ? 7.9 : 7.2;
    return this.spot(middle + gap * off, 4.2 + 0.035 * (gap * off) ** 2);
  }
  // Choose the way he will go. Gives the angle by which the tree must be turned
  // back, because it is measured from there.
  aim(flies = false, angle = this.angle) {
    const old = this.yaw ?? 0;
    // After a dance the camera stands somewhere else.
    if (this.met) this.angle = angle;
    this.flies = flies;
    this.plan = flies ? flight : acts;
    // He rises almost facing us, so that both antlers are seen, and walks off
    // in a bend.
    this.first = this.spot(0.42, 0.91);
    this.last = flies ? this.spot(1, 0) : this.spot(0.86, 0.51);
    this.yaw = atan2(-this.first[1], this.first[0]);
    return old - this.yaw;
  }
  heading(e) {
    const [a, b] = this.plan.walk;
    const u = clamp((e - a) / (b - a));
    if (!this.flies) {
      const g = smooth(0, 1, u);
      return atan2(-mix(this.first[1], this.last[1], g), mix(this.first[0], this.last[0], g));
    }
    const [from, to] = [this.first, this.last].map(([x, z]) => atan2(-z, x));
    const [x, z] = this.way(e + 0.03),
      [x0, z0] = this.way(e - 0.03);
    const ahead = hypot(x - x0, z - z0) > 1e-5 ? atan2(z0 - z, x - x0) : to;
    const turn = ((ahead - from + 5 * PI) % TAU) - PI;
    return u > 0.5 ? ahead : from + turn * smooth(0, 0.12, u);
  }
  sprout(t) {
    this.sprung = t;
  }
  wake(t, stretch) {
    this.woke = t;
    if (this.met) [this.left, this.wing] = [Infinity, this.side];
    this.stretch = stretch;
  }
  get awake() {
    return this.woke < Infinity;
  }
  dance(t) {
    this.danced = t;
    this.met = true;
    this.left = Math.min(this.left, t);
  }
  get dancing() {
    return this.danced < Infinity;
  }
  // The way of the great one, and of a young one that keeps `late` seconds
  // behind him. Gives the shift from home, height, and the distance covered.
  way(e, late = 0) {
    const [a, b] = this.plan.walk;
    const u = clamp((e - a - late) / (b - a));
    const go = smooth(0, 1, u);
    if (!this.flies) {
      const at = (k) => 2.8 * (2 * go * (1 - go) * this.first[k] + go * go * (this.first[k] + this.last[k]));
      return [at(0), at(1), 0, 5.5 * go];
    }
    // A great circle behind the tree, over the woods and back.
    const r = 9.5,
      q = TAU * mix(u, go, 0.65);
    const [cx, cz] = this.spot(r * sin(q), -r * (1 - cos(q)));
    return [cx, cz, 6.2 * sin(q / 2) ** 2 * (1 + 0.12 * sin(3 * q)), r * q];
  }
  // A young one keeps a little behind, and closer to him at the end.
  trail(e, i) {
    const [x, z, y, s] = this.way(e, this.lag(i));
    const u = s / this.way(1e3)[3],
      [a, b] = this.row(i, true);
    return [
      x + u * (this.x + a - this.homes[i][0]),
      z + u * (this.z + b - this.homes[i][1]),
      y,
      this.flies ? s : s * (1 - 0.07 * i),
    ];
  }
  lag(i) {
    return (this.flies ? 0.42 : 0.1) * i;
  }
  age(t) {
    return (t - this.woke) / this.stretch;
  }
  // How far he has come out of the ice, how high he flies, and where to look.
  stature(t) {
    if (!this.awake) return 0;
    return smooth(0.8, 5, this.age(t)) * (1 - smooth(this.plan.sink[0], this.plan.over, this.age(t)));
  }
  // How much of the picture on one side is wanted for the young ones: from the
  // first of them until they run off to dance round the tree.
  room(t) {
    const come = this.met ? (this.awake ? smooth(0, 4, this.age(t)) : 1) : smooth(0, 4, t - this.sprung);
    // In the air they need all of the sky.
    const [a, b] = this.plan.walk;
    const aloft = this.awake && this.flies ? during(a - 1.5, a + 2, b - 2, b + 1.5, this.age(t)) : 0;
    return come * (1 - aloft) * (1 - smooth(0, 4, t - this.left));
  }
  // Seconds since the snow began to fly.
  shaking(t) {
    return this.awake ? (this.age(t) - this.plan.shake[0]) * this.stretch - 0.15 : -1;
  }
  height(t) {
    return this.awake ? this.way(this.age(t), 0.4)[2] : 0;
  }
  focus(t) {
    if (!this.awake) return [this.x, this.z];
    const [x, z] = this.way(this.age(t), 0.5),
      k = this.flies ? 0.5 : 1;
    return [this.x + k * x, this.z + k * z];
  }
  // Follow a path: heading and pitch from its slope, legs from its length.
  follow(d, path, e, home, dt = 0.04) {
    const [x, z, y, s] = path(e),
      [x1, z1, y1, s1] = path(e + dt),
      [x0, z0, y0, s0] = path(e - dt);
    d.x = home[0] + x;
    d.z = home[1] + z;
    d.y = y;
    const dx = x1 - x0,
      dz = z1 - z0,
      speed = (s1 - s0) / (2 * dt);
    // A stride for each stretch of ground that its legs can cover.
    d.run = this.flies ? 1 : 0;
    d.beat = s / (this.strides.long[d.run] * girth * d.size * d.bulk);
    if (hypot(dx, dz) > 1e-5) {
      d.pitch = 0.8 * atan2(y1 - y0, hypot(dx, dz));
    }
    return speed;
  }
  // The body goes up and down with its own footfall, and the head follows late.
  weigh(d) {
    if (!(d.go > 0) || this.flies) return;
    const k = min(1, d.go / 0.35),
      now = this.strides.trunk(d.run, d.beat),
      late = this.strides.trunk(d.run, d.beat - 0.12);
    d.y += k * now.rise * girth * d.size * d.bulk;
    d.pitch += k * now.pitch;
    d.poise += k * 1.5 * (late.rise - now.rise);
  }
  update(t) {
    const { deer, many, homes, whims } = this;
    this.dt = clamp(t - (this.time ?? t), 0, 0.1);
    this.time = t;
    const e = this.age(t),
      awake = this.awake,
      plan = this.plan;
    const great = deer[0];
    Object.assign(great, { y: 0, pitch: 0, roll: 0, look: 0, poise: 0, kneel: 0, go: 0, rise: 0, open: 0 });
    great.x = this.x;
    great.z = this.z;
    great.yaw = this.yaw;
    if (awake) {
      const speed = this.follow(great, (x) => this.way(x), e, [this.x, this.z]);
      great.yaw = this.heading(e);
      this.carry(great, e, plan, 0);
      great.go = this.flies ? smooth(0, 2.5, speed) : 0.47 * smooth(0, 0.8, speed);
      // He looks at whoever is watching, then where he is going.
      const shy = during(5, 5.7, plan.walk[0], plan.walk[0] + 1.2, e);
      great.look += -0.3 * this.side * shy;
      great.poise += 0.05 * sin(TAU * 2 * great.beat) * great.go;
    }
    for (let i = 1; i <= YOUNG; i++) {
      const d = deer[i],
        [p, q] = whims[i];
      Object.assign(d, { y: 0, pitch: 0, roll: 0, look: 0, poise: 0, kneel: 0, go: 0, rise: 0, open: 0 });
      // It springs up out of the ice, a little too far at first.
      const age = t - this.sprung - 0.3 * (i - 1);
      d.grown = i > many || age < 0 ? 0 : 1 - Math.exp(-5 * age) * cos(7 * age);
      d.lit = smooth(0.25, 0.9, age);
      [d.x, d.z] = homes[i];
      d.yaw = this.yaw;
      if (awake) {
        const late = 0.22 * i + 0.3 * q;
        const speed = this.follow(d, (x) => this.trail(x, i), e, homes[i]);
        d.yaw = this.heading(e - this.lag(i));
        this.carry(d, e, plan, late);
        d.go = this.flies ? smooth(0, 2.5, speed) : 0.62 * smooth(0, 0.8, speed);
        d.look -= 0.5 * this.side * during(6.6, 7, 8, 8.8, e);
      } else if (this.dancing) this.ring(d, i, t - this.danced);
      // As a tree it keeps still, whichever way it last ran.
      d.turn = (1 - smooth(0, 0.5, d.rise)) * (((TAU * p - d.yaw + 3 * PI) % TAU) - PI);
    }
    // The tree has a new place now.
    if (awake && e > plan.over) {
      const shift = this.way(1e3);
      homes.forEach((h, i) => {
        const [x, z] = this.trail(1e3, i);
        homes[i] = [h[0] + x, h[1] + z];
      });
      if (!this.flies) {
        this.x += shift[0];
        this.z += shift[1];
        this.side = -this.side;
      }
      this.yaw = this.heading(1e3);
      this.woke = Infinity;
    }
    if (this.dancing && t - this.danced > round + 4) {
      for (let i = 1; i <= YOUNG; i++) homes[i] = [deer[i].x, deer[i].z];
      this.danced = Infinity;
    }
    for (const d of deer) {
      this.weigh(d);
      d.pose(d.who <= many);
    }
  }
  // Up out of the ice, the shake, the bow, and down again.
  carry(d, e, plan, late) {
    const young = d.who > 0;
    // The young ones wait until he has shaken himself, and are quicker.
    const at = young ? 3.4 + late : 0,
      k = young ? 0.55 : 1;
    const up = (e - at) / k;
    const back = e - (young ? (this.flies ? this.lag(d.who) : 0.6 * late) : 0);
    d.rise = smooth(...plan.rise, up) * (1 - smooth(...plan.sink, back));
    d.open = smooth(...plan.open, up) * (1 - smooth(...plan.close, back));
    const from = young ? at + 3 : plan.shake[0],
      long = young ? 0.9 : plan.shake[1] - plan.shake[0];
    const s = (e - from) / long;
    const force = s > 0 && s < 1 ? sin(PI * s) ** 0.7 * (1 - 0.45 * s) : 0;
    const swing = sin(TAU * (young ? 3 : 4) * s);
    d.look = 0.42 * force * swing;
    d.roll = 0.09 * force * sin(TAU * (young ? 3 : 4) * s - 0.9);
    // Before that a shiver goes through the tree.
    d.roll += 0.012 * during(0, 0.5, 1, 1.8, up) * sin(34 * up);
    const bow = during(...plan.bow, back - 0.1);
    d.kneel = 0.8 * bow;
    d.pitch -= 0.13 * bow;
    d.y -= 0.045 * bow * d.size * d.bulk * 3.3;
    d.poise = -0.62 * bow + 0.12 * during(4.6, 5.2, 5.4, 5.8, up);
    d.snow = max(1 - 0.8 * smooth(from + 0.1 * long, from + 0.8 * long, e), 0);
  }
  // Round the tree one behind the other, until each has its own place again.
  ring(d, i, e) {
    const home = this.homes[i],
      many = this.many;
    const late = 0.3 * (i - 1);
    const own = [home[0] - this.x, home[1] - this.z];
    const radius = 5.6,
      start = atan2(own[1], own[0]);
    // They fall in at even distances, the first one leading.
    const first = atan2(this.homes[1][1] - this.z, this.homes[1][0] - this.x);
    let slot = first - min(TAU / many, 0.62) * (i - 1) - start;
    slot = ((slot + 3 * PI) % TAU) - PI;
    const path = (x) => {
      const u = clamp((x - 1.6) / round);
      const run = mix(u, smooth(0, 1, u), 0.8);
      const join = smooth(0, 0.3, u);
      // On the way they spread out evenly.
      const spread = run * -(i - 1) * (TAU / many - min(TAU / many, 0.62));
      const a = start + slot * join + TAU * 1.5 * run + spread;
      const r = mix(hypot(...own), radius, join);
      return [r * cos(a), r * sin(a), 0, radius * TAU * 1.5 * run];
    };
    const speed = this.follow(d, path, e, [this.x, this.z]);
    // Round the tree they gallop.
    d.run = 1;
    d.beat = path(e)[3] / (this.strides.long[1] * girth * d.size * d.bulk);
    const [x0, z0] = path(e - 0.04),
      [x1, z1] = path(e + 0.04);
    const moving = smooth(0, 1.4, speed);
    let ahead = atan2(z0 - z1, x1 - x0);
    if (hypot(x1 - x0, z1 - z0) < 1e-4) {
      const [a, b] = path(clamp(e, 1.68, round + 1.5) - 0.05),
        [a1, b1] = path(clamp(e, 1.68, round + 1.5));
      ahead = atan2(b - b1, a1 - a);
    }
    // It turns no faster than an animal can.
    const pace = 1 - Math.exp(-6 * this.dt);
    d.bearing =
      e < 1 || d.bearing === undefined
        ? ahead
        : d.bearing + pace * (((((ahead - d.bearing + PI) % TAU) + TAU) % TAU) - PI);
    d.yaw = d.bearing;
    d.go = 0.95 * moving;
    d.y = d.pitch = 0;
    const end = round + 1.8 + 0.4 * late;
    d.rise = smooth(late * 0.5, late * 0.5 + 1.3, e) * (1 - smooth(end + 0.2, end + 1.3, e));
    d.open = smooth(late * 0.5 + 0.2, late * 0.5 + 1.6, e) * (1 - smooth(end, end + 1.1, e));
    d.snow = 0.25;
  }
}
