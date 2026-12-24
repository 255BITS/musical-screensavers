import { clamp, mix, smooth } from '../random.js';
import { Fox, stand } from './polar-fox.js';
import { strokes } from './polar-light.js';
import { prints } from './polar-land.js';
import { FoxGait } from './polar-gait.js';
import { drop } from './polar-great.js';

const { sin, cos, max, min, PI } = Math;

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
  }
  enter(act) {
    this.act = act;
    this.age = 0;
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
    const chase = calling && this.round === 0 ? 5 : 11;
    const running = this.act === 'run' && this.age > chase,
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
      this.spin = 3 * PI * smooth(0.1, 3.4, age);
      want.run = 0.75 * smooth(0, 0.3, age) * smooth(3.4, 2.9, age);
      want.lift = 0.45;
      want.neck = 0.5;
      want.turn = 0.75 * smooth(3, 2.4, age);
      paint = smooth(3.4, 2.8, age);
      shot = [X - 0.6, 1.5, 6.4, X - 0.5, 1.35, 0];
      if (age > 3.5) this.enter('sit');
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
        // The band of light turns into threads that weave the great one.
        this.recast = true;
      }
    } else if (act === 'meet') {
      big.size = 7;
      big.flat = false;
      const bow = smooth(5.2, 7.2, age) * smooth(12.2, 11, age);
      big.x = X - 6.35 + 0.6 * smooth(5, 7.2, age);
      // Its nose finds the other nose.
      if (age > 5.6 && age < 9.4)
        this.reach += (small.points[30] - big.points[30] - 0.01) * -Math.expm1(-5 * dt);
      big.x += this.reach;
      // Woven in the air, and then its own weight brings it down.
      const down = clamp((age - drop.from) / (drop.at - drop.from));
      big.y = drop.high * (1 - down * down) - 0.05 + (this.sink || 0);
      big.z = small.z * smooth(3, 5, age) - 1.5 * (1 - bow);
      big.pitch = 0;
      big.yaw = 0;
      big.airy = false;
      // It gathers itself before it goes.
      big.crouch = max(
        this.dip ? this.dip(age - drop.at) : 0,
        smooth(11.1, 11.9, age) * smooth(12.7, 12.1, age),
      );
      Object.assign(tall, {
        neck: mix(1.15 - 0.35 * smooth(2.6, 4, age) * smooth(5.2, 4.4, age), -0.62, bow),
        head: mix(0.05 - 0.35 * smooth(3.2, 4.4, age), -0.12, bow),
        turn: 0.35 * sin(0.9 * age) * smooth(1, 2, age) * smooth(4.4, 3.4, age),
        bow,
        lift: 0.75 + 0.25 * bow,
      });
      big.sweep = (0.16 + 0.2 * this.pulse) * sin(2.4 * age);
      now.weave = clamp(age / 3.6);
      now.there = smooth(1.5, 4, age);
      // Up on its feet, a step back, and then its nose.
      const up = smooth(2.2, 3.2, age);
      want.sit = 1 - up;
      want.neck = mix(1.25, mix(0.95, 0.42, smooth(6.4, 7.4, age)), up);
      want.head = mix(0.55, mix(0.42, 0.06, smooth(6.2, 7.4, age)), up);
      want.lift = 0.1 + 0.55 * up;
      small.sweep = 0.3 * up * sin(9 * age) * smooth(5.4, 6.6, age);
      if (age > 7.6 && this.count === 0) {
        this.count = 1;
        now.touch = last.touch = 1;
      }
      if (age > 9.6 && age < 11.6) {
        want.bow = 1;
        want.neck = 0.5;
        want.head = 0.3;
        want.lift = 1;
      }
      const close = smooth(5.6, 6.8, age) * smooth(10.4, 9.4, age);
      shot = close > 0.5 ? [X - 1.35, 0.95, 5.0, X - 1.35, 0.92, 0] : [X - 4.1, 1.7, 12.6, X - 4.1, 3.05, 0];
      if (age > 12) {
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
        if (!big.gait) big.phase += dt * 4.8;
        Object.assign(tall, { run: 1, bow: 0, neck: 0.45, head: 0, lift: 0.2, turn: 0 });
        want.head = 0.45;
        want.neck = 1.1;
        shot = [X - 1.4, 1.35, 11.5, X - 1.2 + 2.6 * f, 4.5 - 1.1 * f, 0];
        if (go > 0.4) this.spin = PI + PI * smooth(0.5, 1.3, go);
      }
      now.left = smooth(18, 15.6, age);
      if (age > 19) this.again();
    } else if (act === 'moon') {
      big.size = 9.4;
      big.pitch = 0;
      big.x = X - 3.2;
      // It sets with its moon, behind the mountains.
      big.y = 1.75 - 9 * smooth(15.5, 17.7, age);
      big.z = -11;
      big.yaw = 0;
      Object.assign(tall, { curl: 1, lift: 0 });
      now.moon = smooth(0.2, 5, age) * smooth(17.5, 15.5, age);
      now.weave = clamp((age - 1.6) / 4);
      now.there = smooth(3.4, 6, age);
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
        X - 1.7 - 0.3 * near,
        1.35 + 0.2 * near,
        8.6 - 1.3 * near,
        X - 1.75 - 0.3 * near,
        2.4 + 0.12 * near,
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
    small.pitch = air < 0 ? small.pitch * Math.exp(-12 * dt) : 0.34 * cos(PI * air);
    want.tuck = air < 0 ? 0 : sin(PI * air) ** 0.5;
    if (air >= 0) want.lift = 0.55;
    // Round its own tail: on a circle, nose along it, bent and leaning in.
    let round = 0;
    if (act === 'whirl') {
      const r = 0.42;
      small.x = this.pivot + r * sin(this.spin);
      small.z = -r * (1 - cos(this.spin));
      round = smooth(0.1, 0.7, this.age) * smooth(3.4, 2.7, this.age);
    }
    small.round = 2.4 * round;
    small.roll = 0.22 * round;
    const before = small.phase;
    if (!small.gait)
      small.phase +=
        dt *
        (act === 'whirl' ? 11 * want.run : air < 0 ? 2.1 + 3.7 * this.speed : 1.5) *
        min(1, 4 * small.pose.run);
    small.yaw = this.spin;
    this.aim(small, want, act === 'wake' ? 5 : 6, dt);
    if (air >= 0) small.pose.tuck = want.tuck;
    small.move(dt);
    // It stands there from the first thread on, for they need to know where to go.
    if (now.weave > 0) {
      this.aim(big, tall, 3.4, dt);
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
    now.touch *= Math.exp(-1.1 * dt);
    now.home = small.x;
    // The great one shuts its eyes for the kiss, and sleeps with them shut.
    const shut = act === 'moon' ? age < 13.2 : act === 'meet' && age > 7.1 && age < 9.2;
    now.shut += (shut - now.shut) * -Math.expm1(-5 * dt);
    this.lay(now.wet);
    const sky = clamp(this.held / 9);
    now.sheen += (sky * now.left * (act === 'moon' ? 0.62 : 1) - now.sheen) * -Math.expm1(-0.9 * dt);
    const slow = still ? 0.9 : act === 'run' ? 2.3 : act === 'meet' ? 1.9 : 1.6;
    ['ex', 'ey', 'ez', 'tx', 'ty', 'tz'].forEach((key, i) => {
      const v = this.drift,
        follow = i % 3 ? 0 : this.speed;
      v[key] =
        (v[key] ?? 0) + dt * (slow * slow * (shot[i] - now[key]) - 2 * slow * ((v[key] ?? 0) - follow));
      now[key] += dt * v[key];
    });
  }
  // The dark again, and a clean sky.
  again() {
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
