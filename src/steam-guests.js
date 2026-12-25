// The two steam animals no plate shows, with networks of their own
// (training/steam.md): a whale that swims by the fluke strokes of tagged whales,
// and a mouse with the hind legs of mice that ran on a treadmill.
import { around } from './radio/sea.js';
import { midline } from './radio/locomotion.js';
import { Feet } from './steam-stride.js';
import { clamp, mix, smooth, wrap } from './random.js';

const STEPS = 32;
const span = (v) => Math.max(...v) - Math.min(...v);

// The tags tell how the trunk rocks and how hard it works, stroke by stroke. What
// the tail does they do not: its bend is a tuna's, filmed from above and turned
// upright, as strong as the stroke and in step with the rocking.
export class Whale {
  constructor(gaits) {
    this.tall = 1;
    this.strokes = gaits.cycles('whale');
    this.tail = gaits.beat('Thunniform');
    this.seed = gaits.next();
    this.now = this.stroke(0);
    // Where in its beat the tuna's trunk tips as the whale's does.
    let best = -Infinity;
    for (let k = 0; k < STEPS; k++) {
      let sum = 0;
      for (let i = 0; i < STEPS; i++) sum += this.tip((i + k) / STEPS) * this.now.pitch[i];
      if (sum > best) [best, this.shift] = [sum, k / STEPS];
    }
  }
  begin() {
    this.turns = this.count = this.speed = this.fast = this.calm = 0;
    this.running = false;
    this.seed += 1009;
    this.now = this.was = this.stroke(0);
    this.pose = this.painted();
  }
  tip(phase) {
    return midline(this.tail, 0.3, phase) - midline(this.tail, 0.5, phase);
  }
  // It leaves the chimney steeply, and works harder for it.
  stroke(n) {
    const climb = [0.7, 0.45, 0.2][n] ?? 0,
      [pitch, effort, seconds] = this.strokes.paint([climb, n < 2 ? 2.8 : 3.4], this.seed + 31 * n);
    return {
      climb,
      pitch,
      effort,
      seconds: clamp(seconds[0], 2.3, 4.6),
      size: clamp(span(pitch) / 0.32, 0.65, 1.35),
    };
  }
  run() {}
  halt() {
    return this.speed / 1.6;
  }
  range(seconds) {
    return 0.8 * Math.max(0, seconds - 1);
  }
  // Held, it hangs in the air on strokes that hardly drive it.
  step(dt, room = Infinity) {
    const go = clamp(1.1 * room);
    this.calm += (1 - go - this.calm) * -Math.expm1(-1.2 * dt);
    this.turns += (dt / this.now.seconds) * mix(1, 0.55, this.calm);
    if (this.turns >= this.count + 1) {
      this.count++;
      this.was = this.now;
      this.now = this.stroke(this.count);
    }
    this.pose = this.painted();
    // It shoots forward with the stroke and glides between.
    const goal = go * 1.45 * mix(1, this.pose.effort, 0.8);
    this.speed += (goal - this.speed) * -Math.expm1(-1.6 * dt);
    return this.speed;
  }
  advance() {
    return this.pose;
  }
  painted() {
    const p = wrap(this.turns, 1),
      w = smooth(0, 0.3, p),
      both = (key) => mix(around(this.was[key], p), around(this.now[key], p), w),
      size = mix(this.was.size, this.now.size, w) * mix(1, 0.6, this.calm);
    return {
      legs: [],
      phase: p,
      stroke: this.turns,
      climb: this.now.climb,
      pitch: both('pitch') * mix(1, 0.6, this.calm),
      effort: both('effort'),
      // How far a place along it (0 nose, 1 flukes) is up, in lengths of the whale.
      bend: (s) => size * midline(this.tail, s, p + this.shift),
    };
  }
}

// Leg lengths of the recording (thigh and shank) in units of the drawing, the
// length of the foot, which carried no marker, and how long it stands.
const leg = 0.59,
  foot = 0.62,
  duty = 0.5;

export class Mouse {
  constructor(gaits) {
    this.tall = 0.78;
    const [kneeX, kneeY, ankleX, ankleY, hip, back, reach, stride] = gaits
      .cycles('mouse')
      .paint([14], gaits.next());
    Object.assign(this, { kneeX, kneeY, ankleX, ankleY, hip, back, reach });
    this.length = stride[0] * leg;
    // A cat lends the fore legs, in step with the hind ones.
    this.fore = gaits.stride('trot', undefined, undefined, 'gait', 'cat');
    this.stand();
  }
  begin() {
    this.feet = new Feet();
    this.phase = this.speed = this.fast = 0;
    this.k = 0.1;
    this.calm = 1;
    this.running = false;
    this.advance(0);
  }
  // The toes stand still on the belt for the first half of a stride. Where, is
  // where the foot keeps its length best as the ankle rolls over it.
  stand() {
    const stride = this.length / leg,
      n = duty * STEPS;
    let least = Infinity;
    for (let x = 0.2; x < 1.4; x += 0.02)
      for (let y = 0.02; y < 0.4; y += 0.02) {
        const low = Math.min(...this.ankleY) - y;
        let miss = 0;
        for (let k = 0; k <= n; k++)
          miss += (Math.hypot(x - (stride * k) / STEPS - this.ankleX[k], low - this.ankleY[k]) - foot) ** 2;
        if (miss < least) [least, this.toe, this.low] = [miss, x, low];
      }
    const slope = (x, k) => Math.atan2(x - this.ankleX[k % STEPS], this.ankleY[k % STEPS] - this.low);
    this.lifts = slope(this.toe - stride * duty, n);
    this.lands = slope(this.toe, 0);
    this.middle = (leg * (this.toe - (stride * duty) / 2)) / this.tall;
  }
  hind(p) {
    p = wrap(p, 1);
    const at = (v) => around(v, p),
      ankle = [at(this.ankleX), at(this.ankleY)],
      down = p < duty,
      s = clamp((p - duty) / (1 - duty)),
      a = mix(this.lifts, this.lands, smooth(0, 1, s)),
      toe = down
        ? [this.toe - (this.length / leg) * p, this.low]
        : [ankle[0] + foot * Math.sin(a), Math.max(this.low, ankle[1] - foot * Math.cos(a))],
      // in heights of the withers, from the ground under the hip
      up = ([x, y]) => [(leg * x) / this.tall, (leg * (y - this.low)) / this.tall];
    const [x, y] = up(toe);
    return {
      x,
      y,
      down,
      stifle: up([at(this.kneeX), at(this.kneeY)]),
      knee: up(ankle),
      fetlock: up([mix(ankle[0], toe[0], 0.6), mix(ankle[1], toe[1], 0.75)]),
    };
  }
  lent(i, p) {
    const l = this.fore.pose(p).legs[i],
      dx = l.x * (this.length / (this.fore.length * this.tall) - 1);
    return {
      ...l,
      x: l.x + dx,
      knee: [l.knee[0] + dx, l.knee[1]],
      fetlock: [l.fetlock[0] + dx, l.fetlock[1]],
    };
  }
  run() {
    this.running = true;
  }
  halt() {
    return this.speed / 4;
  }
  range(seconds) {
    return 2 * Math.max(0, seconds - 1);
  }
  step(dt, room = Infinity) {
    const goal = room < Infinity ? 0 : 2.6;
    this.speed += (goal - this.speed) * -Math.expm1(-4 * dt);
    // Slow is short steps; what sits has its feet under it.
    this.k += (clamp(this.speed / 1.6, 0.1, 1) - this.k) * -Math.expm1(-9 * dt);
    this.calm += ((goal ? 0 : 1) - this.calm) * -Math.expm1(-(goal ? 6 : 2) * dt);
    return this.speed;
  }
  advance(ground) {
    const step = Math.max(0, ground);
    this.phase += step / this.length / this.k;
    const pose = this.painted();
    pose.legs = this.feet.put(pose.legs, step / this.tall);
    return (this.pose = pose);
  }
  painted() {
    // While it sits all four feet are down.
    const p = this.phase,
      { k } = this,
      go = smooth(0.05, 0.4, k) * (1 - this.calm),
      legs = [this.hind(p + 0.5), this.lent(1, p + 0.5), this.hind(p), this.lent(3, p + 0.5)],
      hip = around(this.hip, p),
      back = around(this.back, p);
    return {
      phase: p,
      legs: legs.map((leg, i) => {
        // Drawn in to the middle of its stance.
        const dx = (k - 1) * (leg.x - (i % 2 ? 0 : this.middle)),
          dy = (go - 1) * leg.y;
        return {
          x: leg.x + dx,
          y: leg.y + dy,
          down: leg.down || go < 0.05,
          stifle: leg.stifle && [leg.stifle[0] + 0.5 * dx, leg.stifle[1]],
          knee: [leg.knee[0] + dx, leg.knee[1] + dy],
          fetlock: [leg.fetlock[0] + dx, leg.fetlock[1] + dy],
        };
      }),
      rise: (1.6 * leg * (hip + back)) / 2 / this.tall,
      pitch: Math.atan2(back - hip, around(this.reach, p)) + 0.32 * this.calm,
    };
  }
}
