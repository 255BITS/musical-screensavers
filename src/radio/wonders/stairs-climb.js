import * as T from 'three';
import { clamp, mix, smooth, wrap } from '../../random.js';
import { edge, ground, way } from './stairs-works.js';
import { horizon } from '../foresight.js';

// Who climbs, who comes down, what the palace does and where one looks from.
// Steps wait for the beat, then all go up together.
export const brood = 8;
export const flock = 3 * brood;
const { sin, PI, exp, floor, max, min, abs, sqrt } = Math;
const vec = (...a) => new T.Vector3(...a);
const bell = (x) => exp(-x * x);
// An even pace with a soft start and a soft end.
const glide = (t, soft = 0.22) => {
  const rest = 1 / (1 - soft);
  if (t < soft) return (0.5 * rest * t * t) / soft;
  return t > 1 - soft ? 1 - (0.5 * rest * (1 - t) ** 2) / soft : rest * (t - 0.5 * soft);
};

const programs = [
  [['wide', 4.5], ['follow'], ['roll']],
  [['wide', 1.2], ['ball'], ['reveal'], ['wide', 1.5], ['roll']],
  [['wide', 1.2], ['follow'], ['ball'], ['wide', 1], ['roll']],
];
const laps = 2,
  start = 7;

export class Climb {
  constructor(w, { hand, calm, begin }) {
    this.w = w;
    this.hand = hand;
    this.calm = calm;
    this.route = way(hand);
    this.from = this.to = begin;
    this.mode = 'wide';
    this.dwell = this.line = 0;
    this.rest = programs[0][0][1];
    this.age = 0;
    this.foot = 6;
    this.stride = 1;
    this.prior = 7;
    this.since = 0;
    this.bed = 0;
    this.kick = 0;
    this.hops = 0;
    this.glow = w.uniforms.glow?.value ?? new Float32Array(37);
    this.now = { turned: 0, roll: 0, jolt: 0, swing: 0, zoom: 0, spread: 40, ball: -1 };
    this.last = { ...this.now };
    this.zoomed = -1;
    this.travel = 0;
    const [x, y, z] = [3, 1.6, 2.9].map((v, i) => v + [-3, ground + edge, -3][i]);
    this.loop = hand < 0 ? vec(z, y, x) : vec(x, y, z);
    this.wide = vec(0, 4.95, 0);
    this.eye = this.wide.clone();
    this.eyeWas = this.eye.clone();
    this.pull = vec();
    this.half = this.halfWas = 7.9;
    this.spread = 0;
    this.v = vec();
    // What the palace makes of a great moment that is coming.
    this.struck = 0;
    this.seen = this.awe = this.float = this.leap = this.tick = 0;
    this.plan = null;
    // A turn that was called for a stroke: the age it began at.
    this.slam = null;
    this.tock = 0;
    this.kinds = new Map();
    this.leapt = 9;
    w.simulations.push((dt) => this.step(dt));
  }
  // The walkers stop and look up, and the steps count down. One passage turns
  // the palace over so that it lands on the stroke, another lifts everybody off
  // the stair and drops them on it. The great one does both.
  foresee(dt) {
    const f = this.w.foresight;
    if (!f) return;
    // A new stream numbers its themes anew.
    if (f.epoch !== this.epoch) {
      this.epoch = f.epoch;
      this.kinds.clear();
    }
    const wind = clamp(max(f.signal[0] / max(0.6, f.force), 0.8 * f.pause[0], f.pause[1]));
    this.leapt += dt;
    if (f.struck !== this.struck) {
      this.struck = f.struck;
      if (this.plan && this.seen > 0.25) {
        this.leap = this.plan.big * smooth(0.25, 0.7, this.seen) * (this.calm ? 0.4 : 1);
        this.leapt = 0;
        this.w.uniforms.splash.value = 1;
        this.glow.fill(1.3 * this.leap);
      }
      this.plan = null;
      this.seen = 0;
    } else if (f.until < horizon) {
      this.plan ??= {};
      // Coming back, it goes further: higher off the stair, a harder landing.
      this.plan.big = min(1.5, 1 + 0.25 * f.times) * (f.grand ? 1.3 : 1);
      // A passage that comes back gets what it got before.
      const before = f.times > 0 ? this.kinds.get(f.theme) : undefined;
      this.plan.kind = this.calm ? 1 : (before ?? (f.grand ? 2 : f.pick('stairs', 2)));
      if (f.theme && !this.calm) this.kinds.set(f.theme, this.plan.kind);
      this.seen = max(this.seen, wind);
    } else {
      // Withdrawn: nothing of it is kept for the next.
      this.plan = null;
      this.seen = 0;
    }
    const ease = (v, goal, up, down) => v + (goal - v) * -Math.expm1(-dt * (goal > v ? up : down));
    this.awe = ease(this.awe, smooth(0.02, 0.35, wind), 6, 3);
    const lifts =
      this.plan && this.plan.kind > 0 ? this.plan.big * smooth(0.05, 0.75, wind) * (this.calm ? 0.4 : 1) : 0;
    this.float = ease(this.float, lifts, 2.5, this.leapt < 0.3 ? 30 : 2);
    // Step after step lights up, faster and faster.
    if (this.plan && wind > 0.05 && f.until < horizon) {
      this.tick -= dt;
      if (this.tick <= 0) {
        this.tick = mix(0.34, 0.08, wind);
        this.count = (this.count ?? 0) + 1;
        for (let realm = 0; realm < 3; realm++)
          this.glow[12 * realm + this.route.keys[wrap(this.count, 11)]] = 0.5 + 0.8 * wind;
      }
    }
    // The turn is started so that it comes down exactly on the stroke.
    const long = 3.7;
    const free = this.mode === 'wide' || this.mode === 'follow';
    if (this.plan && this.plan.kind !== 1 && !this.calm && free && f.until < long && f.until > 2.2) {
      this.mode = 'roll';
      this.to = (this.from + 1) % 3;
      this.age = long - f.until;
      this.slam = { from: this.age, struck: f.struck, off: false };
      this.down = false;
    }
    this.tock = dt;
    const slam = this.slam;
    if (!slam || this.mode !== 'roll' || f.struck !== slam.struck) return;
    if (f.until < long) this.age = long - f.until;
    // The promise is gone: it finishes the turn quietly.
    else if (this.age < long - 0.05) slam.off = true;
  }
  get idle() {
    return this.mode === 'wide';
  }
  next() {
    const program = programs[this.dwell ? 1 + ((this.dwell - 1) % 2) : 0];
    this.line++;
    if (this.line >= program.length) {
      this.line = 0;
      this.dwell++;
    }
    this.start();
  }
  start() {
    const program = programs[this.dwell ? 1 + ((this.dwell - 1) % 2) : 0];
    this.mode = program[this.line][0];
    this.rest = program[this.line][1] ?? 0;
    this.age = 0;
    this.slam = null;
    this.hops = 0;
    if (this.mode === 'roll') this.to = (this.from + 1) % 3;
    if (this.mode === 'follow' && this.calm) this.next();
  }
  step(dt) {
    const { punch, mass } = this.w.meter.response;
    const u = this.w.uniforms;
    const hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1];
    const onset = hit - this.bed > 0.1 && this.since > 0.3;
    const peak = hit - this.bed > 0.3;
    this.bed += (hit - this.bed) * -Math.expm1(-dt * 5);
    this.since += dt;
    this.age += dt;
    this.travel += dt * (0.42 + 0.5 * mass[0]);
    u.run.value = this.travel;
    Object.assign(this.last, this.now);
    this.prior = this.foot + this.stride;
    this.eyeWas.copy(this.eye);
    this.halfWas = this.half;
    this.foresee(dt);
    const { now, age } = this;

    if (this.omen.value.y >= 0 && this.mode === 'wide' && this.omen.value.y < 3) {
      this.mode = 'omen';
      this.age = 0;
      this.zoomed = -1;
    }
    let shut = false,
      pace = this.calm ? 0.7 : 0.5;
    const at = wrap(this.foot + 1, 11);
    if (this.mode === 'wide') {
      const long = this.rest + (this.dwell ? 3 : 2);
      // Nothing else is begun while something is coming.
      // and the fall is watched to its end.
      const busy = this.w.foresight?.until < horizon + 3 || (this.leapt < 3 && this.leap > 0);
      if (((age > this.rest && peak) || age > long) && !busy) this.next();
    } else if (this.mode === 'follow') {
      if (this.hops > 12 && age > 7.5) this.next();
    } else if (this.mode === 'roll') this.roll(age, now);
    else if (this.mode === 'reveal') {
      // Out, a look around, and back with a snap.
      const [out, stay, back] = this.calm ? [5, 3, 5] : [2.8, 2.6, 2.6];
      const t = age - out - stay;
      const k = clamp(t / back);
      now.swing = (age < out ? smooth(0, out, age) : 1 - k * k * k * (4 - 3 * k)) * (this.calm ? 0.35 : 1);
      // Nobody steps into the void. They wait at the edge until the two ends
      // are about to meet.
      shut = age > 0.35 && age < out + stay + back - 0.9;
      if (k >= 1) {
        now.swing = 0;
        u.flash.value = u.splash.value = 1;
        this.next();
      }
    } else if (this.mode === 'ball') {
      now.ball = age;
      if (age > 0.75 + (11 * laps) / 3.1 + 1.6) {
        now.ball = this.last.ball = -1;
        this.next();
      }
    } else if (this.mode === 'omen') {
      // The great one jumps over us, so she has to stand right before it.
      if (this.zoomed < 0) {
        pace = 0.36;
        if (at === 10 || at === 0) this.zoomed = 0;
      } else {
        this.zoomed += dt;
        const t = this.zoomed;
        shut = (at === 0 && t < 4.8) || (at === 1 && t < 6.3);
        if (at === 1) pace = 1.25;
        now.zoom = glide(clamp(t / 14));
        if (t >= 14) {
          // The great one is the little one, and all starts anew.
          now.zoom = this.last.zoom = 0;
          this.mode = 'wide';
          this.rest = 2;
          this.age = 0;
        }
      }
    }
    if (this.mode === 'roll') shut = now.turned > 0.05 && now.turned < 0.94;
    this.shut = shut ||= this.awe > 0.3 && this.leapt > 0.5;

    // The climb.
    const landing = this.stride < 0.86;
    this.stride = min(1, this.stride + dt / this.tempo(pace));
    for (let i = 0; i < this.glow.length; i++) this.glow[i] *= exp(-dt * 1.5);
    if (landing && this.stride >= 0.86) this.land();
    const patience = this.mode === 'omen' && this.zoomed < 0 ? 0.36 : 0.8;
    if (this.stride >= 1 && (onset || this.since > patience)) {
      this.since = 0;
      this.kick = 1;
      if (shut) this.land(0.5);
      else {
        this.foot++;
        this.stride = 0;
        this.hops++;
        this.pace = pace;
      }
    }
    this.kick *= exp(-dt * 6);
    u.flash.value *= exp(-dt * 2.4);
    u.splash.value *= exp(-dt * 1.1);
    u.burst.value.w += dt;
    this.look(dt, now);
  }
  tempo(pace) {
    return this.stride > 0 && this.pace ? this.pace : pace;
  }
  land(power = 1.2) {
    for (let realm = 0; realm < 3; realm++)
      for (let i = 0; i < brood; i++) {
        const key = 12 * realm + this.route.keys[wrap(this.foot + 1 - i, 11)];
        this.glow[key] = max(this.glow[key], power * (i ? 0.4 : 1));
      }
  }
  roll(age, now) {
    const u = this.w.uniforms;
    const long = this.calm ? 7 : 3.7;
    const k = clamp((age - 0.35) / (long - 0.35));
    now.roll = clamp(age / long);
    // It leans back, goes over, and comes down with its whole weight.
    now.turned = k < 1 ? clamp(smooth(0, 1, k) ** 1.15 * (1 + 0.02 * sin(PI * k))) : 1;
    const t = age - long,
      { slam } = this;
    // Called for a stroke, it hangs a little short of level and is slammed home.
    // It begins from where it stands, however late it was called.
    if (slam?.off) now.turned = min(1, this.last.turned + 0.45 * this.tock);
    else if (slam) {
      const rise = smooth(slam.from, long - 0.55, age),
        drop = clamp((age - long + 0.13) / 0.13);
      now.turned = 0.83 * rise - 0.02 * rise * bell((age - long + 0.22) / 0.12) + 0.17 * drop * drop;
    }
    if (t > 0 && this.last.jolt === 0 && !this.down && !slam?.off) {
      this.down = true;
      u.splash.value = u.flash.value = 1;
    }
    const weight = slam ? (slam.off ? 0 : 0.65) : 0.3;
    now.jolt = t > 0 ? (this.calm ? 0 : weight * abs(sin(t * 8)) * exp(-5 * t)) : 0;
    // The new ground waits for the blow and then runs out from it.
    const s = slam ? t : age - 0.62 * long;
    now.spread = s < 0 ? -4 : 30 * clamp(s / (slam ? 1.2 : 2.6)) ** (slam ? 0.9 : 1.4);
    if (t > 1.3) {
      this.from = this.to;
      this.down = false;
      Object.assign(now, { turned: 0, roll: 0, jolt: 0, spread: 40 });
      Object.assign(this.last, now);
      this.next();
    }
  }
  // The camera is a weight on a spring, so it never starts or stops at once.
  look(dt, now) {
    const { mode } = this;
    let half = 7.9,
      speed = this.calm ? 1 : 1.7;
    const at = this.v.copy(this.wide);
    if (mode === 'follow') {
      half = 3.1;
      speed = mix(1.7, 3.2, smooth(0.5, 2.5, this.age));
      const s = this.prior + 0.75;
      this.spot(s, at);
      at.y += 0.95;
    } else if (mode === 'ball' && !this.calm && now.ball < 0.75 + (11 * laps) / 3.1 - 0.6) {
      half = 4.5;
      at.copy(this.loop);
    } else if (mode === 'roll') {
      half = 9.2;
      at.y += 0.75;
    } else if (mode === 'reveal') {
      half = 6;
      at.lerp(this.loop, 0.62);
    }
    const pull = (x, goal, v) => {
      const a = speed * speed * (goal - x) - 2 * speed * v;
      return v + a * dt;
    };
    for (const k of ['x', 'y', 'z']) {
      this.pull[k] = pull(this.eye[k], at[k], this.pull[k]);
      this.eye[k] += this.pull[k] * dt;
    }
    const tight = Math.log(this.half);
    this.spread = pull(tight, Math.log(half), this.spread);
    this.half = exp(tight + this.spread * dt);
  }
  at(time, fraction) {
    const s = {};
    for (const key in this.now) s[key] = mix(this.last[key], this.now[key], fraction);
    if (this.last.ball < 0) s.ball = -1;
    s.from = this.from;
    s.to = this.to;
    s.centre = this.eyeWas.clone().lerp(this.eye, fraction);
    s.half = mix(this.halfWas, this.half, fraction);
    this.state = s;
    return s;
  }
  // A place along the stair in a world that is upright, s in steps.
  spot(s, on, along) {
    const { nodes, gap } = this.route;
    const i = floor(s),
      t = s - i,
      k = wrap(i, 11);
    const a = nodes[k],
      b = nodes[(k + 1) % 11],
      c = nodes[(k + 10) % 11];
    // The step over the gap is one straight ahead, and then the walker is
    // carried along the line of sight, which nobody can see.
    const leap = +(k === 0),
      before = +(k === 1);
    const deep = leap * smooth(0.42, 0.98, t);
    for (let j = 0; j < 3; j++) {
      const reach = b[j] + leap * gap[j] - a[j];
      on.setComponent(j, a[j] + reach * t - gap[j] * deep);
      if (along) along.setComponent(j, mix(a[j] + before * gap[j] - c[j], reach, smooth(0, 0.45, t)));
    }
    return on;
  }
  pose(time, fraction, u, tilt) {
    const { state, foot, stride, astray, v } = this;
    const { who, ahead, above, mood, lantern, burst, ballRealm } = u;
    const place = mix(this.prior, foot + stride, fraction);
    const whole = floor(place + 1e-6),
      rest = max(0, place - whole);
    const on = vec(),
      way_ = vec(),
      up = vec(0, 1, 0);
    // What comes down, forever, on the stair that only goes up.
    const top = state.from;
    const fall = this.drop(state.ball, top);
    ballRealm.value = top;
    who.value[flock].w = 0;
    if (fall) {
      const { p, r, turn, f } = fall;
      p.applyMatrix4(astray[top]);
      who.value[flock].set(p.x, p.y, p.z, r);
      f.transformDirection(astray[top]);
      ahead.value[flock].set(f.x, f.y, f.z, turn);
      above.value[flock].copy(up).transformDirection(astray[top]);
      up.set(0, 1, 0);
    }
    const waiting = this.shut ? 1 : 0;
    for (let realm = 0; realm < 3; realm++)
      for (let i = 0; i < brood; i++) {
        const n = brood * realm + i;
        const st = clamp(rest * 1.3 - 0.042 * i);
        // Now and then a small one does not make it at the first go.
        const node = wrap(whole - i, 11);
        const slip =
          i > 0 && node > 2 && (whole + 3 * realm) % 5 === 0 && i === 1 + ((whole * 3 + realm) % 7);
        let go = smooth(0.08, 0.92, st);
        let arc = 4 * st * (1 - st);
        if (slip) {
          go = st < 0.55 ? 0.62 * sin((st / 0.55) * PI) : smooth(0.55, 0.98, st);
          arc = st < 0.55 ? 0.7 * sin((st / 0.55) * PI) : 4 * ((st - 0.55) / 0.45) * (1 - (st - 0.55) / 0.45);
        }
        const s = whole - i + min(go, 0.9999);
        this.spot(s, on, way_);
        way_.y = 0;
        // Over the little palace they need a run and a wide jump.
        let high = (node === 1 ? 1.45 : node === 0 ? 0.6 : 0.34) * arc;
        if (fall && realm === top) {
          const gap = wrap(s - fall.s + 5.5, 11) - 5.5;
          high += (fall.r * 2 + 0.35) * bell(gap / 0.75) * fall.near;
        }
        // Off the stair they drift, each in its own time, and come down together.
        const drift_ = this.float * (0.8 + 0.3 * sin(2.3 * i + realm) + 0.14 * sin(1.6 * time + 1.7 * i));
        const hop = this.leapt < 0.55 ? 0.75 * this.leap * sin((PI * this.leapt) / 0.55) : 0;
        on.y += high + 2.6 * drift_ + hop;
        const size = i ? 1 + 0.07 * sin(5 * i + realm) : 1.5;
        const air = clamp(high / 0.5 + 2 * drift_ + hop);
        const idle = 1 - smooth(0, 0.1, st) + smooth(0.95, 1, st);
        const land_ = bell((st - 0.97) / 0.06) + bell(st / 0.05);
        const stretch =
          0.1 * air * (1 - smooth(0.5, 1, st)) - 0.11 * land_ * (rest > 0 ? 1 : 0) + 0.045 * this.kick * idle;
        way_.normalize();
        // While they wait they look about, and those at the edge look down.
        const brink = waiting * idle * (node === 0 || node >= 9 ? 1 : 0.2);
        const tumble = state.turned > 0.02 && state.turned < 0.98 ? sin(PI * state.turned) : 0;
        const flutter = 0.5 + 0.5 * sin(time * (i ? 34 : 19) + 2 * i);
        mood.value[n].set(
          0.1 + (0.5 + 0.9 * flutter) * max(air, 0.85 * tumble) * (i ? 1.15 : 0.9),
          (0.12 * sin(1.7 * time + 2 * i) + 0.55 * brink) * (1 - this.awe) - 0.18 * air - 0.1 * this.kick * idle - 0.62 * this.awe,
          (0.28 + 0.5 * waiting) * sin(0.8 * time + 2.3 * i + realm) * idle * (1 - this.awe) + 0.5 * this.awe,
          (whole - i) % 2 ? 0.07 * sin(PI * st) : -0.07 * sin(PI * st),
        );
        const head = v.copy(on);
        head.applyMatrix4(astray[realm]);
        who.value[n].set(head.x, head.y, head.z, size);
        if (!i) {
          v.copy(on).addScaledVector(way_, 0.72 * size);
          v.y += 0.62 * size;
          v.applyMatrix4(astray[realm]).applyMatrix4(tilt);
          lantern.value[realm].set(v.x, v.y, v.z, realm ? 0.28 : 0.62);
        }
        way_.transformDirection(astray[realm]);
        ahead.value[n].set(way_.x, way_.y, way_.z, stretch);
        above.value[n].set(0, 1, 0).transformDirection(astray[realm]);
      }
    if (fall?.wet && this.wetted !== this.dwell) {
      this.wetted = this.dwell;
      burst.value.set(...fall.wet, 0);
      u.splash.value = 1;
    }
  }
  // The ball: it drops in, goes down two times round and jumps into the sea.
  // Where it is snow it grows all the way.
  drop(age, realm) {
    if (age < 0) return null;
    const r0 = [0.46, 0.24, 0.42][realm],
      run = clamp(age - 0.75, 0, (11 * laps) / 3.1),
      part = run / ((11 * laps) / 3.1);
    const r = realm === 1 ? mix(r0, 0.92, part) : r0;
    const s = start + 11 * laps - run * 3.1;
    const p = vec(),
      f = vec();
    this.spot(s, p, f);
    f.y = 0;
    f.normalize().negate();
    const t = wrap(s, 1),
      k = wrap(floor(s), 11);
    const bounce = [0.42, 0.12, 0.85][realm];
    p.y += r + (k === 1 ? 1.7 : bounce) * 4 * t * (1 - t);
    let near = 1;
    const early = 0.75 - age;
    if (early > 0) {
      p.y += 13 * early * early + 1.5 * early;
      near = smooth(0.5, 0, early);
    }
    const late = age - 0.75 - (11 * laps) / 3.1;
    let wet = null;
    if (late > 0) {
      near = 0;
      f.set(...(this.hand < 0 ? [-0.35, 0, 1] : [1, 0, -0.35]));
      p.addScaledVector(f, 4.6 * late);
      p.y += 5.5 * late - 9.5 * late * late;
      if (p.y < 0.2) {
        wet = [p.x, 0, p.z];
        p.y = -20;
      }
    }
    return { p, f, r, s, near, wet, turn: (1.55 * (age * 3.1)) / sqrt(r) };
  }
}
