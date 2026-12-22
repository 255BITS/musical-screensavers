import { clamp, mix, shuffled, smooth } from '../random.js';
import { poses } from './tesla-cat.js';
import { prey } from './tesla-line.js';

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
    this.goal = { drawn: 0, wound: 0, gap: 0, seen: 0, giant: 0, close: 0 };
    this.rate = { drawn: 0.8, wound: 0.9, gap: 7, seen: 2.2, giant: 0.75, close: 0.5 };
    this.giant = this.close = 0;
    this.gaze = [0, 0];
    this.look = [0, 0];
    this.wink = 0;
    this.shut = 0;
    this.nextWink = 3;
    this.flash = 0;
    this.burst = { age: 9, power: 0 };
    this.paws = Array.from({ length: 6 }, () => [0, 0, 9]);
    this.moved = 0;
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
      this.moved += step;
      yield;
    }
    cat.goal = poses.stand;
  }
  *leap(x, height, seconds) {
    const { cat, wire } = this;
    const x0 = this.x,
      y0 = this.y,
      way = sign(x - x0);
    cat.face = way;
    cat.goal = poses.leap;
    cat.stiff = 17;
    this.air = 1;
    this.spark(x0, y0);
    for (let t = 0; t < seconds; t += this.dt) {
      const q = Math.min(1, t / seconds);
      this.x = mix(x0, x, q);
      this.y = mix(y0, this.ground(x), q) + 4 * height * q * (1 - q);
      cat.pitch = 0.62 * (1 - 2 * q);
      if (q > 0.72) cat.goal = poses.crouch;
      yield;
    }
    this.x = x;
    this.air = 0;
    cat.pitch = 0;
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
  // The wire humps up into the outline of a cat, and the cat steps out of it.
  *arrive() {
    const { wire, cat } = this;
    cat.snap(poses.sit);
    yield* this.wait(0.5);
    wire.draw('sitter', this.x - 0.2 * LENGTH, 0.93, 1);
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
    wire.draw(kind, px, kind === 'mouse' ? 1.25 : 1.2, way);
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
      this.moved += way * 0.1 * this.dt;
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
  *yarn(seconds) {
    const { cat, wire } = this,
      { ball } = wire;
    let way = this.x > 0 ? -1 : 1;
    yield* this.walk(way * -1.3);
    cat.face = way;
    ball.x = this.x + way * 1.55;
    ball.r = 0.56;
    let v = 0,
      up = 0;
    ball.y = 0;
    this.rate.wound = 0.7;
    this.goal.wound = 1;
    this.goal.close = 0.7;
    this.look = [way, -0.1];
    yield* this.wait(1.5);
    cat.goal = poses.sit;
    let lift = 0,
      swat = 9,
      idle = 0;
    const reach = 1.32,
      wall = wire.span - 0.85;
    for (let t = 0; t < seconds; t += this.dt) {
      const gap = ball.x - this.x;
      way = sign(gap);
      idle += this.dt;
      swat += this.dt;
      const to = clamp(ball.x - way * reach, -wire.span + 0.5, wire.span - 0.5) - this.x;
      up -= 6.6 * this.dt;
      ball.y = Math.max(0, ball.y + up * this.dt);
      if (ball.y === 0 && up < -1) {
        up *= -0.35;
        wire.ring = 0.5;
        this.spark(ball.x, this.ground(ball.x));
      }
      if (ball.y > 0.25) {
        this.look = [clamp(gap), clamp(ball.y)];
        cat.goal = poses.stand;
        lift *= 0.8;
      } else if (Math.abs(gap) > reach + 0.12 && Math.abs(to) > 0.05) {
        cat.goal = poses.walk;
        cat.stiff = 10;
        cat.face = way;
        const step = clamp(to, -1.5 * this.dt, 1.5 * this.dt);
        this.x += step;
        this.moved += step;
        lift *= 0.8;
      } else {
        cat.goal = poses.sit;
        cat.face = way;
        lift += (1 - lift) * 0.2;
        if (idle > 0.45 && (this.beat || idle > 1.3)) {
          v = way * (1.5 + 0.9 * this.hit);
          // At the end of the wire it goes up and over the cat's own head.
          if (ball.x * way > 1.2) {
            v = -way * 1.9;
            up = 3.9;
          }
          swat = idle = 0;
          this.spark(ball.x - way * ball.r, this.y + 0.6);
        }
      }
      // It rolls down into the sag of the wire and back.
      v *= Math.exp(-0.55 * this.dt);
      v -= 0.5 * ball.x * this.dt;
      if (Math.abs(ball.x) > wall && v * ball.x > 0) v *= -0.7;
      ball.x += v * this.dt;
      ball.roll += (v * this.dt) / ball.r;
      const s = Math.exp(-7 * swat);
      cat.paw = [mix(0.44, 0.72, s), mix(0.52 + 0.08 * Math.sin(5 * t), 0.5, s), lift];
      if (ball.y <= 0.25) this.look = [0.9 * way, -0.15];
      yield;
    }
    // Enough: it jumps right into the middle of it.
    cat.paw = null;
    cat.goal = poses.crouch;
    yield* this.wait(0.5);
    yield* this.leap(clamp(ball.x, -1.9, 1.9), 0.8, 0.55);
    this.explode();
    this.goal.close = 0;
    yield* this.wait(0.6);
    this.look = [0, 0];
  }
  // It sits on a coil. The wire breaks, and the cat is the only light there is.
  *dark() {
    const { cat, wire } = this;
    const way = sign(this.x || 1);
    yield* this.walk(way * wire.span, 1.3);
    cat.face = -way;
    cat.goal = { ...poses.sit, tailA: 4.45, tailB: 0.13 };
    cat.stiff = 7;
    this.look = [0, 0];
    this.goal.close = 0.3;
    yield* this.wait(3.6, 2);
    cat.face = -way;
    this.goal.gap = 1;
    this.rate.gap = 6;
    this.look = [-way, 0];
    yield* this.wait(0.9);
    cat.goal = poses.crouch;
    yield* this.wait(0.8, 0.35);
    yield* this.leap(-way * wire.span, 1.25, 1.35);
    this.rate.gap = 5;
    this.goal.gap = 0;
    this.flash = 1;
    this.goal.close = 0;
    yield* this.wait(0.5);
    cat.goal = { ...poses.sit, tailA: 4.45, tailB: 0.13 };
    this.look = [0, 0];
    yield* this.wait(1.6);
  }
  // Is all of nature one great cat? The two coils are its eyes.
  *great() {
    const { cat, omen, wire } = this;
    cat.paw = null;
    this.goal.drawn = this.goal.wound = this.goal.gap = this.goal.close = 0;
    this.rate.drawn = this.rate.wound = 2.5;
    this.goal.giant = 1;
    // The great eyes follow the small cat along the wire.
    const way = this.x > 0 ? 1 : -1;
    yield* this.walk(1.5 * way, 1.5);
    cat.goal = poses.sit;
    cat.face = -way;
    this.look = [0, 0.7];
    while (omen.value.y >= 0 && omen.value.y < 10.6) {
      if (this.beat && this.shut <= 0 && this.giant > 0.95 && this.rng() < 0.25) this.shut = 0.42;
      yield;
      if (omen.value.y > 4.6 && this.x * way > 1) {
        yield* this.walk(-1.5 * way, 0.95);
        cat.goal = poses.sit;
        cat.face = way;
      }
    }
    this.goal.giant = 0;
    wire.ring = 1.4;
    this.burst = { age: 0, power: 1, fresh: true };
    yield* this.wait(1.2);
    this.look = [0, 0];
  }
  *script() {
    yield* this.arrive();
    yield* this.acts();
  }
  *acts() {
    for (;;) {
      const act = this.act++;
      if (act % 4 === 1) yield* this.dark();
      else if (act % 4 === 2) yield* this.yarn(9.5);
      else yield* this.tease(this.cast[(act >> 1) % this.cast.length]);
    }
  }
  *interrupted() {
    yield* this.great();
    yield* this.acts();
  }
  step(dt, air, punch) {
    const { cat, wire, goal, rate, omen } = this;
    this.time += dt;
    this.dt = dt;
    this.beat = air.justBeat;
    const raw = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1];
    this.hit = clamp(2.4 * (raw - this.calm));
    this.calm += (raw - this.calm) * -Math.expm1(-1.3 * dt);
    this.eager += (air.level - this.eager) * -Math.expm1(-2 * dt);
    this.moved = 0;
    // The rare event may interrupt anything but a jump and the arrival.
    if (omen.value.y >= 0 && omen.value.z > this.met && !this.air && this.seen > 0.9) {
      this.met = omen.value.z;
      this.scene = this.interrupted();
    }
    this.scene.next();
    const slide = (key, now) => now + clamp(goal[key] - now, -rate[key] * dt, rate[key] * dt);
    wire.drawn = slide('drawn', wire.drawn);
    wire.ball.on = slide('wound', wire.ball.on);
    wire.gap = slide('gap', wire.gap);
    this.seen = slide('seen', this.seen);
    this.giant = slide('giant', this.giant);
    this.close += (goal.close - this.close) * -Math.expm1(-1.1 * dt);
    this.flash *= Math.exp(-3.2 * dt);
    this.burst.age += dt;
    this.shut -= dt;
    for (const p of this.paws) p[2] += dt;
    if (!this.air) this.y = this.ground(this.x);
    wire.sag[0] = this.x;
    const heavy = this.air ? 0 : this.seen;
    wire.sag[1] += (heavy - wire.sag[1]) * -Math.expm1(-9 * dt);
    wire.step(dt, this.hit);
    // The eyes find what the cat is thinking about, and shut now and then.
    for (let i = 0; i < 2; i++) this.gaze[i] += (this.look[i] - this.gaze[i]) * -Math.expm1(-7 * dt);
    this.nextWink -= dt;
    if (this.nextWink < 0) {
      this.nextWink = 2.2 + 3.5 * this.rng();
      this.wink = 1;
    }
    this.wink = Math.max(0, this.wink - 4.5 * dt);
    cat.blink = Math.sin(Math.PI * this.wink) ** 2;
    const under = (dx) => (this.air ? 0 : (this.ground(this.x + LENGTH * dx) - this.y) / LENGTH);
    cat.step(dt, this.moved / LENGTH, under);
    for (const i of cat.steps) {
      const b = 4 * (3 + 4 * i + 3);
      this.spark(this.x + LENGTH * cat.bones[b + 2], this.y + LENGTH * cat.bones[b + 3] - 0.05);
    }
  }
}
