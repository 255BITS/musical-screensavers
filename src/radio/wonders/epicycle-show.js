import { clamp, mix } from '../../random.js';
import { CIRCLES } from './epicycle-math.js';
import { Unfolding } from './epicycle-room.js';

// What the machine does next. Beats add circles, wind the movement of a picture
// and end an act early; without music it all goes on at a walking pace.
const ladder = [3, 4, 5, 6, 8, 11, 16, 24, 38, 64, 120, CIRCLES];
const keys = [
  'pen',
  'q',
  'gilt',
  'set',
  'laid',
  'meet',
  'open',
  'down', // the pen on the glass
  'pair',
  'life',
  'phase',
  'ride',
  'dive',
  'melt',
  'fire',
  'ripple',
  'threads',
  'hoop', // the great ring stands on the floor
  'x',
  'y',
];

export class Show {
  constructor(cast, { still, rng, taste }) {
    Object.assign(this, { cast, still, rng });
    this.now = Object.fromEntries(keys.map((k) => [k, 0]));
    Object.assign(this.now, { laid: 1, down: 1, threads: 1, hoop: 1, pen: 0.13 });
    this.last = { ...this.now };
    this.weight = new Float32Array(CIRCLES);
    this.speed = new Float32Array(CIRCLES);
    this.fresh = new Float32Array(CIRCLES);
    this.turn = 0;
    this.from = this.to = cast[0];
    this.source = [0, 0];
    this.origin = this.anchor = 0;
    this.span = 0; // laps to a full line while the pen writes one
    this.dive = -1;
    this.leaf = this.leafFor(0, taste[1]);
    this.taste = taste;
    this.rung = 1;
    this.spin = this.kick = this.bed = this.aim = 0;
    this.lap = 0.12;
    this.ringed = true;
    this.weight.fill(1, 0, ladder[1]);
    this.tip = [0, 0];
    this.twin = new Unfolding();
    this.plan = this.run();
  }
  leafFor(turn, t = 0) {
    return (turn + (t > 0 ? 1 : 0)) % 2;
  }
  // Change a value at once, with nothing in between.
  jump(key, value) {
    this.now[key] = this.last[key] = value;
  }
  ease(key, to, rate) {
    this.now[key] = mix(this.now[key], to, -Math.expm1(-this.dt * rate));
  }
  toward(key, to, seconds) {
    const d = this.dt / seconds;
    this.now[key] += clamp(to - this.now[key], -d, d);
    return this.now[key] === to;
  }
  get count() {
    return ladder[this.rung];
  }
  next() {
    return this.cast[++this.turn % this.cast.length];
  }

  // Each yield is one step of a thirtieth of a second.
  *run() {
    for (;;) {
      yield* this.sharpen(this.turn > 0);
      yield* this.gild();
      yield* this.alive(7);
      yield* this.morph();
      yield* this.alive(6, 0.34);
      yield* this.song();
      yield* this.duet();
      yield* this.gild();
      yield* this.alive(7);
      yield* this.strip();
    }
  }
  // Where a picture ends the pen eats its line up and is lifted. The arms change
  // their lengths while nothing is drawn, so no shape in between is ever shown.
  *lift(seconds = 0.9) {
    this.span = 0;
    this.ringed = false;
    while (!this.toward('laid', 0, seconds)) {
      this.toward('threads', 0, seconds);
      this.toward('down', 0.12, seconds);
      yield;
    }
  }
  *change(seconds) {
    this.jump('q', 0);
    while (!this.toward('q', 1, seconds)) {
      this.toward('open', this.to === this.tones ? 1 : 0, 0.8 * seconds);
      yield;
    }
    this.from = this.to;
    if (this.to !== this.tones) this.jump('q', 0);
  }
  // Put the pen down again: from here on the line is as long as its way.
  write(lap, span = 1) {
    this.lap = lap;
    this.origin = this.now.pen;
    this.span = span;
    this.ringed = this.to !== this.tones;
  }
  // One more circle on the end with every beat, and the drawing gets sharper.
  *sharpen(ride) {
    let quiet = 0;
    this.lap = 0.115;
    while (this.rung < ladder.length - 1) {
      quiet += this.dt;
      this.toward('threads', 1, 0.8);
      this.aim = ride && !this.still && this.rung < 8 ? 1 : 0;
      if (quiet > 0.4 && (this.beat || quiet > 0.95)) {
        this.rung++;
        quiet = 0;
      }
      yield;
    }
    this.aim = 0;
    for (let t = 0; t < 1.1; t += this.dt) yield;
  }
  *gild() {
    this.source = [this.tip[0], this.tip[1]];
    this.jump('gilt', 0);
    while (this.now.gilt < 4.4) {
      this.now.gilt += this.dt * (0.7 + 0.6 * this.now.gilt) * (this.beat ? 1.6 : 1);
      this.toward('set', 1, 1.1);
      this.toward('threads', 0, 1);
      this.toward('life', 1, 2.5);
      yield;
    }
  }
  *alive(seconds, near = 0) {
    this.aim = this.still ? 0 : near;
    this.lap = 0.075;
    for (let t = 0; t < seconds; t += this.dt) {
      this.toward('life', 1, 1.6);
      if (t > 3.5 && this.peak) break;
      // Time for the set piece: it needs a finished picture.
      if (this.called && !this.held) {
        this.called = false;
        yield* this.away();
      }
      yield;
    }
  }
  // The circles of one picture lengthen and shorten into those of the next, and
  // the pen draws it in one lap.
  *morph() {
    this.aim = 0;
    yield* this.empty();
    yield* this.lift();
    this.to = this.next();
    this.leaf = this.leafFor(this.turn, this.taste[1]);
    yield* this.change(0.9);
    this.write(0.155);
    while (this.now.laid < 1) yield;
    yield* this.gild();
  }
  *empty() {
    while (this.now.gilt > 0.01 || this.now.set > 0) {
      this.now.gilt = Math.min(this.now.gilt, 3.5);
      this.toward('gilt', 0, 0.5);
      // The wire is ink again only when most of its panes are gone.
      if (this.now.gilt < 1.6) this.toward('set', 0, 0.75);
      this.toward('life', 0, 1);
      yield;
    }
  }
  *strip() {
    this.aim = 0;
    yield* this.empty();
    yield* this.lift();
    this.leaf = this.leafFor(this.turn, this.taste[1]);
    while (this.rung > 1) {
      this.rung -= 1;
      yield;
      yield;
    }
    this.to = this.next();
    yield* this.change(1);
    this.rung = 0;
    this.write(0.2);
  }
  // The same circles, one for each band, write the song as a wave.
  *song() {
    this.aim = 0;
    yield* this.empty();
    yield* this.lift();
    this.to = this.tones;
    yield* this.change(1.2);
    this.write(0.36, 1.55);
    this.aim = this.still ? 0 : 0.2;
    for (let t = 0; t < 10.5; t += this.dt) {
      this.toward('threads', 1, 2);
      if (t > 7.5 && this.peak) break;
      yield;
    }
  }
  // Two machines draw one picture from both ends and meet.
  *duet() {
    this.aim = 0;
    yield* this.lift();
    this.to = this.next();
    this.leaf = this.leafFor(this.turn, this.taste[1]);
    this.rung = ladder.length - 1;
    this.lap = 0.12;
    yield* this.change(1.2);
    this.lap = 0;
    this.paired = this.ringed = true;
    for (let t = 0; t < 0.8; t += this.dt) yield;
    this.origin = this.now.pen;
    this.jump('meet', 1);
    this.lap = 0.072;
    while (this.now.laid < 1) {
      this.now.laid = clamp(2 * (this.now.pen - this.origin));
      this.toward('down', 1, 0.3);
      yield;
    }
    this.paired = false;
    this.leaving = true;
  }
  // Back and back, until the machine is one bead of a long string, and the string
  // is the picture that each of them draws. Then the beads melt into one line, and
  // that is where the story goes on.
  *away() {
    this.jump('dive', 0);
    this.dive = 0;
    this.aim = 0;
    this.anchor = this.now.pen;
    this.lap = 0.03;
    for (let t = 0; t < 11.6; t += this.dt) {
      const x = clamp(t / 7);
      this.now.dive = x * x * x * (x * (6 * x - 15) + 10);
      // A flame runs once round the string, and where it closes the beads melt.
      this.now.fire = clamp((t - 5.2) / 3.6);
      this.now.melt = clamp((t - 8.6) / 2.9);
      if (t > 8.6) this.lap = 0.08;
      yield;
    }
    this.jump('dive', 0);
    this.jump('melt', 0);
    this.jump('fire', 0);
    this.dive = -1;
  }

  step(dt, air, meter, omen, tones) {
    Object.assign(this.last, this.now);
    const { now } = this;
    this.dt = dt;
    this.tones = tones;
    this.beat = air.justBeat;
    const hit = meter.response.punch[0];
    this.bed = mix(this.bed, hit, -Math.expm1(-dt * 1.2));
    this.peak = this.beat && hit > this.bed + 0.22;
    if (omen.x > 0 && !this.heard && !this.still) this.called = true;
    this.heard = omen.x > 0;
    // A beat gives the clockwork a push.
    if (this.beat) this.kick = 1;
    this.kick = this.kick * Math.exp(-dt * 5);
    this.spin = mix(this.spin, this.lap, -Math.expm1(-dt * 2.2));
    now.pen += dt * this.spin * (0.8 + 0.35 * meter.drive + 0.28 * this.kick);
    now.phase += dt * (2.2 + 1.6 * meter.drive + 5.5 * this.kick);
    now.ripple += dt * 0.8;
    if (this.span) {
      now.laid = clamp((now.pen - this.origin) / this.span);
      this.toward('down', 1, 0.3);
      if (now.laid === 1) this.span = 0;
    }
    this.toward('hoop', this.ringed ? 1 : 0, 0.8);
    this.toward('pair', this.paired ? 1 : 0, 1.1);
    this.twin.step(dt, now.pair);
    if (this.leaving && this.toward('meet', 0, 0.8)) this.leaving = false;
    if (this.from !== this.tones && this.to !== this.tones) now.open = 0;
    // While the title is on the dial, the camera does not ride off with the pen.
    this.ease('ride', this.held ? 0 : this.aim, 0.9);

    // Circles fall into place like a spring.
    const n = this.count;
    for (let i = 0; i < CIRCLES; i++) {
      const goal = i < n ? 1 : 0;
      if (goal && this.weight[i] < 0.02 && this.speed[i] <= 0) this.fresh[i] = 1;
      this.speed[i] += dt * ((goal - this.weight[i]) * 190 - this.speed[i] * 17);
      this.weight[i] = Math.max(0, this.weight[i] + dt * this.speed[i]);
      if (!goal && this.weight[i] < 0.004) this.weight[i] = this.speed[i] = 0;
      this.fresh[i] *= Math.exp(-dt * 3.4);
    }
    // Where the camera looks when it rides: near the tip, but never in a hurry.
    const picture = this.from === tones ? this.to : this.from;
    this.tip = picture === tones ? [0, 0] : this.where(picture, now.pen);
    this.ease('x', 0.75 * this.tip[0], 1.5);
    this.ease('y', 0.75 * this.tip[1], 1.5);
    this.plan.next();
  }
  where(p, s) {
    let x = p.re[0],
      y = p.im[0];
    for (let i = 0; i < 24; i++) {
      const [k, a, b] = p.arm(i),
        t = 2 * Math.PI * ((k * s) % 1),
        n = this.weight[i];
      x += n * (a * Math.cos(t) - b * Math.sin(t));
      y += n * (b * Math.cos(t) + a * Math.sin(t));
    }
    return [x, y];
  }
  read(fraction, out) {
    for (const k of keys) out[k] = mix(this.last[k], this.now[k], fraction);
    out.ripple %= 1;
  }
}
