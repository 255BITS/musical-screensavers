// Strides of horses, painted by a ParticleGAN fitted to recorded horses
// (training/gait.md). A stride is whole: where each hoof is, the angles above it
// and how the trunk rises, over one cycle. It is read by the distance covered,
// never by time or music, so a planted hoof stays where it was put.
//
//   const horses = new Locomotion(bytes, record);           // models/gait/gait.pgn, gait.json
//   const horse = horses.walker({ seed: 7, withers: 2.1 }); // withers height in scene units
//   horse.go('trot');                                       // 'walk', 'tolt', 'canter', 'gallop'
//   horse.advance(distance);                                // covered since the last call, scene units
//   const { legs, rise, pitch, bend } = horse.pose();
//
// Lengths come back in withers heights and angles in radians. x points where the
// creature is going, y up. A leg's x is measured from where its hoof stands
// halfway through a stance, under the shoulder or hip. legs are LH LF RH RF; in
// canter and gallop these are trailing hind, trailing fore, leading hind and
// leading fore (swap left and right for the other lead).
//
// The same network holds a few strides of other animals:
//
//   const cat = horses.walker({ animal: 'cat', gait: 'walk', withers: 0.5 });
//
// Its pose also has `head`, [ahead, above] the withers in withers heights. The
// animals are camel, cat, deer, dog and fox; gaitsOf(animal) lists their gaits.
import { Patterns } from '../patterns.js';
import { lender, plateStride } from './plate-gaits.js';

export const GAITS = ['walk', 'trot', 'tolt', 'canter', 'gallop'];
export const LEGS = ['LH', 'LF', 'RH', 'RF'];
const BLEND = 0.16,
  STEPS = 32,
  WIDTH = 31,
  LENGTH = 20,
  TURNS = 21,
  DUTY = 27;

const wrap = (p) => p - Math.floor(p);
const smooth = (s) => s * s * (3 - 2 * s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// The shorter way round from one phase to another.
const around = (a, b) => wrap(b - a + 0.5) - 0.5;

function hash(n) {
  n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return (n ^ (n >>> 16)) >>> 0;
}

// A speed that was asked for, in steps: one that creeps does not repaint the
// stride every frame.
const pace = (range, speed) =>
  speed === undefined ? range[1] : clamp(Math.round(speed * 25) / 25, range[0], range[2]);

// Speed without a size: meters a second against the height of the withers in meters.
export const froude = (speed, height) => speed / Math.sqrt(9.81 * height);

// The two bones above a knee or hock: angles (from straight down, forward
// positive) of a bone `a` from the joint at `root` and a bone `b` on to `end`.
// side -1 bends the middle joint backward (elbow), 1 forward (stifle).
export function twoBone(root, end, a, b, side) {
  const dx = end[0] - root[0],
    dy = end[1] - root[1],
    d = clamp(Math.hypot(dx, dy), Math.abs(a - b) + 1e-6, a + b - 1e-6),
    to = Math.atan2(dx, -dy),
    first = to + side * Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)),
    mx = root[0] + a * Math.sin(first),
    my = root[1] - a * Math.cos(first);
  return { first, second: Math.atan2(end[0] - mx, my - end[1]), middle: [mx, my] };
}

export class Stride {
  constructor({ gait, speed, length, on, duty, curves, bones, head = null }) {
    Object.assign(this, { gait, speed, length, on, duty, curves, bones, head });
    // Where each planted hoof runs: the straight line at the speed of the body
    // that lies closest to what was painted.
    this.from = [0, 1, 2, 3].map((leg) => {
      let sum = 0,
        n = 0;
      for (let k = 0; k < STEPS; k++) {
        const u = wrap(k / STEPS - on[leg]);
        if (u < duty[leg]) {
          sum += curves[k * WIDTH + 4 * leg] + u * length;
          n++;
        }
      }
      return n ? sum / n : this.read(4 * leg, on[leg]);
    });
  }

  // One painted channel at a phase, round the cycle.
  read(channel, phase) {
    const t = wrap(phase) * STEPS,
      k = Math.floor(t) % STEPS,
      f = t - Math.floor(t);
    return (1 - f) * this.curves[k * WIDTH + channel] + f * this.curves[((k + 1) % STEPS) * WIDTH + channel];
  }

  // Phase into the stance (down) or the swing, and the hoof's place.
  foot(leg, phase) {
    const on = this.on[leg],
      duty = this.duty[leg],
      u = wrap(phase - on),
      x0 = this.from[leg];
    if (u < duty) return { x: x0 - u * this.length, y: 0, down: true, swing: 0 };
    const s = (u - duty) / (1 - duty),
      w = smooth(s),
      x = 4 * leg,
      off = on + duty;
    // The painted swing, bent at its ends to meet the stance.
    const lift = x0 - duty * this.length - this.read(x, off),
      land = x0 - this.read(x, on),
      low = (1 - s) * this.read(x + 1, off) + s * this.read(x + 1, on);
    return {
      x: this.read(x, phase) + (1 - w) * lift + w * land,
      y: Math.max(0, this.read(x + 1, phase) - low),
      down: false,
      swing: s,
    };
  }

  // The leg above a hoof that stands at (x, y).
  leg(leg, phase, x, y, down) {
    const bone = this.bones[leg % 2 ? 'fore' : 'hind'],
      cannon = this.read(4 * leg + 2, phase),
      hoof = this.read(4 * leg + 3, phase),
      slope = bone.flat + hoof,
      fetlock = [x - bone.pastern * Math.sin(slope), y + bone.pastern * Math.cos(slope)],
      knee = [fetlock[0] - bone.cannon * Math.sin(cannon), fetlock[1] + bone.cannon * Math.cos(cannon)];
    return { x, y, down, cannon, hoof, pastern: slope, fetlock, knee };
  }

  trunk(phase) {
    const front = this.read(16, phase),
      rear = this.read(17, phase),
      pitch = this.read(18, phase);
    const trunk = { front, rear, rise: (front + rear) / 2, pitch, bend: this.read(19, phase) - pitch };
    if (this.head) trunk.head = this.headAt(phase);
    return trunk;
  }

  // Where the head is carried, from the withers: [ahead, above].
  headAt(phase) {
    const t = wrap(phase) * STEPS,
      k = Math.floor(t) % STEPS,
      f = t - Math.floor(t);
    return [0, 1].map((c) => (1 - f) * this.head[2 * k + c] + f * this.head[2 * ((k + 1) % STEPS) + c]);
  }

  // Everything at a phase, with no memory of what came before.
  pose(phase) {
    const legs = [0, 1, 2, 3].map((leg) => {
      const f = this.foot(leg, phase);
      return this.leg(leg, phase, f.x, f.y, f.down);
    });
    return { phase, legs, ...this.trunk(phase) };
  }
}

// Part of the way from one stride to another, footfall and all.
function mix(a, b, w) {
  if (w <= 0) return a;
  if (w >= 1) return b;
  const lerp = (p, q) => p + (q - p) * w;
  const curves = new Float32Array(a.curves.length);
  for (let i = 0; i < curves.length; i++) curves[i] = lerp(a.curves[i], b.curves[i]);
  const bone = (p, q) => ({
    cannon: lerp(p.cannon, q.cannon),
    pastern: lerp(p.pastern, q.pastern),
    flat: lerp(p.flat, q.flat),
  });
  const mixed = new Stride({
    gait: b.gait,
    speed: lerp(a.speed, b.speed),
    length: lerp(a.length, b.length),
    on: a.on.map((p, i) => wrap(p + around(p, b.on[i]) * w)),
    duty: a.duty.map((p, i) => lerp(p, b.duty[i])),
    curves,
    bones:
      a.bones === b.bones
        ? b.bones
        : { hind: bone(a.bones.hind, b.bones.hind), fore: bone(a.bones.fore, b.bones.fore) },
    head: a.head && b.head ? b.head.map((q, i) => lerp(a.head[i], q)) : b.head,
  });
  // Other animals' gaits differ so much in length that the stance line, found
  // anew from a mix, would hop: take it part of the way instead.
  if (mixed.head) mixed.from = a.from.map((x, i) => lerp(x, b.from[i]));
  return mixed;
}

export class Locomotion {
  constructor(bytes, record) {
    this.net = new Patterns(bytes);
    // two channels more, for the head, where other animals are in it
    this.kinds = record.kinds ?? [];
    const channels = WIDTH + (record.kinds ? 2 : 0);
    if (this.net.width !== 1 || this.net.channels !== channels || this.net.steps !== STEPS)
      throw Error('Not a stride model');
    this.record = record;
    this.gaits = GAITS.filter((g) => record.speeds[g]);
    this.cache = new Map();
  }

  // The gait a horse would choose at a dimensionless speed (tölt is by request).
  gaitAt(speed) {
    const names = ['walk', 'trot', 'canter', 'gallop'].filter((g) => this.record.speeds[g]);
    for (let i = 0; i < names.length - 1; i++)
      if (speed < Math.sqrt(this.record.speeds[names[i]][1] * this.record.speeds[names[i + 1]][1]))
        return names[i];
    return names.at(-1);
  }

  // The gaits there are for an animal, its own and borrowed ones.
  gaitsOf(animal = 'horse') {
    return animal === 'horse' ? this.gaits : GAITS.filter((g) => lender(this.record, animal, g));
  }

  // One individual's stride. Speed stays within what was recorded of the gait.
  stride(gait, speed, seed = 0, animal = 'horse') {
    const own = animal === 'horse',
      range = this.record.speeds[gait];
    if (own && !range) throw Error('No recorded ' + gait);
    const v = own ? pace(range, speed) : speed,
      key = [animal, gait, v?.toFixed(3), seed].join(' ');
    let stride = this.cache.get(key);
    if (stride) return stride;
    stride = own
      ? this.paint({ gait, speed: v, seed, bones: this.record.bones })
      : plateStride(this, animal, gait, speed, seed);
    if (this.cache.size > 256) this.cache.clear();
    this.cache.set(key, stride);
    return stride;
  }

  // What the network paints for a cue: the gait `as` of a `kind` of animal
  // (none is the horse), whose strides are `reach` times as long as painted.
  paint({ gait, as = gait, speed, seed, kind, reach = 1, bones }) {
    const cue = [
        ...GAITS.map((g) => (g === as ? 1 : 0)),
        ...this.kinds.map((k) => (k === kind ? 1 : 0)),
        speed,
      ],
      n = this.net.n,
      codes = this.net.run(hash(seed) % n, hash(seed + 7919) % n, BLEND, cue),
      painted = this.net.block(codes),
      wide = this.net.channels,
      block = new Float32Array(STEPS * WIDTH),
      head = kind ? new Float32Array(STEPS * 2) : null,
      mean = (c) => {
        let y = 0;
        for (let k = 0; k < STEPS; k++) y += block[k * WIDTH + c];
        return y / STEPS;
      };
    for (let k = 0; k < STEPS; k++) {
      block.set(painted.subarray(k * wide, k * wide + WIDTH), k * WIDTH);
      head?.set(painted.subarray(k * wide + WIDTH, (k + 1) * wide), 2 * k);
    }
    return new Stride({
      gait,
      speed,
      length: Math.max(0.3, mean(LENGTH) * reach),
      on: [0, 1, 2].reduce(
        (on, i) => [...on, wrap(Math.atan2(mean(TURNS + 2 * i + 1), mean(TURNS + 2 * i)) / (2 * Math.PI))],
        [0]
      ),
      duty: [0, 1, 2, 3].map((i) => clamp(mean(DUTY + i), 0.1, 0.85)),
      curves: block,
      bones,
      head,
    });
  }

  walker(options) {
    return new Walker(this, options);
  }
}

// One creature. Its planted hooves are pinned to the ground it has covered,
// also while it changes from one gait to another over the length of a stride.
export class Walker {
  constructor(horses, { animal = 'horse', seed = 0, withers = 1, gait = 'walk', speed, phase } = {}) {
    Object.assign(this, { horses, animal, seed, withers });
    this.phase = phase ?? (hash(seed + 13) % 1000) / 1000;
    this.to = this.was = this.now = horses.stride(gait, speed, seed, animal);
    this.w = 1;
    this.feet = [0, 1, 2, 3].map((leg) => ({ ...this.now.foot(leg, this.phase), offset: 0 }));
  }

  go(gait, speed) {
    const next = this.horses.stride(gait, speed, this.seed, this.animal);
    if (next === this.to) return this;
    this.was = this.now;
    this.to = next;
    this.w = 0;
    return this;
  }

  // Move on by the ground covered, in scene units. Nothing runs backward: a
  // creature that has not moved forward holds its pose.
  advance(distance) {
    let left = Math.max(0, distance || 0) / this.withers;
    while (left > 1e-9) {
      const step = Math.min(left, 0.02 * this.now.length);
      left -= step;
      const cycles = step / this.now.length;
      this.phase += cycles;
      if (this.w < 1) {
        this.w = Math.min(1, this.w + cycles);
        this.now = mix(this.was, this.to, smooth(this.w));
      }
      this.feet.forEach((foot, leg) => {
        const next = this.now.foot(leg, this.phase);
        if (next.down) {
          // planted: it goes back exactly as far as the body went on
          // Between an animal's gaits a paw can come down in the middle of its
          // swing: it is planted where it has got to, not where the stride has it.
          const early = this.w < 1 && this.now.head;
          foot.x = foot.down ? foot.x - step : early ? foot.x : next.x;
          foot.offset = 0;
        } else {
          if (foot.down) foot.offset = foot.x - step - next.x;
          foot.x = next.x + foot.offset * (1 - smooth(next.swing));
        }
        foot.y = next.y;
        foot.down = next.down;
        foot.swing = next.swing;
      });
    }
    return this.phase;
  }

  pose() {
    const stride = this.now;
    const legs = this.feet.map((f, leg) => stride.leg(leg, this.phase, f.x, f.y, f.down));
    return { phase: this.phase, gait: stride.gait, legs, ...stride.trunk(this.phase) };
  }
}

// --- swimmers ----------------------------------------------------------------
//
// One tail beat of a fish: the sideways place of its midline, in body lengths,
// from head (s = 0) to tail tip (s = 1), painted by a second network fitted to
// filmed fishes (models/gait/swim.pgn). The wave runs from head to tail.
//
//   const fishes = new Swimmers(bytes, record);
//   const fish = fishes.swimmer({ mode: 'Carangiform', seed: 3, length: 0.6 }); // body in scene units
//   fish.advance(distance);
//   const y = fish.y(0.8); // times the body length, to the side

export const MODES = ['Anguilliform', 'Sub-carangiform', 'Carangiform', 'Thunniform'];
const BEAT = 16,
  POINTS = 25;

export class Swimmers {
  constructor(bytes, record) {
    this.net = new Patterns(bytes);
    if (this.net.width !== 1 || this.net.channels !== POINTS + 1 || this.net.steps !== BEAT)
      throw Error('Not a swimming model');
    this.record = record;
  }

  // Speed is in body lengths a second, kept within what was filmed of the mode.
  stride(mode, speed, seed = 0) {
    const range = this.record.speeds[mode];
    if (!range) throw Error('No filmed ' + mode);
    const v = pace(range, speed),
      cue = [...MODES.map((m) => (m === mode ? 1 : 0)), v],
      n = this.net.n,
      block = this.net.block(this.net.run(hash(seed) % n, hash(seed + 7919) % n, BLEND, cue));
    let length = 0;
    for (let k = 0; k < BEAT; k++) length += block[k * (POINTS + 1) + POINTS] / BEAT;
    return { mode, speed: v, length: Math.max(0.15, length), block };
  }

  swimmer(options) {
    return new Swimmer(this, options);
  }
}

// The midline of a stride at a place along the body and a phase of the beat.
export function midline(stride, s, phase) {
  const t = wrap(phase) * BEAT,
    k = Math.floor(t) % BEAT,
    f = t - Math.floor(t),
    p = clamp(s, 0, 1) * (POINTS - 1),
    i = Math.min(Math.floor(p), POINTS - 2),
    g = p - i,
    at = (row) =>
      (1 - g) * stride.block[row * (POINTS + 1) + i] + g * stride.block[row * (POINTS + 1) + i + 1];
  return (1 - f) * at(k) + f * at((k + 1) % BEAT);
}

export class Swimmer {
  constructor(fishes, { mode = 'Sub-carangiform', speed, seed = 0, length = 1, phase } = {}) {
    Object.assign(this, { fishes, seed, size: length });
    this.phase = phase ?? (hash(seed + 13) % 1000) / 1000;
    this.to = this.was = fishes.stride(mode, speed, seed);
    this.w = 1;
  }

  go(mode, speed) {
    const next = this.fishes.stride(mode, speed, this.seed);
    this.was = this.now();
    this.to = next;
    this.w = 0;
    return this;
  }

  // The stride being swum, part of the way to the one asked for.
  now() {
    const { was, to } = this,
      w = smooth(this.w);
    if (w >= 1) return to;
    const block = to.block.map((v, i) => was.block[i] + (v - was.block[i]) * w);
    return { mode: to.mode, speed: to.speed, length: was.length + (to.length - was.length) * w, block };
  }

  advance(distance) {
    let left = Math.max(0, distance || 0) / this.size;
    while (left > 1e-9) {
      const { length } = this.now(),
        step = Math.min(left, 0.05 * length);
      left -= step;
      this.phase += step / length;
      this.w = Math.min(1, this.w + step / length);
    }
    return this.phase;
  }

  y(s) {
    return midline(this.now(), s, this.phase);
  }
}

// --- travel ------------------------------------------------------------------
//
// What a creature's place says about its movement. Hand it the final position
// each frame, after whatever moved or pushed it, and it answers with the ground
// covered (for advance), a heading that turns no faster than it can, and speed.
//
//   const trail = new Travel({ size: 2.1 }); // withers or body length, scene units
//   trail.move(position, dt);                // [x, y, z] or a Vector3
//   body.rotation.y = trail.heading;         // the model's +x goes forward
//   horse.advance(trail.distance);
//
// plane 'xz' is a ground: yaw only, height is not ground covered. 'xyz' is air
// or water: distance in space, and pitch (nose up positive). 'xy' is a flat
// picture: heading is the angle from +x toward +y.
const still = 0.05; // body sizes a second below which there is no direction

export class Travel {
  constructor({ size = 1, turn = 2.5, ease = 0.2, limit = 12 * size, plane = 'xz', heading } = {}) {
    Object.assign(this, { size, turn, ease, limit, plane, last: null });
    this.reset(undefined, heading);
  }

  // For a creature that is put somewhere else out of sight: the next motion
  // may head anywhere, or starts from the heading given.
  reset(position, heading) {
    this.last = position ? this.point(position) : null;
    this.free = heading === undefined;
    this.heading = heading ?? 0;
    this.pitch = 0;
    this.distance = this.speed = 0;
    this.jumped = false;
    this.velocity = [0, 0, 0];
    return this;
  }

  // Forward, up and across of a position, in the frame of the plane.
  point(p) {
    const [x, y, z = 0] = Array.isArray(p) || ArrayBuffer.isView(p) ? p : [p.x, p.y, p.z];
    if (this.plane === 'xy') return [x, 0, y];
    return [x, this.plane === 'xyz' ? y : 0, -z];
  }

  move(position, dt) {
    this.distance = 0;
    this.jumped = false;
    // No time has passed: keep the old place, so the way there still counts.
    if (!(dt > 0)) return this;
    const at = this.point(position);
    if (!at.every(Number.isFinite)) return this;
    const was = this.last;
    this.last = at;
    if (!was) return this;
    const d = at.map((v, i) => v - was[i]),
      length = Math.hypot(...d);
    // Faster than it can go is a teleport or a respawn, not a stride.
    if (length > this.limit * dt) {
      this.jumped = true;
      this.velocity = [0, 0, 0];
      return this;
    }
    const first = this.free,
      k = first ? 1 : 1 - Math.exp(-dt / this.ease),
      v = this.velocity;
    for (let i = 0; i < 3; i++) v[i] += (d[i] / dt - v[i]) * k;
    this.speed += (length / dt - this.speed) * k;
    const flat = Math.hypot(v[0], v[2]);
    if (Math.hypot(flat, v[1]) > still * this.size) {
      const most = first ? Infinity : this.turn * dt,
        yaw = Math.atan2(v[2], v[0]) - this.heading;
      this.heading += clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -most, most);
      this.pitch += clamp(Math.atan2(v[1], flat) - this.pitch, -most, most);
      this.free = false;
    }
    // Only the way it is facing is walked: nothing strides backward.
    const level = Math.cos(this.pitch),
      ahead =
        d[0] * level * Math.cos(this.heading) +
        d[1] * Math.sin(this.pitch) +
        d[2] * level * Math.sin(this.heading);
    this.distance = Math.max(0, ahead);
    return this;
  }
}
