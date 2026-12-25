// The legs of a walking, turning, dancing person. Each step is painted by a
// ParticleGAN fitted to single steps of motion capture (training/gait.md), from
// how the body is about to move and turn and where the two feet are now.
//
//   const legs = w.gaits.dancer({ leg: 1.1, style: 'together' }); // in the constructor
//   // each frame, after placing the dancer (three.js: facing +z at heading 0):
//   legs.move(body.position.x, body.position.z, body.rotation.y);
//   const { pelvis, legs: [left, right] } = legs.pose();
//
// `leg` is thigh plus shin in scene units. Each leg of the pose is {hip, knee,
// ankle, toe, sole, down} with points [x, y, z] in the scene, y from the floor,
// and sole the height of the middle of the foot; pelvis is {x, y, z, yaw, lean,
// roll}. A step goes by floor covered, turning counted, so standing dancers do not
// move their feet and nothing runs on time. A planted foot does not move. `reach`
// is how far from the hips a foot may land, in legs. Give the dancer the same leg
// as the figure above it has.
import { Patterns } from '../patterns.js';

const STEPS = 32,
  WIDTH = 17;
// channels of a painted step (training/gait/steps.py)
const ALONG = 0,
  ACROSS = 1,
  SWING = 2, // ankle height, pitch, heading
  STANCE = 5,
  SURGE = 8,
  SWAY = 9,
  HIGH = 10,
  YAW = 11,
  LEAN = 12,
  ROLL = 13,
  LAND = 14,
  UP = 16;
// leg lengths: the furthest a foot lands from the hips, and the room one foot
// needs beside and ahead of the other
const REACH = 0.62,
  WIDE = 0.13,
  LONG = 0.32,
  MOST = [0.65, 0.45, 0.3];
const BODY = ['surge', 'sway', 'high', 'yaw', 'lean', 'roll'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (s) => s * s * (3 - 2 * s);
const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

function hash(n) {
  n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return (n ^ (n >>> 16)) >>> 0;
}

export class Steps {
  constructor(bytes, record) {
    this.net = new Patterns(bytes);
    if (this.net.width !== 1 || this.net.channels !== WIDTH || this.net.steps !== STEPS)
      throw Error('Not a step model');
    this.record = record;
    this.styles = Object.keys(record.styles);
  }

  dancer(options) {
    return new Dancer(this, options);
  }
}

export class Dancer {
  constructor(steps, { style = 'plain', leg = 1, span, reach = REACH, floor = 0, seed = 0 } = {}) {
    if (!steps.record.styles[style]) throw Error('No recorded steps in the style ' + style);
    Object.assign(this, { steps, leg, reach, floor, seed, count: 0, at: null });
    this.style = style;
    this.fixed = span;
  }

  // Floor units (leg lengths) ahead of and right of a body pose, to the scene.
  place(pose, ahead, right) {
    const s = Math.sin(pose.h),
      c = Math.cos(pose.h);
    return [pose.x + this.leg * (ahead * s - right * c), pose.z + this.leg * (ahead * c + right * s)];
  }

  // The other way round.
  see(pose, x, z) {
    const s = Math.sin(pose.h),
      c = Math.cos(pose.h),
      dx = (x - pose.x) / this.leg,
      dz = (z - pose.z) / this.leg;
    return [dx * s + dz * c, -dx * c + dz * s];
  }

  // Where the body will be after `s` more leg lengths, going on as it is going.
  predict(from, s) {
    const { ahead, right, turn } = this.going,
      half = { x: from.x, z: from.z, h: from.h + (turn * s) / 2 },
      [x, z] = this.place(half, ahead * s, right * s);
    return { x, z, h: from.h + turn * s };
  }

  // Feet together under the body, as at the start.
  stand(x, z, h) {
    const { hip, foot, toe } = this.steps.record.body,
      pose = { x, z, h };
    this.at = pose;
    this.going = null;
    this.step = null;
    this.u = 0;
    this.feet = [-1, 1].map((side) => {
      const [fx, fz] = this.place(pose, (foot * Math.cos(toe)) / 2, side * hip);
      return { x: fx, z: fz, yaw: h, height: foot * Math.sin(toe), pitch: toe };
    });
    return this;
  }

  // The body is now at x, z facing h. Steps go on by the floor covered, or by
  // `share` of a step where others keep the step with it (partners in a dance);
  // a body that stays where it is does not step for that either.
  move(x, z, h, share) {
    if (!this.at) return this.stand(x, z, h);
    const from = this.at,
      turn = wrap(h - from.h),
      far = Math.hypot(x - from.x, z - from.z) / this.leg,
      covered = far + this.steps.record.turn * Math.abs(turn);
    if (covered > 1.5) return this.stand(x, z, h); // carried away, not walked
    if (!(covered > 1e-7)) return this;
    const to = { x, z, h: from.h + turn },
      [ahead, right] = this.see({ x: from.x, z: from.z, h: from.h + turn / 2 }, x, z),
      now = { ahead: ahead / covered, right: right / covered, turn: turn / covered };
    if (!this.going) this.going = now;
    else {
      const k = 1 - Math.exp(-covered / 0.12);
      for (const key in now) this.going[key] += (now[key] - this.going[key]) * k;
    }
    this.at = to;
    const between = (w) => ({
      x: from.x + (x - from.x) * w,
      z: from.z + (z - from.z) * w,
      h: from.h + turn * w,
    });
    if (!this.step) this.plan(from, this.going.right > 0 ? 1 : 0);
    const all = share ?? covered,
      long = () => (share === undefined ? this.step.span : 1);
    let left = all;
    for (let guard = 0; guard < 8; guard++) {
      const room = (1 - this.u) * long();
      if (left < room) break;
      left -= room;
      const there = between(1 - left / all);
      this.u = 1;
      this.settle(there);
      this.plan(there, 1 - this.step.swing);
    }
    this.u += left / long();
    this.settle(to);
    return this;
  }

  // How much floor the next step covers, as the recorded ones did: longer
  // ahead than sideways, by the shares of the way the body is going.
  stride() {
    const { record } = this.steps,
      { ahead, right, turn } = this.going,
      parts = [Math.abs(ahead), Math.abs(right), record.turn * Math.abs(turn)],
      spans = record.styles[this.style].span;
    // (no longer than a standing leg lets the hips travel)
    return (
      parts.reduce((s, p, i) => s + p * Math.min(spans[i], MOST[i]), 0) / (parts[0] + parts[1] + parts[2])
    );
  }

  // Start a step with the body at `from`, lifting foot `swing` (0 left, 1 right).
  plan(from, swing) {
    const { net, record } = this.steps,
      previous = this.step ? this.values() : null;
    if (previous) {
      // the foot that has landed is planted where it came down
      const down = this.feet[this.step.swing];
      Object.assign(down, this.step.landed, { height: previous.height[0], pitch: previous.pitch[0] });
      this.feet[1 - this.step.swing].height = previous.height[1];
      this.feet[1 - this.step.swing].pitch = previous.pitch[1];
    }
    const mirror = swing ? -1 : 1,
      span = this.fixed ?? this.stride(),
      end = this.predict(from, span),
      here = (p) => {
        const [ahead, right] = this.see(from, p.x, p.z);
        return [ahead, right * mirror];
      },
      numbers = [
        ...here(end),
        (end.h - from.h) * mirror,
        ...here(this.feet[1 - swing]),
        ...here(this.feet[swing]),
      ],
      [low, high] = record.range,
      cue = [
        ...this.steps.styles.map((s) => +(s === this.style)),
        ...numbers.map((v, i) => clamp(v, low[i], high[i])),
      ],
      n = net.n,
      seed = this.seed + 31 * this.count++,
      block = net.block(net.run(hash(seed) % n, hash(seed + 7919) % n, record.blend, cue));
    let first = -1,
      last = -1,
      landX = 0,
      landZ = 0;
    for (let k = 0; k < STEPS; k++) {
      landX += block[k * WIDTH + LAND] / STEPS;
      landZ += block[k * WIDTH + LAND + 1] / STEPS;
      if (block[k * WIDTH + UP] > 0.5) {
        if (first < 0) first = k;
        last = k;
      }
    }
    // the foot is in the air for at least the middle half of a step, so that a
    // short painted swing does not fling it
    const lift = first < 0 ? 0.15 : Math.min(0.3, Math.max(0, first - 1) / (STEPS - 1)),
      set = first < 0 ? 0.9 : Math.max(0.8, Math.min(STEPS - 1, last + 1) / (STEPS - 1));
    this.step = {
      swing,
      mirror,
      span,
      block,
      lift,
      set,
      land: [landX, landZ * mirror],
      start: { ...this.feet[swing] },
      from: from.h,
      landed: null,
      offset: null,
    };
    this.u = 0;
    // what the body was doing before this step, to carry over and let die away
    const rest = this.standing(),
      was = previous ?? {
        height: [swing, 1 - swing].map((i) => this.feet[i].height),
        pitch: [swing, 1 - swing].map((i) => this.feet[i].pitch),
        ...rest,
      },
      next = this.values();
    this.step.offset = {
      // the foot that stood now swings, and the other way round
      height: (previous ? [was.height[1], was.height[0]] : was.height).map((v, i) => v - next.height[i]),
      pitch: (previous ? [was.pitch[1], was.pitch[0]] : was.pitch).map((v, i) => v - next.pitch[i]),
    };
    for (const name of BODY) this.step.offset[name] = was[name] - next[name];
  }

  standing() {
    const { foot, toe, thigh, shin } = this.steps.record.body;
    return {
      surge: 0,
      sway: 0,
      high: foot * Math.sin(toe) + (thigh + shin) * 0.99,
      yaw: 0,
      lean: 0,
      roll: 0,
    };
  }

  read(channel, u = this.u) {
    const t = clamp(u, 0, 1) * (STEPS - 1),
      k = Math.min(Math.floor(t), STEPS - 2),
      b = this.step.block;
    return b[k * WIDTH + channel] + (t - k) * (b[(k + 1) * WIDTH + channel] - b[k * WIDTH + channel]);
  }

  // Everything painted but places on the floor; pairs are [swinging, standing].
  values() {
    const u = this.u,
      { offset, mirror } = this.step,
      w = offset ? 1 - smooth(Math.min(1, u / 0.4)) : 0,
      over = (v, o) => v + (w && o * w),
      pair = (column, name) => [SWING, STANCE].map((c, i) => over(this.read(c + column), offset?.[name][i])),
      out = { height: pair(0, 'height'), pitch: pair(1, 'pitch') };
    // sideways things are painted with the left foot swinging
    for (const [name, channel, sign] of [
      ['surge', SURGE, 1],
      ['sway', SWAY, mirror],
      ['high', HIGH, 1],
      ['yaw', YAW, mirror],
      ['lean', LEAN, 1],
      ['roll', ROLL, mirror],
    ])
      out[name] = over(sign * this.read(channel), offset?.[name]);
    return out;
  }

  // Where the swinging foot is with the body at `body`.
  swinging(body, u) {
    const { step, leg } = this,
      { mirror, lift, set, start, span } = step;
    if (u <= lift) return start;
    if (step.landed) return step.landed;
    const w = clamp((u - lift) / Math.max(1e-6, set - lift), 0, 1),
      v = Math.min(u, set),
      end = this.predict(body, Math.max(0, 1 - u) * span),
      far = Math.max(1, Math.hypot(...step.land) / this.reach),
      [bx, bz] = this.place(end, ...this.besides(step.land[0] / far, step.land[1] / far)),
      lx = bx - start.x,
      lz = bz - start.z,
      d = Math.hypot(lx, lz) || 1,
      // zero at the lift and one at the set, whatever was painted there
      along = this.read(ALONG, v) - (1 - w) * this.read(ALONG, lift) + w * (1 - this.read(ALONG, set)),
      across = this.read(ACROSS, v) - (1 - w) * this.read(ACROSS, lift) - w * this.read(ACROSS, set),
      side = (mirror * across * leg) / d,
      facing = (q, at) => at + mirror * (this.read(YAW, q) + this.read(SWING + 2, q)),
      // how far the planted foot was turned from the painted one, read once, so
      // that a body that turns on through half a turn cannot make it flip
      turned = wrap(start.yaw - facing(lift, step.from)) - (body.h - step.from);
    return this.apart(
      body,
      {
        x: start.x + along * lx - side * lz,
        z: start.z + along * lz + side * lx,
        yaw: facing(v, body.h) + (1 - smooth(w)) * turned,
      },
      smooth(Math.min(1, 4 * w)),
    );
  }

  // A partner straight ahead (leg lengths: how far off, and how near a foot may
  // come down) is not trodden on.
  besides(ahead, right) {
    if (!this.partner) return [ahead, right];
    const { off, clear } = this.partner,
      far = Math.hypot(ahead - off, right) || 1e-6,
      out = Math.max(1, clear / far);
    return [off + (ahead - off) * out, right * out];
  }

  // Painted feet may pass closer than two legs can: a swinging foot that is
  // beside the standing one is kept to its own side of it.
  apart(body, foot, weight) {
    const stands = this.feet[1 - this.step.swing],
      [ahead, right] = this.see(body, foot.x, foot.z),
      [a, r] = this.see(body, stands.x, stands.z),
      own = -this.step.mirror, // the left foot keeps to the left
      beside = Math.max(0, 1 - ((ahead - a) / LONG) ** 2),
      short = Math.max(0, WIDE - own * (right - r)) * beside * weight,
      [x, z] = this.place(body, ahead, right + own * short);
    return { ...foot, x, z };
  }

  // Once the foot is down it stays where it came down.
  settle(body) {
    const step = this.step;
    if (!step.landed && this.u >= step.set) step.landed = this.swinging(body, step.set);
  }

  pose() {
    if (!this.at) throw Error('The dancer has not been placed: move(x, z, heading) first');
    const { at, leg, floor } = this,
      { body } = this.steps.record;
    const feet = this.feet.map((f) => ({ ...f, down: true }));
    let v = this.standing();
    if (this.step) {
      const { step, u } = this,
        moving = this.swinging(at, u);
      v = this.values();
      feet[step.swing] = {
        x: moving.x,
        z: moving.z,
        yaw: moving.yaw,
        height: v.height[0],
        pitch: v.pitch[0],
        down: u <= step.lift || u >= step.set,
      };
      Object.assign(feet[1 - step.swing], { height: v.height[1], pitch: v.pitch[1] });
    }
    const yaw = at.h + v.yaw,
      { lean, roll } = v;
    const facing = { x: 0, z: 0, h: yaw },
      [cx, cz] = this.place(at, v.surge, v.sway),
      reach = body.thigh + body.shin;
    const joints = feet.map((f, i) => {
      const s = Math.sin(f.yaw),
        c = Math.cos(f.yaw),
        flat = (body.foot * Math.cos(f.pitch) * leg) / 2,
        height = Math.max(0, f.height),
        ankle = [f.x - s * flat, floor + height * leg, f.z - c * flat],
        toe = [
          f.x + s * flat,
          floor + Math.max(0, height - body.foot * Math.sin(f.pitch)) * leg,
          f.z + c * flat,
        ],
        side = (i ? 1 : -1) * body.hip,
        [rx, rz] = this.place(facing, 0, side * Math.cos(roll));
      // how high the middle of the sole is over the floor, flat on it at rest
      const sole = Math.max(0, (ankle[1] + toe[1] - body.foot * Math.sin(body.toe) * leg) / 2 - floor);
      const hip = [cx + rx, side * Math.sin(roll) * leg, cz + rz];
      return { ankle, toe, sole, down: f.down, hip, knee: null };
    });
    // the pelvis sinks as far as the further foot needs
    let y = v.high * leg + floor;
    for (const j of joints) {
      const across = Math.hypot(j.ankle[0] - j.hip[0], j.ankle[2] - j.hip[2]) / leg;
      const held = Math.min(across, reach * 0.9);
      y = Math.min(y, j.ankle[1] - j.hip[1] + Math.sqrt((reach * 0.999) ** 2 - held * held) * leg);
    }
    joints.forEach((j, i) => {
      j.hip[1] += y;
      // a knee points between the way the hips and the foot face
      j.knee = knee(
        j.hip,
        j.ankle,
        body.thigh * leg,
        body.shin * leg,
        yaw + 0.6 * Math.sin(feet[i].yaw - yaw),
      );
    });
    return {
      pelvis: { x: cx, y, z: cz, yaw, lean, roll },
      legs: joints,
      phase: this.u,
      swing: this.step ? this.step.swing : -1,
    };
  }
}

// Two bones from hip to ankle, the knee forward.
function knee(hip, ankle, thigh, shin, yaw) {
  const d = [ankle[0] - hip[0], ankle[1] - hip[1], ankle[2] - hip[2]],
    far = Math.hypot(...d) || 1e-6,
    reach = clamp(far, Math.abs(thigh - shin) + 1e-6, thigh + shin),
    u = d.map((v) => v / far),
    a = (thigh * thigh - shin * shin + reach * reach) / (2 * reach),
    h = Math.sqrt(Math.max(0, thigh * thigh - a * a)),
    f = [Math.sin(yaw), 0, Math.cos(yaw)],
    dot = f[0] * u[0] + f[2] * u[2],
    n = f.map((v, k) => v - dot * u[k]),
    size = Math.hypot(...n) || 1;
  return hip.map((v, k) => v + u[k] * a + (n[k] / size) * h);
}
