import { clamp, mix, smooth } from '../random.js';
import { animals, strangers } from './marble-lines.js';
import { Row, Sculpture, half, middle, most, seated } from './marble-wire.js';

const { sin, cos, PI, max, min, exp } = Math;
// From so far off a wire is as flat as a drawing.
const away = 3000;
export const size = 0.17;
const strokes = 20; // it takes this many notes to draw an animal

// The show. A marble draws an animal in one line. One walks round it, slowly:
// the line opens into a wire in space, halfway its two shadows can be seen, and
// from the side it is another animal. Now and then the line runs on and on, and
// leaves a whole row of them behind.
export class Run {
  constructor(design, rng, still) {
    this.still = still;
    this.order = circle(design, rng);
    this.index = 0;
    this.quarter = 0;
    this.thread = this.work = new Sculpture(this.name(0), this.name(1));
    this.next = null;
    this.stage = 'draw';
    this.since = 0;
    this.round = 0;
    this.goal = 0.3;
    this.waited = 0;
    this.beat = 0;
    this.floor = new Float32Array(12);
    this.quiet = new Float32Array(12).fill(1);
    this.balls = Array.from({ length: seated }, (_, i) => ({
      air: 1,
      high: 0,
      flash: 0,
      dip: 0,
      speed: 0,
      there: 0,
      tint: ((i * 5) % 12) / 11,
      place: [0, 0, 0],
    }));
    const [x, y] = this.work.drawnTo(0.3);
    this.now = {
      from: 0,
      drawn: 0.3,
      turn: 0,
      light: 0,
      x: 0.8 * x,
      y: mix(middle, y, 0.8),
      tall: 2.7,
      home: 0,
    };
    this.last = { ...this.now };
  }
  name(i) {
    return this.order[(this.index + i) % this.order.length];
  }
  enter(stage) {
    this.stage = stage;
    this.since = 0;
  }
  // Show another thread. What stands before the eye must be the same in both.
  swap(thread) {
    this.thread = thread;
    this.swapped = true;
  }
  advance(quarter) {
    this.index++;
    this.quarter += quarter;
    this.work = this.next ?? new Sculpture(this.name(0), this.name(1));
    this.next = null;
    this.swap(this.work);
    this.now.turn = this.last.turn = 0;
  }
  // In the world, from a place on the thread.
  world([x, y, z]) {
    const a = (this.quarter * PI) / 2,
      c = Math.round(cos(a)),
      s = Math.round(sin(a));
    return [x * c + z * s, y, z * c - x * s];
  }
  hear(dt, attacks) {
    // A note is a rise of its band above what has been going on in it.
    let best = 0,
      band = -1;
    for (let i = 0; i < 12; i++) {
      const rise = attacks[i] - this.floor[i];
      this.quiet[i] += dt;
      if (rise > 0.2 && this.quiet[i] > 0.17) {
        this.quiet[i] = 0;
        if (rise > best) [best, band] = [rise, i];
      }
      this.floor[i] += rise * -Math.expm1(-dt * (rise > 0 ? 20 : 7));
    }
    if (band >= 0) this.note(band, best);
    // It goes on in silence too.
    if (this.waited > 0.8) this.note(Math.floor(this.goal * 57 + 3 * this.since) % 12, 0.25);
  }
  // The marble of that note jumps, and the wire rings where it sat.
  note(band, force) {
    if (this.waited > 0.22) {
      this.waited = 0;
      if (this.stage === 'draw') this.goal += 1 / strokes;
    }
    const ball = this.balls[band];
    if (ball.air < 0.8 || ball.there < 0.5) return;
    ball.air = 0;
    ball.high = 0.25 + 0.75 * clamp(force);
    ball.flash = 1;
    ball.speed = -2.6;
  }
  step(dt, { attacks, punch, rare }) {
    const { now, last, balls } = this;
    Object.assign(last, now);
    this.since += dt;
    this.waited += dt;
    for (const ball of balls) {
      ball.flash *= exp(-3.4 * dt);
      ball.speed += (-220 * ball.dip - 7 * ball.speed) * dt;
      ball.dip += ball.speed * dt;
      if (ball.air < 1) {
        ball.air += dt / (0.34 + 0.2 * ball.high);
        if (ball.air >= 1) {
          ball.air = 1;
          ball.flash = max(ball.flash, 0.5);
          ball.speed = -1.6;
        }
      }
    }
    this.beat = mix(this.beat, clamp(punch[0]), -Math.expm1(-dt * (punch[0] > this.beat ? 24 : 5)));
    this.hear(dt, attacks);
    this.perform(dt, rare);
    if (!this.next && this.since > 0.5 && this.stage !== 'row')
      this.next = new Sculpture(this.name(1), this.name(2));
  }
  perform(dt, rare) {
    const { now, since, stage } = this,
      slow = this.still ? 1.35 : 1;
    if (rare >= 0 && rare < 0.6 && (stage === 'dance' || stage === 'show')) return this.start();
    if (stage === 'draw') {
      const goal = min(1, max(this.goal, now.drawn + 0.02));
      now.drawn = min(
        1,
        now.drawn + dt * clamp(2.2 * (goal - now.drawn), 0.07, now.drawn < 0.2 ? 0.45 : 0.24),
      );
      this.goal = max(this.goal, now.drawn);
      // Begin close to the marble that draws, and end where one sees it all.
      const [x, y] = this.work.drawnTo(now.drawn),
        near = 1 - smooth(0.3, 0.86, now.drawn),
        k = -Math.expm1(-dt * 3);
      now.x += (0.8 * near * x - now.x) * k;
      now.y += (mix(middle, y, 0.8 * near) - now.y) * k;
      now.tall += (mix(full, 2.5, near) - now.tall) * k;
      if (now.drawn >= 1 && now.tall > full - 0.05) this.enter('dance');
    } else {
      const k = -Math.expm1(-dt * 3);
      if (stage !== 'row') {
        now.x -= now.x * k;
        now.y += (middle - now.y) * k;
        now.tall += (full - now.tall) * k;
      }
    }
    if (stage === 'dance' && since > 2.2) this.enter('turn');
    else if (stage === 'turn') {
      const long = 12.5 * slow,
        u = since / long;
      now.turn =
        u < 0.4
          ? 0.485 * ease(u / 0.4)
          : u < 0.6
            ? 0.485 + 0.15 * (u - 0.4)
            : 0.515 + 0.485 * ease((u - 0.6) / 0.4);
      now.light = smooth(0.1, 0.32, u) * smooth(0.93, 0.72, u);
      if (u >= 1) {
        now.light = 0;
        this.advance(1);
        this.enter('show');
      }
    } else if (stage === 'show' && since > 3.6) this.enter(this.round++ % 2 ? 'leave' : 'pass');
    else if (stage === 'pass') {
      // The second time one goes close by, under it.
      now.turn = ease(since / (9.5 * slow));
      if (now.turn >= 1) {
        this.advance(1);
        this.enter('show');
      }
    } else if (stage === 'leave') {
      // The line is pulled out, from its beginning to its end.
      now.from = min(1, 1.02 * (since / 1.7) ** 2);
      if (since > 1.7) {
        this.advance(0);
        now.from = this.last.from = 0;
        now.drawn = this.last.drawn = 0.02;
        this.goal = 0.25;
        this.enter('draw');
      }
    } else if (stage === 'row') this.parade(dt);
    // Marbles come as the line reaches their seats.
    this.balls.forEach((ball, i) => {
      const seat = this.work.seats[0][i];
      const wanted = stage === 'row' || (now.drawn >= seat.s && now.from <= seat.s);
      if (!wanted && ball.there > 0.99 && stage === 'leave') ball.high = 0;
      ball.there += clamp(+wanted - ball.there, -5 * dt, 5 * dt);
      ball.place = this.place(ball, i);
    });
  }
  // On the thread, a jump included.
  place(ball, i) {
    const { now, work } = this,
      [a, b] = [work.seats[0][i], work.seats[1][i]];
    let p;
    if (this.stage === 'row') {
      const seat = work.at(a.at),
        behind = this.thread.at(now.drawn * most - 26 * (i + 1));
      const go = ease(clamp(this.since * 0.9 - 0.12 * i));
      p = seat.map((v, j) => mix(v, behind[j], go));
      p[1] += 5 * go * (1 - go);
      if (now.home > 0) {
        const to = this.next.at(this.next.seats[0][i].at);
        to[0] += this.home.x;
        const back = ease(clamp(now.home * 2.2 - 0.1 * i));
        p = p.map((v, j) => mix(v, to[j], back));
        p[1] += 8 * back * (1 - back);
      }
    } else {
      // It rolls along the wire from the one seat to the other.
      p = work.at(mix(a.at, b.at, smooth(0.04, 0.96, now.turn)));
    }
    p[1] += size + ball.dip * 0.6 + 4 * ball.high * ball.air * (1 - ball.air);
    return p;
  }
  // The rare one: four animals, and the line is never lifted.
  start() {
    const { now } = this;
    this.row = new Row(Array.from({ length: 4 }, (_, i) => this.name(i)));
    this.home = this.row.stops[2];
    this.next = new Sculpture(this.name(2), this.name(3));
    this.swap(this.row);
    now.drawn = this.last.drawn = this.row.stops[0].end;
    now.home = 0;
    this.enter('row');
  }
  parade(dt) {
    const { now, last, row, since } = this,
      { stops } = row,
      end = stops[stops.length - 1];
    const begin = stops[0].end,
      long = this.still ? 14 : 10.5;
    const u = clamp(since / long);
    now.drawn = mix(begin, 1, u * (0.55 + 0.45 * u) + 0.25 * u * (1 - u));
    const pen = row.at(now.drawn * (most - 1)),
      wide = (end.x + end.wide - stops[0].x + stops[0].wide) / 2,
      center = (end.x + end.wide + stops[0].x - stops[0].wide) / 2;
    const back = smooth(long - 1.6, long + 1.6, since),
      home = ease((since - long - 3.4) / 3);
    const k = -Math.expm1(-dt * 2.2);
    this.follow = since <= dt * 1.5 ? 0 : (this.follow ?? 0) + (pen[0] - 0.6 - (this.follow ?? 0)) * k;
    now.x = mix(mix(this.follow, center, back), this.home.x, home);
    const all = (wide + 1.5) / 1.6;
    now.tall = mix(mix(mix(full, 4.7, smooth(0, 1.5, since)), all, back), full, home);
    now.y = middle + 0.25 * (now.tall - full) * back * (1 - home);
    now.home = home;
    if (home < 1) return;
    // Here one stands before an animal again as if nothing had happened.
    this.index += 2;
    this.work = this.next;
    this.next = null;
    this.swap(this.work);
    for (const state of [now, last]) Object.assign(state, { x: 0, drawn: 1, home: 0, y: middle, tall: full });
    this.follow = 0;
    this.enter('show');
  }
  read(k) {
    const { now, last } = this;
    return Object.fromEntries(Object.keys(now).map((key) => [key, mix(last[key], now[key], k)]));
  }
  // The eye of the animal is a marble of its own.
  eye({ turn }) {
    if (this.stage === 'row') return null;
    const [a, b] = this.work.eyes,
      k = smooth(0.1, 0.9, turn);
    return a.map((v, i) => mix(v, b[i], k));
  }
  // eye, target, field of view
  camera({ turn, x, y, tall }, wide, drift) {
    const a = ((this.quarter + turn) * PI) / 2,
      swing = sin(PI * clamp(turn)),
      low = this.stage === 'pass';
    // Far off where the wire has to be a drawing, close by on the way, so that
    // it has depth.
    const near = low ? 15 : 27,
      far = 1 / mix(1 / away, 1 / near, swing ** 1.5);
    const rise = low ? -2.6 * swing : 3.4 * swing;
    const right = [cos(a), -sin(a)],
      size = tall * max(1, wide) * (1 + (low ? 0.12 : 0.1) * swing);
    const at = [x * right[0], y - 0.45, x * right[1]];
    const eye = [
      at[0] + far * sin(a) + drift * swing * right[0],
      at[1] + rise,
      at[2] + far * cos(a) + drift * swing * right[1],
    ];
    return { eye, at, far, fov: (360 / PI) * Math.atan(size / far) };
  }
}
const full = half + 1.75;
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
// Every visit has another first animal and another way round all of them.
function circle(design, rng) {
  const rest = animals.slice(),
    first = Math.floor(rest.length * ((((0.35 * (design[8] + 2) + rng()) % 1) + 1) % 1));
  const order = rest.splice(first, 1);
  const go = () => {
    if (!rest.length) return !strangers(order[order.length - 1], order[0]);
    const from = Math.floor(rng() * rest.length);
    for (let i = 0; i < rest.length; i++) {
      const k = (from + i) % rest.length,
        name = rest[k];
      if (strangers(order[order.length - 1], name)) continue;
      rest.splice(k, 1);
      order.push(name);
      if (go()) return true;
      order.pop();
      rest.splice(k, 0, name);
    }
    return false;
  };
  go();
  return order;
}
