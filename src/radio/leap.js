// Leaps of four-legged animals, painted by a ParticleGAN fitted to leaps marked
// on Muybridge's plates (training/gait.md). A leap is one whole thing read by
// its own progress: 0 deepest in the crouch, 0.25 the last hoof leaves the
// ground, 0.5 highest, 0.75 the first forefoot comes down, 1 away again.
//
//   const jump = w.gaits.leaper({ animal: 'deer', withers: 2.1, length: 2.5, height: 0.6 });
//   // each frame, from how far the creature has come since the crouch:
//   const progress = jump.advance(trail.distance);
//   const { legs, rise, pitch, bend, head } = jump.pose(progress);
//
// The pose is that of walker().pose() (locomotion.js): legs LH LF RH RF, here
// trailing hind, trailing fore, leading hind, leading fore; withers heights and
// radians; x from under the shoulder or hip, y from the ground. A scene that
// flies the creature along its own path reads covered(), or ignores the ground
// and places the body itself.
//
// length is the flight from take-off to touchdown and height how far the trunk
// rises above standing, both over the height of the withers. The plates hold
// few leaps: these strides are remembered, not generalised.
import { Patterns } from '../patterns.js';

const STEPS = 32,
  WIDTH = 28,
  TRAVEL = 20,
  TOTAL = 21,
  DOWN = 24;
export const EVENTS = { takeoff: 0.25, apex: 0.5, touchdown: 0.75 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (s) => s * s * (3 - 2 * s);
const lerp = (a, b, w) => a + (b - a) * w;

function hash(n) {
  n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return (n ^ (n >>> 16)) >>> 0;
}

export class Leaps {
  constructor(bytes, record) {
    this.net = new Patterns(bytes);
    if (this.net.width !== 1 || this.net.channels !== WIDTH || this.net.steps !== STEPS)
      throw Error('Not a leap model');
    this.record = record;
    this.kinds = Object.keys(record.animals);
  }

  get animals() {
    return [...this.kinds, ...Object.keys(this.record.standins)];
  }

  leaper(options) {
    return new Leaper(this, options);
  }
}

export class Leaper {
  constructor(leaps, { animal = 'horse', length, height, withers = 1, seed = 0 } = {}) {
    const { record, net } = leaps,
      kind = record.standins[animal] ?? animal,
      known = record.animals[kind];
    if (!known) throw Error('No recorded leap of a ' + animal);
    const middle = ([a, b]) => (a + b) / 2;
    const cue = [
      ...leaps.kinds.map((k) => (k === kind ? 1 : 0)),
      clamp(length ?? middle(known.length), ...known.length),
      clamp(height ?? middle(known.height), ...known.height),
    ];
    const n = net.n,
      block = net.block(net.run(hash(seed) % n, hash(seed + 7919) % n, record.blend, cue));
    Object.assign(this, { animal, withers, block, bones: known.bones, progress: 0, gone: 0 });

    // The ground covered, never going back. Only the flight is made longer or
    // shorter to what was asked: a planted foot keeps the recorded reach.
    const along = [];
    let total = 0;
    for (let k = 0; k < STEPS; k++) total += block[k * WIDTH + TOTAL] / STEPS;
    for (let k = 0, most = 0; k < STEPS; k++) {
      most = Math.max(most, block[k * WIDTH + TRAVEL] * total);
      along.push(most);
    }
    const at = (curve, p) => {
      const t = p * (STEPS - 1),
        k = Math.min(Math.floor(t), STEPS - 2);
      return lerp(curve[k], curve[k + 1], t - k);
    };
    const off = at(along, 0.25),
      down = at(along, 0.75),
      flight = Math.max(0.05, down - off),
      stretch = clamp(length ?? flight, 0.05, 12) / flight;
    this.along = Float64Array.from(along, (v, k) => {
      const inside = clamp(v - off, 0, down - off);
      // flight is told by progress, so that a step of the table cannot straddle it
      return v - along[0] + (k / (STEPS - 1) > 0.25 ? inside * (stretch - 1) : 0);
    });

    let top = 0;
    for (let k = 0; k < STEPS; k++) top = Math.max(top, (block[k * WIDTH + 16] + block[k * WIDTH + 17]) / 2);
    this.top = top;
    this.asked = height ?? top;

    // Where each planted foot stays put on the ground, in withers heights ahead
    // of the crouch: one place for each time it is down.
    this.stances = [0, 1, 2, 3].map((leg) => {
      const runs = [];
      for (let k = 0; k < STEPS; k++) {
        if (block[k * WIDTH + DOWN + leg] <= 0.5) continue;
        let run = runs.at(-1);
        if (!run || run.to !== k - 1) runs.push((run = { from: k, to: k, place: 0, n: 0 }));
        run.to = k;
        run.place += block[k * WIDTH + 4 * leg] + this.along[k];
        run.n++;
      }
      return runs.map(({ from, to, place, n }) => ({
        from: from / (STEPS - 1),
        to: to / (STEPS - 1),
        place: place / n,
      }));
    });
  }

  // One painted channel at a progress.
  read(channel, p) {
    const t = clamp(p, 0, 1) * (STEPS - 1),
      k = Math.min(Math.floor(t), STEPS - 2),
      f = t - k;
    return (1 - f) * this.block[k * WIDTH + channel] + f * this.block[(k + 1) * WIDTH + channel];
  }

  // Ground covered since the crouch, in withers heights.
  ahead(p) {
    const t = clamp(p, 0, 1) * (STEPS - 1),
      k = Math.min(Math.floor(t), STEPS - 2);
    return lerp(this.along[k], this.along[k + 1], t - k);
  }

  // The same in scene units.
  covered(p) {
    return this.ahead(p) * this.withers;
  }

  // Scene units from crouch to away, of the flight alone, and the trunk's rise.
  get total() {
    return this.covered(1);
  }
  get length() {
    return this.covered(EVENTS.touchdown) - this.covered(EVENTS.takeoff);
  }
  get height() {
    return this.asked * this.withers;
  }

  // The progress at which this much ground is behind, scene units.
  progressAt(distance) {
    const d = distance / this.withers,
      a = this.along;
    if (d <= a[0]) return 0;
    for (let k = 1; k < STEPS; k++)
      if (d <= a[k]) return (k - 1 + (d - a[k - 1]) / Math.max(1e-9, a[k] - a[k - 1])) / (STEPS - 1);
    return 1;
  }

  // Move on by ground covered; progress never goes back.
  advance(distance) {
    this.gone += Math.max(0, distance || 0);
    this.progress = Math.max(this.progress, this.progressAt(this.gone));
    return this.progress;
  }

  // How much higher than painted the trunk is carried for the height asked: the
  // painted arc made taller, or, over a flat one, the arc of a thrown body.
  lift(p) {
    const extra = this.asked - this.top;
    if (p <= EVENTS.takeoff || p >= EVENTS.touchdown) return 0;
    const s = (p - EVENTS.takeoff) / (EVENTS.touchdown - EVENTS.takeoff);
    return extra * 4 * s * (1 - s);
  }

  foot(leg, p) {
    const runs = this.stances[leg],
      x = 4 * leg,
      here = this.ahead(p);
    let before = null,
      after = null;
    for (const run of runs) {
      if (p >= run.from && p <= run.to) return { x: run.place - here, y: 0, down: true };
      if (run.to < p) before = run;
      else if (!after) after = run;
    }
    // A swing is carried from where the foot left to where it will stand.
    const off = (run, q) => run.place - this.ahead(q) - this.read(x, q),
      lifted = before ? off(before, before.to) : null,
      landing = after ? off(after, after.from) : null,
      from = before?.to ?? 0,
      to = after?.from ?? 1,
      s = smooth(clamp((p - from) / Math.max(1e-6, to - from), 0, 1));
    const shift = lerp(lifted ?? landing ?? 0, landing ?? lifted ?? 0, s);
    const low = lerp(before ? this.read(x + 1, from) : 0, after ? this.read(x + 1, to) : 0, s);
    return {
      x: this.read(x, p) + shift,
      y: Math.max(0, this.read(x + 1, p) - low) + Math.max(0, this.lift(p)),
      down: false,
    };
  }

  leg(leg, p) {
    const bone = this.bones[leg % 2 ? 'fore' : 'hind'],
      { x, y, down } = this.foot(leg, p),
      cannon = this.read(4 * leg + 2, p),
      hoof = this.read(4 * leg + 3, p),
      slope = bone.flat + hoof,
      fetlock = [x - bone.pastern * Math.sin(slope), y + bone.pastern * Math.cos(slope)],
      knee = [fetlock[0] - bone.cannon * Math.sin(cannon), fetlock[1] + bone.cannon * Math.cos(cannon)];
    return { x, y, down, cannon, hoof, pastern: slope, fetlock, knee };
  }

  // Everything at a progress, with no memory. `from` and `to` are stride poses
  // (walker.pose()) that the leap begins in and ends in.
  pose(progress = this.progress, { from, to } = {}) {
    const p = clamp(progress, 0, 1),
      lift = this.lift(p),
      front = this.read(16, p) + lift,
      rear = this.read(17, p) + lift,
      pitch = this.read(18, p);
    const pose = {
      phase: p,
      progress: p,
      gait: 'leap',
      legs: [0, 1, 2, 3].map((leg) => this.leg(leg, p)),
      front,
      rear,
      rise: (front + rear) / 2,
      pitch,
      bend: this.read(19, p) - pitch,
      head: [this.read(22, p), this.read(23, p)],
    };
    const join = (other, w) => (other && w > 0 ? mix(pose, other, smooth(Math.min(1, w))) : null);
    return join(from, 1 - p / 0.2) ?? join(to, (p - 0.8) / 0.2) ?? pose;
  }

  // Set a walker so that, once it has covered the ground from `at` to the end of
  // this leap, its legs are as close to the leap's last pose as its stride comes.
  handOver(walker, at = 0.8) {
    const horse = walker.real ?? walker,
      stride = horse.to,
      end = this.pose(1);
    let best = 0,
      least = Infinity;
    for (let k = 0; k < 64; k++) {
      const { legs } = stride.pose(k / 64);
      const d = legs.reduce((s, l, i) => s + (l.x - end.legs[i].x) ** 2 + (l.y - end.legs[i].y) ** 2, 0);
      if (d < least) [best, least] = [k / 64, d];
    }
    const phase = best - (this.ahead(1) - this.ahead(at)) / stride.length;
    horse.now = stride;
    horse.w = 1;
    horse.phase = Math.ceil(horse.phase) + phase - Math.floor(phase);
    horse.feet = [0, 1, 2, 3].map((leg) => ({ ...stride.foot(leg, horse.phase), offset: 0 }));
    return walker;
  }
}

// Part of the way (w) from a leap's pose to a stride's. A foot is down only
// while both have it down, or the one that counts for more.
function mix(a, b, w) {
  const two = (p, q) => [lerp(p[0], q[0], w), lerp(p[1], q[1], w)],
    num = (p, q) => lerp(p, q ?? p, w);
  return {
    ...a,
    legs: a.legs.map((l, i) => {
      const m = b.legs[i];
      return {
        x: num(l.x, m.x),
        y: num(l.y, m.y),
        down: w < 0.5 ? l.down : m.down,
        cannon: num(l.cannon, m.cannon),
        hoof: num(l.hoof, m.hoof),
        pastern: num(l.pastern, m.pastern),
        fetlock: two(l.fetlock, m.fetlock),
        knee: two(l.knee, m.knee),
      };
    }),
    front: num(a.front, b.front),
    rear: num(a.rear, b.rear),
    rise: num(a.rise, b.rise),
    pitch: num(a.pitch, b.pitch),
    bend: num(a.bend, b.bend),
    head: b.head ? two(a.head, b.head) : a.head,
  };
}
