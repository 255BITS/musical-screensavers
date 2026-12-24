// How things that touch answer: a knock, a landing, a launch.
//
// From recordings (models/contact, PGN6): the time course of each answer.
// Plain staging and physics, written here: detecting a contact, keeping clear,
// how an answer spreads over distance, splitting a push between two bodies by
// mass, coming and going out of sight, easing the end of a recording, laying a
// knocked thing flat and keeping it out of the table, a slide slower than any
// recorded, a launch that sets out from standing, rising after a landing.
// There is no network for giving way: the one trained hardly answers its cue
// (training/contact/README.md). clear() keeps things apart.
//
// Numbers given to a network are dimensionless: lengths in body sizes, speeds
// v / sqrt(g * size). Time follows: with `g`, the scene's gravity, a thing of
// any size takes its own time (sqrt(size / g)); without, the recorded seconds.
// Hardness is not learned: a scene picks size, g and `slow`.
//
//   const touch = (w.touch = new Contact(models, seed, w.uniforms));
//   w.simulations.push((dt, air, t) => touch.step(t, w.foresight.calm));
//
//   const e = touch.knock(id, { vn, vt, tilt, spin, size, g });  // yours to keep
//   touch.knock(id, cues, e);                 // or refill it: nothing is made
//   e.at(t - hit, out);                       // offsets, world units
//   e.turn(out, way, thing.quaternion);       // a knocked box's pose
//   e.stand(t - hit, out);                    // a landing that then rises again
//   touch.mark(point, strength, size, e);     // surfaces using contactGLSL answer
import * as T from 'three';

export const steps = 48,
  marks = 8;
// Each network: the cues it is asked, what a step holds, how long it was
// recorded (seconds, and in units of sqrt(size / g)), which channels are lengths
// (to be scaled by the size of the thing) and which one surfaces feel.
export const kinds = {
  knock: { cues: ['vn', 'vt', 'tilt', 'spin'], channels: 6, lengths: 3, seconds: 0.8, units: 7.58, course: 2 },
  land: { cues: ['speed'], channels: 4, lengths: 4, seconds: 1.6, units: 3.92, course: 0 },
  launch: { cues: ['height'], channels: 4, lengths: 4, seconds: 1, units: 2.45, course: 0 },
};
// The 1..99 % range of the training cues, [low, high], exactly as `cue_range`
// in models/contact/<kind>.json (tests/contact.test.mjs compares them).
export const ranges = {
  knock: [
    [0.08577072620391846, 0.3179696798324585, 2.6732739570434205e-05, 0.1419774442911148],
    [1.2283637523651123, 1.2727503776550293, 0.35020682215690613, 1.2683054208755493],
  ],
  land: [
    [0.3849709019064903],
    [0.7275170862674714],
  ],
  launch: [
    [0.15065852031111718],
    [0.3041219308972359],
  ],
};

const most = 32; // bodies in one call of clear()
const tail = 8; // steps over which a recording comes to rest
const level = 8; // steps over which a knocked thing is laid flat
const touchdown = 4; // steps over which its height at the first one is let go
const reach = 6; // sizes a ring travels before it is gone
const early = 12; // steps of a knock that choose how the box is turned
const settled = 24; // steps over which a box that rolls turns to suit it
const settingOut = 24; // steps over which a launch leaves standing
const swing = 2; // how fast clear() may turn a pair, radians per width moved
const overdue = 0.1; // s: a mark older than this, or than a step, starts now
const small = 1 / 3; // reduced motion: same timing, a third of the size
const upward = new T.Vector3(0, 1, 0),
  aim = new T.Vector3(),
  spun = new T.Quaternion();

const ease = (x) => {
  const t = x < 0 ? 0 : x > 1 ? 1 : x;
  return t * t * (3 - 2 * t);
};
// Math.hypot allocates, and this is called in every frame.
const long = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);
// How far a knocked box is turned about its own up axis at step x.
const turned = ({ from, yaw }, x) => from + (yaw - from) * ease(x / settled);

// A repeatable number in 0..1 from a seed, an id (number or string) and k.
function chance(seed, id, k) {
  let h = Math.imul(seed ^ 0x2545f491, 0x9e3779b1);
  const text = typeof id === 'string';
  for (let i = 0, n = text ? id.length : 1; i < n; i++)
    h = Math.imul(h ^ (text ? id.charCodeAt(i) : id | 0), 0x85ebca6b) ^ (h >>> 13);
  h = Math.imul(h ^ (k + 1), 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h, 0x27d4eb2f);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// How high, in sizes above rest, the centre of a box must be when the axis
// (along, aside, up) tips it and it is turned `yaw` about that axis.
function lowest(x, y, up, yaw) {
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  return 0.5 * (Math.abs(x * cos + y * sin) + Math.abs(y * cos - x * sin) + Math.abs(up) - 1);
}

// One answer: a whole recording-like block, run once and then only read. It is
// the caller's, and stays as it is until the caller passes it back in.
class Answer {
  constructor(owner, m) {
    this.owner = owner;
    this.codes = new Float32Array(m);
    this.block = new Float32Array(steps * 6);
    // Per step: how a surface gives way (-1..1), how it glows, the duration, 0.
    this.course = new Float32Array(steps * 4);
    this.kind = 'knock';
    this.channels = 6;
    this.size = 1;
    this.duration = 0.8;
    this.clamped = false;
    // A knocked box is turned about its own up axis, from `along` toward
    // `aside`: by `from` at the strike, by `yaw` once it has come to rest.
    this.from = 0;
    this.yaw = 0;
  }
  // The pose of a knocked box in world space, from the offsets `o` of at() and
  // the level unit vector `way` it was travelling, with y up. A box that is not
  // yet turned this way at the contact should arrive so: ask before it lands.
  // `o` is what at() filled, which also notes the turn about its own axis then
  // (`o.yaw`); without that note the turn it ends with is used.
  turn(o, way, out) {
    aim.set(o[3] * way.x + o[4] * way.z, o[5], o[3] * way.z - o[4] * way.x).normalize();
    spun.setFromAxisAngle(upward, Math.atan2(-way.z, way.x) + (o.yaw ?? this.yaw));
    return out.setFromUnitVectors(upward, aim).multiply(spun);
  }
  // Staging, not recorded: most recorded jumps end still bent. A landing as
  // at() gives it, which from `after` seconds on rises back to standing over
  // `over` seconds.
  stand(age, out, after = 0.35 * this.duration, over = 0.5 * this.duration) {
    if (this.kind !== 'land') throw Error('Only a landing stands up again');
    this.at(age, out);
    const left = 1 - ease((age - after) / over);
    for (let c = 0; c < this.channels; c++) out[c] *= left;
    return out;
  }
  // The offsets `age` seconds after it began, into `out`. Before the start it
  // shows the first step, after the end it stays on the last one.
  at(age, out) {
    const { block, channels, size } = this;
    const { lengths } = kinds[this.kind];
    const x = Math.min(1, Math.max(0, age / this.duration)) * (steps - 1),
      s = Math.min(Math.floor(x), steps - 2),
      f = x - s,
      calm = this.owner.calm ? small : 1;
    for (let c = 0; c < channels; c++) {
      const v = (1 - f) * block[s * channels + c] + f * block[(s + 1) * channels + c];
      out[c] = c < lengths ? v * size * calm : v;
    }
    if (this.kind === 'knock') {
      // The axis that ends on top, (along, aside, up), of unit length. Reduced
      // motion tips a third as far, but a box that rolls onto a side keeps its
      // whole turn: a third of one would leave it resting on an edge.
      const tip = block[6 * steps - 1] < 0.5 ? 1 : calm;
      let a = out[3] * tip,
        b = out[4] * tip,
        up = out[5] * tip + 1 - tip;
      const n = long(a, b, up);
      if (n > 1e-6) {
        a /= n;
        b /= n;
        up /= n;
      } else {
        a = b = 0;
        up = 1;
      }
      out[3] = a;
      out[4] = b;
      out[5] = up;
      // Between two steps, too, it stays out of the table.
      out.yaw = turned(this, x);
      out[2] = Math.max(out[2], size * lowest(a, b, up, out.yaw));
    }
    return out;
  }
}

export class Contact {
  constructor(models, seed, uniforms) {
    this.seed = seed;
    this.t = 0;
    this.before = 0;
    this.calm = false;
    this.nets = {};
    this.cues = {};
    let m = 1;
    for (const [kind, shape] of Object.entries(kinds)) {
      const net = models.nets['contact-' + kind];
      if (!net) continue;
      if (net.c !== shape.cues.length || net.width * net.channels !== shape.channels || net.steps !== steps)
        throw Error('contact-' + kind + ' has the wrong shape');
      this.nets[kind] = net;
      this.cues[kind] = new Float32Array(net.c);
      m = Math.max(m, net.m);
    }
    this.m = m;
    // Surfaces. Valid from here on, because a scene is drawn before its first step.
    this.pixels = new Float32Array(steps * marks * 4);
    this.strip = new T.DataTexture(this.pixels, steps, marks, T.RGBAFormat, T.FloatType);
    this.strip.minFilter = this.strip.magFilter = T.NearestFilter;
    this.strip.generateMipmaps = false;
    this.strip.needsUpdate = true;
    this.touchAt = Array.from({ length: marks }, () => new T.Vector4(0, 0, 0, 0));
    this.touchHow = Array.from({ length: marks }, () => new T.Vector4(0, 1, 1, 0));
    this.strength = new Float64Array(marks);
    this.until = new Float64Array(marks).fill(-Infinity);
    if (uniforms) {
      uniforms.touchAt = { value: this.touchAt };
      uniforms.touchHow = { value: this.touchHow };
      uniforms.touchStrip = { value: this.strip };
    }
    // Keeping clear. Each body index has a fixed point of its own, which says
    // who goes which way when two centers coincide.
    this.home = Float64Array.from({ length: 3 * most }, (_, i) => chance(seed, i, 911) - 0.5);
    this.way = new Float64Array(3 * most * most);
    this.apart = new Float64Array(most * most).fill(-1);
    this.rel = new Float64Array(3 * most * most);
    this.nearing = new Float64Array(most * most);
    this.was = new Uint8Array(most * most);
    this.active = new Uint8Array(most * most);
    this.meets = {
      count: 0,
      pairs: Array.from({ length: (most * (most - 1)) / 2 }, () => ({
        a: 0,
        b: 0,
        fresh: false,
        closing: 0,
        share: 0.5,
        x: 0,
        y: 0,
        z: 0,
        nx: 0,
        ny: 0,
        nz: 0,
      })),
    };
  }

  // Each returns an Answer that is the caller's: nothing here writes it again.
  // Pass one back as `into` to have it refilled instead of a new one made.
  knock(id, asked, into) {
    return this.answer('knock', id, asked, into);
  }
  land(id, asked, into) {
    return this.answer('land', id, asked, into);
  }
  launch(id, asked, into) {
    return this.answer('launch', id, asked, into);
  }
  // Same seed, id and cues: the same answer.
  answer(kind, id, asked, into) {
    const net = this.nets[kind];
    if (!net) throw Error('No network contact-' + kind);
    const shape = kinds[kind],
      cue = this.cues[kind],
      range = ranges[kind],
      e = into ?? new Answer(this, this.m);
    e.clamped = false;
    for (let k = 0; k < cue.length; k++) {
      let v = asked[shape.cues[k]] ?? 0;
      if (!Number.isFinite(v)) v = 0;
      if (range) {
        const inside = Math.min(range[1][k], Math.max(range[0][k], v));
        if (inside !== v) e.clamped = true;
        v = inside;
      }
      cue[k] = v;
    }
    e.kind = kind;
    e.channels = shape.channels;
    e.size = asked.size ?? 1;
    const seconds = asked.g > 0 ? shape.units * Math.sqrt(e.size / asked.g) : shape.seconds;
    e.duration = seconds * (asked.slow ?? 1);
    const i = Math.floor(chance(this.seed, id, 0) * net.count),
      j = Math.floor(chance(this.seed, id, 1) * net.count);
    net.run(i, j, 0.16, cue, e.codes);
    e.block.fill(0); // a knock's is longer than a landing's
    net.block(e.codes, e.block);
    if (kind === 'knock') this.settle(e);
    if (kind === 'launch') this.setOut(e);
    this.rest(e);
    if (kind === 'knock') this.slower(e, asked.vt ?? 0);
    this.trace(e, shape);
    e.from = e.yaw = 0;
    if (kind === 'knock') this.above(e);
    return e;
  }
  // Geometry, not the network, as settle() in training/contact/knock.py: every
  // recording ends with a face up or down, but a mixture of patterns ends a few
  // degrees off one. The axis is made of unit length and turned, eased over the
  // first steps, so that its last one is upright or level.
  settle({ block }) {
    for (let s = 0; s < steps; s++) {
      const i = 6 * s + 3,
        n = long(block[i], block[i + 1], block[i + 2]) || 1;
      block[i] /= n;
      block[i + 1] /= n;
      block[i + 2] /= n;
    }
    const end = 6 * (steps - 1) + 3,
      ex = block[end],
      ey = block[end + 1],
      ez = block[end + 2];
    const upright = ez > Math.SQRT1_2,
      flat = long(ex, ey) || 1;
    const gx = upright ? 0 : ex / flat,
      gy = upright ? 0 : ey / flat,
      gz = upright ? 1 : 0;
    let wx = ey * gz - ez * gy,
      wy = ez * gx - ex * gz,
      wz = ex * gy - ey * gx;
    const sine = long(wx, wy, wz);
    if (sine < 1e-9) return;
    wx /= sine;
    wy /= sine;
    wz /= sine;
    const angle = Math.atan2(sine, ex * gx + ey * gy + ez * gz);
    for (let s = 0; s < steps; s++) {
      const i = 6 * s + 3,
        x = block[i],
        y = block[i + 1],
        z = block[i + 2];
      const turn = angle * ease(s / level),
        c = Math.cos(turn),
        sn = Math.sin(turn),
        along = (wx * x + wy * y + wz * z) * (1 - c);
      block[i] = x * c + (wy * z - wz * y) * sn + wx * along;
      block[i + 1] = y * c + (wz * x - wx * z) * sn + wy * along;
      block[i + 2] = z * c + (wx * y - wy * x) * sn + wz * along;
    }
  }
  // Geometry too. The network says how one face of the box is tipped, not how
  // the box is turned about that face's axis, and on that depends how low a
  // tipped box can be: balanced on a corner it stands higher than on an edge.
  // So it is turned, within an eighth of a turn, to let it come as low as the
  // network has it over the first steps, and a box that ends rolled onto a side
  // then turns on to suit the way it rolled. It touches the table at the first
  // step: a recording starts a sample before the impact, and a thing that fell
  // there fast would be seen to stop in the air. Every recording ends at rest,
  // but a mixture can stop up to a fifth of a size high: that is taken out over
  // the last two thirds. And its centre is never lower than a tipped box can go.
  above(e) {
    const { block } = e,
      end = 6 * (steps - 1),
      rolled = block[end + 5] < 0.5;
    let square = 0;
    if (rolled) {
      const a = Math.atan2(block[end + 4], block[end + 3]);
      square = a - (Math.round((2 * a) / Math.PI) * Math.PI) / 2;
    }
    let best = Infinity;
    for (let k = 0; k < 9; k++) {
      // From the least turn outward, so that a tie takes the least.
      const yaw = square + (Math.PI / 16) * (k & 1 ? (k + 1) >> 1 : -(k >> 1));
      let over = 0;
      for (let s = 0; s < early; s++) {
        const i = 6 * s;
        over += Math.max(0, lowest(block[i + 3], block[i + 4], block[i + 5], yaw) - block[i + 2]);
      }
      if (over < best - 1e-9) {
        best = over;
        e.from = yaw;
      }
    }
    e.yaw = rolled ? square : e.from;
    const left = block[end + 2],
      from = steps / 3;
    let high = 0;
    for (let s = 0; s < steps; s++) {
      const i = 6 * s,
        low = lowest(block[i + 3], block[i + 4], block[i + 5], turned(e, s));
      if (!s) high = Math.max(0, block[2] - low);
      const late = left * ease((s - from) / (steps - 1 - from));
      block[i + 2] = Math.max(block[i + 2] - high * (1 - ease(s / touchdown)) - late, low);
    }
  }
  // Staging: some recorded take-offs are already crouching when the second
  // before them begins. Theirs sets out from standing, the difference let go
  // over the first half.
  setOut({ block, channels }) {
    for (let c = 0; c < channels; c++) {
      const first = block[c];
      for (let s = 0; s < settingOut; s++) block[s * channels + c] -= first * (1 - ease(s / settingOut));
    }
  }
  // Staging: no recorded toss was nearly straight down. A slower one than any
  // slides in proportion, so that a straight drop does not glide.
  slower({ block }, vt) {
    const low = ranges.knock[0][1];
    if (!(vt < low) && Number.isFinite(vt)) return;
    const k = Number.isFinite(vt) ? Math.max(0, vt) / low : 0;
    for (let s = 0; s < steps; s++) {
      block[6 * s] *= k;
      block[6 * s + 1] *= k;
    }
  }
  // A recording stops while things may still creep. Bring it to rest.
  rest({ block, channels }) {
    const last = (steps - 1) * channels;
    for (let s = steps - 1 - tail; s < steps - 1; s++) {
      const k = ease((s - (steps - 1 - tail)) / tail);
      for (let c = 0, i = s * channels; c < channels; c++, i++) block[i] += k * (block[last + c] - block[i]);
    }
  }
  // What a surface feels: the recorded motion with its drift taken out, so that
  // it begins and ends at nothing, and gives way first.
  trace(e, shape) {
    const { block, channels, course, duration } = e;
    const c = shape.course;
    const height = (s) =>
      c < 0 ? long(block[s * channels], block[s * channels + 1]) : block[s * channels + c];
    const first = height(0),
      drift = height(steps - 1) - first;
    let peak = 0;
    for (let s = 0; s < steps; s++) {
      const v = height(s) - first - (drift * s) / (steps - 1);
      course[4 * s] = v;
      peak = Math.max(peak, Math.abs(v));
    }
    let sign = 0,
      fast = 0;
    for (let s = 0; s < steps; s++) {
      const v = peak > 1e-6 ? course[4 * s] / peak : 0;
      if (!sign && Math.abs(v) > 0.25) sign = v > 0 ? -1 : 1;
      course[4 * s] = v;
    }
    for (let s = 0; s < steps; s++) {
      course[4 * s] *= sign || 1;
      const speed = s ? Math.abs(course[4 * s] - course[4 * (s - 1)]) : 0;
      course[4 * s + 1] = speed;
      course[4 * s + 2] = duration;
      course[4 * s + 3] = 0;
      fast = Math.max(fast, speed);
    }
    for (let s = 0; s < steps; s++) {
      const age = (s / (steps - 1)) * duration;
      // A soft attack, so that nothing flashes, and nothing left at the end.
      const soft = ease(age / 0.15) * ease((duration - age) / 0.2);
      course[4 * s + 1] = fast > 1e-6 ? (course[4 * s + 1] / fast) * soft : 0;
    }
  }

  // Surfaces near `at` were touched now (or at `when`). Returns the slot, or -1
  // when all are still ringing: none is cut short. Ask again later if so: a
  // mark whose moment has passed starts now, from its beginning.
  mark(at, strength, size, e, speed = 5 * size, when = this.t) {
    if (when < this.t - Math.min(overdue, this.t - this.before)) when = this.t;
    let slot = -1;
    for (let i = 0; i < marks; i++)
      if (this.until[i] <= this.t && (slot < 0 || this.until[i] < this.until[slot])) slot = i;
    if (slot < 0) return slot;
    const p = this.touchAt[slot];
    if (at.x === undefined) p.set(at[0], at[1], at[2], when);
    else p.set(at.x, at.y, at.z, when);
    this.strength[slot] = Math.max(0, strength);
    this.touchHow[slot].set(this.strength[slot] * (this.calm ? small : 1), size, speed, 0);
    this.until[slot] = when + e.duration + (reach * size) / speed;
    this.pixels.set(e.course, slot * steps * 4);
    this.strip.needsUpdate = true;
    return slot;
  }
  step(t, calm = this.calm) {
    this.before = this.t;
    this.t = t;
    this.calm = calm;
    for (let i = 0; i < marks; i++) {
      if (this.until[i] <= t) this.strength[i] = 0;
      this.touchHow[i].x = this.strength[i] * (calm ? small : 1);
    }
  }
  // The same answer as touched() in contactGLSL, for the processor:
  // out[0] push under the contact, out[1] the ring, out[2] glow.
  touched(x, y, z, t, out) {
    out[0] = out[1] = out[2] = 0;
    for (let i = 0; i < marks; i++) {
      const p = this.touchAt[i],
        how = this.touchHow[i];
      const age = t - p.w;
      if (how.x <= 0 || age <= 0) continue;
      const duration = this.pixels[i * steps * 4 + 2];
      const far = long(x - p.x, y - p.y, z - p.z),
        d = far / how.y;
      const near = Math.exp(-d * d);
      out[0] += how.x * how.y * near * this.read(i, age / duration, 0);
      const late = (age - far / how.z) / duration;
      const fade = 1 - ease((d - 0.5 * reach) / (0.5 * reach));
      out[1] += ((how.x * how.y * (1 - near) * fade) / (1 + 0.5 * d)) * this.read(i, late, 0);
      out[2] += how.x * fade * Math.exp(-0.15 * d * d) * this.read(i, late, 1);
    }
    return out;
  }
  read(row, k, channel) {
    if (k <= 0 || k >= 1) return 0;
    const x = k * (steps - 1),
      s = Math.min(Math.floor(x), steps - 2),
      f = x - s,
      i = (row * steps + s) * 4 + channel;
    return (1 - f) * this.pixels[i] + f * this.pixels[i + 4];
  }

  // Keeps spheres apart, in place: bodies are { at: {x,y,z}, radius, mass }.
  // mass defaults to radius cubed; Infinity never moves. Give the positions the
  // scene intends, every step and in the same order: which side each goes is
  // remembered, so that nothing hops through another. Returns the pairs that
  // meet; `fresh` marks a new contact (the moment for knocks).
  clear(bodies, gap = 0) {
    const n = bodies.length;
    if (n > most) throw Error('Too many bodies to keep clear');
    const { way, apart, nearing, was, active, meets } = this;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const k = i * most + j,
          a = bodies[i].at,
          b = bodies[j].at;
        const d = this.side(i, j, b.x - a.x, b.y - a.y, b.z - a.z, bodies[i].radius + bodies[j].radius + gap);
        nearing[k] = apart[k] < 0 ? 0 : apart[k] - d;
        apart[k] = d;
        active[k] = 0;
      }
    // Each pair is moved along its own direction, fixed for this call, until
    // the two are a full width apart. What they are offset across it counts
    // toward that width, so a pair is pushed no further than apart.
    for (let pass = 0; pass < 64; pass++) {
      let worst = 0;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const k = i * most + j,
            one = bodies[i],
            two = bodies[j],
            a = one.at,
            b = two.at;
          const nx = way[3 * k],
            ny = way[3 * k + 1],
            nz = way[3 * k + 2];
          const want = one.radius + two.radius + gap;
          const x = b.x - a.x,
            y = b.y - a.y,
            z = b.z - a.z,
            on = x * nx + y * ny + z * nz,
            across = Math.max(0, x * x + y * y + z * z - on * on);
          const push = Math.sqrt(Math.max(0, want * want - across)) - on;
          if (push <= 1e-9 * want || (one.mass === Infinity && two.mass === Infinity)) continue;
          const share = shareOf(one, two);
          a.x -= nx * push * share;
          a.y -= ny * push * share;
          a.z -= nz * push * share;
          b.x += nx * push * (1 - share);
          b.y += ny * push * (1 - share);
          b.z += nz * push * (1 - share);
          active[k] = 1;
          worst = Math.max(worst, push / want);
        }
      if (worst < 1e-7) break;
    }
    meets.count = 0;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const k = i * most + j;
        if (!active[k]) {
          was[k] = 0;
          continue;
        }
        const one = bodies[i],
          two = bodies[j],
          p = meets.pairs[meets.count++];
        p.a = i;
        p.b = j;
        p.fresh = !was[k];
        was[k] = 1;
        p.closing = nearing[k];
        p.share = shareOf(one, two);
        const x = two.at.x - one.at.x,
          y = two.at.y - one.at.y,
          z = two.at.z - one.at.z,
          apartNow = long(x, y, z) || 1;
        p.nx = x / apartNow;
        p.ny = y / apartNow;
        p.nz = z / apartNow;
        p.x = one.at.x + p.nx * one.radius;
        p.y = one.at.y + p.ny * one.radius;
        p.z = one.at.z + p.nz * one.radius;
      }
    return meets;
  }
  // The direction from body i to body j used to part them, from the offset
  // (x, y, z) they were given. Apart, it is the true one. While they overlap it
  // swings aside from the first touch, by acos(d / width): a quarter turn by the
  // time their centres would coincide, so that two which head straight through
  // each other roll round one another, at about their own speed. It is never more than
  // pi (1 - d / width) from the true one. Returns the distance.
  side(i, j, x, y, z, want) {
    const { way, rel, home } = this,
      k = 3 * (i * most + j),
      d = long(x, y, z),
      known = this.apart[i * most + j] >= 0;
    // How the one has moved against the other since the last call.
    let mx = known ? x - rel[k] : 0,
      my = known ? y - rel[k + 1] : 0,
      mz = known ? z - rel[k + 2] : 0;
    rel[k] = x;
    rel[k + 1] = y;
    rel[k + 2] = z;
    const hx = home[3 * j] - home[3 * i],
      hy = home[3 * j + 1] - home[3 * i + 1],
      hz = home[3 * j + 2] - home[3 * i + 2];
    if (d < 1e-9 * want) {
      // One on the other: straight across the way it came, or the pair's own.
      const by = long(mx, my, mz);
      let px = hx,
        py = hy,
        pz = hz;
      if (known) {
        const on = by ? (way[k] * mx + way[k + 1] * my + way[k + 2] * mz) / (by * by) : 0;
        px = way[k] - on * mx;
        py = way[k + 1] - on * my;
        pz = way[k + 2] - on * mz;
      }
      const n = long(px, py, pz);
      if (n > 1e-6) {
        way[k] = px / n;
        way[k + 1] = py / n;
        way[k + 2] = pz / n;
      }
      return d;
    }
    const ux = x / d,
      uy = y / d,
      uz = z / d;
    if (!known || d >= want) {
      way[k] = ux;
      way[k + 1] = uy;
      way[k + 2] = uz;
      return d;
    }
    let px = way[k],
      py = way[k + 1],
      pz = way[k + 2];
    const moved = long(mx, my, mz);
    // The side it swings to, across u: the one it is on already, or the one
    // the true direction is turning to, or a fixed one of the pair's own.
    let dot = px * ux + py * uy + pz * uz,
      sx = px - dot * ux,
      sy = py - dot * uy,
      sz = pz - dot * uz,
      m = long(sx, sy, sz);
    if (m < 0.3) {
      const along = mx * ux + my * uy + mz * uz;
      sx = mx - along * ux;
      sy = my - along * uy;
      sz = mz - along * uz;
      m = long(sx, sy, sz);
      if (!(m > 1e-4 * moved)) {
        const on = hx * ux + hy * uy + hz * uz;
        sx = hx - on * ux;
        sy = hy - on * uy;
        sz = hz - on * uz;
        m = long(sx, sy, sz);
      }
      if (!(m > 0)) {
        // Any direction across u.
        sx = Math.abs(ux) < 0.7 ? 1 - ux * ux : -uy * ux;
        sy = Math.abs(ux) < 0.7 ? -ux * uy : 1 - uy * uy;
        sz = Math.abs(ux) < 0.7 ? -ux * uz : -uy * uz;
        m = long(sx, sy, sz);
      }
    }
    const aside = Math.acos(d / want),
      c = Math.cos(aside),
      sn = Math.sin(aside) / m;
    let tx = c * ux + sn * sx,
      ty = c * uy + sn * sy,
      tz = c * uz + sn * sz;
    // Turn toward it, by no more than the two have moved allows.
    dot = px * tx + py * ty + pz * tz;
    const off = Math.acos(Math.min(1, Math.max(-1, dot))),
      turn = (swing * moved) / want;
    if (off > turn) {
      let qx = tx - dot * px,
        qy = ty - dot * py,
        qz = tz - dot * pz;
      const q = long(qx, qy, qz);
      if (q > 1e-9) {
        const a = Math.cos(turn),
          b = Math.sin(turn) / q;
        tx = a * px + b * qx;
        ty = a * py + b * qy;
        tz = a * pz + b * qz;
      }
    }
    // Never so far from the true one that they could pass through.
    const limit = Math.PI * (1 - d / want),
      cos = tx * ux + ty * uy + tz * uz;
    if (cos < Math.cos(limit)) {
      px = tx - cos * ux;
      py = ty - cos * uy;
      pz = tz - cos * uz;
      let n = long(px, py, pz);
      if (n < 1e-6) {
        px = sx;
        py = sy;
        pz = sz;
        n = m;
      }
      const a = Math.cos(limit),
        b = Math.sin(limit) / n;
      tx = a * ux + b * px;
      ty = a * uy + b * py;
      tz = a * uz + b * pz;
    }
    way[k] = tx;
    way[k + 1] = ty;
    way[k + 2] = tz;
    return d;
  }

  dispose() {
    this.strip.dispose();
  }
}

// How much of a push the first of two takes: the lighter one gives more.
function shareOf(a, b) {
  const ma = a.mass ?? a.radius ** 3,
    mb = b.mass ?? b.radius ** 3;
  if (ma === Infinity) return 0;
  if (mb === Infinity) return 1;
  return mb / (ma + mb);
}

// Wholly outside the picture: the moment when a flag may change. `hidden` may
// say that something inside the frame covers it.
const frustum = new T.Frustum(),
  lens = new T.Matrix4(),
  ball = new T.Sphere();
export function unseen(camera, at, radius, hidden) {
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  if (at.x === undefined) ball.center.set(at[0], at[1], at[2]);
  else ball.center.set(at.x, at.y, at.z);
  ball.radius = radius;
  return !frustum.intersectsSphere(ball) || hidden?.(camera, ball.center, radius) === true;
}

// A thing that comes and goes. away -> coming -> here -> leaving -> away.
// `enter(k, out)` leads from out of sight (0) to its place (1), `exit(k, out)`
// from there (0) out of sight again (1); `stay(t, out)` may move it while it is
// here, and it leaves from wherever that is, joining the way out as it goes
// (position does not jump; speed may change at once). It is switched on and off only unseen: in open view a strict (QA) build
// throws, and otherwise it waits and tries again.
export class Passage {
  constructor({ camera, radius, enter, exit, stay, comes = 2, goes = 2, hidden, strict }) {
    this.camera = camera;
    this.radius = radius;
    this.enter = enter;
    this.exit = exit;
    this.stay = stay;
    this.comes = comes;
    this.goes = goes;
    this.hidden = hidden;
    this.strict = strict ?? (typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA);
    this.state = 'away';
    this.visible = false;
    this.since = 0;
    this.at = new T.Vector3();
    this.off = new T.Vector3(); // from the way out, when it was told to leave
  }
  may(change) {
    if (unseen(this.camera, this.at, this.radius, this.hidden)) return true;
    if (this.strict) throw Error(change + ' in open view');
    return false;
  }
  // Both return whether it has begun. Asking again later is fine.
  come(t) {
    if (this.state !== 'away') return false;
    this.enter(0, this.at);
    if (!this.may('Appearing')) return false;
    this.state = 'coming';
    this.visible = true;
    this.since = t;
    return true;
  }
  leave(t) {
    if (this.state !== 'here') return false;
    this.exit(0, this.off);
    this.off.subVectors(this.at, this.off);
    this.state = 'leaving';
    this.since = t;
    return true;
  }
  step(t) {
    if (this.state === 'coming') {
      const k = (t - this.since) / this.comes;
      if (k < 1) this.enter(ease(k), this.at);
      else {
        this.state = 'here';
        this.enter(1, this.at);
      }
    } else if (this.state === 'here') this.stay?.(t, this.at);
    else if (this.state === 'leaving') {
      const k = (t - this.since) / this.goes;
      const far = ease(k);
      this.exit(far, this.at);
      this.at.addScaledVector(this.off, 1 - far);
      if (k >= 1 && this.may('Vanishing')) {
        this.state = 'away';
        this.visible = false;
      }
    }
    return this;
  }
}

// Include in a shader of a surface that answers; the scene's uniforms get what
// it reads from the Contact. touched() gives, at a point p in world space at
// time t: x, the push along the normal under a contact; y, the ring travelling
// outward; z, its glow. Displace by (x + y) along the normal. The course in
// time is the network's (touchStrip), the spread over distance is geometry.
export const contactGLSL = /* glsl */ `
uniform vec4 touchAt[${marks}],touchHow[${marks}];
uniform highp sampler2D touchStrip;
vec2 touchCourse(int row,float k){
  if(k<=0.||k>=1.) return vec2(0.);
  float x=k*${steps - 1}.;
  int s=int(min(floor(x),${steps - 2}.));
  return mix(texelFetch(touchStrip,ivec2(s,row),0).rg,texelFetch(touchStrip,ivec2(s+1,row),0).rg,x-float(s));
}
vec3 touched(vec3 p,float t){
  vec3 sum=vec3(0.);
  for(int i=0;i<${marks};i++){
    vec4 how=touchHow[i];
    float age=t-touchAt[i].w;
    if(how.x<=0.||age<=0.) continue;
    float duration=texelFetch(touchStrip,ivec2(0,i),0).b;
    float far=distance(p,touchAt[i].xyz),d=far/how.y;
    float near=exp(-d*d);
    sum.x+=how.x*how.y*near*touchCourse(i,age/duration).r;
    vec2 late=touchCourse(i,(age-far/how.z)/duration);
    float fade=1.-smoothstep(${reach / 2}.,${reach}.,d);
    sum.y+=how.x*how.y*(1.-near)*fade/(1.+.5*d)*late.r;
    sum.z+=how.x*fade*exp(-.15*d*d)*late.g;
  }
  return sum;
}
`;
