import { clamp, mix, shuffled, smooth } from '../random.js';
import { poses, LEGS } from './tesla-cat.js';
import { prey } from './tesla-prey.js';
import { yarn } from './tesla-yarn.js';
import { CROWN, place } from './tesla-giant.js';

export const LENGTH = 1.55;
const sign = (x) => (x < 0 ? -1 : 1);

// What the cat does, written down as it happens. Every yield is one tick.
export class Play {
  constructor({ wire, cat, omen, rng, still, crown }) {
    Object.assign(this, { wire, cat, omen, rng, still, crown });
    this.dt = 1 / 30;
    this.time = 0;
    this.hit = 0;
    this.calm = 0;
    this.beat = false;
    this.x = -0.1;
    this.y = wire.high;
    this.air = 0;
    this.seen = 0;
    this.goal = {
      drawn: 0,
      wound: 0,
      gap: 0,
      seen: 0,
      giant: 0,
      close: 0,
      maw: 0,
      gold: 0,
      moon: 0,
      swallow: 0,
    };
    this.rate = {
      drawn: 0.8,
      wound: 0.9,
      gap: 7,
      seen: 2.2,
      giant: 0.75,
      close: 0.5,
      maw: 2.2,
      gold: 3,
      moon: 0.85,
      swallow: 0.62,
    };
    this.giant = this.close = 0;
    this.maw = this.gold = this.moon = this.cheer = this.surge = 0;
    this.goldAge = this.rested = 9;
    // How long the great cat has been away.
    this.rest = 99;
    this.lid = 1;
    this.doze = 0;
    // The great paw: where, how it leans, and whether it is there.
    this.claw = [9, -9, 0.4, 0];
    this.perch = this.watch = null;
    this.cheering = 0;
    this.glance = [0, 0];
    this.gaze = [0, 0];
    this.look = [0, 0];
    this.wink = this.awe = 0;
    // What the cat was about when it stepped out of the lightning's way.
    this.aside = { on: false, x: 0, goal: null, stiff: 0, face: 1 };
    this.shut = 0;
    this.nextWink = 3;
    this.burst = { age: 9, power: 0 };
    this.paws = Array.from({ length: 6 }, () => [0, 0, 9]);
    this.last = this.x;
    this.eager = 0;
    this.cast = shuffled(prey, rng);
    this.scene = this.script();
    this.met = this.act = 0;
  }
  ground(x) {
    const { wire, crown } = this;
    // The rounded top of a coil, then the wire.
    const u = (Math.abs(x) - wire.span) / 0.62;
    const top = Math.abs(u) < 1 ? crown + 0.2 * Math.sqrt(1 - u * u) - 0.02 : -9;
    return mix(wire.rest(clamp(x, -wire.span, wire.span)), top, smooth(0.75, 0.5, Math.abs(u)));
  }
  spark(x, y) {
    const old = this.paws.reduce((a, b) => (b[2] > a[2] ? b : a));
    old[0] = x;
    old[1] = y;
    old[2] = 0;
  }
  // Wait this long. An accent in the music may end the wait early.
  *wait(seconds, least = seconds) {
    for (let t = 0; t < seconds; t += this.dt) {
      if (t > least && this.hit > 0.55) return;
      yield;
    }
  }
  *walk(x, speed = 0.8) {
    const { cat } = this;
    cat.goal = poses.walk;
    cat.stiff = 9;
    let v = 0;
    while (Math.abs(x - this.x) > 0.04) {
      const way = sign(x - this.x);
      cat.face = way;
      const turned = Math.cos(cat.yaw) * way > 0.5;
      const want = turned
        ? speed * (0.8 + 0.45 * this.eager) * smooth(0, 0.4, Math.abs(x - this.x) + 0.1)
        : 0;
      v += (want - v) * 0.14;
      const step = way * Math.min(v * this.dt, Math.abs(x - this.x));
      this.x += step;
      yield;
    }
    cat.goal = poses.stand;
  }
  *leap(x, height, seconds, to = this.ground(x)) {
    const { cat, wire } = this;
    const x0 = this.x,
      y0 = this.y,
      way = sign(x - x0);
    cat.face = way;
    cat.goal = poses.launch;
    this.spark(x0, y0);
    // First it rears on its hind legs, and only then lets go.
    const push = 0.13;
    let lean = 0;
    this.air = 1;
    for (let t = 0; t < seconds; t += this.dt) {
      const q = clamp((t - push) / (seconds - push));
      this.x = mix(x0, x, q);
      this.y = mix(y0, to, q) + 4 * height * q * (1 - q);
      lean = 0.42 * (1 - 2 * q) * smooth(push, push + 0.1, t);
      cat.pitch += (lean - cat.pitch) * 0.22;
      cat.stiff = 20;
      cat.goal = t < push ? poses.launch : q < 0.36 ? poses.leap : q < 0.64 ? poses.gather : poses.reach;
      yield;
    }
    this.x = x;
    this.y = to;
    this.air = 0;
    cat.goal = poses.crouch;
    cat.stiff = 11;
    wire.ring = 1;
    this.spark(x - 0.3, this.y);
    this.spark(x + 0.3, this.y);
  }
  explode(power = 1) {
    this.burst = { age: 0, power, fresh: true };
    this.goal.drawn = this.goal.wound = 0;
    this.rate.drawn = this.rate.wound = 5;
  }
  // The wire rears up into the backbone of the beast, and the beast steps out of it.
  *arrive() {
    const { wire, cat } = this;
    cat.snap(poses.sit);
    yield* this.wait(0.5);
    wire.draw({ line: cat.line(), eye: null }, this.x, LENGTH, 1);
    this.rate.drawn = 0.9;
    this.goal.drawn = 1;
    yield* this.wait(2.3, 1.8);
    this.goal.seen = 1;
    this.explode(0.6);
    yield* this.wait(1.5);
    cat.goal = poses.bow;
    cat.stiff = 6;
    yield* this.wait(1.2);
  }
  *tease(kind) {
    const { cat, wire } = this;
    const way = this.x > 0 ? -1 : 1,
      px = way * 1.35;
    yield* this.walk(-way * 2.05, 1.1);
    cat.face = way;
    wire.draw(kind, px, 1.2, way);
    this.rate.drawn = 0.75;
    this.goal.drawn = 1;
    this.goal.close = 0.8;
    this.look = [way, 0.5];
    yield* this.wait(1.3);
    cat.goal = poses.crouch;
    cat.stiff = 6;
    yield* this.wait(1.0);
    // Creep, then stop with the hips going from side to side.
    for (let t = 0; t < 1.3; t += this.dt) {
      this.x += way * 0.22 * this.dt;
      yield;
    }
    for (let t = 0; t < 2.2; t += this.dt) {
      cat.goal = {
        ...poses.crouch,
        hipY: 0.44 + 0.03 * Math.sin(17 * t),
        hipX: -0.36 + 0.02 * Math.sin(8.5 * t),
      };
      if (t > 0.5 && this.hit > 0.5) break;
      yield;
    }
    yield* this.leap(px - 0.1 * way, 0.95, 0.72);
    this.explode();
    this.goal.close = 0;
    yield* this.wait(0.8);
    // Where did it go?
    cat.goal = poses.stand;
    this.look = [-1, 0.1];
    yield* this.wait(0.8);
    this.look = [1, 0.3];
    yield* this.wait(0.7);
    this.look = [0, 0];
  }
  // It sits on a coil. The wire breaks, and something looks in at the window.
  *dark() {
    const { cat, wire } = this;
    const way = sign(this.x || 1);
    yield* this.walk(way * wire.span, 1.5);
    cat.face = -way;
    cat.goal = { ...poses.sit, tailA: 4.45, tailB: 0.13 };
    cat.stiff = 7;
    this.look = [0, 0];
    this.goal.close = 0.1;
    yield* this.wait(1.6, 0.8);
    this.goal.gap = 1;
    this.rate.gap = 6;
    this.look = [-way, 0.2];
    yield* this.wait(0.5);
    this.goal.moon = 1;
    yield* this.wait(1.7);
    this.look = [-way, 1];
    yield* this.wait(1.3);
    this.doze = 0.5;
    yield* this.wait(1.4, 0.9);
    cat.goal = poses.crouch;
    yield* this.wait(0.7, 0.35);
    // Its eye goes with the jump.
    yield* this.leap(-way * wire.span, 1.25, 1.35);
    cat.goal = { ...poses.sit, tailA: 4.45, tailB: 0.13 };
    cat.face = way;
    this.look = [way, 1];
    yield* this.wait(1.1);
    this.doze = 0.5;
    this.goal.moon = 0;
    yield* this.wait(0.5);
    this.rate.gap = 5;
    this.goal.gap = 0;
    this.strike();
    this.goal.close = 0;
    yield* this.wait(0.8);
    this.look = [0, 0];
    yield* this.wait(0.8);
  }
  // A strong stroke lights the workshop. It comes up softly and never in a row.
  strike() {
    if (this.rested < 1.7) return;
    this.rested = 0;
  }
  // The paw goes to a place in this many seconds.
  *paw(to, seconds) {
    const from = this.claw.slice();
    for (let t = 0; t < seconds; t += this.dt) {
      const q = smooth(0, 1, (t + this.dt) / seconds);
      for (let i = 0; i < 3; i++) this.claw[i] = mix(from[i], to[i], q);
      this.watch = this.claw;
      yield;
    }
  }
  // Is all of nature one great cat? The two coils are its eyes.
  *great() {
    const { cat, wire, goal } = this;
    cat.paw = null;
    for (const key of ['drawn', 'wound', 'gap', 'close', 'moon']) goal[key] = 0;
    this.rest = -20;
    this.rate.drawn = this.rate.wound = 2.5;
    goal.giant = 1;
    // The great eyes follow the small cat along the wire.
    const way = this.met % 2 ? -1 : 1;
    this.look = [way, 0.5];
    yield* this.walk(1.5 * way, 1.7);
    yield* this.walk(0.45 * way, 1.1);
    cat.face = -way;
    cat.goal = poses.sit;
    this.look = [0, 0.8];
    this.shut = 0.42;
    yield* this.wait(0.7);
    // A paw as large as the window comes up behind it.
    const lean = 0.42 * way;
    this.claw = [way * 6.4, -7.5, lean, 1];
    this.look = [way, 0.3];
    yield* this.paw([way * 3.9, 0.9, lean], 1.15);
    cat.goal = poses.crouch;
    cat.face = way;
    yield* this.paw([way * 4.1, 1.35, lean - 0.12 * way], 0.45);
    // It bats, and the small cat goes up on top of its head.
    const top = place(wire.span, 0, CROWN)[1] + 0.02;
    const jump = this.leap(0, 0.9, 0.95, top),
      swat = this.paw([way * 1.7, -1.35, lean + 0.35 * way], 0.3);
    let done = false,
      struck = false;
    while (!done) {
      done = jump.next().done;
      if (swat.next().done && !struck) {
        struck = true;
        wire.ring = 1.7;
        for (const s of [-0.4, 0, 0.4]) this.spark(way * 0.9 + s, wire.high);
        this.strike();
      }
      if (!done) yield;
    }
    this.perch = top;
    cat.goal = poses.sit;
    cat.face = -way;
    this.look = [way, -1];
    this.watch = null;
    yield* this.paw([way * 6.2, -8.5, lean], 0.8);
    this.claw[3] = 0;
    this.look = [0, -0.8];
    this.shut = 0.42;
    yield* this.wait(0.5);
    // A wave of gold travels out from the two coil eyes. The cat's
    // weight still holds the wire when it comes down from the crest.
    this.goldAge = 0;
    goal.gold = 1;
    this.shut = 0.42;
    yield* this.wait(2.4);
    this.cheering = 0.38;
    this.strike();
    yield* this.wait(1.2);
    this.rate.gold = 0.8;
    goal.gold = 0;
    goal.giant = 0;
    this.perch = null;
    yield* this.leap(0.2 * way, 0.3, 0.8, this.ground(0.2 * way));
    wire.ring = 1.4;
    cat.goal = poses.sit;
    this.look = [0, 0.4];
    yield* this.wait(1.2);
    this.cheering = this.rest = 0;
    this.look = [0, 0];
    yield* this.wait(0.8);
  }
  // Whatever was going on, it is over.
  reset() {
    this.claw[3] = 0;
    this.watch = this.perch = null;
    this.cheering = 0;
    for (const key of ['maw', 'gold', 'swallow']) this.goal[key] = 0;
  }
  *script() {
    yield* this.arrive();
    yield* this.acts();
  }
  *acts() {
    for (;;) {
      const act = this.act++;
      if (act % 4 === 0) yield* this.dark();
      else if (act % 4 === 2) yield* yarn(this, 9.5);
      else yield* this.tease(this.cast[(act >> 1) % this.cast.length]);
    }
  }
  *interrupted() {
    yield* this.great();
    yield* this.acts();
  }
  // Out of the way of what is coming: it trots to the middle and sits under
  // the arch. Afterwards it goes back and takes up what it was doing, which
  // waits meanwhile. False when there is nothing to wait for.
  makeWay(dt) {
    const { cat, wire, aside } = this;
    const want =
      this.awe > 0.15 &&
      this.perch === null &&
      this.giant < 0.05 &&
      this.seen > 0.9 &&
      wire.gap < 0.01 &&
      wire.ball.on < 0.05;
    if (this.air || !(want || aside.on)) return false;
    if (!aside.on) {
      Object.assign(aside, { on: true, x: this.x, goal: cat.goal, stiff: cat.stiff, face: cat.face });
      cat.paw = null;
    }
    const d = (want ? 0 : aside.x) - this.x;
    if (Math.abs(d) > 0.06) {
      cat.goal = poses.walk;
      cat.stiff = 10;
      cat.face = sign(d);
      if (Math.cos(cat.yaw) * cat.face > 0.5) {
        const step = clamp(d, -2 * dt, 2 * dt);
        this.x += step;
      }
    } else if (want) {
      cat.goal = poses.sit;
      cat.stiff = 7;
    } else {
      cat.goal = aside.goal;
      cat.stiff = aside.stiff;
      cat.face = aside.face;
      aside.on = false;
    }
    return true;
  }
  // Settle only after a leap has landed. A quiet start shows the animal
  // supported by the wire instead of playing its arrival on an empty stage.
  settle() {
    const { cat, wire, goal } = this;
    this.reset();
    this.aside.on = false;
    for (const key of ['drawn', 'wound', 'gap', 'close', 'moon', 'giant']) goal[key] = 0;
    this.rate.drawn = this.rate.wound = 1.1;
    this.look = [0, 0.12];
    cat.goal = poses.sit;
    cat.stiff = 8;
    cat.paw = null;
    if (this.time === 0) {
      cat.snap(poses.sit);
      this.seen = 1;
      wire.sag[1] = 1;
    }
    goal.seen = 1;
    this.scene = this.acts();
  }
  step(dt, air, punch, music = 1) {
    const { cat, wire, goal, rate, omen } = this;
    const quiet = music < 0.04 && !this.air && this.perch === null;
    if (quiet && !this.quiet) this.settle();
    this.quiet = quiet;
    wire.rough = 0.009 + 0.075 * music;
    wire.power = 0.54 + 0.32 * music;
    this.time += dt;
    this.dt = dt;
    this.beat = air.justBeat;
    const raw = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1];
    this.hit = clamp(2.4 * (raw - this.calm));
    this.calm += (raw - this.calm) * -Math.expm1(-1.3 * dt);
    this.eager += (air.level - this.eager) * -Math.expm1(-2 * dt);
    // The rare event may interrupt anything but a jump and the arrival.
    if (!quiet && omen.value.y >= 0 && omen.value.z > this.met && !this.air && this.seen > 0.9) {
      this.met = omen.value.z;
      this.reset();
      this.scene = this.interrupted();
      this.aside.on = false;
    }
    if (!quiet && !this.makeWay(dt)) this.scene.next();
    if (this.hit > 0.5) this.strike();
    this.rested += dt;
    this.rest += dt;
    this.surge = smooth(0, 0.5, this.rested) * Math.exp(-1.2 * Math.max(0, this.rested - 0.5));
    this.goldAge += dt;
    this.doze -= dt;
    this.lid = 1 - Math.sin(Math.PI * clamp(this.doze / 0.5));
    this.cheer += (this.cheering - this.cheer) * -Math.expm1(-(this.cheering ? 3.5 : 0.9) * dt);
    const slide = (key, now) => now + clamp(goal[key] - now, -rate[key] * dt, rate[key] * dt);
    wire.drawn = slide('drawn', wire.drawn);
    wire.ball.on = slide('wound', wire.ball.on);
    wire.gap = slide('gap', wire.gap);
    this.seen = slide('seen', this.seen);
    for (const key of ['giant', 'maw', 'gold', 'moon']) this[key] = slide(key, this[key]);
    wire.swallow = slide('swallow', wire.swallow);
    this.close += (goal.close - this.close) * -Math.expm1(-1.1 * dt);
    this.burst.age += dt;
    this.shut -= dt;
    for (const p of this.paws) p[2] += dt;
    wire.sag[0] = this.x;
    const heavy = this.air || this.perch ? 0 : this.seen;
    wire.sag[1] += (heavy - wire.sag[1]) * -Math.expm1(-9 * dt);
    wire.step(dt, this.hit);
    if (!this.air) this.y = this.perch ?? this.ground(this.x);
    // The eyes find what the cat is thinking about, and shut now and then.
    // While charge gathers overhead, both cats look up at it.
    for (let i = 0; i < 2; i++)
      this.gaze[i] += (mix(this.look[i], i, this.awe) - this.gaze[i]) * -Math.expm1(-7 * dt);
    // The great one looks at the paw, or else at the small cat.
    const [sx, sy] = this.watch ?? [this.x, this.y];
    const wish = [sx, clamp((sy - 0.9) / 1.6, -1, 1)];
    for (let i = 0; i < 2; i++) this.glance[i] += (wish[i] - this.glance[i]) * -Math.expm1(-6 * dt);
    this.nextWink -= dt;
    if (this.nextWink < 0) {
      this.nextWink = 2.2 + 3.5 * this.rng();
      this.wink = 1;
    }
    this.wink = Math.max(0, this.wink - 4.5 * dt);
    cat.blink = Math.sin(Math.PI * this.wink) ** 2;
    const under = (dx) =>
      this.air || this.perch ? 0 : (this.ground(this.x + LENGTH * dx) - this.y) / LENGTH;
    if (!this.air) cat.pitch *= Math.exp(-14 * dt);
    cat.look = this.gaze;
    // The legs go by where the cat really got to; a leap is not walked.
    cat.step(dt, this.air ? 0 : (this.x - this.last) / LENGTH, under);
    this.last = this.x;
    for (const i of cat.steps) {
      const b = 4 * (LEGS + 4 * i + 3);
      this.spark(this.x + LENGTH * cat.bones[b + 2], this.y + LENGTH * cat.bones[b + 3] - 0.05);
    }
  }
}
