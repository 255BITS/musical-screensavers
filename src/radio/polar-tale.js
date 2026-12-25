import { clamp, mix, smooth } from '../random.js';
import { Fox, stand } from './polar-fox.js';
import { strokes } from './polar-light.js';
import { prints } from './polar-land.js';
import { FoxGait, withers } from './polar-gait.js';
import { drop } from './polar-great.js';
import { Bounds } from './polar-bounds.js';

const { sin, cos, atan2, hypot, max, min, PI } = Math;
// The great one is woven far out over the lake, standing on the water, as tall
// in the picture as it will be on the bank. From there it leaps ashore.
const lake = { from: 3.7, eye: 12.6, near: 14.1, far: 38.6, water: -1.1, stay: 1.2 };
// When the great one begins to gather itself to leave (meet act, seconds).
const leaves = 11.4;
// How much of the chase is behind it: it eases into the run and out of it.
const chase = (age) => {
  const t = max(0, min(4.4, age - 0.1)),
    up = 0.9,
    down = 1.1,
    ramp = (u) => u * u * u * (1 - u / 2),
    all = 4.4 - (up + down) / 2;
  if (t < up) return (up * ramp(t / up)) / all;
  if (t < 4.4 - down) return (t - up / 2) / all;
  return 1 - (down * ramp((4.4 - t) / down)) / all;
};

// The Finnish word for the northern lights is revontulet, fox fires. A fox runs
// through a dark valley and paints them with its tail. Then the light gathers
// itself, and is a fox: it bows, they touch noses, and it is off over the
// mountains. On a rare night it lies down around the moon instead.
export class FoxFires {
  // gaits is w.gaits; without it (paper) the legs are drawn by rule.
  constructor(rng, cells, still, gaits) {
    this.rng = rng;
    this.cells = cells;
    this.still = still;
    this.small = new Fox(1);
    this.big = new Fox(7);
    this.gaits = gaits;
    this.route = null;
    // Where the great one took off and came down, this step.
    this.events = [];
    this.was = null;
    this.small.flat = this.small.ground = true;
    if (gaits) {
      this.small.gait = new FoxGait(gaits, 7);
      this.big.gait = new FoxGait(gaits, 11);
    }
    this.time = 0;
    this.act = 'wake';
    this.age = 0;
    this.round = 0;
    this.speed = 0;
    this.leap = -1;
    this.leaped = 9;
    this.spin = 0;
    this.sunk = 0;
    this.kissed = 99;
    this.stay = 0;
    this.far = false;
    this.steps = [];
    this.stepAt = 0;
    this.landed = [0, 0, 0, 0];
    this.held = 0;
    this.pulse = this.struck = 0;
    this.now = {
      wet: 0,
      sheen: 0,
      weave: 0,
      left: 1,
      there: 0,
      moon: 0,
      lids: 1,
      touch: 0,
      home: 0,
      shut: 0,
      ex: 0.35,
      ey: 0.62,
      ez: 3.5,
      tx: 0.12,
      ty: 0.62,
      tz: 0,
    };
    this.last = { ...this.now };
    this.out = { ...this.now };
    this.drift = {};
    this.small.lookAt = 0;
    // How high the ring round the moon hangs.
    this.high = 4.1;
  }
  enter(act) {
    this.act = act;
    this.age = this.stay = 0;
    this.far = false;
    this.count = 0;
  }
  aim(fox, want, rate, dt) {
    const k = -Math.expm1(-rate * dt);
    for (const key in want) fox.pose[key] += (want[key] - fox.pose[key]) * k;
  }
  step(dt, { beat, hit, low, linger }, calling) {
    const { now, last, small, big, still } = this;
    Object.assign(last, now);
    this.time += dt;
    this.age += dt;
    // Someone is reading the sky: stay at what comes before the great one.
    const until = calling && this.round === 0 ? 5 : 11;
    const running = this.act === 'run' && this.age > until,
      sitting = this.act === 'sit' && !calling && this.age > 3;
    if (linger && (running || sitting)) this.age -= dt;
    this.leaped += dt;
    const { act, age } = this;
    this.struck = max(this.struck * Math.exp(-4 * dt), beat ? 1 : 0, 0.7 * hit);
    this.pulse += (this.struck - this.pulse) * -Math.expm1(-8 * dt);
    const cue = (from, to) => age > to || (age > from && (beat || hit > 0.5));
    let speed = 0,
      paint = 0;
    const want = { ...stand },
      tall = { ...stand };
    let shot;
    // Round a circle, the camera and the story stay with its middle.
    const X = act === 'whirl' ? this.pivot : small.x;
    small.breath += dt * 2.2;
    big.breath += dt * 1.5;
    if (act === 'wake') {
      // It looks round, and tries the brush: one short stroke, straight up.
      want.neck = age < 1.6 ? 0.95 : 0.8;
      want.head = age < 1.2 ? 0.05 : -0.05;
      want.turn = age < 1.5 ? -0.5 : age < 2.6 ? 0.45 : 0;
      want.lift = age < 1.3 ? 0.1 : 0.25 + 1.2 * smooth(1.4, 2.2, age) * smooth(4.6, 3.4, age);
      small.sweep = age > 1.6 ? 0.5 * sin(3.2 * (age - 1.6)) * smooth(4.6, 3.6, age) : 0;
      paint = smooth(1.2, 2, age) * 0.8;
      shot = [X + 0.35, 0.72, 3.5 + 0.25 * age, X - 0.08, 0.72 + 0.05 * age, 0];
      if (cue(4.2, 5)) this.enter('run');
    } else if (act === 'run') {
      const long = calling && this.round === 0 ? 7 : 13.5;
      const k = smooth(0, 1.4, age) * smooth(long + 1.6, long, age);
      speed = (still ? 2 : 2.3) * k * (1 + 0.16 * low);
      want.run = k;
      want.neck = 0.42;
      want.head = -0.1;
      want.lift = 0.16;
      small.sweep = 0.3 * sin(1.9 * age) + 0.24 * this.pulse;
      paint = 1;
      if (this.leap < 0 && k > 0.8 && age < long - 0.8 && this.leaped > 1.5 && (beat || this.leaped > 2.6))
        this.leap = 0;
      const far = smooth(0.5, 7, age);
      shot = [
        X - 0.25 - 1.1 * far,
        0.85 + 0.35 * far,
        4.1 + 4.6 * far,
        X - 0.55 - 1.75 * far,
        0.85 + 1.75 * far,
        0,
      ];
      // Beside it for a moment, close enough to see it breathe.
      if (long > 9 && age > 6.6 && age < 9.6) shot = [X + 0.3, 0.7, 2.7, X - 0.2, 0.78, 0];
      if (age > long + 1.4) {
        this.pivot = small.x;
        this.enter('whirl');
      }
    } else if (act === 'whirl') {
      // Once and a half round after its own tail. That makes a ring.
      this.spin = 3 * PI * chase(age);
      want.run = 0.8 * smooth(0, 0.4, age) * smooth(4.5, 3.8, age);
      want.lift = 0.45;
      want.neck = 0.4;
      // (it looks round the inside of the circle, for the tail)
      want.turn = -0.6 * smooth(0.2, 0.9, age) * smooth(4.3, 3.6, age);
      paint = smooth(4.5, 3.9, age);
      shot = [X - 0.2, 1.55, 4.4, X - 0.2, 1.1, -0.8];
      if (age > 4.6) this.enter('sit');
    } else if (act === 'sit') {
      // Sits down and looks at what it has done.
      want.sit = 1;
      want.neck = 1.25;
      want.head = 0.5;
      want.lift = 0;
      shot = age < 1.5 ? [X - 0.75, 0.75, 2.5, X - 0.2, 0.85, 0] : [X - 2.6, 1.25, 9.4, X - 3, 3.0, 0];
      if (age > 3.4) {
        this.rare = calling;
        this.enter(calling ? 'moon' : 'meet');
        big.fresh = true;
        this.reach = 0;
        Object.assign(big.pose, stand, { lift: 0.5, neck: 1.1, curl: calling ? 1 : 0 });
        big.sweep = 0;
      }
    } else if (act === 'meet') {
      big.flat = false;
      // Whole, it stands there for a moment before it comes.
      if (age > 3.3 && this.stay < lake.stay) {
        this.stay += dt;
        this.age -= dt;
      }
      const ashore = clamp((age - lake.from) / (drop.at - lake.from)),
        dist = 1 / mix(1 / lake.far, 1 / lake.near, ashore),
        grown = dist / lake.near,
        spring = sin(PI * ashore);
      big.size = 7 * grown;
      this.far = age < drop.at + 0.2;
      // (up in time to gather itself, where it goes off in bounds)
      const bow = smooth(5.2, 7.2, age) * (big.gait ? smooth(11.4, 10.4, age) : smooth(12.2, 11, age));
      big.x = X - 6.35 + 0.6 * smooth(5, 7.2, age);
      // Its nose finds the other nose. (From a standstill: all at once, the
      // legs would be thrown into a stride within one frame.)
      if (age > 5.6 && age < 9.4)
        this.reach += (small.points[30] - big.points[30] - 0.01) * -Math.expm1(-5 * smooth(5.6, 6.9, age) * dt);
      big.x += this.reach;
      const eye = X - 4.1;
      big.x = eye + (big.x - eye) * grown;
      big.y = mix(lake.water, -0.05, ashore) + 1.5 * grown * 4 * ashore * (1 - ashore) + (this.sink || 0);
      big.z = small.z * smooth(3, 4.7, age) - 1.5 * (1 - bow) - (dist - lake.near);
      big.pitch = 0.1 * spring * cos(PI * ashore);
      big.yaw = -0.3 * spring;
      // Flying is not striding.
      if (big.gait?.place && age < drop.at + 0.3) big.gait.place = [big.x, big.y, big.z, big.yaw];
      big.airy = false;
      // It gathers itself before it goes.
      const give = max(
        this.dip ? this.dip(age - drop.at) : 0,
        0.8 * smooth(3.32, 3.62, age) * smooth(3.95, 3.7, age),
        big.gait ? 0 : smooth(11.1, 11.9, age) * smooth(12.7, 12.1, age),
      );
      // Its weight is not taken up all at once.
      big.crouch += (give - big.crouch) * -Math.expm1(-16 * dt);
      Object.assign(tall, {
        neck: mix(1.15 - 0.35 * smooth(2.6, 4, age) * smooth(5.2, 4.4, age), -0.62, bow),
        head: mix(0.05 - 0.35 * smooth(3.2, 4.4, age), -0.12, bow),
        turn: 0.35 * sin(0.9 * this.time) * smooth(1, 2, age) * smooth(4.4, 3.4, age),
        bow,
        lift: 0.75 + 0.25 * bow,
      });
      big.sweep = (0.16 + 0.2 * this.pulse) * sin(2.4 * this.time);
      now.weave = clamp(age / 3.2);
      // (its light is gone from the lake when it has long sunk out of sight)
      now.there = smooth(1.2, 3.3, age) * smooth(18.9, 17.6, age);
      // Up on its feet, a step back, and then its nose.
      const up = smooth(2.2, 3.2, age);
      want.sit = 1 - up;
      want.neck = mix(1.25, mix(0.95, 0.42, smooth(6.4, 7.4, age)), up);
      want.head = mix(0.55, mix(0.42, 0.06, smooth(6.2, 7.4, age)), up);
      want.lift = 0.1 + 0.55 * up;
      small.sweep = 0.3 * up * sin(9 * this.time) * smooth(5.4, 6.6, age);
      if (age > 7.6 && this.count === 0) {
        this.count = 1;
        this.kissed = 0;
      }
      if (age > 9.6 && age < 11.6) {
        want.bow = 1;
        want.neck = 0.5;
        want.head = 0.3;
        want.lift = 1;
      }
      const close = smooth(5.6, 6.8, age) * smooth(10.4, 9.4, age);
      // (from higher up while it is out there, to see it stand on its own image)
      const high = 1.6 * smooth(4.6, 3.8, age);
      shot =
        close > 0.5
          ? [X - 1.35, 0.95, 5.0, X - 1.35, 0.92, 0]
          : [X - 4.1, 1.7 + high, lake.eye, X - 4.1, 3.05 + 0.25 * high, 0];
      if (big.gait && age > leaves) {
        // Over the head of the little one, over the water, and over the range.
        this.leave(dt, X);
        const go = age - leaves,
          f = smooth(0.3, 5.2, go);
        Object.assign(tall, { run: 1, bow: 0, neck: 0.6, head: -0.05, lift: 0.3, turn: 0 });
        want.head = 0.45;
        want.neck = 1.1;
        // The camera goes along beside it, so that it is seen from the side.
        const along = max(0, min(6.5, 0.8 * (big.x - X + 4)));
        shot = [X - 1.4 + along, 1.35, 11.5 + f, X - 1.2 + 1.2 * along, 3.1 + 0.6 * f, 0];
        if (go > 1) this.spin = PI + PI * smooth(1.1, 1.9, go);
      } else if (!big.gait && age > 12) {
        // Over the head of the little one, and up.
        const go = age - 12,
          f = go / 6.6,
          // From a standstill, not all at once.
          e = (go < 0.8 ? (go * go) / 1.6 : go - 0.4) / 6.2;
        // Up in one great bound, far off, and down behind the mountains.
        big.x += 13 * e + 9 * e * e;
        big.y += 9 * sin(min(PI, 2.9 * f)) - 4 * f * f;
        big.z -= 46 * e ** 2.2;
        // Its nose goes where it goes.
        big.yaw = Math.atan2(101 * e ** 1.2, 13 + 18 * e) * smooth(0.1, 1.2, go);
        big.airy = true;
        big.pitch = 0.42 * cos(min(PI, 2.4 * f)) * smooth(0, 0.6, go);
        big.size = 7 - 1.6 * smooth(0.2, 1, f);
        big.phase += dt * 4.8;
        Object.assign(tall, { run: 1, bow: 0, neck: 0.45, head: 0, lift: 0.2, turn: 0 });
        want.head = 0.45;
        want.neck = 1.1;
        shot = [X - 1.4, 1.35, 11.5, X - 1.2 + 2.6 * f, 4.5 - 1.1 * f, 0];
        if (go > 0.4) this.spin = PI + PI * smooth(0.5, 1.3, go);
      }
      now.left = smooth(18, 15.6, age);
      if (age > 19) this.again();
    } else if (act === 'moon') {
      big.size = 6.7;
      big.pitch = 0;
      big.x = X - 3.2;
      // It sets with its moon, behind the mountains.
      big.y = this.high - 11 * smooth(15.5, 17.7, age);
      big.z = -11;
      big.yaw = 0;
      Object.assign(tall, { curl: 1, lift: 0 });
      now.moon = smooth(0.2, 5, age) * smooth(17.5, 15.5, age);
      now.weave = clamp((age - 1.6) / 4);
      now.there = smooth(3.4, 6, age) * smooth(17.7, 16.6, age);
      // The little one goes to sleep in the same way.
      const down = smooth(7, 9, age) * smooth(16.4, 15.2, age);
      want.sit = (1 - down) * smooth(16.8, 15.6, age);
      want.curl = down;
      want.neck = 1.2;
      want.head = 0.45;
      want.lift = 0;
      now.lids += ((down > 0.6 ? -0.1 : 1) - now.lids) * -Math.expm1(-3 * dt);
      const near = smooth(8.5, 11, age);
      shot = [
        // From high on the bank, so that the lake holds the whole of it again.
        X - 1.75 - 0.2 * near,
        2.9 + 0.1 * near,
        9.8 - 0.6 * near,
        X - 1.8 - 0.2 * near,
        2.95 + 0.1 * near,
        0,
      ];
      now.left = smooth(17.6, 15.6, age);
      this.spin = 5 * PI + PI * smooth(16.9, 17.8, age);
      if (age > 18) this.again();
    }
    this.sunk *= Math.exp(-0.45 * dt);
    const under = act === 'meet' ? smooth(16.8, 18.2, age) : 0;
    this.sunk = max(this.sunk, under);
    if (act !== 'moon') now.lids = sin(1.7 * this.time) + sin(2.9 * this.time) > 1.86 ? 0 : 1;
    // Legs keep pace with the ground.
    this.speed += (speed - this.speed) * -Math.expm1(-4 * dt);
    small.x += this.speed * dt;
    // A leap: it gathers (0.22 s), flies (0.66 s), and takes the landing.
    let air = -1,
      crouch = 0;
    if (this.leap >= 0) {
      this.leap += dt;
      const t = this.leap;
      if (t < 0.22) crouch = sin((0.5 * PI * t) / 0.22);
      else if (t < 0.88) {
        air = (t - 0.22) / 0.66;
        crouch = max(0, 1 - 6 * air);
      } else if (t < 1.2) crouch = 0.9 * sin((PI * (t - 0.88)) / 0.32);
      else {
        this.leap = -1;
        this.leaped = 0;
      }
      if (t >= 0.88 && t - dt < 0.88) this.burst(3, 1.4);
    }
    small.crouch = crouch;
    small.hop = air < 0 ? 0 : 0.52 * 4 * air * (1 - air);
    small.y = small.hop;
    // (its nose comes up with the push, not in one frame)
    small.pitch += ((air < 0 ? 0 : 0.34 * cos(PI * air)) - small.pitch) * -Math.expm1(-14 * dt);
    want.tuck = air < 0 ? 0 : max(0, sin(PI * air)) ** 0.8;
    if (air >= 0) want.lift = 0.55;
    // Round its own tail: a wide loop that draws in, the nose along it, the
    // body bent to the curve and banked into it.
    let round = 0,
      bend = 0,
      heading = this.spin;
    if (act === 'whirl') {
      const a = this.spin,
        in_ = clamp((a - PI) / (2 * PI)),
        r = mix(1.15, 0.6, in_ * in_ * (3 - 2 * in_)),
        // how fast the loop draws in, for the way the nose points
        dr = -0.55 * ((6 * in_ * (1 - in_)) / (2 * PI));
      small.x = this.pivot + r * sin(a);
      small.z = -r * (1 - cos(a));
      heading = atan2(dr * (1 - cos(a)) + r * sin(a), dr * sin(a) + r * cos(a));
      heading += 2 * PI * Math.round((a - heading) / (2 * PI));
      round = smooth(0.2, 0.9, this.age) * smooth(4.5, 3.7, this.age);
      bend = (1.2 / r) * round;
    }
    small.round = bend;
    small.roll = 0.32 * round;
    const before = small.phase;
    if (!small.gait)
      small.phase +=
        dt *
        (act === 'whirl' ? 11 * want.run : air < 0 ? 2.1 + 3.7 * this.speed : 1.5) *
        min(1, 4 * small.pose.run);
    small.yaw = heading;
    // How it turns and goes, so that its paws can be put where the body will be.
    const was = this.was ?? [small.x, small.z, small.yaw],
      k = -Math.expm1(-25 * dt),
      far = hypot(small.x - was[0], small.z - was[1]);
    small.wheel += ((small.yaw - was[2]) / dt - small.wheel) * k;
    small.going += (min(far / dt, 6) / small.size - small.going) * k;
    this.was = [small.x, small.z, small.yaw];
    if (small.gait) small.gait.turning = round;
    this.aim(small, want, act === 'wake' ? 5 : 6, dt);
    if (air >= 0) small.pose.tuck = want.tuck;
    small.move(dt);
    // It stands there from the first thread on, for they need to know where to go.
    if (now.weave > 0) {
      this.aim(big, tall, 3.4, dt);
      if (act === 'meet' && age < drop.at + 0.4)
        big.pose.tuck = 0.7 * max(0, sin(PI * clamp((age - lake.from) / (drop.at - lake.from))));
      big.move(dt);
    }
    if (small.gait && air < 0) for (const i of small.gait.landed) this.mark(i, 0.55);
    if (!small.gait && small.pose.run > 0.3 && air < 0)
      for (let i = 0; i < 4; i++) {
        const q = [0, 0.62, PI * 0.98, PI * 0.98 + 0.5][i] + PI;
        if (Math.floor((small.phase + q) / (2 * PI)) !== Math.floor((before + q) / (2 * PI)))
          this.mark(i, 0.55);
      }
    now.wet += (paint - now.wet) * -Math.expm1(-4 * dt);
    // The breath between them wells up, and goes slowly.
    this.kissed += dt;
    now.touch = this.kissed < 8 ? smooth(0, 0.55, this.kissed) * Math.exp(-0.9 * this.kissed) : 0;
    now.home = small.x;
    // The great one shuts its eyes for the kiss, and sleeps with them shut.
    const shut = act === 'moon' ? age < 13.2 : act === 'meet' && age > 7.1 && age < 9.2;
    now.shut += (shut - now.shut) * -Math.expm1(-5 * dt);
    this.lay(now.wet);
    const sky = clamp(this.held / 9);
    now.sheen += (sky * now.left * (act === 'moon' ? 0.62 : 1) - now.sheen) * -Math.expm1(-0.9 * dt);
    const slow = still ? 0.9 : act === 'run' ? 2.3 : this.route ? 3.2 : act === 'meet' ? 1.9 : 1.6;
    ['ex', 'ey', 'ez', 'tx', 'ty', 'tz'].forEach((key, i) => {
      const v = this.drift,
        follow = i % 3 ? 0 : this.speed;
      v[key] =
        (v[key] ?? 0) + dt * (slow * slow * (shot[i] - now[key]) - 2 * slow * ((v[key] ?? 0) - follow));
      now[key] += dt * v[key];
    });
  }
  // Three bounds: onto the water, up onto the range, and over it.
  leave(dt, X) {
    const { big } = this,
      t = this.age - leaves;
    this.route ??= new Bounds(this.gaits, {
      from: [big.x, big.y, big.z],
      withers: withers * big.size,
      gather: 0.6,
      seed: 11,
      to: [
        { to: [X + 5, -1.1, -3.8], height: 0.8, flight: 1.05 },
        { to: [X + 13, 3.3, -9], height: 0.7, flight: 0.95 },
        { to: [X + 22, -8, -16], height: 1.4, flight: 1.1 },
      ],
    });
    const at = this.route.at(t),
      before = big.gait.leap,
      fall = before ? (at.y - before.y) / dt : 0;
    this.events.length = 0;
    if (before)
      for (const [kind, p] of [
        ['off', 0.25],
        ['down', 0.75],
      ])
        if (before.bound === at.bound && before.progress < p && at.progress >= p)
          this.events.push({ kind, bound: at.bound });
    big.gait.leap = at;
    // Its nose goes where it goes, and it leans into the turn.
    const turn = atan2(sin(at.heading - big.yawed), cos(at.heading - big.yawed)) * -Math.expm1(-4 * dt);
    big.yawed += turn * smooth(0.2, 0.9, t);
    big.yaw = big.yawed;
    big.roll = -0.12 * (turn / dt);
    [big.x, big.y, big.z] = [at.x, at.y, at.z];
    big.pitch = 0.4 * at.slope;
    big.crouch = at.crouch;
    // How high the leap carries it, for the colors that go by height.
    big.up = ((at.pose.front + at.pose.rear) / 2) * withers * big.size * at.weight;
    // The tail comes after: down as it rises, up as it falls.
    big.trail += (max(-0.7, min(0.7, -0.07 * fall)) - big.trail) * -Math.expm1(-5 * dt);
  }
  // The dark again, and a clean sky.
  again() {
    const { big } = this;
    this.route = null;
    this.events.length = 0;
    big.yawed = big.roll = big.trail = big.crouch = big.up = 0;
    if (big.gait) big.gait.leap = null;
    const { now, last } = this;
    this.round++;
    this.held = 0;
    for (let i = 0; i < strokes; i++) this.cells[4 * i + 3] = -999;
    now.left = last.left = 1;
    now.weave = last.weave = now.there = last.there = now.moon = last.moon = 0;
    this.spin = 0;
    this.small.z = 0;
    this.enter('wake');
  }
  mark(leg, power) {
    const foot = this.small.legs[leg];
    this.steps[this.stepAt++ % prints] = [foot[18], power, foot[20], this.time];
  }
  burst(many, power) {
    for (let i = 0; i < many; i++) this.mark(i % 4, power);
  }
  // One more thread of light where the end of the tail is.
  lay(wet) {
    const { cells, small } = this,
      row = 4 * strokes;
    if (wet < 0.03) return;
    cells.copyWithin(4, 0, row - 4);
    cells.copyWithin(row + 4, row, 2 * row - 4);
    cells.set(small.tip, 0);
    cells[3] = this.time;
    cells[row] = wet * (0.75 + 0.35 * this.pulse);
    this.held += 1 / 30;
  }
  read(f) {
    for (const key in this.now) this.out[key] = mix(this.last[key], this.now[key], f);
    return this.out;
  }
}
