// Where a butterfly flies: six wing beats at a time, painted by a ParticleGAN
// fitted to recorded flights of free Morpho butterflies (training/wings.md).
// The beat is in the path: it is thrown up on every downstroke and hangs on the
// upstroke, so the phase of the wings comes with the place and is never guessed.
//
//   const air = flutter(w);                               // in the constructor
//   const fly = air.flight({ seed, at: [x, y, z], wing: 0.2, danger });
//   fly.goal = [x, y, z];                                 // roughly there, its own way
//   fly.advance(dt);
//   const { p, yaw, pitch, bank, phase, still, open } = fly;
//
// Units are the scene's, y up. `wing` is a wing in them and stands for the 81 mm
// of a Morpho, which sets how far it goes. `danger(x, y, z)` says by how much a
// place is out of bounds. Nothing bends a path: of the painted ones, turned to
// the way it is going, the flier takes the one that suits its goal best. A scene
// with many of them lets one a frame `think()` ahead, or several might have to
// choose in the same one.
import { Patterns } from '../patterns.js';
import { approaches } from './approach.js';

const BLEND = 0.16,
  // seconds over which the motion of one stretch passes to the next
  JOIN = 0.3,
  G = 9.81;
const { sin, cos, atan2, hypot, min, max, abs, exp, floor, sqrt } = Math;
const wrap = (a) => atan2(sin(a), cos(a));
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));

function hash(n) {
  n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return (n ^ (n >>> 16)) >>> 0;
}

// Six beats: at the ends of its steps the time, the place and the velocity, in
// seconds and metres, x ahead, y to the left, z up. Step 0 is a top of the wings.
export class Stretch {
  constructor(block, half, cue) {
    const steps = block.length / 5,
      t = new Float64Array(steps + 1),
      p = new Float64Array(3 * steps + 3),
      v = new Float64Array(3 * steps + 3);
    this.glides = [];
    for (let s = 0; s < steps; s += half) {
      let long = 0,
        glide = 0;
      for (let k = s; k < s + half; k++) {
        long += block[5 * k + 3] / half;
        glide += block[5 * k + 4] / half;
      }
      long = clamp(exp(long), 0.03, 0.7);
      this.glides.push(glide > 0.5 && (s / half) % 2 === 0);
      for (let k = s; k < s + half; k++) {
        t[k + 1] = t[k] + long / half;
        for (let c = 0; c < 3; c++) p[3 * k + 3 + c] = p[3 * k + c] + (block[5 * k + c] * long) / half;
      }
    }
    for (let k = 0; k <= steps; k++) {
      const a = max(0, k - 1),
        b = min(steps, k + 1);
      for (let c = 0; c < 3; c++) v[3 * k + c] = (p[3 * b + c] - p[3 * a + c]) / (t[b] - t[a]);
    }
    Object.assign(this, { t, p, v, half, steps, cue, seconds: t[steps], fastest: 0 });
    for (let k = 0; k <= steps; k++)
      this.fastest = max(this.fastest, hypot(v[3 * k], v[3 * k + 1], v[3 * k + 2]));
    // which way it goes in its first beat and in its last
    const beat = 2 * half,
      way = (a) => atan2(p[3 * (a + beat) + 1] - p[3 * a + 1], p[3 * (a + beat)] - p[3 * a]);
    this.sets = way(0);
    this.leaves = way(steps - beat);
    let turned = 0;
    for (let a = beat; a <= steps - beat; a += beat) turned += wrap(way(a) - way(a - beat));
    this.turned = turned;
  }

  // Place and velocity at second t of it, and where in the beat that is.
  read(time, out) {
    const { t, p, v, steps, half } = this;
    let k = out.k ?? 0;
    if (t[k] > time) k = 0;
    while (k < steps - 1 && t[k + 1] <= time) k++;
    out.k = k;
    const h = t[k + 1] - t[k],
      u = clamp((time - t[k]) / h),
      u2 = u * u,
      u3 = u2 * u;
    for (let c = 0; c < 3; c++) {
      const a = p[3 * k + c],
        b = p[3 * k + 3 + c],
        m = v[3 * k + c] * h,
        n = v[3 * k + 3 + c] * h;
      out.p[c] = a * (2 * u3 - 3 * u2 + 1) + m * (u3 - 2 * u2 + u) + b * (3 * u2 - 2 * u3) + n * (u3 - u2);
      out.v[c] = ((a - b) * (6 * u2 - 6 * u) + m * (3 * u2 - 4 * u + 1) + n * (3 * u2 - 2 * u)) / h;
    }
    const s = floor(k / half);
    out.stroke = s;
    out.along = (k - s * half + u) / half; // of this half stroke
    out.began = time - t[s * half];
    out.left = t[(s + 1) * half] - time;
    out.glide = this.glides[s];
    return out;
  }
}
const reading = () => ({ k: 0, p: [0, 0, 0], v: [0, 0, 0] });

export class Flutter {
  constructor(bytes, record) {
    this.net = new Patterns(bytes);
    if (this.net.width !== 1 || this.net.channels !== 5) throw Error('Not a butterfly flight model');
    this.record = record;
    this.books = new Map();
  }

  // One stretch, asked for as speed m/s, turn rad, climb m/s, share gliding.
  stretch(seed, cue) {
    const { net } = this,
      codes = net.run(hash(seed) % net.n, hash(seed + 7919) % net.n, BLEND, cue);
    return new Stretch(net.block(codes), this.record.half, cue);
  }

  // Many of them to choose from, asked for what recorded flights did.
  *book(count = 160, seed = 0) {
    const key = count + ' ' + seed;
    let book = this.books.get(key);
    if (book) return book;
    book = [];
    // but none that raced away: those are few, and painted worst
    const rows = this.record['cue rows'].filter(([speed, turn]) => speed < 2.6 && abs(turn) < 2.2);
    for (let i = 0; i < 2 * count && book.length < count; i++) {
      const s = this.stretch(seed + 31 * i, rows[i % rows.length]);
      if (s.seconds > 0.6 && s.fastest < 3.6) book.push(s);
      if (i % 16 === 15) yield;
    }
    this.books.set(key, book);
    return book;
  }

  flight(options) {
    return new Flight(this, options);
  }
}

export class Flight {
  constructor(
    air,
    {
      book,
      landing,
      seed = 0,
      at = [0, 0, 0],
      yaw = 0,
      wing = 0.2,
      tempo = 0.65,
      reach = 1,
      danger,
      brisk = 1.4,
    },
  ) {
    Object.assign(this, { air, book, landing, seed, wing, danger, brisk, count: 0 });
    // scene units a metre, and seconds of the recording a second
    this.unit = (reach * wing) / air.record['wing m'];
    this.tempo = tempo;
    this.goal = [...at];
    this.p = [...at];
    this.velocity = [0, 0, 0];
    this.mean = [0, 0, 0]; // velocity without the beat, metres a second
    this.push = [0, 0, 0]; // and how that changes
    this.yaw = yaw;
    this.pitch = 0;
    this.bank = 0;
    this.open = 0; // how far it spreads its wings, sitting
    this.spread = 0;
    this.toggle = 0;
    this.crouch = -1; // seconds since it made up its mind to go
    this.hold = 0; // how much it is on its flower, 0 in the air
    this.give = 0; // how far its legs bend, 1 when it is down on them
    this.giving = 0;
    this.phase = 0;
    this.still = 0;
    this.now = reading();
    this.sat = -1; // seconds since it sat down
    this.near = reading();
    this.part = null;
    this.ahead = null; // the part after this one, if it has thought of it
    this.origin = [...at];
    this.course = yaw;
  }

  dice() {
    return (hash(this.seed * 7907 + 13 * this.count++) % 4096) / 4096;
  }

  // Turn a painted vector the way this stretch is laid.
  lay([x, y, z], part, out = [0, 0, 0]) {
    const s = part.side,
      c = cos(part.course),
      d = sin(part.course),
      k = this.unit;
    out[0] = k * (c * x - d * s * y);
    out[1] = k * z;
    out[2] = -k * (d * x + c * s * y);
    return out;
  }

  // Choose the next six beats. A path is good if it ends nearer the goal, keeps
  // out of danger and sets off as the last one left. It may be carried a little
  // as a whole, as by the air: the recorded butterflies mostly climbed.
  choose(from, moving) {
    const { book, goal, unit } = this,
      to = goal.map((v, i) => v - from[i]),
      far = hypot(...to);
    let best = null;
    const spot = [0, 0, 0],
      first = floor(this.dice() * book.length);
    for (let n = 0; n < 56; n++) {
      const s = book[(first + n * 7) % book.length],
        side = hash(this.seed + 17 * this.count + n) & 1 ? 1 : -1,
        part = { s, side, course: this.course - side * s.sets };
      const T = s.seconds,
        last = 3 * s.steps;
      this.lay([s.p[last], s.p[last + 1], s.p[last + 2]], part, spot);
      const drift = spot.map((v, i) =>
        clamp((to[i] - v) / T, -(i === 1 ? 0.55 : 0.2) * unit, (i === 1 ? 0.15 : 0.2) * unit),
      );
      const end = spot.map((v, i) => v + drift[i] * T),
        left = hypot(...end.map((v, i) => to[i] - v)),
        out = this.course + side * wrap(s.leaves - s.sets),
        aim = left > 0.3 * unit ? 1 - cos(atan2(-(to[2] - end[2]), to[0] - end[0]) - out) : 0;
      let cost = left / unit + 0.22 * aim * min(1, left / unit) + 0.25 * this.dice();
      if (cost > (best?.cost ?? Infinity)) continue;
      // no faster than it likes, and rather round about than straight
      cost += 0.5 * abs(s.cue[0] - this.brisk) - 0.25 * min(1, abs(s.turned));
      const start = this.lay(s.v, part, [0, 0, 0]);
      cost += (0.12 * hypot(...start.map((v, i) => v + drift[i] - moving[i]))) / unit;
      for (let q = 1; q <= 6 && this.danger; q++) {
        const k = 3 * Math.round((q * s.steps) / 6),
          at = this.lay([s.p[k], s.p[k + 1], s.p[k + 2]], part, spot),
          u = s.t[k / 3];
        cost += (5 * this.danger(...at.map((v, i) => from[i] + v + drift[i] * u))) / unit;
      }
      if (cost < (best?.cost ?? Infinity)) best = { ...part, drift, cost, out };
    }
    best.far = far;
    return best;
  }

  // Choose the part after this one before it is needed. True if it did.
  think() {
    if (this.ahead) return false;
    if (this.sat >= 0) {
      if (this.crouch < 0) return false;
      this.course = this.yaw;
      this.ahead = this.choose(this.p, [0, 0, 0]);
      return true;
    }
    if (!this.part || this.part.run || this.seat) return false;
    const end = this.place(this.seconds, reading());
    this.course = this.part.out;
    this.ahead = this.choose(end.p, end.v);
    return true;
  }
  // Seconds until it needs to know the part after this one.
  get due() {
    if (this.ahead) return Infinity;
    if (this.sat >= 0) return this.crouch >= 0 ? 0 : Infinity;
    if (!this.part || this.part.run || this.seat) return Infinity;
    return (this.seconds - this.t) / this.tempo;
  }

  // The next part of its way. `t` is how far into it we are already, and `soon`
  // how long it may take to come down.
  next(t = 0, soon = 0) {
    const from = [...this.origin],
      moving = this.leaving ?? [0, 0, 0],
      far = this.seat ? hypot(...this.seat.at.map((v, i) => v - from[i])) : Infinity;
    if (this.seat && (soon || (far < 1.5 * this.unit && from[1] > this.seat.at[1] + 0.05 * far))) {
      // The run-in of a filmed honeybee, with a butterfly's own beats on it.
      const run = this.landing.path(hash(this.seed + this.count) % 997),
        speed = max(0.5, hypot(...moving) / this.unit);
      this.part = {
        run,
        from,
        to: this.seat.at,
        seconds: soon || clamp((2.7 * far) / this.unit / speed, 0.7, 2.6),
        beats: this.choose(from, moving),
        began: 0,
      };
    } else this.part = this.ahead ?? this.choose(from, moving);
    this.ahead = null;
    this.t = t;
    this.now.k = 0;
    this.place(0, this.near);
    this.step = this.near.v.map((v, i) => moving[i] - v);
    this.join = min(moving.every((v) => v === 0) ? 1.6 * JOIN : JOIN, 0.9 * this.seconds);
  }

  // Where this part has it after t seconds of the recording.
  place(t, out = this.now) {
    const { part, origin } = this;
    if (part.run) return this.approach(t, out);
    part.s.read(t, out);
    this.lay(out.p, part, out.p2 ?? (out.p2 = [0, 0, 0]));
    this.lay(out.v, part, out.v2 ?? (out.v2 = [0, 0, 0]));
    for (let c = 0; c < 3; c++) {
      out.p[c] = origin[c] + out.p2[c] + part.drift[c] * t;
      out.v[c] = out.v2[c] + part.drift[c];
    }
    return out;
  }

  // On the run-in: the way of the bee, with the rise and fall of the painted
  // beats on it, without the way those go. They die down as it arrives.
  approach(t, out) {
    const { part } = this,
      h = 0.01,
      way = part.to.map((v, i) => v - part.from[i]),
      flat = hypot(way[0], way[2]);
    const at = (time) => {
      const [along, side, up] = part.run.at(clamp(time / part.seconds));
      return [way[0] * along - side * way[2], way[1] * along + up * flat, way[2] * along + side * way[0]];
    };
    const a = at(max(0, t - h)),
      b = at(t + h),
      mid = at(t);
    while (t - part.began > part.beats.s.seconds) {
      part.began += part.beats.s.seconds;
      part.beats = this.choose(part.from, [0, 0, 0]);
    }
    const { s } = part.beats,
      beat = 2 * s.half;
    s.read(max(0, t - part.began), out);
    const i = min(s.steps - beat, floor(out.k / beat) * beat),
      q = (t - part.began - s.t[i]) / (s.t[i + beat] - s.t[i]),
      line = s.p[3 * i + 2] * (1 - q) + s.p[3 * (i + beat) + 2] * q,
      bob = (1 - clamp(t / part.seconds) ** 3) * this.unit * (out.p[2] - line);
    out.p = mid.map((v, c) => part.from[c] + v + (c === 1 ? bob : 0));
    const { over } = this.seat;
    if (over) {
      const left = hypot(out.p[0] - part.to[0], out.p[2] - part.to[2]),
        least = part.to[1] + over * -Math.expm1(-left / 0.3),
        above = out.p[1] - least,
        soft = 0.1 * min(1, left / 0.3);
      out.p[1] += 0.5 * (hypot(above, soft) - above) * clamp(t / 0.35) ** 2;
    }
    out.v = a.map((v, c) => (b[c] - v) / (t < h ? t + h : 2 * h));
    return out;
  }

  get seconds() {
    return this.part.run ? this.part.seconds : this.part.s.seconds;
  }

  // Come down on this place, and sit there turned to `yaw`. It comes in from at
  // least so far `over` it, if there are other flowers around.
  sit(at, yaw, pitch = 0, over = 0) {
    this.seat = { at: [...at], yaw, pitch, over };
    this.ahead = null;
    this.goal = [at[0], at[1] + 0.35 * this.unit, at[2]];
  }

  // Up again, towards the goal: it shuts its wings, gathers itself and is off.
  leave(goal) {
    this.goal = [...goal];
    if (this.sat >= 0) {
      if (this.crouch < 0) this.crouch = 0;
      return;
    }
    this.seat = null;
    // off again before it is down
    if (this.part?.run) this.turnOff();
  }

  // Leave the part it is on where it is. To be down in so many seconds, if told.
  turnOff(seconds = 0) {
    this.origin = [...this.p];
    this.leaving = this.velocity.map((v) => v / this.tempo);
    this.ahead = null;
    this.course = this.yaw;
    this.next(0, seconds * this.tempo);
  }

  advance(dt) {
    dt = min(dt, 0.25);
    if (!(dt > 0)) return;
    const old = [...this.p],
      real = dt * this.tempo;
    if (this.sat >= 0) return this.settle(dt);
    this.hold = clamp(this.part?.run ? 1 - (this.part.seconds - this.t) / 0.4 : this.hold - real / 0.3);
    if (!this.part) this.next();
    this.t += real;
    while (this.t >= this.seconds) {
      const over = this.t - this.seconds;
      if (this.part.run) {
        this.sat = 0;
        this.crouch = -1;
        this.toggle = 1.2 + this.dice();
        this.giving = 9;
        this.p = [...this.seat.at];
        this.velocity = [0, 0, 0];
        this.part = null;
        return this.settle(over / this.tempo);
      }
      this.place(this.seconds, this.near);
      this.origin = [...this.near.p];
      this.leaving = [...this.near.v];
      this.course = this.part.out;
      this.next(over);
    }
    const now = this.place(this.t);
    this.p = [...now.p];
    if (this.t < this.join) {
      const fade = this.t * (1 - this.t / this.join) ** 2;
      for (let c = 0; c < 3; c++) this.p[c] += this.step[c] * fade;
    }
    this.velocity = this.p.map((v, c) => (v - old[c]) / dt);
    this.give -= this.give * -Math.expm1(-14 * real);
    this.giving = 0;
    this.beat(real);
    this.turn(real);
  }

  // Wings: from the top (0) down to the middle of the cycle and up again. In a
  // glide they stop half way down, and finish the stroke at the end of it.
  beat(real) {
    const { stroke, along, glide, began, left } = this.now;
    this.gliding = 0;
    if (stroke % 2) this.phase = 0.5 + 0.5 * along;
    else if (glide && began + left > 0.16) {
      const down = 0.09,
        hold = 0.62;
      this.gliding = clamp(began / 0.07) * clamp(left / 0.05);
      this.phase = 0.5 * (hold * clamp(began / down) + (1 - hold) * clamp(1 - left / (down * 0.8)));
    } else this.phase = 0.5 * along;
    this.still += (this.gliding - this.still) * -Math.expm1(-20 * real);
  }

  // The body: its nose where it goes, leaning so that the wings carry it. What
  // carries it is gravity and the turn it is in, both without the beat.
  turn(real) {
    const v = this.velocity.map((c) => c / this.unit / this.tempo),
      ease = -Math.expm1(-9 * real);
    for (let c = 0; c < 3; c++) {
      const before = this.mean[c];
      this.mean[c] += (v[c] - before) * ease;
      this.push[c] += ((this.mean[c] - before) / real - this.push[c]) * -Math.expm1(-12 * real);
    }
    const [x, y, z] = this.mean,
      level = hypot(x, z);
    if (level > 0.08) {
      const off = wrap(atan2(-z, x) - this.yaw);
      this.yaw += off * -Math.expm1(-22 * real * min(1, level / 0.4));
    }
    // to its left when it turns left
    const side = -(this.push[0] * sin(this.yaw) + this.push[2] * cos(this.yaw)),
      lean = clamp(atan2(side, max(3, G + this.push[1])), -1.1, 1.1);
    this.bank += (lean - this.bank) * -Math.expm1(-16 * real);
    const nose = clamp(atan2(y, max(0.35, level)), -0.7, 0.9);
    this.pitch += (nose - this.pitch) * -Math.expm1(-14 * real);
  }

  // Sitting: it ends the beat it is in with its wings shut over its back, and
  // from time to time spreads them to the light.
  settle(dt) {
    const e = -Math.expm1(-4 * dt);
    this.sat += dt;
    this.hold = 1;
    this.gliding = 0;
    this.still = 0;
    if (this.phase > 0) {
      this.phase += 5.5 * this.tempo * dt;
      if (this.phase >= 1) this.phase = 0;
    }
    const wide = this.crouch < 0 && this.sat > this.toggle && (this.sat - this.toggle) % 3.4 < 1.7 ? 1 : 0;
    this.spread += (22 * (wide - this.open) - 8 * this.spread) * dt;
    this.open = clamp(this.open + this.spread * dt, 0, 1.05);
    this.yaw += wrap(this.seat.yaw - this.yaw) * e * 0.6;
    this.pitch += ((this.seat.pitch ?? 0) - this.pitch) * e;
    this.giving += (240 * ((this.crouch >= 0 ? 0.9 : 0.15) - this.give) - 17 * this.giving) * dt;
    this.give += this.giving * dt;
    this.bank -= this.bank * e;
    this.mean.fill(0);
    this.push.fill(0);
    if (this.crouch >= 0 && this.open < 0.06 && this.phase === 0) this.crouch += dt;
    if (this.crouch < 0.24) return;
    this.sat = this.crouch = -1;
    this.seat = null;
    this.open = this.spread = 0;
    this.origin = [...this.p];
    this.leaving = null;
    this.course = this.yaw;
    this.next();
  }
}

const made = new WeakMap();
// One reader for the weights, from a scene's world.
export function flutter(w) {
  const entry = w.gaits.model('flutter');
  let reader = made.get(entry);
  if (!reader) made.set(entry, (reader = new Flutter(entry.bytes, entry.record)));
  reader.landing ??= approaches(w);
  return reader;
}
