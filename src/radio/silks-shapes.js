import { TAU, clamp, mix, smooth } from '../random.js';
import { Limb, bend, hang, ribbons, steps, wind } from './silks-wind.js';

const { sin, cos, exp, hypot, max, min, floor, sign, sqrt, PI } = Math;
const bell = (x) => exp(-x * x);

// A value that is pulled to its aim like a weight on a spring.
class Spring {
  constructor(from, stiff) {
    this.now = Float64Array.from(from);
    this.last = this.now.slice();
    this.seen = this.now.slice();
    this.speed = new Float64Array(from.length);
    this.stiff = stiff;
  }
  step(dt, aim, stiff = this.stiff) {
    this.last.set(this.now);
    for (let i = 0; i < aim.length; i++) {
      this.speed[i] += dt * (stiff * (aim[i] - this.now[i]) - 1.7 * sqrt(stiff) * this.speed[i]);
      this.now[i] += dt * this.speed[i];
    }
  }
  read(f) {
    for (let i = 0; i < this.now.length; i++) this.seen[i] = mix(this.last[i], this.now[i], f);
    return this.seen;
  }
}

// Silk that has nothing to do streams across the stage.
export function stream(to, k, s) {
  const { t, a, press } = s,
    v = a[k],
    lane = k / ribbons,
    far = -2.2 - 5.5 * ((k * 0.618) % 1),
    base = 1.9 + 2.3 * sin(k * 2.4) * 0.6;
  hang(to, k, (q, p, w) => {
    const x = (q - 0.5) * 21,
      u = 0.42 * x - 0.8 * t + k * 0.35;
    const wave = sin(u) + 0.42 * sin(2.1 * u + 0.5 * t + 6 * lane) + 0.3 * v[0] * sin(0.9 * x + 1.3 * t);
    p[0] = x;
    const high = base - 0.35 + 0.85 * wave + 0.35 * press * sin(1.3 * x - 5 * t + k) + 0.5 * v[1];
    // It lifts off the floor softly.
    p[1] = 0.32 + 0.5 * (high + sqrt(high * high + 0.5));
    p[2] = far + 0.9 * cos(0.8 * u + k) + 0.4 * v[2];
    const twist = 0.75 * u + 1.1 * sin(0.31 * x + 0.4 * t + k) + k,
      wide = (0.34 + 0.1 * v[3]) * smooth(0, 0.02, q) * smooth(1, 0.98, q);
    w[0] = 0.12 * wide * cos(twist);
    w[1] = wide * cos(twist);
    w[2] = wide * sin(twist);
  });
  to.part[k] = 0;
  to.dye(k, 0, 0.5 + 0.48 * sin(k * 2.4));
}

// On the way from one figure to the next it is caught in a whirlwind.
export function whirl(to, k, { t, a }) {
  const v = a[k];
  hang(to, k, (q, p, w) => {
    const h = 0.35 + 3.9 * ((q * 0.8 + 0.2 * v[0] + ((k * 0.618) % 1)) % 1.35) * 0.8,
      r = 0.75 + 0.42 * h + 0.3 * sin(3 * q + k) + 0.25 * v[1],
      f = k * 2.4 + 8.5 * q + 2.1 * t;
    p[0] = r * cos(f);
    p[1] = h;
    p[2] = r * sin(f);
    w[0] = 0.05 * cos(f);
    w[1] = 0.17;
    w[2] = 0.05 * sin(f);
  });
}

const rest = (to, from, s) => {
  for (let k = from; k < ribbons; k++) stream(to, k, s);
};
const pushed = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z];

// There is nobody in the dress. Height over the floor in units of half a meter.
export class Dancer {
  constructor(design) {
    this.hand = design[6] < 0 ? -1 : 1;
    this.torso = new Limb([
      [0, 0.12, 0.1],
      [0.1, 0.31, 0.25],
      [0.22, 0.33, 0.27],
      [0.42, 0.195, 0.165],
      [0.62, 0.265, 0.24],
      [0.76, 0.33, 0.2],
      [0.85, 0.2, 0.13],
      [0.91, 0.085, 0.085],
      [1, 0.078, 0.08],
    ]);
    this.head = new Limb([
      [0, 0.02, 0.02],
      [0.12, 0.1, 0.12],
      [0.4, 0.158, 0.185],
      [0.66, 0.17, 0.2],
      [0.88, 0.11, 0.13],
      [1, 0.01, 0.01],
    ]);
    this.bun = new Limb([
      [0, 0.01, 0.01],
      [0.3, 0.1, 0.1],
      [0.7, 0.1, 0.1],
      [1, 0.01, 0.01],
    ]);
    const arm = [
        [0, 0.105, 0.1],
        [0.2, 0.078, 0.078],
        [0.5, 0.062, 0.062],
        [0.62, 0.064, 0.06],
        [0.84, 0.04, 0.036],
        [0.93, 0.055, 0.03],
        [1, 0.012, 0.01],
      ],
      leg = [
        [0, 0.19, 0.2],
        [0.18, 0.165, 0.17],
        [0.42, 0.105, 0.11],
        [0.5, 0.1, 0.105],
        [0.62, 0.105, 0.118],
        [0.84, 0.05, 0.055],
        [0.92, 0.058, 0.075],
        [1, 0.018, 0.02],
      ];
    this.limbs = [arm, arm, leg, leg].map((p) => new Limb(p));
    this.pose = new Spring(this.aim('fifth'), 48);
    this.spin = new Spring([0], 15);
    this.flare = new Spring([0.2], 26);
    this.yaw = 0;
    this.beats = 0;
    this.since = 0;
    this.trail = [0, 1].map(() => new Float32Array(3 * 96));
    this.full = 0;
    this.where = 'fifth';
  }
  // root x, y / lean, tilt of the head / hands from the chest / feet on stage
  aim(name) {
    const poses = {
      fifth: [0, 1.93, 0.02, 0.1, -0.2, 1.02, 0.12, 0.2, 1.02, 0.12, 0, 0.02, 0, 0.12, 1.02, 0.1],
      arabesque: [
        -0.1, 1.93, 0.42, -0.5, 1.12, 0.42, 0.1, -0.92, 0.3, -0.25, -0.05, 0.02, 0, -1.72, 2.36, -0.1,
      ],
      attitude: [0, 1.93, -0.16, 0.25, 0.32, 1.0, 0.1, -1.02, 0.08, 0.15, 0.02, 0.02, 0, -1.05, 1.62, -0.3],
      extend: [0, 1.93, -0.2, -0.2, 0.72, 0.8, 0.2, -1.0, 0.16, 0.1, -0.05, 0.02, 0, 1.4, 2.75, 0.2],
      lunge: [0.1, 1.42, -0.3, 0.3, -0.62, 0.9, 0.1, 1.05, 0.15, 0.2, 0.85, 0.02, 0.15, -1.25, 0.05, -0.2],
      leap: [0, 2.85, 0.1, 0.15, 0.98, 0.52, 0.1, -0.98, 0.42, 0, 1.95, 2.5, 0.1, -1.95, 2.72, -0.1],
    };
    return poses[name];
  }
  step(dt, { beat, hit, calm }) {
    this.since += dt;
    if (this.since > (calm ? 2.4 : 1.02) && (beat || this.since > (calm ? 4 : 2.2))) {
      this.since = 0;
      const turns = ['arabesque', 'fifth', 'extend', 'attitude', 'leap', 'lunge'];
      this.where = turns[this.beats++ % turns.length];
      if (this.where === 'fifth' && !calm) this.yaw += this.hand * 2 * TAU;
      else this.yaw = TAU * Math.round(this.yaw / TAU) + 0.5 * sin(2.3 * this.beats);
    }
    // A jump comes down again.
    const down = this.where === 'leap' && this.since > 0.62;
    this.pose.step(dt, this.aim(down ? 'lunge' : this.where), calm ? 14 : this.where === 'leap' ? 70 : 42);
    this.spin.step(dt, [this.yaw]);
    this.flare.step(dt, [clamp(0.12 + 0.13 * Math.abs(this.spin.speed[0]) + 0.5 * hit)]);
    this.skeleton(1);
    [0, 1].forEach((i) => {
      const row = this.trail[i];
      if (this.full) row.copyWithin(3, 0, row.length - 3);
      const p = this.limbs[i].point(1);
      if (this.full) row.set(p);
      else for (let j = 0; j < row.length; j++) row[j] = p[j % 3];
    });
    this.full = 1;
  }
  skeleton(f) {
    const v = this.pose.read(f),
      yaw = this.spin.read(f)[0],
      c = cos(yaw),
      s = sin(yaw),
      m = this.hand;
    // From the dancer's own space to the stage.
    const out = ([x, y, z]) => [m * x * c + z * s, y, z * c - m * x * s];
    const front = out([0, 0, 1]);
    const root = [v[0], v[1], 0],
      lean = v[2],
      up = (d, x = 0, z = 0) => [
        root[0] + d * sin(lean * (0.4 + 0.6 * min(1, d))) + x * cos(lean),
        root[1] + d * cos(lean) - x * sin(lean),
        z,
      ];
    this.torso.set([up(-0.2), up(0.1), up(0.42, -0.02, 0.02), up(0.8), up(1.02), up(1.2)].map(out), front);
    const neck = up(1.16),
      tilt = lean * 0.5 + v[3];
    const top = (d, x = 0) => [
      neck[0] + d * sin(tilt) + x * cos(tilt),
      neck[1] + d * cos(tilt) - x * sin(tilt),
      0.03,
    ];
    this.head.set([top(-0.02), top(0.24), top(0.5)].map(out), front);
    const knot = top(0.47, -0.08);
    this.knot = out(knot);
    this.bun.set([knot, pushed(knot, -0.02, 0.1, -0.02), pushed(knot, -0.03, 0.2, -0.02)].map(out), front);
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      const shoulder = up(0.94, side * 0.27),
        wish = up(0.94, v[4 + 3 * i], v[6 + 3 * i]);
      wish[1] = root[1] + 0.94 * cos(lean) + v[5 + 3 * i];
      wish[0] = root[0] + 0.94 * sin(lean) + v[4 + 3 * i];
      const { joint, end } = bend(shoulder, wish, 0.6, 0.62, [side * 0.9, -0.35, 0.25]);
      const palm = end.map((x, j) => x + 0.2 * (x - joint[j]));
      this.limbs[i].set([up(0.92, side * 0.16), shoulder, joint, end, palm].map(out), front);
      const hip = up(0, side * 0.15),
        ball = [v[10 + 3 * i], v[11 + 3 * i], v[12 + 3 * i]];
      const away = hypot(...ball.map((x, j) => x - hip[j]));
      const toe = ball,
        ankle = toe.map((x, j) => x + ((hip[j] - x) / away) * 0.3);
      const leg = bend(hip, ankle, 0.83, 0.84, [side * 0.9, 0.25, 0.55]);
      const foot = leg.end.map((x, j) => x + (0.3 * (x - leg.joint[j])) / 0.84);
      this.limbs[2 + i].set(
        [hip, mix3(hip, leg.joint, 0.5), leg.joint, mix3(leg.joint, leg.end, 0.5), leg.end, foot].map(out),
        front
      );
    }
    this.waist = out(up(0.24));
    this.lantern = out(up(0.62));
    this.centre = out(up(0.35));
    this.turned = yaw;
    this.lean = [m * lean * c, -m * lean * s];
  }
  draw(to, s) {
    const { t, f, press } = s;
    this.skeleton(f);
    let k = 0;
    for (let i = 0; i < 3; i++) {
      to.dye(k, 0, 0.94 - 0.07 * i);
      wind(to, k++, this.torso.surface, { turns: 5, phase: (TAU * i) / 3, starts: 3, cover: 0.86 });
    }
    for (let i = 0; i < 10; i++) to.dye(k + i, 0.86, 0.9);
    for (let i = 0; i < 2; i++)
      wind(to, k++, this.head.surface, { turns: 3.5, phase: PI * i, starts: 2, cover: 0.84, hand: -1 });
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 2; i++)
        wind(to, k++, this.limbs[j].surface, {
          turns: j < 2 ? 5 : 6,
          phase: PI * i,
          starts: 2,
          cover: 0.82,
          hand: j % 2 ? -1 : 1,
        });
    to.dye(k, 0, 0.1);
    wind(to, k++, this.bun.surface, { turns: 4, cover: 0.9 });
    // The skirt: panels that fly out as she turns.
    const flare = this.flare.read(f)[0],
      omega = this.spin.speed[0],
      panels = 15;
    for (let i = 0; i < panels; i++, k++) {
      const home = (TAU * i) / panels - this.turned;
      to.dye(k, 0, 0.8 + 0.18 * sin(i * 2.4));
      hang(to, k, (q, p, w) => {
        const long = 1.42 + 0.05 * sin(i * 2.4),
          drop = mix(1.0, 0.1, flare) + 0.4 * q * (1 - flare);
        const angle = home + 0.13 * omega * q * q + 0.1 * sin(2.6 * t + i) * q;
        const ripple = 0.11 * q * sin(5 * q - 5.4 * t + i * 1.7) + 0.08 * q * press * sin(9 * q - 9 * t);
        const r = 0.2 + long * q * cos(drop) + 0.09 * sin(PI * q),
          y = -long * q * sin(drop) + ripple;
        p[0] = this.waist[0] + r * cos(angle) - 0.5 * q * this.lean[0];
        p[1] = max(0.03, this.waist[1] + y);
        p[2] = this.waist[2] + r * sin(angle) - 0.5 * q * this.lean[1];
        const wide = ((r * PI) / panels) * 1.16,
          fold = 0.5 * sin(3 * q + i * 2.1 + 1.7 * t) * q;
        w[0] = -sin(angle) * wide * cos(fold);
        w[1] = wide * sin(fold);
        w[2] = cos(angle) * wide * cos(fold);
      });
    }
    // Two long ribbons follow the way her hands have gone.
    for (let i = 0; i < 4; i++, k++) {
      to.dye(k, 0, i % 2 ? 0.05 : 0.5);
      const row = this.trail[i % 2],
        late = i > 1 ? 0.35 : 0;
      const hand = this.limbs[i % 2].point(1),
        out = sign(hand[0] - this.centre[0]) || 1;
      hang(to, k, (q, p, w) => {
        const back = q * 62 + (q > 0 ? f : 0),
          n = min(94, floor(back)),
          u = back - n;
        const swirl = 13 * q - 5.5 * t + i * 1.6,
          r = 0.34 * smooth(0, 0.3, q) * (1 - 0.3 * q);
        for (let j = 0; j < 3; j++) p[j] = mix(row[3 * n + j], row[3 * n + 3 + j], clamp(u));
        p[0] += out * (2.3 * q + late * q) + 0.3 * r * cos(swirl);
        p[1] = max(0.1, p[1] + r * sin(swirl) - (0.5 + late) * q * q + 0.35 * sin(2.4 * q - 0.7 * t + i) * q);
        p[2] += r * cos(swirl) - 0.7 * late * q;
        const wide = 0.085 * smooth(0, 0.04, q) * (1 - 0.6 * smooth(0.85, 1, q));
        w[0] = wide * 0.5;
        w[1] = wide * cos(0.4 * swirl);
        w[2] = wide * sin(0.4 * swirl);
      });
    }
    rest(to, k, s);
    return { lantern: this.lantern, centre: this.centre, radius: 2 };
  }
}
const mix3 = (p, q, u) => p.map((x, i) => mix(x, q[i], u));

// It gallops on the spot, and the stage runs past.
export class Horse {
  constructor(design) {
    this.hand = design[7] < 0 ? -1 : 1;
    this.body = new Limb([
      [0, 0.1, 0.08],
      [0.09, 0.33, 0.3],
      [0.24, 0.45, 0.4],
      [0.5, 0.4, 0.38],
      [0.74, 0.47, 0.38],
      [0.9, 0.36, 0.28],
      [1, 0.1, 0.08],
    ]);
    this.neck = new Limb([
      [0, 0.44, 0.24],
      [0.3, 0.34, 0.2],
      [0.7, 0.22, 0.13],
      [1, 0.15, 0.1],
    ]);
    this.head = new Limb([
      [0, 0.03, 0.02],
      [0.13, 0.19, 0.13],
      [0.36, 0.22, 0.14],
      [0.66, 0.13, 0.095],
      [0.87, 0.125, 0.1],
      [1, 0.03, 0.03],
    ]);
    const fore = [
        [0, 0.24, 0.16],
        [0.25, 0.155, 0.12],
        [0.5, 0.082, 0.078],
        [0.56, 0.088, 0.08],
        [0.76, 0.05, 0.05],
        [0.86, 0.068, 0.062],
        [0.92, 0.06, 0.06],
        [1, 0.092, 0.085],
      ],
      hind = [
        [0, 0.34, 0.2],
        [0.24, 0.23, 0.17],
        [0.5, 0.088, 0.08],
        [0.56, 0.098, 0.08],
        [0.76, 0.054, 0.05],
        [0.86, 0.07, 0.062],
        [0.92, 0.062, 0.06],
        [1, 0.095, 0.085],
      ];
    this.legs = [fore, fore, hind, hind].map((p) => new Limb(p));
    this.gait = 0;
    this.last = 0;
    this.leap = new Spring([0, 0], 30);
    this.since = 0;
    this.air = 9;
  }
  step(dt, { beat, hit, energy, calm }) {
    this.last = this.gait;
    this.gait += dt * (calm ? 5 : 8.2 + 2.5 * energy);
    this.since += dt;
    this.air += dt;
    if (beat && hit > 0.25 && this.since > 2.6 && !calm) this.since = this.air = 0;
    const up = this.air < 0.85 ? sin((PI * this.air) / 0.85) : 0;
    this.leap.step(dt, [up, clamp(0.4 * hit)], 60);
  }
  draw(to, s) {
    const { t, f, press } = s;
    const g = mix(this.last, this.gait, f),
      [leap] = this.leap.read(f);
    const m = this.hand,
      big = 1.12,
      bob = 0.1 * sin(g + 0.6) + 0.85 * leap,
      pitch = 0.1 * sin(g - 0.5) + 0.12 * leap,
      cp = cos(pitch),
      sp = sin(pitch),
      yaw = 0.42 + 0.2 * sin(0.23 * t),
      cy = cos(yaw),
      sy = sin(yaw);
    const out = ([x, y, z]) => {
      const u = x * cp - (y - 1.8) * sp,
        h = x * sp + (y - 1.8) * cp + 1.8 + bob;
      return [big * m * (u * cy + z * sy), big * h, big * (z * cy - u * sy)];
    };
    const front = (() => {
      const p = out([0, 0, 1]),
        q = out([0, 0, 0]);
      return p.map((x, i) => (x - q[i]) / big);
    })();
    const nod = 0.13 * sin(g - 0.2);
    this.body.set(
      [
        [-1.08, 1.86, 0],
        [-0.66, 1.88, 0],
        [-0.1, 1.77, 0],
        [0.5, 1.8, 0],
        [0.98, 1.9, 0],
      ].map(out),
      front
    );
    this.neck.set(
      [
        [0.62, 1.94, 0],
        [0.98, 2.26, 0],
        [1.27 + 0.2 * nod, 2.62 - 0.6 * nod, 0],
        [1.42 + 0.3 * nod, 2.92 - nod, 0],
      ].map(out),
      front
    );
    const poll = [1.36 + 0.3 * nod, 3.02 - nod, 0];
    this.head.set(
      [pushed(poll, -0.08, 0.04, 0), pushed(poll, 0.38, -0.26, 0), pushed(poll, 0.84, -0.66, 0)].map(out),
      front
    );
    // Two beats of the hind legs, then two of the fore legs.
    [2.5, 3.2, 0, 0.6].forEach((late, i) => {
      const a = g - late,
        fold = max(0, cos(a)) ** 1.5 * (1 - 0.35 * leap),
        z = i % 2 ? -0.19 : 0.19;
      const arm = (p, long, angle) => pushed(p, long * sin(angle), -long * cos(angle), 0);
      let hip, thigh, knee, hock, hoof;
      if (i < 2) {
        const swing = 0.12 + 0.78 * sin(a) + 0.3 * leap;
        hip = [0.66, 1.72, z];
        knee = arm(hip, 0.72, swing);
        const lower = swing - 0.08 - 1.75 * fold;
        hock = arm(knee, 0.58, lower);
        hoof = arm(hock, 0.27, lower + 0.45 - 0.9 * fold);
        thigh = mix3(hip, knee, 0.5);
      } else {
        const swing = 0.2 + 0.62 * sin(a) - 0.45 * leap;
        hip = [-0.72, 1.78, z];
        thigh = arm(hip, 0.48, swing + 0.32);
        knee = arm(thigh, 0.56, swing - 0.62 - 0.55 * fold);
        hock = arm(knee, 0.56, swing + 0.05 - 0.15 * fold);
        hoof = arm(hock, 0.27, swing + 0.4 - 1.1 * fold);
      }
      this.legs[i].set([hip, thigh, knee, mix3(knee, hock, 0.5), hock, hoof].map(out), front);
    });
    let k = 0;
    for (let i = 0; i < 17; i++) to.dye(i, 0.42 + 0.12 * (i % 3), i < 3 ? 0.1 : 0.02);
    for (let i = 17; i < 32; i++) to.dye(i, 0, 0.82 + 0.18 * sin(i * 1.3));
    for (let i = 0; i < 3; i++)
      wind(to, k++, this.body.surface, { turns: 4.5, phase: (TAU * i) / 3, starts: 3, cover: 0.84 });
    for (let i = 0; i < 2; i++)
      wind(to, k++, this.neck.surface, { turns: 4.5, phase: PI * i, starts: 2, cover: 0.84, hand: -1 });
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 2; i++)
        wind(to, k++, this.legs[j].surface, {
          turns: 6,
          phase: PI * i,
          starts: 2,
          cover: 0.82,
          hand: j % 2 ? -1 : 1,
        });
    for (let i = 0; i < 2; i++)
      wind(to, k++, this.head.surface, { turns: 4, phase: PI * i, starts: 2, cover: 0.84 });
    for (const z of [0.07, -0.07])
      hang(to, k++, (q, p, w) => {
        const o = out(pushed(poll, -0.06 - 0.07 * q, 0.04 + 0.27 * q, z * (1 + 0.5 * q)));
        for (let j = 0; j < 3; j++) p[j] = o[j];
        const wide = 0.075 * sin(PI * clamp(0.18 + 0.82 * q)) ** 0.8;
        w[0] = wide * m * 0.9;
        w[1] = wide * 0.3;
        w[2] = wide * 0.3;
      });
    // Mane and tail stream in its own wind.
    for (let i = 0; i < 9; i++) {
      const u = 0.16 + 0.1 * i,
        root = this.neck.point(u),
        crest = i === 8 ? out(pushed(poll, 0, 0.05, 0)) : root;
      const o = 9 * Math.round(u * 24),
        r = i === 8 ? 0 : this.neck.radii[2 * Math.round(u * 24)] * 0.92;
      const up = [3, 4, 5].map((j) => this.neck.frame[o + j]),
        way = up[1] < 0 ? -1 : 1;
      hang(to, k++, (q, p, w) => {
        const long = 0.95 + 0.25 * sin(i * 2.4),
          wave = sin(5.2 * q - 1.05 * g + i * 0.7) * q;
        p[0] = crest[0] + way * up[0] * r - m * long * q * cy;
        p[1] = crest[1] + way * up[1] * r + 0.2 * sin(PI * q) - 0.28 * q + 0.17 * wave - 0.3 * bob * q;
        p[2] = crest[2] + way * up[2] * r + long * q * sy + 0.16 * q * sin(4 * q - g + i);
        const wide = 0.12 * (1 - 0.75 * q * q);
        w[0] = m * wide * 0.55;
        w[1] = wide * cos(1.2 * wave);
        w[2] = wide * sin(1.2 * wave + 0.4);
      });
    }
    const dock = this.body.point(0.03);
    for (let i = 0; i < 6; i++)
      hang(to, k++, (q, p, w) => {
        const long = 1.7 + 0.35 * sin(i * 2.4),
          wave = sin(4.6 * q - 0.95 * g + i * 0.45);
        p[0] = dock[0] - m * long * q * cy;
        p[1] = max(
          0.1,
          dock[1] + 0.14 + 0.42 * sin(2.2 * q) - 0.75 * q * q + (0.09 * i - 0.2) * q + 0.24 * wave * q
        );
        p[2] = dock[2] + long * q * sy + (0.1 * i - 0.25) * q;
        const wide = 0.13 * smooth(0, 0.12, q) * (1 - 0.7 * q * q);
        w[0] = 0.3 * m * wide;
        w[1] = wide;
        w[2] = 0.5 * wide * wave;
      });
    rest(to, k, s);
    const centre = out([0.15, 1.85, 0]);
    return { lantern: out([0.1, 1.8, 0]), centre, radius: 1.9, run: m * (1 + press) };
  }
}

// A bow that ties itself and takes off.
export class Butterfly {
  constructor(design) {
    this.hand = design[5] < 0 ? -1 : 1;
    this.body = new Limb([
      [0, 0.01, 0.01],
      [0.2, 0.075, 0.075],
      [0.55, 0.1, 0.1],
      [0.66, 0.085, 0.085],
      [0.78, 0.15, 0.15],
      [0.87, 0.08, 0.08],
      [0.93, 0.11, 0.11],
      [1, 0.02, 0.02],
    ]);
    this.beat = 0;
    this.last = 0;
    this.rate = 3;
    this.open = new Spring([0.2], 40);
  }
  step(dt, { hit, energy, calm }) {
    this.last = this.beat;
    this.rate += (((calm ? 1.6 : 3.1) + 3 * energy + (calm ? 0 : 5) * hit - this.rate) * dt) / 0.2;
    this.beat += dt * this.rate;
  }
  draw(to, s) {
    const { t, f, press, a } = s;
    const g = mix(this.last, this.beat, f),
      flap = 0.12 + 0.62 * (0.5 + 0.5 * sin(g)) ** 1.4;
    const x0 = 0.55 * sin(0.53 * t),
      y0 = 2.18 + 0.2 * sin(0.8 * t) - 0.16 * sin(g),
      z0 = 0.4 * cos(0.41 * t);
    const yaw = 0.5 * sin(0.37 * t),
      roll = 0.22 * this.hand + 0.16 * cos(0.53 * t),
      pitch = -0.42;
    const [cr, sr, cy, sy, cx, sx] = [cos(roll), sin(roll), cos(yaw), sin(yaw), cos(pitch), sin(pitch)];
    // Its own three axes on the stage.
    const X = [cr * cy + sr * sx * sy, sr * cx, sr * sx * cy - cr * sy],
      Y = [cr * sx * sy - sr * cy, cr * cx, cr * sx * cy + sr * sy],
      Z = [cx * sy, -sx, cx * cy];
    const put = (p, x, y, z, home) => {
      p[0] = home * x0 + x * X[0] + y * Y[0] + z * Z[0];
      p[1] = home * y0 + x * X[1] + y * Y[1] + z * Z[1];
      p[2] = home * z0 + x * X[2] + y * Y[2] + z * Z[2];
      return p;
    };
    const out = ([x, y, z]) => put([0, 0, 0], x, y, z, 1),
      turn = ([x, y, z]) => put([0, 0, 0], x, y, z, 0);
    this.body.set([out([0, -0.95, 0.06]), out([0, -0.2, 0]), out([0, 0.55, 0])], turn([0, 0, 1]));
    let k = 0;
    for (let i = 0; i < 2; i++) to.dye(i, i, 0);
    for (let i = 24; i < 30; i++) to.dye(i, 0, 0.9 - 0.8 * (i % 2));
    for (let i = 0; i < 2; i++)
      wind(to, k++, this.body.surface, { turns: 6, phase: PI * i, starts: 2, cover: 0.84 });
    const wings = [
      { way: 0.6, long: 2.5, broad: 1.3, at: 0.3, loops: 6, hook: 0.3 },
      { way: -0.78, long: 1.9, broad: 1.02, at: 0, loops: 5, hook: -0.2 },
    ];
    for (const side of [1, -1])
      for (const { way, long, broad, at, loops, hook } of wings) {
        const c = cos(way),
          d = sin(way),
          fold = flap * (at ? 1 : 0.86) + 0.05 * press;
        for (let i = 0; i < loops; i++) {
          to.dye(k, i === loops - 2 ? 0.45 : 0, clamp(0.02 + (0.2 + (at ? 0 : 0.06)) * i));
          const size = (i + 1) / loops,
            v = a[k],
            band = 0.5 / loops;
          const seat = (u, scale, p) => {
            // A drop shape: narrow where it is tied, broad at the tip.
            const q = 0.5 - 0.5 * cos(u);
            const along = long * scale * q * (1 + 0.05 * v[0]),
              over = broad * scale * sin(u) * (0.25 + 0.75 * q) + hook * along * along * 0.16;
            const x = 0.06 + along * c - over * d,
              y = at + along * d + over * c;
            const far = x,
              curl = 0.1 * sin(2.2 * x - g + 0.6) * x * 0.5;
            const e = fold + 0.1 * far * 0.3;
            return put(p, side * far * cos(e), y, far * sin(e) + curl, 1);
          };
          const p1 = [0, 0, 0],
            p2 = [0, 0, 0];
          hang(to, k, (q, p, w) => {
            const u = TAU * q;
            const inner = seat(u, max(0.02, size - 1.72 * band), p1),
              outer = seat(u, size, p2);
            for (let j = 0; j < 3; j++) {
              p[j] = 0.5 * (inner[j] + outer[j]);
              w[j] = 0.5 * (outer[j] - inner[j]);
            }
          });
          k++;
        }
      }
    for (const side of [1, -1]) {
      hang(to, k++, (q, p, w) => {
        const curl = 3.6 * q * q,
          o = out([
            side * (0.05 + 0.62 * q + 0.1 * sin(curl) * q),
            0.56 + 0.95 * q - 0.2 * q * q * curl * 0.3,
            0.12 * q,
          ]);
        Object.assign(p, o);
        const wide = 0.034 + 0.03 * smooth(0.75, 1, q);
        Object.assign(w, turn([wide * 0.8, -side * wide * 0.5, 0]));
      });
    }
    // Two loose ends, as every bow has.
    for (const side of [1, -1])
      for (const n of [0, 1])
        hang(to, k++, (q, p, w) => {
          const wave = sin(6 * q - 3 * t + n + side);
          const o = out([
            side * (0.05 + (0.35 + 0.3 * n) * q + 0.14 * wave * q),
            -0.3 - (1.5 - 0.35 * n) * q,
            0.18 * wave * q - 0.1 * q,
          ]);
          Object.assign(p, o);
          const wide = 0.12 * smooth(0, 0.1, q);
          Object.assign(w, turn([wide * cos(wave), 0.03 * side, wide * sin(wave)]));
        });
    rest(to, k, s);
    const centre = [x0, y0, z0];
    return { lantern: out([0, 0.1, 0.1]), centre, radius: 2.75 };
  }
}

// One peel is wound into a woman's head, larger than the stage. It is wound
// once, in the wings, and only turned after that.
const skull = [
  // height, half width, to the front, to the back
  [-1.95, 1.25, 0.62, 0.72],
  [-1.72, 0.86, 0.5, 0.62],
  [-1.45, 0.46, 0.38, 0.47],
  [-1.15, 0.41, 0.4, 0.47],
  [-0.98, 0.42, 0.58, 0.52],
  [-0.83, 0.38, 0.84, 0.6],
  [-0.66, 0.5, 0.86, 0.74],
  [-0.4, 0.63, 0.85, 0.88],
  [-0.05, 0.73, 0.86, 0.98],
  [0.3, 0.76, 0.86, 1.06],
  [0.65, 0.76, 0.85, 1.08],
  [0.95, 0.66, 0.68, 0.97],
  [1.18, 0.46, 0.44, 0.7],
  [1.33, 0.02, 0.02, 0.02],
];
function headAt(v, angle, out) {
  const y = mix(-1.95, 1.33, v);
  let i = 0;
  while (i < skull.length - 2 && skull[i + 1][0] < y) i++;
  const p = skull[i],
    q = skull[i + 1],
    u = clamp((y - p[0]) / (q[0] - p[0])),
    e = u * u * (3 - 2 * u);
  const s = sin(angle),
    x = mix(p[1], q[1], e) * cos(angle);
  let z = s * (s > 0 ? mix(p[2], q[2], e) : mix(p[3], q[3], e));
  if (s > 0.2 && y > -1 && y < 0.9) {
    const n = smooth(0.42, 0.24, y) * smooth(-0.16, -0.06, y),
      face = smooth(0.2, 0.7, s),
      ax = Math.abs(x);
    let bump =
      0.3 * bell(x / (0.075 + 0.05 * smooth(0.3, -0.05, y))) * n * mix(0.35, 1, smooth(0.36, -0.03, y));
    bump += 0.075 * bell((ax - 0.1) / 0.055) * bell((y + 0.05) / 0.06);
    bump -= 0.15 * bell((ax - 0.3) / 0.17) * bell((y - 0.22) / 0.13);
    bump += 0.1 * bell((ax - 0.31) / 0.12) * bell((y - 0.19) / 0.062);
    bump += 0.05 * bell((ax - 0.28) / 0.24) * bell((y - 0.41) / 0.055);
    const mouth = bell(x / 0.21);
    bump += 0.085 * mouth * bell((y + 0.345) / 0.052) + 0.1 * bell(x / 0.17) * bell((y + 0.47) / 0.058);
    bump -=
      0.055 * bell(x / 0.24) * bell((y + 0.405) / 0.02) + 0.03 * bell(x / 0.2) * bell((y + 0.58) / 0.06);
    bump += 0.045 * bell((ax - 0.42) / 0.16) * bell((y + 0.1) / 0.17);
    z += face * bump;
  }
  out[0] = x;
  out[1] = y;
  out[2] = z;
}
const bands = 6;
export const FACE = 1.72;
export class Face {
  constructor(design) {
    this.hand = design[4] < 0 ? -1 : 1;
    this.peel = {
      at: new Float32Array(bands * steps * 3),
      wide: new Float32Array(bands * steps * 3),
      round: [],
      part: [],
    };
    this.kept = 0;
    this.gap = new Spring([1], 20);
  }
  // The face is where most of the steps go, for it has the most to tell.
  prepare() {
    if (this.kept === bands) return true;
    const even = (v, angle, out) => headAt(v, angle - 0.62 * cos(angle), out);
    wind(this.peel, this.kept, even, {
      turns: 3.4,
      till: 0.885,
      phase: (TAU * this.kept) / bands,
      starts: bands,
      cover: 0.86,
    });
    return ++this.kept === bands;
  }
  step(dt, { hit }) {
    this.gap.step(dt, [1 - 0.5 * hit]);
  }
  draw(to, s) {
    while (!this.prepare());
    const { t, f, press } = s;
    const wide = this.gap.read(f)[0],
      size = FACE,
      y0 = 2.38 + 0.05 * sin(0.7 * t),
      yaw = this.hand * (0.4 + 0.26 * sin(0.42 * t + 1)),
      cy = cos(yaw),
      sy = sin(yaw),
      n = bands * steps;
    for (let i = 0; i < n; i++) {
      const o = 3 * i,
        [x, y, z] = [this.peel.at[o], this.peel.at[o + 1], this.peel.at[o + 2]],
        [p, q, r] = [this.peel.wide[o], this.peel.wide[o + 1], this.peel.wide[o + 2]];
      const far = 1 + 0.05 * press * sin(5 * y - 6 * t);
      to.at[o] = size * far * (x * cy + z * sy);
      to.at[o + 1] = y0 + size * y;
      to.at[o + 2] = size * far * (z * cy - x * sy) - 0.8;
      to.wide[o] = size * wide * (p * cy + r * sy);
      to.wide[o + 1] = size * wide * q;
      to.wide[o + 2] = size * wide * (r * cy - p * sy);
    }
    for (let k = 0; k < bands; k++) {
      to.round[k] = to.part[k] = 1;
      to.dye(k, 1, 0.5);
    }
    let k = bands;
    // Hair, combed back from the forehead over the skull and into the wind.
    const locks = 21;
    for (let i = 0; i < locks; i++, k++) {
      const roll = (i / (locks - 1) - 0.5) * 3.3,
        cr = cos(roll),
        sr = sin(roll),
        start = 1.06 - 0.62 * Math.abs(roll / 1.65) ** 3,
        long = 4.4 + 1.5 * sin(i * 2.4);
      to.dye(k, 0, 0.5 + 0.45 * sin(i * 0.9));
      hang(to, k, (q, p, w) => {
        const on = min(1, q / 0.34),
          free = max(0, (q - 0.3) / 0.7),
          a = start - (start + 1.35 - 0.2 * Math.abs(roll)) * on;
        const dy = cr * cos(a),
          dz = cr * sin(a);
        const x = 0.84 * sr,
          y = 0.27 + 1.12 * dy,
          z = (dz > 0 ? 0.88 : 1.13) * dz,
          wave = sin(5 * free - 2.1 * t + i * 0.8);
        p[0] = size * (x * cy + z * sy) - this.hand * long * free * 0.92 + 0.2 * wave * free;
        p[1] = max(
          0.1,
          y0 + size * y + 1.05 * sin(1.9 * free + 0.06 * i) * free - 1.1 * free * free + 0.45 * wave * free
        );
        p[2] = size * (z * cy - x * sy) - 0.8 - 1.1 * free + 0.3 * free * cos(4 * free - 1.7 * t + i);
        const loose = smooth(0, 0.5, free),
          tight = 0.165 * smooth(0, 0.05, q) * (1 - loose),
          broad = 0.25 * loose * (1 - 0.6 * free * free);
        const u = -0.84 * cr,
          v = 1.12 * sr * cos(a),
          h = sr * sin(a);
        w[0] = tight * (u * cy + h * sy) + 0.25 * broad;
        w[1] = tight * v + broad * cos(0.9 * wave);
        w[2] = tight * (h * cy - u * sy) + broad * sin(0.9 * wave + 0.3);
      });
    }
    rest(to, k, s);
    const centre = [0, y0, -0.8];
    return { lantern: [0, y0 + 0.2, -1.1], centre, radius: 2.25, face: [yaw, y0, size] };
  }
}
