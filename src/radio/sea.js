// Readers of the sea networks (training/sea.md): a crab's legs, a moon jelly's
// bell, a young turtle's front flippers, a manta's wing, a cuttlefish's side
// fin. A network
// paints one closed cycle for an individual; a reader plays it round. Scenes
// come here through w.gaits.
import { Patterns } from '../patterns.js';

const STEPS = 32,
  // share of a second prior row, as in training
  BLEND = 0.16;

const wrap = (p) => p - Math.floor(p);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function hash(n) {
  n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return (n ^ (n >>> 16)) >>> 0;
}

// A value of a closed cycle of STEPS values at any phase.
export function around(values, phase) {
  const x = wrap(phase) * STEPS,
    k = Math.floor(x) % STEPS,
    f = x - Math.floor(x);
  return (1 - f) * values[k] + f * values[(k + 1) % STEPS];
}

export class Cycles {
  constructor(bytes, record) {
    this.net = new Patterns(bytes);
    if (this.net.width !== 1 || this.net.steps !== STEPS || this.net.channels !== record.channels.length)
      throw Error('Not a sea model');
    this.record = record;
  }

  // One cycle for an individual: a curve of STEPS values for each channel.
  paint(cue, seed) {
    const { n, channels } = this.net,
      codes = this.net.run(hash(seed) % n, hash(seed + 7919) % n, BLEND, cue),
      block = this.net.block(codes);
    return Array.from({ length: channels }, (_, c) =>
      Float32Array.from({ length: STEPS }, (_, k) => block[k * channels + c]),
    );
  }
}

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;

// Anything that swims: its own beat runs on time.
class Beat {
  advance(dt, tempo = 1) {
    this.turns += (dt * tempo) / this.seconds;
    return this;
  }
  get phase() {
    return wrap(this.turns);
  }
}

// --- the moon jelly ----------------------------------------------------------

const POINTS = 12;

export class Jelly extends Beat {
  // radius: the bell's widest half width in scene units. Phase 0 is the start
  // of the contraction.
  constructor(cycles, { seed = 0, radius = 1, phase = 0 } = {}) {
    super();
    const curves = cycles.paint([1], seed);
    this.radius = radius;
    this.turns = phase;
    this.out = curves.slice(0, POINTS);
    this.down = curves.slice(POINTS, 2 * POINTS);
    this.rest = cycles.record.rest.all;
    this.beyond = curves[2 * POINTS];
    // kept within what was filmed: 0.17 to 0.62 half widths a stroke
    this.perStroke = clamp(mean(curves[2 * POINTS + 1]), 0.17, 0.62);
    this.seconds = clamp(mean(curves[2 * POINTS + 2]), 0.8, 2.6);
  }

  // Twelve points from the top of the bell to its margin, as pairs (out from
  // the axis, down from the top), in scene units.
  profile(out = new Float32Array(2 * POINTS), phase = this.phase) {
    const { radius, rest } = this;
    for (let i = 0; i < POINTS; i++) {
      out[2 * i] = radius * Math.max(0, rest[i] + around(this.out[i], phase));
      out[2 * i + 1] = radius * (rest[POINTS + i] + around(this.down[i], phase));
    }
    return out;
  }

  // How far the top of the bell has climbed since turn 0, along its own axis:
  // a surge with each contraction and a slow sink or coast in the refill.
  rise() {
    return this.radius * (this.perStroke * this.turns + around(this.beyond, this.phase) - this.beyond[0]);
  }

  // For a shader: rows of phases, columns from top to margin, two floats each
  // (THREE.DataTexture, RGFormat, FloatType, wrap the rows).
  table() {
    const data = new Float32Array(2 * POINTS * STEPS);
    for (let k = 0; k < STEPS; k++)
      this.profile(data.subarray(2 * POINTS * k, 2 * POINTS * (k + 1)), k / STEPS);
    return { data, width: POINTS, height: STEPS };
  }
}

// --- the crab ----------------------------------------------------------------

export const CRAB_PAIRS = [2, 3, 4, 5]; // walking legs, front to back; the claws are pair 1
const TRAIL = 0,
  LEAD = 1;

// The foot's time on the ground: the run of steps, between a third and two
// thirds of the stride, over which u goes back the furthest.
function stance(u) {
  let best = [0, 16],
    far = -Infinity;
  for (let a = 0; a < STEPS; a++)
    for (let n = 11; n <= 21; n++) {
      const back = u[a] - u[(a + n) % STEPS];
      if (back > far) {
        far = back;
        best = [a, n];
      }
    }
  return best;
}

// A foot path with its stance made exact: back at a steady rate, the swing bent
// only as much as it takes to join the two ends.
function planted(path, start, count, stride) {
  const duty = count / STEPS;
  let middle = 0;
  for (let k = 0; k <= count; k++) middle += path[(start + k) % STEPS] / (count + 1);
  const at = (s) => middle + stride * (duty / 2 - s),
    lift = at(duty) - path[(start + count) % STEPS],
    land = at(0) - path[start];
  return Float32Array.from({ length: STEPS }, (_, k) => {
    const s = ((k - start + STEPS) % STEPS) / STEPS;
    if (s <= duty) return at(s);
    const q = (s - duty) / (1 - duty);
    return path[k] + (1 - q) * lift + q * land;
  });
}

export class Crab {
  // half: half the carapace's width in scene units. lift: how high a swinging
  // foot goes, in half widths (the films look straight down and do not say).
  constructor(cycles, { seed = 0, half = 1, lift = 0.35, speed = 1 } = {}) {
    Object.assign(this, { cycles, seed, half, lift });
    this.walked = 0;
    this.way = 1;
    this.speed = null;
    this.stride = 1;
    this.legs = null;
    this.go(speed * half);
  }

  // Body speed in scene units a second, the sign the way the crab is going:
  // + to its own right.
  go(speed) {
    const way = speed < 0 ? -1 : 1,
      [low, , high] = this.cycles.record['cue range'],
      // the cue counts the feet's travel on the ground, about half the time each
      pace = clamp(Math.round(Math.abs(speed / this.half) * 5.5) / 10, low[1], high[1]);
    if (way === this.way && pace === this.speed) return this;
    this.way = way;
    this.speed = pace;
    const sides = [-1, 1].map((side) => {
      const lead = side === way ? LEAD : TRAIL,
        rest = this.cycles.record.rest[lead ? 'leading' : 'trailing'],
        curves = this.cycles.paint([lead, pace], this.seed + 13 * (side > 0));
      return Array.from({ length: 4 }, (_, i) => {
        const part = (c) => curves[c + i].map((v) => v + rest[c + i]);
        // along: toward where the crab is going
        const along = part(0).map((v) => (lead ? v : -v));
        return { side, i, lead, along, ahead: part(4), knee: [part(8), part(12)], on: stance(along) };
      });
    });
    const legs = sides.flat();
    // the one stride that asks the least bending of the eight recorded stances
    let up = 0,
      over = 0;
    for (const { along, on } of legs) {
      const [a, n] = on;
      for (let k = 0; k <= n; k++) {
        const s = (k - n / 2) / STEPS;
        up -= s * along[(a + k) % STEPS];
        over += s * s;
      }
    }
    const stride = clamp(up / over, 0.25, 2.5);
    for (const leg of legs) {
      const [a, n] = leg.on;
      leg.along = planted(leg.along, a, n, stride);
      leg.ahead = planted(leg.ahead, a, n, 0);
    }
    // the recording shows no steady lag between the two sides: half a stride
    for (const leg of legs) leg.shift = leg.side > 0 ? 0.5 : 0;
    // a change of pace keeps the phase the feet are at
    if (this.legs) this.walked *= stride / this.stride;
    this.stride = stride;
    this.legs = legs;
    return this;
  }

  // The distance the body has covered, scene units, as Travel counts it.
  advance(distance) {
    this.walked += Math.abs(distance);
    return this;
  }

  get phase() {
    return wrap(this.walked / (this.stride * this.half));
  }

  // Eight legs in the body's frame, scene units: `out` away from the middle on
  // the leg's side, `ahead` toward the claws, `up` off the ground.
  pose(phase = this.phase) {
    const { half } = this;
    return this.legs.map((leg) => {
      const p = phase + leg.shift,
        [a, n] = leg.on,
        s = wrap(p - a / STEPS),
        duty = n / STEPS,
        swing = s <= duty ? 0 : (s - duty) / (1 - duty);
      return {
        side: leg.side < 0 ? 'L' : 'R',
        pair: CRAB_PAIRS[leg.i],
        leading: !!leg.lead,
        tip: {
          out: half * (leg.lead ? 1 : -1) * around(leg.along, p),
          ahead: half * around(leg.ahead, p),
          up: half * this.lift * Math.sin(Math.PI * swing),
        },
        knee: { out: half * around(leg.knee[0], p), ahead: half * around(leg.knee[1], p) },
        down: swing === 0,
      };
    });
  }
}

// --- the sea turtle ----------------------------------------------------------

export class Turtle extends Beat {
  // beat: seconds a stroke, within what the hatchlings did (0.31 to 0.45): a
  // short one is a fresh animal stroking hard. surge: how much the speed swings
  // with the stroke, a share of the mean. Phase 0 is the top of the upstroke.
  constructor(cycles, { seed = 0, phase = 0, beat, surge = 0.3 } = {}) {
    super();
    const [low, middle, high] = cycles.record['cue range'],
      asked = clamp(beat ?? middle[0], low[0], high[0]),
      [elevation, thrust] = cycles.paint([asked], seed);
    this.turns = phase;
    // the scene may run it slower for a larger animal (advance's tempo)
    this.seconds = asked;
    this.elevation = elevation;
    this.thrust = thrust.map((v) => Math.max(0, v));
    // speed follows the thrust summed up, less the drag that holds the mean
    const average = Math.max(1e-6, mean(this.thrust));
    let sum = 0;
    const speed = this.thrust.map((v) => (sum += v / average - 1));
    const centre = mean(speed),
      reach = Math.max(1e-6, ...speed.map((v) => Math.abs(v - centre)));
    this.speed = speed.map((v) => 1 + (surge * (v - centre)) / reach);
  }

  // elevation: both front flippers above level, radians. thrust: share of the
  // stroke's mean. surge: what to multiply the swimming speed by.
  pose(phase = this.phase) {
    return {
      elevation: around(this.elevation, phase),
      thrust: around(this.thrust, phase) / Math.max(1e-6, mean(this.thrust)),
      surge: around(this.speed, phase),
    };
  }
}

// --- the manta ---------------------------------------------------------------

export class Wing extends Beat {
  // One side of a ray. Phase 0 is the top of the upstroke.
  constructor(cycles, { seed = 0, phase = 0 } = {}) {
    super();
    const [tip, seconds] = cycles.paint([1], seed);
    this.turns = phase;
    this.tip = tip;
    this.seconds = clamp(mean(seconds), 2.8, 4.8);
  }

  // How high the wing's tip stands about where it rests, as a share of its
  // reach: near 1 at the top, near -1 at the bottom.
  height(phase = this.phase) {
    return around(this.tip, phase);
  }
}

// --- the cuttlefish ----------------------------------------------------------

const STATIONS = 15,
  FIRST = 0.08,
  LAST = 0.78;

// How many beats the wave takes from the neck to the tail end; less than
// nothing if it runs the other way.
function travel(curves) {
  const delay = curves.map((v) => {
    let x = 0,
      y = 0;
    for (let k = 0; k < STEPS; k++) {
      x += v[k] * Math.cos((2 * Math.PI * k) / STEPS);
      y += v[k] * Math.sin((2 * Math.PI * k) / STEPS);
    }
    return Math.atan2(y, x);
  });
  let total = 0;
  for (let i = 1; i < delay.length; i++) {
    const d = delay[i - 1] - delay[i];
    total += Math.atan2(Math.sin(d), Math.cos(d));
  }
  return total / (2 * Math.PI);
}

export class Fin extends Beat {
  // towardTail: the wave runs from head to tail, as when swimming forward; the
  // other way it backs. One side; give the other side another seed.
  constructor(cycles, { seed = 0, phase = 0, towardTail = true } = {}) {
    super();
    // with so few beats filmed, a painted one can run the other way or hardly
    // run: ask again, and play it backwards if that is the way it goes
    let curves,
      runs = 0;
    for (let k = 0; k < 8 && Math.abs(runs) < 0.2; k++) {
      const tried = cycles.paint([1], seed + 131 * k),
        way = travel(tried.slice(0, STATIONS));
      if (!curves || Math.abs(way) > Math.abs(runs)) [curves, runs] = [tried, way];
    }
    if (runs < 0 === towardTail)
      curves = curves.map((v) => Float32Array.from(v, (_, k) => v[(STEPS - k) % STEPS]));
    this.turns = phase;
    this.curves = curves.slice(0, STATIONS);
    this.rest = cycles.record.rest.all;
    this.seconds = clamp(mean(curves[STATIONS]), 1, 3);
    let square = 0;
    for (const curve of this.curves) for (const v of curve) square += (v * v) / (STATIONS * STEPS);
    this.size = Math.max(1e-6, Math.sqrt(square));
  }

  at(s, phase, rest) {
    const x = clamp((s - FIRST) / (LAST - FIRST), 0, 1) * (STATIONS - 1),
      i = Math.min(Math.floor(x), STATIONS - 2),
      f = x - i,
      one = (k) => around(this.curves[k], phase) + (rest ? this.rest[k] : 0);
    return (1 - f) * one(i) + f * one(i + 1);
  }

  // s: along the mantle from its tail end (0) to the neck (1). The reach of the
  // fin's edge from the mantle's axis as seen from above, in mantle lengths.
  reach(s, phase = this.phase) {
    return this.at(s, phase, true);
  }

  // The same wave alone, root mean square 1: what to flap a ribbon by.
  flap(s, phase = this.phase) {
    return this.at(s, phase, false) / this.size;
  }

  // For a shader: rows of phases, columns from tail end to neck, one float each
  // (THREE.DataTexture, RedFormat, FloatType, wrap the rows).
  table() {
    const data = new Float32Array(STATIONS * STEPS);
    for (let k = 0; k < STEPS; k++)
      for (let i = 0; i < STATIONS; i++) data[k * STATIONS + i] = this.curves[i][k] / this.size;
    return { data, width: STATIONS, height: STEPS };
  }
}

// --- the octopus -------------------------------------------------------------

const MOMENTS = 50, // of a step, as far apart as the steps of a painted piece
  // how far forward on the body each arm sits: right side from the front, left
  // side from the back
  FRONT = [1, 2 / 3, 1 / 3, 0, 0, 1 / 3, 2 / 3, 1];

export class Octopus {
  // arm, tip and round: { bytes, record } of three networks. The first paints an
  // arm from the body to its foot at a moment of its step, the second how its free
  // end bends past the foot, the third when each of the eight arms steps.
  constructor(arm, tip, round, { seed = 0 } = {}) {
    const net = new Patterns(arm.bytes),
      end = new Patterns(tip.bytes);
    this.times = new Patterns(round.bytes);
    if (net.c !== 3 || net.channels !== 2 * arm.record.stations.length || end.channels !== 2)
      throw Error('Not an octopus model');
    if (this.times.channels !== 16) throw Error('Not the round of an octopus');
    for (const { record } of [arm, tip])
      if (record['step of phase'] * MOMENTS !== 1) throw Error('Not a step of an octopus');
    this.seed = seed;
    this.every = round.record['seconds a step'];
    // Phase 0 lets go, `down` touches down, 1 lets go again.
    this.down = arm.record.phase['touches down'];
    this.stations = arm.record.stations;
    this.rooted = this.stations.indexOf(0);
    this.wide = net.channels;
    const rows = (net, i) => [hash(seed + 17 * i) % net.n, hash(seed + 17 * i + 7919) % net.n];
    // An arm swings and pulls as the nearest pair that was seen at that moment.
    // How the end is rolled up is a pair's own: it keeps that between two moments
    // at which it was seen.
    this.arms = FRONT.map((front, i) =>
      calm(step(net, rows(net, i), front, arm.record.recorded, true), net.channels, 10),
    );
    this.ends = FRONT.map((front, i) => {
      // never further than that pair was seen to bend
      const seen = tip.record.seen[Math.round(3 - 3 * front)];
      return calm(step(end, rows(end, i), front, tip.record.recorded, false), 2, 14).map((v, k) =>
        Math.max(seen[k % 2][0], Math.min(seen[k % 2][1], v)),
      );
    });
    this.spot = [0, 0];
    this.stances = this.arms.map((_, i) => {
      const middle = [0, 0];
      for (let k = 0; k < 16; k++)
        this.foot(i, this.down + ((1 - this.down) * (k + 0.5)) / 16).forEach((v, c) => (middle[c] += v / 16));
      return middle;
    });
  }
  // One number of the painted arm at a phase: channel 2 k is station k ahead of
  // the place where the arm leaves the body, 2 k + 1 above it, in arm lengths.
  value(i, channel, phase) {
    return between(this.arms[i], this.wide, channel, phase);
  }
  // How far arm i turns at its foot (0) and a quarter of an arm past it (1), in
  // radians: up and away from the body is more.
  bend(i, place, phase) {
    return between(this.ends[i], 2, place, phase);
  }
  foot(i, phase) {
    this.spot[0] = this.value(i, 2 * this.rooted, phase);
    this.spot[1] = this.value(i, 2 * this.rooted + 1, phase);
    return this.spot.slice();
  }
  // Where the foot stands on average, ahead of the root of the arm.
  stance(i) {
    return this.stances[i][0];
  }
  // How high the body rides over a standing foot, and how fast it passes over it,
  // each against its own average.
  height(i, phase) {
    return this.stances[i][1] - this.value(i, 2 * this.rooted + 1, phase);
  }
  pace(i, phase) {
    const c = 2 * this.rooted,
      { down } = this,
      at = (p) => this.value(i, c, Math.min(0.995, Math.max(down, p))),
      whole = Math.max(0.2, at(down) - at(1));
    return ((at(phase - 0.05) - at(phase + 0.05)) / 0.1) * ((1 - down) / whole);
  }
  // A walk: for each arm, right side from the front and left side from the back,
  // the turns it has made, one number for every step of time.
  round(seed) {
    const { times } = this,
      own = 97 * this.seed + seed,
      codes = times.run(hash(own) % times.n, hash(own + 7919) % times.n, BLEND, [1]),
      block = times.block(codes),
      { steps } = times;
    // the network was shown them from the left front to the right front
    const turns = Array.from({ length: 8 }, (_, i) => {
      const c = 2 * (7 - i),
        turn = (k) => Math.atan2(block[16 * k + c + 1], block[16 * k + c]) / (2 * Math.PI),
        out = new Float32Array(steps);
      out[0] = wrap(turn(0));
      for (let k = 1; k < steps; k++) {
        // no arm steps backwards; a small way back is a wait
        const on = wrap(turn(k) - turn(k - 1) + 0.3) - 0.3;
        out[k] = out[k - 1] + Math.max(0, on);
      }
      return out;
    });
    return { turns, seconds: (steps - 1) * this.every };
  }
}

// A painted step, one piece round every moment, laid over its neighbours. The
// network is asked only for what was recorded of its pair of arms: for the other
// moments, if it may borrow, for the nearest pair which was seen at that moment.
// What nobody saw joins its two ends.
function step(net, [a, b], front, recorded, borrow) {
  const wide = net.channels,
    half = (net.steps - 1) / 2,
    own = Math.round(3 - 3 * front),
    pairs = [0, 1, 2, 3].sort((p, q) => Math.abs(p - own) - Math.abs(q - own)),
    table = new Float32Array(MOMENTS * wide),
    sum = new Float32Array(MOMENTS);
  for (let k = 0; k < MOMENTS; k++) {
    const pair = pairs.find((p) => recorded[p][k] === '1' && (borrow || p === own));
    if (pair === undefined) continue;
    const turn = (2 * Math.PI * k) / MOMENTS,
      piece = net.block(net.run(a, b, BLEND, [Math.cos(turn), Math.sin(turn), 1 - pair / 3]));
    for (let s = 0; s < net.steps; s++) {
      const at = (k + s - half + MOMENTS) % MOMENTS,
        weight = Math.cos((Math.PI * (s - half)) / (net.steps + 1)) ** 2;
      sum[at] += weight;
      for (let c = 0; c < wide; c++) table[at * wide + c] += weight * piece[s * wide + c];
    }
  }
  for (let k = 0; k < MOMENTS; k++)
    if (sum[k]) for (let c = 0; c < wide; c++) table[k * wide + c] /= sum[k];
  for (let k = 0; k < MOMENTS; k++) {
    if (sum[k]) continue;
    let back = 1,
      on = 1;
    while (!sum[(k - back + MOMENTS) % MOMENTS]) back++;
    while (!sum[(k + on) % MOMENTS]) on++;
    const p = (k - back + MOMENTS) % MOMENTS,
      q = (k + on) % MOMENTS;
    for (let c = 0; c < wide; c++)
      table[k * wide + c] = (on * table[p * wide + c] + back * table[q * wide + c]) / (back + on);
  }
  return table;
}

const between = (table, wide, channel, phase) => {
  const x = wrap(phase) * MOMENTS,
    k = Math.floor(x) % MOMENTS,
    f = x - Math.floor(x);
  return (1 - f) * table[k * wide + channel] + f * table[((k + 1) % MOMENTS) * wide + channel];
};

// A recorded step takes some 40 seconds, in a scene it takes two. So it is eased,
// or the arm would crack like a whip.
function calm(table, wide, turns) {
  const n = table.length / wide;
  let line = table;
  for (let turn = 0; turn < turns; turn++)
    line = line.map(
      (v, k) => (line[(k + (n - 1) * wide) % line.length] + 2 * v + line[(k + wide) % line.length]) / 4,
    );
  return line;
}
