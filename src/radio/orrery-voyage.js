import * as T from 'three';
import { TAU, clamp, mix, smooth } from '../random.js';
import { globe, high, orbits, ratio, rim, sizes } from './orrery-works.js';
import { lands } from './orrery-lands.js';
import { horizon } from './foresight.js';

const { sin, cos, pow } = Math;
const ease = (now, goal, rate, dt) => now + (goal - now) * -Math.expm1(-rate * dt);
// From one world to the next, at a middling pace.
const seconds = 17;
// Where the planets begin, and how fast they go: radians in a second.
const starts = [0.5, 5.1, 0, 2.6, 3.7, 4.75, 1.95, 5.2];
const rates = [0.5, 0.27, 0.055, 0.03, -0.024, 0.02, -0.016, 0.012];
const away = 31;
// How long the line of planets stands after the moment, and what a passage draws:
// one spoke, or a line right through the sun.
const stands = 7.8,
  spokes = [1, 2];
// Before a moment the arms stand up this far on hinges at this radius.
const steep = 1.4,
  hinge = 0.3;

// The camera falls towards the one point that is in the same place in every machine:
// on the third planet of the third planet of the third planet. All of them turn alike,
// so when the small world has grown as large as the first one was, it is the first one.
export class Voyage {
  constructor(w, omen, quiet) {
    Object.assign(this, { w, omen, quiet });
    const v = w.design;
    this.hand = v[4] + 0.4 * v[8] < 0 ? -1 : 1;
    this.first = Math.floor(lands * ((0.35 * (v[6] + 1) + w.rng()) % 1));
    this.base = TAU * w.rng();
    this.trip = this.last = 0;
    this.speed = 1;
    this.turned = this.turnedLast = 0;
    this.pulse = 9;
    this.bed = 0;
    this.angles = new Float64Array(8);
    this.eye = new T.Vector3();
    this.aim = new T.Vector3();
    this.small = new T.Vector3();
    this.goal = new T.Vector3();
    this.lined = 0;
    this.extra = new Float64Array(8); // How far each arm was moved off its own course
    this.turns = new Int32Array(8);
    this.cocked = null; // The moment the machine is wound for
    this.swell = 0;
    this.met = 0;
    this.gone = 0; // How far the planets of the great machine have shrunk away
    this.high = 0; // How far the eye climbs, clear of the outer planets
    this.lift = 0; // How far the arms stand up
    this.rise = 0; // How far the eye looks up after them
    w.simulations.push((dt) => {
      const { drive, response } = w.meter;
      // In a silence the clock stops dead.
      const run = 1 - 0.97 * w.foresight.pause[1],
        hold = this.cocked && !this.cocked.age ? this.cocked.pull : 0;
      this.last = this.trip;
      this.turnedLast = this.turned;
      const calm = quiet ? 0.5 : 1;
      // At a peak it turns round and flies out again, past all it came through.
      const out = smooth(0.1, 1, omen.value.x),
        pace = mix(0.8 + 0.42 * drive + 0.12 * response.punch[0], -3.1, out);
      this.speed += (pace - this.speed) * -Math.expm1(-1.6 * dt);
      // It lingers where a whole world is in view.
      const linger = 1 - 0.42 * cos(TAU * (this.trip - 0.04)) * (1 - out);
      this.trip += (dt * this.speed * linger * calm * run * (1 - hold)) / seconds;
      this.turned += dt * calm * (0.8 + 0.4 * drive) * run;
      // Wound up, it draws back until the whole machine is in view.
      if (hold) this.trip += (this.cocked.view - this.trip) * -Math.expm1(-1.1 * dt) * hold;
      const hit = 0.7 * response.punch[0] + 0.3 * response.punch[3];
      // They would sweep past the lens like shutters while the arms wind up.
      this.gone += clamp((this.cocked ? 1 : 0) - this.gone, -0.16 * dt, 0.85 * dt);
      this.high += ((this.cocked ? 1 : 0) - this.high) * -Math.expm1(-0.9 * dt);
      this.pulse += dt * 3.4;
      if (hit - this.bed > 0.24 && this.pulse > 5) this.pulse = -0.4;
      this.bed += (hit - this.bed) * -Math.expm1(-3 * dt);
    });
  }
  landOf(shell) {
    const n = (this.quiet ? 0 : Math.floor(this.now)) + shell - 1 + this.first;
    return ((n % lands) + lands) % lands;
  }
  show(fraction) {
    const { w, omen, hand, angles, eye, aim, small, goal, quiet } = this;
    const u = w.uniforms,
      v = w.movement.pose,
      t = w.time;
    this.now = mix(this.last, this.trip, fraction);
    const c = quiet ? 0.06 : this.now - Math.floor(this.now),
      turned = this.base + mix(this.turnedLast, this.turned, fraction);
    const beat = w.meter.response.punch;
    for (let i = 0; i < 8; i++)
      angles[i] =
        starts[i] +
        this.base +
        rates[i] * (turned - this.base) +
        this.extra[i] +
        0.012 * beat[i % 4] * (i > 3 ? 0.5 : 1);
    this.wind();
    this.align();
    for (let i = 0; i < 8; i++) {
      const a = (u.arms.value[i] = hand * angles[i]),
        wide = sizes[i] * (i === 2 ? 1 : 1 + 0.55 * this.swell),
        up = i === 2 ? 0 : this.lift,
        level = 1.62 - 0.074 * i,
        out = orbits[i] - hinge,
        r = hinge + out * cos(up) - (high - level) * sin(up),
        y = level + out * sin(up) + (high - level) * cos(up);
      u.globes.value[i].set(r * cos(a), y, -r * sin(a), wide);
    }
    const home = u.globes.value[2];
    const m = hand * (1.9 + 0.32 * turned);
    u.globes.value[8].set(home.x + 0.82 * cos(m), high + 0.2 + 0.06 * sin(m), home.z - 0.82 * sin(m), 0.095);

    // Each machine stands on the third planet of the one before.
    small.set(home.x, high + sizes[2], home.z);
    const levels = u.levels.value;
    levels[0].set(-small.x * ratio, -small.y * ratio, -small.z * ratio, ratio);
    levels[1].set(0, 0, 0, 1);
    for (let i = 2; i < levels.length; i++) {
      const s = pow(ratio, 1 - i),
        { x, y, z, w: wide } = levels[i - 1];
      levels[i].set(x + small.x * wide, y + small.y * wide, z + small.z * wide, s);
    }
    u.dawn.value.set(-home.x * ratio, -globe, -home.z * ratio, 1);

    goal.copy(small).multiplyScalar(ratio / (ratio - 1));
    const scale = pow(ratio, -c),
      far = away * scale * (1 + 0.45 * this.high);
    // On the sunny side, a little above the ring.
    const b = hand * (angles[2] + 2.05 + 0.22 * sin(0.083 * t + v[8])),
      h = 0.43 + 0.06 * clamp(v[5], -1, 1) + 0.09 * sin(0.107 * t) + 0.38 * this.high;
    eye
      .set(cos(h) * cos(b), sin(h), -cos(h) * sin(b))
      .multiplyScalar(far)
      .add(goal);
    aim.copy(goal);
    aim.y += (3.2 * this.rise - 0.115 * away) * scale;
    u.outer.value = 1 - smooth(0, 1, this.gone);
    u.scope.value.set(1.55 * scale, omen.value.x, this.pulse, 1);
    const { camera } = w;
    camera.near = Math.max(0.012, 0.1 * scale);
    camera.far = 260;
    w.view(eye.toArray(), aim.toArray(), 37, 1.5);
  }
  // Before a great moment the arms stand up on their hinges, a click at a time,
  // until the planets are one tall tower over the sun and night has fallen round
  // it. On the stroke they all sink into line and light runs out along them.
  // Afterwards they go on from wherever they are.
  wind() {
    const { w, angles, extra, turns } = this;
    const f = w.foresight,
      u = w.uniforms,
      dt = clamp(w.time - (this.wound ?? w.time), 0, 0.2);
    this.wound = w.time;
    let c = this.cocked;
    const struck = f.struck !== this.met;
    this.met = f.struck;
    if (!c && !struck && f.until < horizon && f.until > 1.8 && this.omen.value.x <= 0) {
      const kind = f.pick('orrery', spokes.length);
      c = this.cocked = { kind, age: 0, pull: 0, swing: 0, room: 0, clear: 0, began: f.until };
      c.view = Math.floor(this.trip + 0.15) + 0.3;
      for (let i = 0; i < 8; i++)
        turns[i] = Math.floor((angles[i] - angles[2] - this.spoke(i, kind) + this.back(i)) / TAU);
    }
    if (!c) {
      this.swell = ease(this.swell, 0, 2, dt);
      this.rise = ease(this.rise, 0, 2, dt);
      this.lift = u.raise.value = u.dusk.value = 0;
      return void (u.cue.value.y = 0);
    }
    if (struck && !c.age && c.pull > 0.2) c.age = 1e-3;
    const size = f.calm ? 0.3 : 1;
    // A promise taken back lets everything down again in about a second.
    const lost = !c.age && !(f.until < horizon + 0.5);
    if (c.age) c.age += dt;
    else {
      const p = lost ? 0 : clamp((c.began - f.until) / (c.began - 0.6)),
        clicks = 7 * p ** 0.75;
      // A ratchet: it moves, catches, and moves on.
      const want = f.calm ? smooth(0, 1, p) : (Math.floor(clicks) + smooth(0.3, 0.9, clicks % 1)) / 7;
      c.pull = ease(c.pull, want, lost ? 3.5 : 14, dt);
      const swing = lost ? 0 : smooth(2.4, 0.01, f.until);
      c.swing = Math.max(swing, ease(c.swing, swing, 4, dt));
      if (!lost) {
        c.grand = f.grand;
        c.again = f.times > 0;
      }
    }
    const a = c.age,
      fallen = a ? smooth(-0.6, 6.2, a) * smooth(0, 1.2, a) : 0,
      bounce = a ? smooth(5.4, 6.4, a) * Math.exp(-2 * (a - 5.9)) * sin(4 * (a - 5.9)) * 0.25 * size : 0,
      after = smooth(stands - 0.1, stands - 1.9, a),
      free = a > stands + (c.grand ? 1 : 0) || (lost && c.pull < 1e-3);
    for (let i = 0; i < 8; i++) {
      if (i === 2) continue;
      const line = angles[2] + this.spoke(i, c.kind) + TAU * turns[i],
        coiled = mix(angles[i], line - this.back(i) * size, c.pull),
        now = a ? line + 0.05 * bounce : mix(coiled, line, c.swing);
      if (free) extra[i] += now - angles[i];
      angles[i] = now;
    }
    // The planets swell while they are held, so that their figure can be read.
    this.swell = ease(this.swell, f.calm ? 0 : a ? smooth(stands, stands - 2, a) : c.pull, 4, dt);
    // The planets rise only once we are far enough away for them to pass.
    c.room = Math.max(c.room, smooth(13, 19, this.eye.length()));
    c.clear = ease(c.clear, c.room, 3, dt);
    this.lift = u.raise.value = free ? 0 : size * (steep * c.pull * c.clear * (1 - fallen) - 0.09 * bounce);
    this.rise = ease(this.rise, a ? 0 : size * c.pull, a ? 3 : 5, dt);
    // The dark lifts in three seconds, though not all of it while the line stands.
    u.dusk.value = free ? 0 : c.pull * (a ? mix(1, 0.9 * after, smooth(0, 4, a)) : 1);
    // While it winds the arms glow; on the stroke a front of light leaves the
    // sun, and a passage that returns sends two.
    const lit = a ? mix(0.6, after, smooth(0, 0.35, a)) * (c.grand ? 1.5 : 1) : 0.6 * c.pull;
    u.cue.value.set(a ? 3.2 * a - 0.5 : -9, free ? 0 : lit, -this.hand * angles[2], spokes[c.kind]);
    u.again.value = +c.again;
    if (free) this.cocked = null;
  }
  // Where arm i stands on the line, and how far behind it the spring holds it.
  spoke(i, kind) {
    return (TAU * (i < 2 ? i + 2 : i - 2)) / spokes[kind] % TAU;
  }
  back(i) {
    return 0.34 * (i < 2 ? i + 1 : i);
  }
  // Meanwhile the planets of all the machines come to stand in one line.
  align() {
    const { omen, angles } = this;
    const { x: presence, y: age, z: count } = omen.value;
    if (presence <= 0) return;
    if (this.lined !== count) {
      this.lined = count;
      this.line = angles.map((a) => angles[2] + TAU * Math.round((a - angles[2]) / TAU));
      this.line = this.line.map((a, i) => (i === 2 ? angles[2] : a + 0.05 * (i - 2)));
    }
    for (let i = 0; i < 8; i++) {
      if (i === 2) continue;
      const q = smooth(0.1 * i, 2.6 + 0.2 * i, age) * smooth(15.4 - 0.05 * i, 12.2, age);
      angles[i] = mix(angles[i], this.line[i], q);
    }
  }
  // The title stands on the ring of the year, on the far side of it, as long as
  // the whole machine is in view.
  perch() {
    const { w } = this;
    const foot = new T.Vector3(),
      head = new T.Vector3();
    const y = high - 0.55;
    return (k) => {
      const { x, z } = w.camera.position;
      if (Math.hypot(x, z) < 11) return null;
      const a = Math.atan2(-z, -x) + 2.2 * (k - 0.5);
      foot.set((rim - 0.1) * cos(a), y, (rim - 0.1) * sin(a));
      head.copy(foot);
      head.y += 1.35;
      return [foot, head];
    };
  }
}
