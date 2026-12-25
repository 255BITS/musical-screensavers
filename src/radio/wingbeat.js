// Wing beats of birds and insects, painted by a ParticleGAN fitted to recorded
// fliers (training/wings.md). A beat is whole: where the wing points, how its
// chord is turned, how far the wrist is folded and how the body rises and
// surges, over one cycle. It runs by time, at the rate the network paints for
// that kind, scaled to the size asked for.
//
//   const wings = new Wingbeats(bytes, record);      // models/gait/wings.pgn, wings.json
//   const bird = wings.flier({ kind: 'dove', seed: 7, wing: 0.8 }); // wing length, scene units
//   bird.fly(forward, up);                           // its velocity, to beat harder climbing
//   bird.advance(dt, { glide });                     // seconds
//   const { stroke, sweep, twist, wrist, rise, surge, pitch, span, chord } = bird.pose();
//
// The frame is the flight path: x forward, y out along the wing, z up. `span`
// is the unit vector from shoulder to tip and `chord` the one from trailing to
// leading edge; `stroke` (flap about the body's long axis, up positive), then
// `sweep` (tip forward positive), then `twist` (leading edge up positive) turn a
// flat wing lying along y, chord along x, into them. `rise` and `surge` are how
// far the body is off its own path, in scene units; `pitch` is the body's angle
// above the path, radians.
import { Patterns } from '../patterns.js';

export const KINDS = ['dove', 'songbird', 'hummingbird', 'hawkmoth', 'silkmoth', 'butterfly'];
export const STEPS = 32;
const BIRDS = ['dove', 'songbird', 'hummingbird'];
// what a painted step holds: span 3, chord 3, fold, rise, surge, pitch, rate, share
const WIDTH = 12,
  FOLD = 6,
  RISE = 7,
  SURGE = 8,
  PITCH = 9,
  RATE = 10,
  SHARE = 11,
  BLEND = 0.16,
  G = 9.81,
  // arm and hand as shares of the wing, for a rig with a wrist
  ARM = 0.4,
  CLIMB = 0.2;

const wrap = (p) => p - Math.floor(p);
const smooth = (s) => s * s * (3 - 2 * s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function hash(n) {
  n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return (n ^ (n >>> 16)) >>> 0;
}

// Unit span and the unit chord at right angles to it, in place.
function square(row, at) {
  let x = row[at],
    y = row[at + 1],
    z = row[at + 2];
  const n = Math.hypot(x, y, z) || 1;
  row[at] = x /= n;
  row[at + 1] = y /= n;
  row[at + 2] = z /= n;
  const d = x * row[at + 3] + y * row[at + 4] + z * row[at + 5],
    a = row[at + 3] - d * x,
    b = row[at + 4] - d * y,
    c = row[at + 5] - d * z,
    m = Math.hypot(a, b, c) || 1;
  row[at + 3] = a / m;
  row[at + 4] = b / m;
  row[at + 5] = c / m;
}

// The angles that turn a flat wing into one with this span and chord.
export function angles(span, chord) {
  const [x, y, z] = span,
    stroke = Math.atan2(z, y),
    sweep = Math.asin(clamp(x, -1, 1)),
    c = Math.cos(stroke),
    s = Math.sin(stroke),
    // the chord at no twist, and the direction twist turns it up to
    ex = Math.cos(sweep),
    ey = -Math.sin(sweep) * c,
    ez = -Math.sin(sweep) * s,
    ux = ey * z - ez * y,
    uy = ez * x - ex * z,
    uz = ex * y - ey * x,
    twist = Math.atan2(
      chord[0] * ux + chord[1] * uy + chord[2] * uz,
      chord[0] * ex + chord[1] * ey + chord[2] * ez,
    );
  return { stroke, sweep, twist };
}

// A wing in three.js axes (forward x, up y, the flier's right z), side 1 for the
// right wing and -1 for the left: span, chord and the normal of its upper face.
export function wingAxes(pose, side = 1) {
  const s = [pose.span[0], pose.span[2], side * pose.span[1]],
    c = [pose.chord[0], pose.chord[2], side * pose.chord[1]];
  return {
    span: s,
    chord: c,
    normal: [
      side * (s[1] * c[2] - s[2] * c[1]),
      side * (s[2] * c[0] - s[0] * c[2]),
      side * (s[0] * c[1] - s[1] * c[0]),
    ],
  };
}

export class Beat {
  constructor(kind, block) {
    this.kind = kind;
    this.block = block;
    let rate = 0,
      share = 0,
      pitch = 0;
    for (let k = 0; k < STEPS; k++) {
      square(block, k * WIDTH);
      // only the birds have a wrist
      block[k * WIDTH + FOLD] = BIRDS.includes(kind) ? clamp(block[k * WIDTH + FOLD], 0.2, 1) : 1;
      rate += block[k * WIDTH + RATE] / STEPS;
      share += block[k * WIDTH + SHARE] / STEPS;
      pitch += block[k * WIDTH + PITCH] / STEPS;
    }
    // beats a second times sqrt(wing length / g)
    this.rate = Math.exp(rate);
    this.share = clamp(share, 0.3, 0.7);
    this.pitch = pitch;
    // Where a glide holds the wing: the moment of the downstroke that is most
    // spread, out to the side and a little raised. No glide was recorded.
    let best = Infinity;
    for (let k = 0; k < Math.round(this.share * STEPS); k++) {
      const at = k * WIDTH,
        cost = Math.abs(block[at + 2] - 0.12) + 0.6 * Math.abs(block[at]) + 0.8 * (1 - block[at + FOLD]);
      if (cost < best) {
        best = cost;
        this.glide = k / STEPS;
      }
    }
  }

  // Every channel at a phase, round the cycle.
  read(phase, out = new Float32Array(WIDTH)) {
    const t = wrap(phase) * STEPS,
      k = Math.floor(t) % STEPS,
      f = t - Math.floor(t),
      v = this.block;
    for (let c = 0; c < WIDTH; c++) {
      const a = v[((k + STEPS - 1) % STEPS) * WIDTH + c],
        b = v[k * WIDTH + c],
        d = v[((k + 1) % STEPS) * WIDTH + c],
        e = v[((k + 2) % STEPS) * WIDTH + c];
      out[c] = b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a)));
    }
    return out;
  }
}

export class Wingbeats {
  constructor(bytes, record) {
    this.net = new Patterns(bytes);
    if (this.net.width !== 1 || this.net.channels !== WIDTH || this.net.steps !== STEPS)
      throw Error('Not a wing beat model');
    this.record = record;
    this.kinds = KINDS.filter((k) => record.kinds[k]);
    this.cache = new Map();
  }

  // One individual's beat.
  beat(kind, { seed = 0 } = {}) {
    if (!this.record.kinds[kind]) throw Error('No recorded ' + kind);
    const key = kind + ' ' + seed;
    let beat = this.cache.get(key);
    if (beat) return beat;
    const cue = KINDS.map((k) => (k === kind ? 1 : 0)),
      n = this.net.n,
      codes = this.net.run(hash(seed) % n, hash(seed + 7919) % n, BLEND, cue);
    beat = new Beat(kind, this.net.block(codes));
    if (this.cache.size > 256) this.cache.clear();
    this.cache.set(key, beat);
    return beat;
  }

  // Beats a second for a creature whose wing is `meters` long (shoulder to tip).
  // Within a kind, smaller wings beat faster, as they did across the recorded birds.
  hz(beat, meters) {
    const size = this.record.kinds[beat.kind]['wing m'],
      at = beat.rate * Math.sqrt(G / size);
    return at * (size / (meters ?? size)) ** this.record['rate exponent'];
  }

  flier(options) {
    return new Flier(this, options);
  }

  // Many birds for a shader: `count` individuals of a kind as texels of a
  // STEPS wide RGBA float texture, three rows each. See WINGBEAT_GLSL.
  table(kind, count, { seed = 0, meters, most = 9 } = {}) {
    const data = new Float32Array(STEPS * count * 3 * 4),
      row = new Float32Array(WIDTH);
    for (let bird = 0; bird < count; bird++) {
      const beat = this.beat(kind, { seed: seed + bird }),
        hz = Math.min(most, this.hz(beat, meters));
      for (let k = 0; k < STEPS; k++) {
        beat.read(k / STEPS, row);
        square(row, 0);
        const at = (r) => 4 * (STEPS * (3 * bird + r) + k);
        data.set([row[0], row[1], row[2], row[FOLD]], at(0));
        data.set([row[3], row[4], row[5], row[PITCH]], at(1));
        data.set([row[RISE], row[SURGE], hz, beat.glide], at(2));
      }
    }
    return { data, width: STEPS, height: 3 * count, count };
  }
}

// The same reading in a shader, from a texture of `table` (nearest filtering).
// `phase` is in beats: fract(time * hz + offset), with hz from wingbeatHz.
// `glide` 0..1 eases the wing to its spread pose. rise and surge are in wing
// lengths.
export const WINGBEAT_GLSL = `
struct Wing { vec3 span; vec3 chord; float fold; float pitch; float rise; float surge; };
vec4 wingbeatAt(sampler2D beats, int row, float phase) {
  float t = fract(phase) * ${STEPS}.;
  int k = int(floor(t)) % ${STEPS};
  return mix(texelFetch(beats, ivec2(k, row), 0), texelFetch(beats, ivec2((k + 1) % ${STEPS}, row), 0), fract(t));
}
float wingbeatHz(sampler2D beats, int bird) { return texelFetch(beats, ivec2(0, 3 * bird + 2), 0).z; }
Wing wingbeat(sampler2D beats, int bird, float phase, float glide) {
  int row = 3 * bird;
  float held = texelFetch(beats, ivec2(0, row + 2), 0).w;
  vec4 a = mix(wingbeatAt(beats, row, phase), wingbeatAt(beats, row, held), glide);
  vec4 b = mix(wingbeatAt(beats, row + 1, phase), wingbeatAt(beats, row + 1, held), glide);
  vec2 body = wingbeatAt(beats, row + 2, phase).xy * (1. - glide);
  vec3 span = normalize(a.xyz);
  return Wing(span, normalize(b.xyz - dot(b.xyz, span) * span), a.w, b.w, body.x, body.y);
}`;

// One creature.
export class Flier {
  constructor(wings, { kind = 'dove', seed = 0, wing = 1, meters, tempo = 1, most = 9, phase } = {}) {
    meters ??= wings.record.kinds[kind]?.['wing m'];
    const beat = wings.beat(kind, { seed });
    Object.assign(this, { wings, kind, seed, wing, meters, tempo, most, beat });
    this.phase = phase ?? (hash(seed + 13) % 1000) / 1000;
    this.still = 0; // 0 beating .. 1 gliding
    this.effort = 0;
    this.row = new Float32Array(WIDTH);
    this.held = new Float32Array(WIDTH);
  }

  // The flight it is in, from its velocity: forward and up, any one unit. It
  // beats up to CLIMB faster going straight up. That is a rule of ours: the
  // recorded climbs show no such thing (training/wings.md).
  fly(forward = 0, up = 0) {
    this.effort = Math.max(0, up) / (Math.hypot(forward, up) || 1);
    return this;
  }

  get hz() {
    // A screen shows no more than `most` beats a second: small wings are slowed.
    const natural = this.wings.hz(this.beat, this.meters) * (1 + CLIMB * this.effort);
    return Math.min(this.most, natural) * this.tempo;
  }

  // Gliding eases into the spread pose while the beat slows to nothing under it.
  advance(dt, { glide = false } = {}) {
    let left = clamp(dt || 0, 0, 1);
    while (left > 1e-9) {
      const step = Math.min(left, 1 / 120);
      left -= step;
      this.still = clamp(this.still + (glide ? step : -step) / 0.3, 0, 1);
      this.phase = wrap(this.phase + step * this.hz * (1 - smooth(this.still)));
    }
    return this.phase;
  }

  pose() {
    const still = smooth(this.still),
      { pitch, glide, share } = this.beat,
      row = this.beat.read(this.phase, this.row);
    if (still > 0) {
      const held = this.beat.read(glide, this.held);
      for (let c = 0; c < WIDTH; c++) row[c] += (held[c] - row[c]) * still;
    }
    square(row, 0);
    const span = [row[0], row[1], row[2]],
      chord = [row[3], row[4], row[5]],
      fold = clamp(row[FOLD], 0.2, 1),
      beating = 1 - still,
      // bend at the wrist of an arm and hand that reach `fold` of the wing
      bent = clamp((fold * fold - ARM * ARM - (1 - ARM) ** 2) / (2 * ARM * (1 - ARM)), -1, 1);
    return {
      phase: this.phase,
      down: this.phase < share,
      gliding: still,
      span,
      chord,
      ...angles(span, chord),
      fold,
      wrist: Math.acos(bent),
      rise: row[RISE] * beating * this.wing,
      surge: row[SURGE] * beating * this.wing,
      pitch: pitch + (row[PITCH] - pitch) * beating,
    };
  }
}

// Where to fly, from the ParticleGANs of models/flight: 10 s of a recorded
// common swift (path, bank and when it flaps) or 3 s of a fly (path only;
// butterflies have src/radio/flutter.js). Metres and radians; x and y are level
// ground, y to the left of x, z up.
//
//   const air = new Flights(bytes, record);   // models/flight/trick-flight-swift
//   const route = air.route({ seed: 7, heading: 0 });
//   route.turn = 1.5;      // radians to turn by, asked of the stretches to come
//   route.advance(dt);
//   const { x, y, z, heading, climb, speed, bank, flap } = route.pose();
const JOIN = 0.8; // seconds over which one stretch's motion passes to the next

export class Flights {
  constructor(bytes, record) {
    const net = new Patterns(bytes);
    if (net.width !== 1 || (net.channels !== 5 && net.channels !== 3)) throw Error('Not a flight path model');
    this.net = net;
    this.record = record;
    this.seconds = net.channels === 5 ? 10 : 3;
  }

  // One stretch, steps x channels: along, across, up, then bank and flapping.
  stretch(seed = 0, turn) {
    const q = this.record.cue_quantiles,
      // each cue from somewhere in the middle half of the recorded ones
      cue = [0, 1, 2].map((i) => {
        const t = (hash(seed + 31 * i + 5) % 1000) / 1000,
          k = 1 + 2 * t;
        return q[Math.floor(k)][i] + (k % 1) * (q[Math.floor(k) + 1][i] - q[Math.floor(k)][i]);
      });
    if (Number.isFinite(turn)) cue[1] = clamp(turn, q[0][1], q[4][1]);
    const n = this.net.n,
      codes = this.net.run(hash(seed) % n, hash(seed + 7919) % n, BLEND, cue);
    return this.net.block(codes);
  }

  route(options) {
    return new Route(this, options);
  }
}

export class Route {
  constructor(air, { seed = 0, x = 0, y = 0, z = 0, heading = 0 } = {}) {
    Object.assign(this, { air, seed, count: 0, t: 0, turn: undefined });
    this.from = [x, y, z];
    this.heading = heading;
    this.join = null;
    this.next();
  }

  // The next stretch, turned to set off the way the last one was going.
  next() {
    const { air } = this,
      last = this.block ? this.moving(air.seconds) : null,
      wide = air.net.channels,
      steps = air.net.steps;
    this.block = air.stretch(this.seed + 101 * this.count++, this.turn);
    const first = Math.atan2(this.block[2 * wide + 1] - this.block[1], this.block[2 * wide] - this.block[0]);
    this.angle = (last ? Math.atan2(last.v[1], last.v[0]) : this.heading) - first;
    if (last) this.from = last.p;
    this.first = [this.block[0], this.block[1], this.block[2]];
    this.dt = air.seconds / (steps - 1);
    this.join = null;
    if (last) {
      const now = this.moving(0);
      this.join = { v: last.v.map((v, i) => v - now.v[i]), bank: last.bank - now.bank };
    }
  }

  // The stretch alone at second t of it: where, and the other channels.
  read(t) {
    const wide = this.air.net.channels,
      steps = this.air.net.steps,
      u = clamp(t / this.air.seconds, 0, 1) * (steps - 1),
      k = Math.min(steps - 2, Math.floor(u)),
      f = u - k,
      v = this.block,
      out = [];
    for (let c = 0; c < wide; c++) {
      const b = v[wide * k + c],
        d = v[wide * (k + 1) + c],
        a = k ? v[wide * (k - 1) + c] : 2 * b - d,
        e = k < steps - 2 ? v[wide * (k + 2) + c] : 2 * d - b;
      out.push(b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))));
    }
    return out;
  }

  place(t) {
    const r = this.read(t),
      x = r[0] - this.first[0],
      y = r[1] - this.first[1],
      c = Math.cos(this.angle),
      s = Math.sin(this.angle),
      p = [this.from[0] + c * x - s * y, this.from[1] + s * x + c * y, this.from[2] + r[2] - this.first[2]];
    if (this.join && t < JOIN) {
      const fade = t * (1 - t / JOIN) ** 2;
      for (let i = 0; i < 3; i++) p[i] += this.join.v[i] * fade;
    }
    let bank = r[3] ?? 0;
    if (this.join && t < JOIN) bank += this.join.bank * (1 - smooth(t / JOIN));
    return { p, bank, flap: clamp(r[4] ?? 1, 0, 1) };
  }

  moving(t) {
    const h = 0.02,
      a = clamp(t - h, 0, this.air.seconds - 2 * h),
      p = this.place(a).p,
      q = this.place(a + 2 * h).p;
    return { ...this.place(t), v: q.map((v, i) => (v - p[i]) / (2 * h)) };
  }

  advance(dt) {
    this.t += clamp(dt || 0, 0, 1);
    while (this.t > this.air.seconds) {
      this.t -= this.air.seconds;
      this.next();
    }
  }

  pose() {
    const { p, v, bank, flap } = this.moving(this.t),
      level = Math.hypot(v[0], v[1]);
    return {
      x: p[0],
      y: p[1],
      z: p[2],
      heading: Math.atan2(v[1], v[0]),
      climb: Math.atan2(v[2], level),
      speed: Math.hypot(level, v[2]),
      bank,
      flap,
    };
  }
}
