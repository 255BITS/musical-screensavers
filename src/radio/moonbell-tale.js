import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { omens } from './dream.js';
import { golden, ring, scarf, solo } from './moonbell-cast.js';
import { Dancer } from './moonbell-dancer.js';

// Who swims where. The golden jelly is the lamp of the whole story: it comes
// down to be her parasol, then swims up behind her and is the moon. On a rare
// night the small jellies dance in a ring, she sinks back into her crown, and
// her bell widens until the ring is its rim: one enormous jelly. Then she
// rises out of that one, and fourteen dancers carry the hem of her gown.
const plan = [
  ['jelly', 5.5],
  ['gown', 13],
  ['parasol', 13],
  ['moon', 12],
];
const waist = 0.98; // size of a dancer in the ring
const wide = 4.1; // and of the jelly they make

// Azimuth, elevation, distance, and the point in the middle of the picture.
const views = {
  jelly: [0.25, -0.44, 7.6, 0, 0.3, 0],
  gown: [-0.25, 0.1, 7.9, 0, 0.15, 0],
  birth: [0.1, 0.13, 5.6, 0, 0.75, 0],
  near: [0.35, 0.03, 3.9, 0, 1.2, 0],
  parasol: [0.3, -0.13, 9.3, 0, 0.9, 0],
  moon: [0, 0.03, 8.4, 0, 0.3, 0],
  above: [0.4, 1.5, 13.2, 0, -0.4, 0],
  grand: [0.1, 0.03, 17.2, 0, 0.75, 0],
};

export class Tale {
  constructor(w) {
    this.w = w;
    const u = w.uniforms,
      { rng, design } = w;
    this.still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    omens(w, { rest: 40, first: 17, rise: 5, hold: 17, fall: 5 });
    this.dancer = new Dancer(design[8] < 0 ? -1 : 1);
    this.troupe = new Dancer(1);
    const vectors = (n, C = T.Vector4) => Array.from({ length: n }, () => new C());
    Object.assign(u, {
      seats: uniform(vectors(solo + 1)), // center, size
      tilts: uniform(vectors(solo + 1)), // pitch, roll, spin, gown
      moods: uniform(vectors(solo + 1)), // flare, twist, breath, how bright its rings are
      acts: uniform(new T.Vector4()), // parasol, moon, formation, grand
      struck: uniform(9),
      joints: uniform(vectors(24, T.Vector3)),
      carriage: uniform(vectors(3, T.Vector3)),
      trail: uniform(vectors(scarf, T.Vector3)),
      brow: uniform(new T.Vector3()), // where her face is
      glow: uniform(new T.Vector4(0, 0, 0, 0)),
    });
    this.now = { gown: 0, birth: 0, near: 0, parasol: 0, moon: 0, formation: 0, beat: 9, since: -1, rise: 0 };
    this.last = { ...this.now };
    this.act = 0;
    this.age = 0.8;
    this.home = Array.from({ length: ring }, (_, i) => {
      const [a, b] = [0, 1].map(() => w.sample(1, 0.2));
      const side = i % 2 ? 1 : -1,
        far = (i + 0.5) / ring;
      return {
        at: [
          side * mix(3.4, 11, far) + 1.1 * a[0],
          -1.8 + 5.6 * ((i * 0.618) % 1) + 0.7 * a[1],
          -2.5 - 11 * far,
        ],
        size: 0.42 + 0.42 * rng() + 0.12 * b[0],
        tilt: [0.5 * b[1], 0.55 * b[2]],
        phase: TAU * rng(),
      };
    });
    // Where her free hand was in the last two seconds, which the scarf follows.
    this.free = this.dancer.hand > 0 ? 1 : 0;
    this.wake = new Float32Array(6 * scarf);
    this.before = this.wake.slice();
    this.wind = 1;
    this.past = Array.from({ length: 12 }, () => new Float32Array(this.troupe.now));
    this.spins = new Float32Array(12);
    w.simulations.push((dt, air) => this.step(dt, air));
    this.show(0);
  }
  toward(key, goal, rate) {
    this.now[key] += clamp(goal - this.now[key], -rate, rate);
  }
  enter(k) {
    this.act = k;
    this.age = 0;
    this.dancer.begin(plan[k][0]);
  }
  step(dt, air) {
    const { now, dancer, troupe, still } = this;
    Object.assign(this.last, now);
    this.age += dt;
    now.beat = air.justBeat && now.beat > 0.5 ? 0 : now.beat + dt;
    if (!now.beat) this.last.beat = 0;
    const { x: rare, y: since } = this.w.uniforms.omen.value;
    const called = since >= 0;
    if (called && plan[this.act][0] !== 'gown') this.enter(1);
    const least = plan[this.act][1];
    if (!called && (this.age > least + 3 || (this.age > least && air.justBeat)))
      this.enter((this.act + 1) % plan.length);
    const act = plan[this.act][0];
    const pace = dt / (still ? 6 : 3.6);
    const born = act === 'gown' && !called;
    this.toward('gown', act === 'jelly' || (born && this.age < 0.9) ? 0 : 1, born ? pace * 0.72 : pace);
    this.toward('birth', born && this.age < 5.2 ? 1 : 0, pace * 1.7);
    this.toward('parasol', act === 'parasol' ? 1 : 0, pace * 1.1);
    this.toward('moon', act === 'moon' ? 1 : 0, pace * 0.85);
    this.toward('near', born && this.age > 6.6 && this.age < 10 ? 1 : 0, pace * 1.1);
    now.formation = rare;
    now.since = called ? since : -1;
    if (called && this.last.since < 0) this.last.since = since;
    now.rise = act === 'parasol' ? now.rise + dt : Math.max(0, now.rise - dt * 4);
    dancer.audience = this.azimuth ?? 0;
    dancer.step(dt, air.justBeat, air.level, still, since > 4 ? (since > 17 ? 'open' : 'crown') : null);
    troupe.step(dt, air.justBeat, air.level, still, since > 6 ? 'lift' : null);
    this.past.unshift(this.past.pop());
    this.past[0].set(troupe.now);
    // Water carries the scarf away from her in one sweep, to the side where the
    // hand is and a little behind, so it never lies on her face.
    const { wake: line, azimuth: eye = 0 } = this,
      hand = this.reach(1),
      { at, size } = this.she(1),
      [s, c] = [Math.sin(eye), Math.cos(eye)];
    const aside = ((hand[0] - at[0]) * c - (hand[2] - at[2]) * s) / size;
    this.wind += (clamp(3 * aside + 0.7 * Math.sign(this.wind), -1, 1) - this.wind) * -Math.expm1(-dt * 2);
    const flow = [this.wind * c - 0.4 * s, -this.wind * s - 0.4 * c];
    this.before.set(line);
    line.copyWithin(3, 0, line.length - 3);
    for (let i = 3; i < line.length; i += 3) {
      const k = i / line.length,
        pace = dt * (0.75 + 0.5 * k) * 0.55 * size;
      line[i] += pace * flow[0];
      line[i + 1] += pace * (0.42 * Math.sin(5 * k - 1.3 * this.w.time) - 0.3 * k);
      line[i + 2] += pace * flow[1];
    }
    // What the hand jerked, the water smooths.
    for (let i = 3; i < line.length - 3; i++) line[i] += 0.14 * (line[i - 3] + line[i + 3] - 2 * line[i]);
    line.set(hand);
  }
  // Where the free hand of the soloist is in the world.
  reach(fraction) {
    return this.held(this.dancer.pose(fraction).hands[this.free], this.she(fraction));
  }
  // As in the shader she stands on the crown and grows.
  held({ x, y, z }, { at, size, spin, roll, gown }) {
    const k = 0.04 + 0.96 * smooth(0.08, 0.94, gown);
    return carry([k * x, k * y + 0.53 * (1 - gown), k * z], at, size, spin, roll);
  }
  read(key, fraction) {
    return mix(this.last[key], this.now[key], fraction);
  }
  she(fraction) {
    const { w } = this,
      t = w.time,
      v = w.movement.pose;
    const ease = (key) => smooth(0, 1, this.read(key, fraction));
    const [clad, parasol, moon, formation] = ['gown', 'parasol', 'moon', 'formation'].map(ease);
    // On the rare night she goes back into the bell and comes out once more.
    const since = this.read('since', fraction);
    const grand = smooth(4.6, 8.4, since) * formation,
      again = smooth(10.6, 14.8, since);
    const gown = clad * (1 - smooth(3.6, 6.4, since) * (1 - again) * formation);
    const rise = smooth(3, 11, this.read('rise', fraction));
    const breath = 1.71 * t + 0.55 * Math.sin(0.68 * t);
    let to = [
      0.5 * Math.sin(0.29 * t) + 0.4 * v[4],
      0.45 + 0.25 * Math.cos(0.54 * t) + 0.13 * Math.sin(breath),
      0,
      2.2,
    ];
    const go = (goal, k) => (to = to.map((x, i) => mix(x, goal[i], k)));
    go([0.2 * Math.sin(0.31 * t), 0.3 + 0.12 * Math.sin(0.62 * t), 0, 1.9], gown);
    go([0.25 * Math.sin(0.4 * t), -0.15 + 0.9 * rise, 0, 1.75], parasol);
    go([0.2 * Math.sin(0.2 * t), 0.18 + 0.1 * Math.sin(0.5 * t), 0, 1.55], moon);
    const lifted = again + 0.6 * smooth(15, 21, since);
    go([0, mix(-0.5, 0.7, lifted) + 0.1 * Math.sin(breath), 0, mix(1.5, wide, grand)], formation);
    return {
      at: to,
      size: to[3],
      spin: (0.15 * t + 0.6 * v[4]) * (1 - clad) + this.dancer.turned(fraction),
      roll: mix(0.22 * Math.sin(0.23 * t + 1.4) + 0.2 * v[8], 0.05 * Math.sin(0.8 * t), clad) * (1 - grand),
      pitch: mix(0.3 + 0.22 * Math.sin(0.31 * t) + 0.15 * v[9], 0.03 * Math.sin(0.7 * t), clad) * (1 - grand),
      breath,
      gown,
      parasol,
      moon,
      formation,
      grand,
    };
  }
  show(fraction) {
    const { w, last, now } = this,
      u = w.uniforms,
      t = w.time;
    const she = this.she(fraction),
      { gown, parasol, moon, formation, grand } = she;
    const since = this.read('since', fraction);
    u.acts.value.set(parasol, moon, formation, grand);
    u.struck.value = mix(last.beat, now.beat, fraction);
    const put = (n, [x, y, z], size, pitch, roll, spin, gown_, flare, twist, breath, there) => {
      u.seats.value[n].set(x, y, z, size);
      u.tilts.value[n].set(pitch, roll, spin, gown_);
      u.moods.value[n].set(flare, twist, breath, there);
    };
    const { joints, hands, head } = this.dancer.pose(fraction);
    u.brow.value.set(...this.held(head, she));
    joints.forEach((p, i) => u.joints.value[i].copy(p));
    u.carriage.value[0].set(this.dancer.now[18], this.dancer.now[19], 0.12 * Math.sin(0.9 * t));
    put(
      solo,
      she.at,
      she.size,
      she.pitch,
      she.roll,
      she.spin,
      gown,
      mix(this.dancer.flare, 0.8, grand),
      this.dancer.twist * (1 - 0.7 * grand),
      she.breath,
      (1 - formation * smooth(8.2, 10, since)) * (1 - smooth(0, 0.2, gown) * (1 - smooth(0.8, 1, gown))),
    );

    // Golden: far away, over her head, behind her, or under her gown.
    const hold = this.held(hands[1 - this.free], she);
    let lamp = [
      -5.4 - 2.2 * (1 - gown) + 0.8 * Math.sin(0.21 * t),
      2.1 + 0.5 * Math.sin(0.37 * t),
      -4.6,
      1.15,
      0.25,
      -0.35,
    ];
    const go = (goal, k) => (lamp = lamp.map((x, i) => mix(x, goal[i], k)));
    go([hold[0], hold[1] + 0.62, hold[2], 1.42, 0.05, 0.1 * Math.sin(0.6 * t)], parasol);
    go([0, 0.42, -7.6, 4.35, 0.5 * Math.PI, 0], moon);
    // On the rare night it is the lantern under the gown.
    const rim = this.rim(she);
    go([0, she.at[1] - mix(1.3, 1.2 + 0.7 * gown, grand), 0, mix(1, 1.5, grand), 0, 0], formation);
    put(
      golden,
      lamp,
      lamp[3],
      lamp[4],
      lamp[5],
      0.12 * t + 0.5 * parasol * she.spin,
      0,
      0,
      0,
      1.4 * t + 2,
      1,
    );
    u.glow.value.set(
      lamp[0],
      lamp[1],
      lamp[2],
      0.5 + 0.5 * Math.max(parasol, formation) + 0.4 * moon + 0.5 * grand,
    );

    const { troupe } = this;
    const turned = troupe.turned(fraction);
    troupe.pose(fraction).joints.forEach((p, i) => u.joints.value[8 + i].copy(p));
    troupe.shape(this.past[11]).forEach((p, i) => u.joints.value[16 + i].copy(p));
    u.carriage.value[1].set(troupe.now[18], troupe.now[19], 0);
    u.carriage.value[2].set(this.past[11][18], this.past[11][19], 0);
    const { flare, twist } = troupe;
    this.home.forEach((home, i) => {
      const k = smooth(0, 1, clamp(1.5 * formation - (0.5 * i) / ring));
      const breath = 1.6 * t + home.phase;
      const drift = 0.35 * Math.sin(0.23 * t + home.phase);
      const a = (TAU * i) / ring + 0.1 * t;
      const r = mix(0.95 * wide, rim.reach, grand);
      const place = [r * Math.sin(a), mix(she.at[1] - 0.2, rim.y, grand) - waist * 0.93, r * Math.cos(a)];
      const at = home.at.map((x, j) =>
        mix(x + drift * (j === 1 ? 2 : 1) + (j === 1 ? 0.1 * Math.sin(breath) : 0), place[j], k),
      );
      put(
        1 + i,
        at,
        mix(home.size, waist, k),
        mix(home.tilt[0] + 0.25 * Math.sin(0.4 * t + home.phase), 0, k),
        mix(home.tilt[1], 0, k),
        mix(0.2 * t, a + turned, k),
        k,
        Math.max(flare, 0.3 + 0.3 * Math.cos(she.breath)) * (1 - 0.6 * grand),
        twist,
        breath,
        1,
      );
    });
    for (let i = 0; i < scarf; i++) {
      const o = 6 * i;
      u.trail.value[i].set(...[0, 1, 2].map((j) => mix(this.before[o + j], this.wake[o + j], fraction)));
    }
    u.trail.value[0].set(...this.held(hands[this.free], she));
    this.look(fraction, she, since);
  }
  // Where the hem of her bell or gown is, which the ring holds up.
  rim({ at, size, gown, breath }) {
    const flex = 0.5 + 0.5 * Math.cos(breath + 0.34 * Math.sin(breath));
    const punch = this.w.uniforms.punch.value[0];
    return {
      reach: size * mix(0.994 * (1 - 0.131 * flex - 0.062 * punch), 1.07 * (1.05 - 0.05 * flex), gown),
      y: at[1] + size * mix(-0.06, -0.56, gown),
    };
  }
  look(fraction, she, since) {
    const { w, still } = this,
      t = w.time,
      v = w.movement.pose;
    let to = views.jelly;
    const go = (name, k) => (to = to.map((x, i) => mix(x, views[name][i], k)));
    const [birth, near] = ['birth', 'near'].map(
      (key) => smooth(0, 1, this.read(key, fraction)) * (1 - she.formation),
    );
    go('gown', smooth(0, 1, this.read('gown', fraction)));
    go('birth', birth);
    go('near', near);
    go('parasol', she.parasol);
    go('moon', she.moon);
    if (she.formation > 0) {
      const down = smooth(9.6, 14.6, since);
      const above = views.above.map((x, i) => mix(x, views.grand[i], down));
      if (still) above[1] = Math.min(above[1], 0.6);
      to = to.map((x, i) => mix(x, above[i], she.formation));
    }
    let [a, e, d, x, y, z] = to;
    const loose = 1 - 0.75 * she.moon;
    a += (0.34 * Math.sin(0.13 * t + 1) + 0.16 * v[7]) * loose;
    e += 0.05 * Math.sin(0.21 * t) * loose;
    d *= 1 + 0.035 * Math.sin(0.35 * t) + 0.03 * v[6];
    const follow = [near, 0.75 * she.parasol].reduce((p, q) => Math.max(p, q));
    x += follow * she.at[0];
    y += follow * (she.at[1] - 0.3);
    this.azimuth = a;
    w.view(
      [x + d * Math.cos(e) * Math.sin(a), y + d * Math.sin(e), z + d * Math.cos(e) * Math.cos(a)],
      [x, y, z],
      41,
      1.3,
    );
  }
}

function carry([x, y, z], [a, b, c], size, spin, roll) {
  const [s, k] = [Math.sin(spin), Math.cos(spin)];
  const p = x * k + z * s,
    q = -x * s + z * k;
  const [m, n] = [Math.sin(roll), Math.cos(roll)];
  return [a + size * (p * n - y * m), b + size * (p * m + y * n), c + size * q];
}
