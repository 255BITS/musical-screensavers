import { TAU, clamp, mix, smooth } from '../random.js';
import { animals } from './marble-lines.js';
import { Sculpture, away, middle } from './marble-wire.js';

const { sin, cos, PI, max, min, hypot } = Math;
export const drums = 12,
  flying = 10;
const strokes = 15; // it takes this many notes to draw an animal
export const ring = 5.6;
export const drum = (i) => [ring * sin((i * TAU) / drums), 0.92, ring * cos((i * TAU) / drums)];

// One long show. A note strikes a drum, the drum throws a marble up to the
// wire, and where it lands the next stroke of the drawing lights up. Then one
// walks round the wire, which is another animal from there; and rides through
// it on a marble. With every quarter of a turn the show goes on to the next.
export class Run {
  constructor(design, rng, still) {
    this.still = still;
    const rest = animals.slice();
    this.order = [];
    // Every visit has another first animal, and another way on from there.
    this.order.push(
      ...rest.splice(Math.floor(rest.length * ((((0.35 * (design[8] + 2) + rng()) % 1) + 1) % 1)), 1),
    );
    while (rest.length) this.order.push(...rest.splice(Math.floor(rng() * rest.length), 1));
    this.quarter = 0;
    this.work = new Sculpture(this.name(0), this.name(1));
    this.next = null;
    this.stage = 'draw';
    this.round = 0;
    this.since = 0;
    this.goal = 0;
    this.waited = 0;
    this.rested = 9;
    this.beat = 0;
    this.floor = new Float32Array(12);
    this.quiet = new Float32Array(12).fill(1);
    this.hits = new Float32Array(drums);
    this.balls = Array.from({ length: flying }, () => ({
      u: 1,
      from: [0, 0, 0],
      to: [0, 0, 0],
      tint: 0,
      high: 1,
    }));
    this.thrown = 0;
    this.now = { drawn: 0, lit: 1, turn: 0, ride: 0, zoo: 0 };
    this.last = { ...this.now };
  }
  name(i) {
    return this.order[(this.quarter + i) % this.order.length];
  }
  // From the side one now stands on, both sculptures are the same drawing.
  advance() {
    this.quarter++;
    this.work = this.next ?? new Sculpture(this.name(0), this.name(1));
    this.next = null;
    this.swapped = true;
    this.now.turn = this.last.turn = 0;
  }
  enter(stage) {
    this.stage = stage;
    this.since = 0;
  }
  // In the world, from a place on the sculpture of this quarter.
  world([x, y, z]) {
    const a = (this.quarter * PI) / 2,
      c = Math.round(cos(a)),
      s = Math.round(sin(a));
    return [x * c + z * s, y, z * c - x * s];
  }
  launch(band, force, draws) {
    // The drums that face the eye are played first.
    const front = 3 * (this.quarter + this.now.turn);
    const pad = (((Math.round(front) + ((band * 5) % 7) - 3) % drums) + drums) % drums;
    this.hits[pad] = max(this.hits[pad], clamp(0.5 + force));
    const ball = this.balls[this.thrown++ % flying];
    const other = (pad + 1 + (band % 3)) % drums;
    Object.assign(ball, {
      u: 0,
      from: drum(pad),
      to: draws ? this.world(this.work.at(min(1, this.goal))) : drum(other),
      draws,
      pad: other,
      high: draws ? 1.1 : 2.2,
      tint: band / 11,
      long: draws ? 0.42 : 0.7,
    });
  }
  step(dt, { attacks, punch, rare }) {
    const { now, last } = this;
    Object.assign(last, now);
    this.since += dt;
    this.waited += dt;
    for (let i = 0; i < drums; i++) this.hits[i] *= Math.exp(-dt * 4.6);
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
    this.beat = mix(this.beat, clamp(punch[0]), -Math.expm1(-dt * (punch[0] > this.beat ? 24 : 5)));
    const drawing = this.stage === 'draw' && this.goal < 1;
    if (band < 0 && drawing && this.waited > 0.85) [best, band] = [0.3, this.thrown % 12];
    if (band >= 0) {
      const draws = drawing && this.waited > 0.3;
      if (draws) {
        this.waited = 0;
        this.launch(band, best, true);
        this.goal += 1 / strokes;
      } else if (best > 0.3 && this.stage !== 'ride') this.launch(band, best, false);
    }
    for (const ball of this.balls) {
      if (ball.u >= 1) continue;
      ball.u += dt / ball.long;
      if (ball.u >= 1) this.hits[ball.pad] = max(this.hits[ball.pad], 0.4);
    }
    // The light runs along the wire as far as the marbles have come.
    const waiting = this.balls.filter((b) => b.draws && b.u < 1).length;
    if (this.stage === 'draw') {
      const goal = min(1, this.goal - waiting / strokes);
      now.drawn += clamp(goal - now.drawn, 0, dt * max(0.16, 2.4 * (goal - now.drawn)));
      if (now.drawn > 0.999) this.enter('dance');
    }
    now.zoo += clamp((rare >= 0 ? 1 : 0) - now.zoo, -dt, dt);
    this.perform(dt, rare);
    if (!this.next && this.since > 0.5) this.next = new Sculpture(this.name(1), this.name(2));
  }
  perform(dt, rare) {
    const { now, since, stage } = this,
      slow = this.still ? 1.5 : 1;
    const calm = stage === 'dance' || stage === 'draw' || stage === 'show';
    if (rare >= 0 && calm && stage !== 'zoo') {
      now.drawn = now.lit = 1;
      this.enter('zoo');
      return;
    }
    if (stage === 'dance' && since > 2.8) this.enter('turn');
    else if (stage === 'turn') {
      now.turn = ease(since / (4.4 * slow));
      if (now.turn >= 1) {
        this.advance();
        this.enter('show');
      }
    } else if (stage === 'show' && since > 2.8) this.enter(this.still || this.round++ % 2 ? 'fade' : 'ride');
    else if (stage === 'ride') {
      // On the back of a marble, and out again on the next side.
      now.ride = clamp(since / 9.5);
      now.turn = smooth(0.3, 0.75, now.ride);
      if (since >= 9.5) {
        now.ride = this.last.ride = 0;
        this.advance();
        this.enter('show');
      }
    } else if (stage === 'fade') {
      // The next one hangs in the dark until it is drawn.
      now.lit = 1 - smooth(0, 1, since);
      now.turn = ease((since - 0.5) / (3.6 * slow));
      if (now.turn >= 1) {
        this.advance();
        now.drawn = this.last.drawn = 0;
        now.lit = this.last.lit = 1;
        this.goal = this.waited = 0;
        this.enter('draw');
      }
    } else if (stage === 'zoo') {
      // All of them, one after another, as fast as one can look.
      now.turn = ease((since - 1.25) / 1.15);
      if (now.turn >= 1) {
        this.advance();
        this.enter(rare >= 0 ? 'zoo' : 'show');
      }
    }
  }
  read(k) {
    const { now, last } = this;
    return Object.fromEntries(Object.keys(now).map((key) => [key, mix(last[key], now[key], k)]));
  }
  // eye, target, field of view
  camera({ turn, ride, zoo }, wide, drift) {
    const a = ((this.quarter + turn) * PI) / 2,
      swing = sin(PI * clamp(turn));
    // Closer while going round, so that the wire has depth; far off where it
    // has to be a drawing.
    const far = mix(away, 30, swing ** 0.6),
      eye = [far * sin(a), middle + (5.5 - 2 * zoo) * swing, far * cos(a)],
      tall = 5.15 * max(1, wide) * (1 + 0.1 * swing);
    const out = { eye, at: [0, middle - 0.35, 0], fov: (360 / PI) * Math.atan(tall / far) };
    eye[0] += drift[0] * cos(a);
    eye[2] -= drift[0] * sin(a);
    if (ride > 0) {
      this.way ??= this.work.way(480, 15);
      const inside = smooth(0, 0.17, ride) * smooth(1, 0.78, ride);
      const s = mix(0.02, 0.8, clamp((ride - 0.03) / 0.9));
      const on = (u) => this.world(pick(this.way, u));
      const back = on(max(0, s - 0.04)),
        front = on(min(1, s + 0.05)),
        dir = back.map((v, i) => front[i] - v),
        long = hypot(...dir) || 1;
      const seat = back.map((v, i) => v - (1.5 * dir[i]) / long + (i === 1 ? 0.85 : 0));
      // Distances shrink evenly to the eye.
      const near = 1 - (1 - inside) ** 3;
      for (let i = 0; i < 3; i++) {
        out.eye[i] = mix(out.eye[i], seat[i], near);
        out.at[i] = mix(out.at[i], front[i], smooth(0, 0.7, inside));
      }
      const gap = hypot(...out.eye.map((v, i) => v - out.at[i]));
      out.fov = mix(min(64, (360 / PI) * Math.atan(tall / gap)), 64, near ** 3);
      out.bead = s;
    } else this.way = null;
    return out;
  }
}
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
function pick(list, u) {
  const k = clamp(u) * (list.length - 1),
    i = min(list.length - 2, Math.floor(k));
  return list[i].map((v, j) => mix(v, list[i + 1][j], k - i));
}
