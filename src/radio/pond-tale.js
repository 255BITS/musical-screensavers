import { clamp, mix, smooth, TAU } from '../random.js';
import { follow, giveWay, overtake, round, vaulting } from './pond-presence.js';

// What the two koi do. They circle, and close into yin and yang: the middle
// line of either half of that sign is exactly half an ellipse, and a fish can
// lie along it. Then they swim up the stream to the falls. The one that clears
// them is a dragon. It winds round the reflection of the moon, dives into it
// and is a koi again, in the next pond up the hill.
export const knots = 64;
export const fry = 36;
export const reach = 1.3;
export const land = { half: 2.15, lip: 13, rise: 4, step: 24 };
const { half: R, lip, rise, step } = land;
const deep = 0.42;
const slow = -Math.PI / 2;

// One half of the sign, head first, for a fish that swims anticlockwise.
// Every knot has a place, the way to the tail and half of the width there.
const comma = (() => {
  const b = R * Math.SQRT1_2,
    a = 0.75 * R,
    n = 600;
  const arc = [0];
  const at = (f) => [b * Math.sin(f), -R / 4 + a * Math.cos(f)];
  for (let i = 1; i <= n; i++) {
    const [x, y] = at((Math.PI * i) / n),
      [u, v] = at((Math.PI * (i - 1)) / n);
    arc.push(arc[i - 1] + Math.hypot(x - u, y - v));
  }
  const length = R / 2 + arc[n];
  const list = [];
  for (let k = 0, j = 0; k < knots; k++) {
    const d = (length * reach * k) / (knots - 1) - R / 2;
    if (d <= 0) list.push([d, R / 2, 1, 0, Math.sqrt(Math.max(0, (R * R) / 4 - d * d))]);
    else if (d < arc[n]) {
      while (arc[j + 1] < d) j++;
      const f = (Math.PI * (j + (d - arc[j]) / (arc[j + 1] - arc[j]))) / n;
      const [x, y] = at(f);
      let u = b * Math.cos(f),
        v = -a * Math.sin(f);
      const l = Math.hypot(u, v);
      u /= l;
      v /= l;
      // Circles along the line touch their envelope a little to the side.
      const w = R - Math.hypot(x, y),
        dw = -(x * u + y * v) / Math.hypot(x, y);
      list.push([x - w * dw * u, y - w * dw * v, u, v, w * Math.sqrt(Math.max(0, 1 - dw * dw))]);
    } else {
      const f = slow - (d - arc[n]) / R;
      list.push([R * Math.cos(f), R * Math.sin(f), Math.sin(f), -Math.cos(f), 0]);
    }
  }
  return { list, length };
})();
const nose = Math.atan2(R / 2, -R / 2);

// Half the width of a koi of length 1, and of the dragon.
const girth = (s) =>
  s > 1
    ? 0.018
    : 0.116 *
        Math.sqrt(1 - (1 - Math.min(1, s / 0.17)) ** 2) *
        (0.8 + 0.2 * smooth(0.06, 0.34, s)) *
        (1 - 0.83 * smooth(0.36, 1.03, s)) +
      0.001;
const coil = (s) =>
  0.49 *
    (0.72 + 0.28 * smooth(0, 0.24, s)) *
    Math.max(0, 1 - s) ** 0.62 *
    (0.5 + 0.5 * smooth(-0.02, 0.05, s)) +
  0.03 * (1 - clamp(s - 0.9));

export const surface = (y) => (y > lip ? rise : 0);
// The eight trigrams, clockwise from heaven, each from the inside out.
const trigrams = ['111', '011', '010', '001', '000', '100', '101', '110'];
const slots = [[], []];
trigrams.forEach((bits, k) =>
  [...bits].forEach((bit, j) => {
    const r = R + 0.46 + 0.29 * j,
      a = TAU / 4 - (k * TAU) / 8;
    if (bit === '1') slots[0].push([r, a, 0]);
    else slots[1].push([r, a, -0.265], [r, a, 0.265]);
  }),
);
const places = [...slots[0], ...slots[1]];

export const misc = {
  x: 0,
  y: 1,
  z: 2,
  high: 3,
  tilt: 4,
  wheel: 5,
  sign: 6,
  hour: 7,
  moon: 8,
  fish: 9,
  grow: 11,
  ring: 13,
  glass: 14,
  ringed: 15,
};
const spineSize = 2 * knots * 8,
  frySize = fry * 8,
  size = spineSize + frySize + 16;

// Before a great moment the two close into one tight ring round the moon, and
// on the stroke they leap: apart, across each other, or twisting up together.
const ring = 1.9; // its radius: two koi head to tail close it
const atHome = (o) => o.mode === 'orbit' && o.grow === 0;
class Leap {
  constructor() {
    this.coil = this.weight = this.power = this.struck = this.angle = this.x = this.y = 0;
    this.wish = 0; // the same, also while they are away on the falls or as dragons
    this.age = this.flung = 9;
    this.seen = false;
    // The kind of leap, the returns and grand: of the coming and the paid.
    this.way = [0, 0, false];
    this.next = [0, 0, false];
    this.at = [0, 0, 0];
  }
  step(dt, f, fish, hand) {
    this.age += dt;
    this.flung += dt;
    // Only two koi at home can make a ring.
    const home = atHome(fish[0]) && atHome(fish[1]);
    let hit = false;
    if (f.struck !== this.struck) {
      this.struck = f.struck;
      if (this.wish > 0.2) this.flung = 0;
      if (this.coil > 0.2) {
        hit = true;
        this.age = 0;
        this.power = Math.min(1, 1.15 * this.coil) * (f.calm ? 0.3 : 1);
        for (let i = 0; i < 3; i++) this.way[i] = this.next[i];
      }
      this.seen = false;
    }
    let want = 0;
    if (f.until < 5) {
      // Seen too late, they only stir.
      if (!this.seen) this.weight = smooth(0.8, 2.4, f.until);
      this.seen = true;
      this.next[0] = f.pick('koi', 3);
      this.next[1] = f.times;
      this.next[2] = f.grand;
      want = this.weight * smooth(5, 1.4, f.until);
    } else this.seen = false;
    // In a silence they hang there.
    want = Math.max(want, 0.6 * f.pause[0], 0.75 * f.pause[1], 0.12 * f.pause[3]);
    const before = this.coil,
      down = (this.flung < 0.3 ? 9 : 0.8) * dt,
      up = 1.2 * dt;
    this.wish += clamp(want - this.wish, -down, up);
    this.coil += clamp((home ? want : 0) - this.coil, -down, up);
    if (this.hold() === 0 && this.age > 3) this.power = 0;
    // The ring is closed where the two are when it begins.
    const [a, b] = fish,
      x = 0.5 * (a.x + b.x),
      y = a.mode === 'orbit' && b.mode === 'orbit' ? 0.5 * (a.home + b.home) : 0.5 * (a.y + b.y);
    if (before < 0.01 && this.hold() < 0.01) {
      this.x = a.mode === 'orbit' ? 0 : x;
      this.y = y;
      this.angle = Math.atan2(a.y - y, a.x - this.x);
    }
    this.angle += hand * dt * (0.6 + 1.9 * this.coil) * (1 - 0.85 * f.pause[1]);
    return hit;
  }
  get jumps() {
    return this.way[1] > 0 ? 2 : 1;
  }
  // As a dragon it draws in round the moon, and then swings wide.
  swing() {
    const a = this.flung;
    return 1 - 0.45 * this.wish + 0.4 * smooth(0, 0.2, a) * (1 - smooth(1.2, 3, a));
  }
  // They stay in the leap until it is over.
  hold() {
    const long = 0.5 + 1.7 * this.jumps;
    return this.power * (1 - smooth(long, long + 1.5, this.age));
  }
  weightNow() {
    return Math.max(smooth(0, 1, this.coil), this.hold());
  }
  // Where the part of fish k that is s of its length from the nose is.
  place(k, s, long, hand) {
    let r = ring,
      a = this.angle + k * Math.PI,
      z = -0.12;
    const t = this.power && this.hold() > 0 ? (this.age - 0.28 * s) / 1.6 : 0;
    if (t > 0) {
      const p = Math.min(this.jumps, t),
        arc = p < this.jumps ? Math.abs(Math.sin(Math.PI * p)) : 0,
        go = smooth(0, this.jumps, p),
        // Two dragons need room: they always part.
        kind = this.way[2] ? 0 : this.way[0];
      if (kind === 1) {
        // Each vaults to the other's side.
        a += hand * Math.PI * go * (this.power > 0.7);
        z += 3.2 * this.power * arc;
      } else if (kind === 2) {
        a += hand * TAU * go * (this.power > 0.7);
        z += 4 * this.power * arc;
      } else {
        r += (this.way[2] ? 1.7 : 1.9) * this.power * go;
        z += 3.2 * this.power * arc;
      }
      // Where they change places one goes over, the other under and inside: each
      // is longer than half the ring. Neither goes wide, out of the picture.
      if (kind) {
        const aside = this.power * smooth(0, 0.2, p) * (1 - smooth(this.jumps - 0.2, this.jumps, p));
        r += (k ? -0.85 : 0.15) * aside;
        z += (k ? -0.75 : -0.1) * aside;
      }
    }
    // The body trails the head by its own length, however wide the way is.
    a -= (hand * s * long) / r;
    const out = this.at;
    out[0] = this.x + r * Math.cos(a);
    out[1] = this.y + r * Math.sin(a);
    out[2] = z;
    return out;
  }
}

export class Tale {
  constructor(rng, design, group, still) {
    this.rng = rng;
    this.still = still;
    this.hand = group.direction;
    // Where a nose is on the sign, and which way it points.
    this.tip = this.hand > 0 ? nose : Math.PI - nose;
    this.ahead = this.hand > 0 ? Math.PI : 0;
    this.now = new Float32Array(size);
    this.last = new Float32Array(size);
    this.drops = Array.from({ length: 10 }, () => [0, 0, -99, 0]);
    this.splash = [
      [0, 0, 0, -99],
      [0, 0, 0, -99],
    ];
    this.leap = new Leap();
    this.thin = [0, 0];
    this.swung = new Float32Array(2 * knots).fill(NaN);
    this.level = 0;
    this.time = 0;
    this.drop = 0;
    this.act = 'meet';
    this.age = 0;
    this.long = 5.5;
    this.wheel = rng() * TAU;
    this.kick = 0;
    this.sign = 0;
    this.ring = rng() * TAU;
    this.hour = 0.12 + 0.12 * design[7];
    this.oval = [3.5 + 0.35 * design[5], 2.35 + 0.2 * design[11]];
    this.side = design[8] > 0 ? 1 : -1;
    this.hero = 0;
    this.camera = { x: 0, y: 0, z: 0, high: 11.4, tilt: 0.1 };
    this.pull = { x: 0, y: 0, z: 0, high: 0, tilt: 0 };
    this.fish = [0, 1].map((k) => {
      const a = this.wheel + this.tip + k * Math.PI;
      const x = this.oval[0] * Math.cos(a),
        y = this.oval[1] * Math.sin(a);
      return {
        k,
        x,
        y,
        z: -deep,
        h: a + (this.hand * Math.PI) / 2,
        v: 1.5,
        home: 0,
        mode: 'orbit',
        size: 4.9,
        grow: 0,
        stroke: 9 * rng(),
        beat: 0,
        u: 0,
        trail: [[x, y, -deep]],
      };
    });
    this.small = Array.from({ length: fry }, (_, i) => {
      const a = TAU * rng();
      return {
        x: 5 * Math.cos(a),
        y: 3 * Math.sin(a),
        z: -0.6,
        u: 0,
        v: 0,
        h: a,
        hop: -1,
        stroke: 9 * rng(),
        dx: rng() - 0.5,
        dy: rng() - 0.5,
        shoal: i % 3,
        place: places[i],
      };
    });
    // Begin in the middle of a turn, with a wake behind every fish.
    const quiet = { level: 0, justBeat: false, pulse: 0 };
    for (let i = 0; i < 180; i++) {
      this.age = 0;
      this.step(1 / 30, { air: quiet, pose: design, rare: false });
    }
    this.last.set(this.now);
  }
  ripple(x, y, force) {
    this.drops[this.drop++ % this.drops.length] = [x, y, this.time, force];
  }
  // thin: a leap throws spray, not a boil of foam.
  crash(k, x, y, thin = 0) {
    this.thin[k] = thin;
    this.splash[k] = [x, y, surface(y), this.time];
    this.ripple(x, y, 2.2);
  }
  enter(act, long) {
    this.act = act;
    this.age = 0;
    this.long = long;
  }
  step(dt, { air, pose, rare, foresight, activity = 0 }) {
    const { leap } = this;
    if (this.still) dt *= 0.7;
    this.last.set(this.now);
    this.time += dt;
    this.age += dt;
    const { age, long } = this;
    const beat = air.justBeat ? 0.6 + 0.6 * air.pulse : 0;
    this.kick = Math.max(this.kick * Math.exp(-3.2 * dt), 1.1 * beat);
    const peak = air.level > 0.3 && beat > 0;
    if (rare && activity > 0.5) this.rare = true;
    switch (this.act) {
      case 'meet':
        this.hour += (0.14 - this.hour) * -Math.expm1(-dt * 0.5);
        // They stay while a great moment is coming.
        if (leap.weightNow() < 0.05 && (age > (this.rare ? 0.45 : 1) * long || (peak && age > 0.7 * long)))
          this.enter('wheel', this.rare ? 8 : 14.5);
        break;
      case 'wheel':
        this.sign = smooth(0, 2.9, age) * (1 - smooth(long - 1.7, long, age));
        this.hour += (0.3 - this.hour) * dt * 0.4;
        if (age > long && leap.weightNow() < 0.05) {
          this.sign = 0;
          // Finish unwinding either way. Quiet fish circle the pond again.
          // Once they actually head upstream, let them clear the falls and land.
          if (activity < 0.5) {
            this.rare = false;
            this.enter('meet', 7.5);
            break;
          }
          const up = (f) => Math.sin(f.h);
          this.hero = up(this.fish[0]) > up(this.fish[1]) ? 0 : 1;
          for (const f of this.fish) f.mode = 'swim';
          this.enter('stream', 99);
        }
        break;
      case 'stream':
        this.hour += (0.62 - this.hour) * dt * 0.35;
        break;
      case 'fly':
        this.hour += (1 - this.hour) * dt * 0.7;
        if (age > long) {
          for (const f of this.fish) if (f.grow > 0) f.mode = 'dive';
          this.enter('dive', 99);
        }
        break;
      case 'dive':
        this.hour += (0.8 - this.hour) * dt * 0.3;
        if (this.fish.every((f) => f.mode === 'orbit' && f.grow === 0 && f.size < 5) || age > 14)
          this.climb();
    }
    this.wheel += this.hand * dt * (mix(0.27, 0.44, activity) + 0.75 * this.kick * (0.35 + 0.65 * this.sign));
    this.ring -= this.hand * dt * (0.07 + 0.2 * this.kick);
    if (foresight) {
      // A ring of rings where they sat, and two columns of water.
      if (leap.step(dt, foresight, this.fish, this.hand)) {
        for (let i = 0; i < 8; i++) {
          const a = leap.angle + (i * TAU) / 8;
          this.ripple(leap.x + ring * Math.cos(a), leap.y + ring * Math.sin(a), 1.7);
        }
        for (let k = 0; k < 2; k++) {
          const [x, y] = leap.place(k, 0, 4.9, this.hand);
          this.crash(k, x, y, 1);
        }
        leap.splashes = leap.jumps;
      }
      if (leap.flung === 0 && !(leap.age < dt)) {
        // They are away: a ring of rings on the upper pond, or where they are.
        const upper = this.act === 'fly' || this.act === 'dive',
          x = upper ? 0 : leap.x,
          y = upper ? step : this.fish[this.hero].y;
        for (let i = 0; i < 8; i++) this.ripple(x + 3 * Math.cos((i * TAU) / 8), y + 3 * Math.sin((i * TAU) / 8), 2);
      }
      // And rings again where they come down.
      if (leap.splashes && leap.age > 1.6 * (1 + leap.jumps - leap.splashes)) {
        leap.splashes--;
        for (let k = 0; k < 2; k++) {
          const [x, y] = leap.place(k, 0, 4.9, this.hand);
          this.ripple(x, y, 2.4);
        }
      }
    }
    // While the ring holds them, where they swim is where the ring has them, so
    // that they leave it from there and not from across the pond.
    if (leap.weightNow() > 0.97 && this.fish.every(atHome)) follow(this);
    for (const f of this.fish) this.swim(f, dt, beat, pose);
    this.shoal(dt, beat);
    this.film(dt, pose);
    this.write();
  }
  // The upper pond becomes the lower one. Nothing on the screen moves.
  climb() {
    this.level++;
    const down = (f) => {
      f.y -= step;
      f.z -= rise;
    };
    this.leap.y -= step;
    for (const f of this.fish) {
      down(f);
      f.home = 0;
      for (const p of f.trail) {
        p[1] -= step;
        p[2] -= rise;
      }
      f.grow = 0;
    }
    this.small.forEach(down);
    for (const s of this.small) {
      s.y0 -= step;
      s.y1 -= step;
    }
    for (const d of this.drops) d[1] -= step;
    for (const s of this.splash) {
      s[1] -= step;
      s[2] -= rise;
    }
    down(this.camera);
    // The frame between two steps must not see the jump.
    this.write();
    this.last.set(this.now);
    this.side = this.rng() > 0.5 ? 1 : -1;
    this.rare = false;
    this.enter('meet', 6.5);
  }
  chase(f, x, y, z, speed, agile, dt) {
    const want = Math.atan2(y - f.y, x - f.x);
    let turn = (want - f.h) % TAU;
    if (turn > Math.PI) turn -= TAU;
    if (turn < -Math.PI) turn += TAU;
    f.h += clamp(3 * turn, -agile, agile) * dt;
    f.v += (speed - f.v) * -Math.expm1(-dt * 2);
    const go = f.v * (1 + 0.5 * f.beat) * dt;
    f.x += Math.cos(f.h) * go;
    f.y += Math.sin(f.h) * go;
    f.z += (z - f.z) * -Math.expm1(-dt * 1.6);
    return Math.hypot(x - f.x, y - f.y);
  }
  swim(f, dt, beat, pose) {
    const { hand } = this;
    f.beat = Math.max(f.beat * Math.exp(-3 * dt), beat);
    f.stroke += dt * (2.2 + 0.9 * f.v + 5 * f.beat);
    const low = surface(f.y) - deep;
    const phase = this.wheel + f.k * Math.PI;
    if (f.mode === 'orbit') {
      const a = phase + this.tip + hand * 0.5;
      const [w, h] = this.oval;
      const x = (w + 0.25 * pose[4]) * Math.cos(a),
        y = f.home + (h + 0.2 * pose[6]) * Math.sin(a);
      const far = Math.hypot(x - f.x, y - f.y);
      this.chase(f, x, y, low, clamp(1.05 * far, 0.8, 3.4), 2.2, dt);
      if (this.sign > 0) {
        const n = phase + this.tip,
          r = R * Math.SQRT1_2;
        f.x = mix(f.x, r * Math.cos(n), this.sign);
        f.y = mix(f.y, r * Math.sin(n), this.sign);
        if (this.sign > 0.4) f.h = phase + this.ahead;
      }
      if (f.size > 5) {
        f.size += (4.9 - f.size) * -Math.expm1(-dt * 1.5) - 0.8 * dt;
        f.size = Math.max(4.9, f.size);
      }
      const z = Math.max(...this.heights(f));
      if (f.grow > 0 && f.size <= 5 && z < surface(f.y)) f.grow = 0;
    } else if (f.mode === 'swim') {
      const lead = f.k === this.hero;
      // When both will go up they keep further apart: they leap side by side.
      const x = this.side * (lead ? 0.7 : -0.9) * (this.rare ? 1.7 : 1),
        goal = lip - 2.7;
      const pool = f.y > goal - 1.6;
      const y = Math.min(goal, f.y + 2.4);
      this.chase(
        f,
        x + (this.rare ? 0.2 : 0.5) * Math.sin(1.1 * this.time + 3 * f.k),
        pool ? goal + 0.6 : y,
        low,
        pool ? 0.8 : lead ? 3 : 2.7,
        2.6,
        dt,
      );
      f.wait = pool ? (f.wait ?? 0) + dt : 0;
      const ready = lead || this.act === 'fly';
      if (pool && ready && (f.wait > 1.3 || (beat && f.wait > 0.25))) {
        f.mode = 'leap';
        f.u = 0;
        f.from = [f.x, f.y];
        this.crash(f.k, f.x, f.y + 0.3);
        if (lead) this.enter('fly', this.rare ? 15 : 13.5);
      }
    } else if (f.mode === 'leap') {
      const magic = f.k === this.hero || this.rare;
      f.u = Math.min(1, f.u + dt / 2.1);
      const u = f.u,
        q = 1 - u,
        x = this.rare
          ? mix(f.from[0], this.side * (f.k === this.hero ? 1.1 : -1.3), smooth(0, 0.35, u))
          : f.from[0] * (1 - 0.6 * u);
      const curve = (a, b, c, d) => q * q * q * a + 3 * q * q * u * b + 3 * q * u * u * c + u * u * u * d;
      f.y = curve(f.from[1], lip - 1.1, lip + 0.4, lip + 4.6);
      f.z = curve(-deep, 4.2, rise + 5, magic ? rise + 1.7 : rise - deep);
      f.x = x;
      f.h = Math.PI / 2;
      f.v = 3.4;
      if (magic) f.grow = Math.max(f.grow, smooth(0.3, 1, u));
      if (u === 1) {
        f.mode = magic ? 'fly' : 'orbit';
        f.home = step;
        if (!magic) this.crash(f.k, f.x, f.y);
        f.a = Math.atan2(f.y - step, f.x);
      }
    } else if (f.mode === 'fly') {
      // Round the moon in waves, always a little behind its aim.
      const way = this.rare ? hand : this.side;
      const long = this.rare ? 11.5 : 15;
      f.size += (long - f.size) * -Math.expm1(-dt * 0.75);
      const aim = () => {
        const r =
          this.leap.swing() * ((this.rare ? 3.05 : 3.0) + (this.rare ? 0.55 : 0.95) * Math.sin((this.rare ? 4 : 3) * f.a));
        return [1.42 * r * Math.cos(f.a), step + r * Math.sin(f.a)];
      };
      // Two of them keep the moon between them.
      const pair = this.rare && f.k !== this.hero;
      if (pair) f.a = this.fish[this.hero].a + Math.PI;
      let [x, y] = aim();
      for (let i = 0; !pair && i < 12 && Math.hypot(x - f.x, y - f.y) < 1.5; i++) {
        f.a += way * 0.06;
        [x, y] = aim();
      }
      this.chase(
        f,
        x,
        y,
        rise + 1.5 + 0.45 * Math.sin(1.2 * this.time + 2 * f.k),
        pair ? clamp(2.4 * Math.hypot(x - f.x, y - f.y), 2.6, 6) : 3.7,
        3,
        dt,
      );
      // The second dragon crosses the first one by going over it.
      if (pair) overtake(this, f, this.fish[this.hero], dt);
    } else if (f.mode === 'dive') {
      const far = Math.hypot(f.x, f.y - step);
      const other = this.fish[1 - f.k];
      const turn = other.mode === 'dive' && other.grow > 0 && f.k !== this.hero;
      const near = !turn && far < 1.1;
      this.chase(f, 0, step, near ? rise - 2.2 : rise + 1.3, turn ? 2.6 : 4.6, turn ? 1.2 : 4.2, dt);
      if (near) f.z -= 2.2 * dt;
      if (f.z < rise - 0.1) {
        this.crash(f.k, f.x, f.y);
        f.mode = 'orbit';
        const a = Math.atan2(f.y - step + 0.8 * Math.sin(f.h), f.x + 0.8 * Math.cos(f.h));
        if (!this.fish.some((o) => o !== f && o.mode === 'orbit')) this.wheel = a - this.tip - f.k * Math.PI;
      }
    }
    f.trail.unshift([f.x, f.y, f.z]);
    let sum = 0;
    for (let i = 1; i < f.trail.length; i++) {
      const p = f.trail[i - 1],
        q = f.trail[i];
      sum += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (sum > 23) {
        f.trail.length = i + 1;
        break;
      }
    }
    if (beat && Math.abs(f.z - low) < 0.2 && this.sign < 0.5 && this.leap.coil < 0.2) this.ripple(f.x, f.y, 0.8 * beat);
  }
  heights(f) {
    const at = f.k * knots * 8;
    return [0, 12, 24, 36, 48].map((i) => this.now[at + 8 * i + 2]);
  }
  shoal(dt, beat) {
    const { act, age, time, rng } = this;
    const sign = act === 'wheel' && age > 1.6 && age < this.long - 2;
    const upper = act === 'fly' || act === 'dive';
    const calls = beat ? 3 : 0;
    for (let i = 0; i < calls; i++) {
      const s = this.small[Math.floor(rng() * fry)];
      if (!sign && s.hop < 0 && !(s.fly >= 0)) {
        s.hop = 0;
        this.ripple(s.x, s.y, 0.45);
      }
    }
    this.small.forEach((s, i) => {
      let x,
        y,
        h = null,
        pull = 2.4;
      const loop = 0.24 * time * (s.shoal === 1 ? -1 : 1) + (TAU * s.shoal) / 3;
      const cy = s.y > lip ? step : 0;
      if (sign) {
        const [r, a, off] = s.place;
        const q = a + this.ring;
        x = r * Math.cos(q) - off * Math.sin(q);
        y = r * Math.sin(q) + off * Math.cos(q);
        h = q + Math.PI / 2;
        pull = 5;
      } else if (act === 'stream' || (upper && cy === 0)) {
        const lead = this.fish[this.hero];
        x = 5.6 * s.dx * (1 - 0.35 * smooth(6, 11, s.y)) + 0.3 * Math.sin(time + i);
        y = Math.min(lip - 1 - 2.4 * (s.dy + 0.5), (upper ? lip : lead.y) - 0.9 + 5 * s.dy);
        pull = 1.6;
      } else {
        const wide = act === 'wheel' ? 1.25 : upper ? 1.1 : 1;
        x = wide * (5.1 * Math.cos(loop) + 2.1 * s.dx);
        y = cy + wide * (3.0 * Math.sin(loop) + 1.7 * s.dy);
      }
      // They go up after the koi, one behind another, over the falls.
      if (vaulting(this, s, i, dt)) return;
      // The fry make room, in a wide ring of their own.
      const out = this.leap.weightNow();
      if (out > 0) {
        const q = (i * TAU) / fry - this.leap.angle * 0.5;
        x = mix(x, this.leap.x + 4.3 * Math.cos(q), out);
        y = mix(y, this.leap.y + 3.7 * Math.sin(q), out);
        pull = mix(pull, 6, out);
        if (this.leap.age < dt && s.hop < 0) s.hop = 0;
      }
      s.u += (pull * (x - s.x) - 2.6 * s.u) * dt;
      s.v += (pull * (y - s.y) - 2.6 * s.v) * dt;
      if (!sign) giveWay(this, s, i < 12 ? 0.3 : 0.16, dt);
      const fast = Math.hypot(s.u, s.v),
        most = 4.2;
      if (fast > most) {
        s.u *= most / fast;
        s.v *= most / fast;
      }
      s.x += s.u * dt;
      s.y += s.v * dt;
      if (s.y > lip - 0.7 && s.y < lip + 2) s.y = lip - 0.7;
      const near = h === null ? 0 : 1 - smooth(0.05, 0.5, Math.hypot(x - s.x, y - s.y));
      const course = Math.atan2(s.v, s.u);
      const face = (want, rate) => {
        let d = (want - s.h) % TAU;
        if (d > Math.PI) d -= TAU;
        if (d < -Math.PI) d += TAU;
        s.h += d * -Math.expm1(-dt * rate);
      };
      if (near < 1 && fast > 0.12) face(course, 7 * (1 - near));
      // Either end will do for a line of a trigram.
      if (near) face(Math.cos(h - s.h) < 0 ? h + Math.PI : h, 7 * near);
      s.stroke += dt * (3 + 5 * fast);
      const low = surface(s.y) - (sign ? 0.16 : 0.62);
      if (s.hop >= 0) {
        s.hop += dt / 0.75;
        if (s.hop >= 1) {
          s.hop = -1;
          this.ripple(s.x, s.y, 0.6);
        }
      }
      const up = s.hop >= 0 ? 4 * s.hop * (1 - s.hop) * (act === 'stream' || upper ? 1.9 : 1.2) : 0;
      s.z += (low + up - s.z) * -Math.expm1(-dt * 14);
    });
  }
  film(dt, pose) {
    const { act, age, camera: c, pull, still } = this;
    const lead = this.fish[this.hero];
    let x = 0.2 * pose[4],
      y = 0.12 * pose[5],
      z = 0,
      high = 11.3 + 0.3 * pose[6],
      tilt = 0.1,
      rate = 1.3;
    const ringed = this.leap.weightNow();
    if (act === 'wheel') high = 9.55;
    else if (act === 'stream') {
      const k = smooth(4, 10, lead.y);
      x = 0.4 * lead.x;
      y = Math.min(lip - 0.6, lead.y + 1.4);
      z = 1.3 * k;
      tilt = mix(0.2, 0.95, k);
      high = mix(11, 11.5, k);
    } else if (act === 'fly' || act === 'dive') {
      // Stay with the leap, then rise until the whole pond is in the picture.
      const over = act === 'dive' ? 1 : smooth(1.9, 4.6, age);
      x = mix(0.5 * lead.x, 0, over);
      y = mix(clamp(lead.y - 0.6, lip - 0.6, step), step, over);
      z = mix(clamp(lead.z - 0.8, 1.3, rise), rise, over);
      tilt = mix(0.88, 0.1, over);
      high = mix(11.2, act === 'dive' ? 12.2 : 13.6, over);
      rate = mix(2.6, 1.3, over);
    }
    // Look at the ring, from a little to the side so that a leap has height.
    x = mix(x, this.leap.x, ringed);
    y = mix(y, this.leap.y, ringed);
    tilt = mix(tilt, 0.62, ringed);
    // Back a little, and after them, while they are in the air.
    const air = smooth(0, 0.8, this.leap.age) * this.leap.hold();
    // Further back when one passes over the other, so both stay in it.
    const room = this.leap.way[0] && !this.leap.way[2] ? 1 : 0;
    high = mix(high, 10.6 + (2.4 + 0.8 * room) * air, ringed);
    y += (1.7 + 0.5 * room) * air * ringed;
    rate = mix(rate, 2.2, ringed);
    if (still) tilt *= 0.45;
    const want = { x, y, z, high, tilt };
    for (const key in want) {
      pull[key] += ((want[key] - c[key]) * rate * rate - 2 * rate * pull[key]) * dt;
      c[key] += pull[key] * dt;
    }
  }
  write() {
    const { now, hand, leap } = this;
    const ringed = leap.weightNow(),
      sign = this.sign * (1 - ringed);
    const turn = Math.cos(this.wheel),
      lean = Math.sin(this.wheel);
    for (const f of this.fish) {
      const long = mix(f.size, comma.length, sign);
      const at = f.k * knots * 8;
      const face = f.k ? -1 : 1;
      let i = 0,
        walked = 0,
        gap = 0;
      const step_ = (long * reach) / (knots - 1);
      const flat = 1 - sign;
      for (let n = 0; n < knots; n++) {
        const s = (reach * n) / (knots - 1);
        const goal = n * step_;
        let p = f.trail[i],
          q = f.trail[i + 1] ?? p;
        gap = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        while (walked + gap < goal && i < f.trail.length - 2) {
          walked += gap;
          i++;
          p = f.trail[i];
          q = f.trail[i + 1];
          gap = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        }
        const k = gap ? Math.min(1.5, (goal - walked) / gap) : 0;
        let x = mix(p[0], q[0], k),
          y = mix(p[1], q[1], k),
          z = mix(p[2], q[2], k);
        const g = f.grow * smooth(-0.25, 0.3, z - surface(y));
        // Under way the whole back is under water; only the wake shows.
        z -= 0.18 * (1 - g) * (1 - smooth(-0.4, 0.2, z - surface(y))) * (1 - ringed) * (1 - sign);
        const o = at + n * 8;
        // Swim: the wave grows on its way to the tail.
        const dx = p[0] - q[0],
          dy = p[1] - q[1],
          l = Math.hypot(dx, dy) || 1;
        const wave =
          flat *
          (0.05 + 0.055 * f.beat) *
          (0.25 + 5 * s * s) *
          (1 - 0.6 * g) *
          Math.sin(f.stroke - 4.6 * s) *
          Math.min(1, long / 5);
        x += (-dy / l) * wave;
        y += (dx / l) * wave;
        let w = mix(girth(s) * Math.min(long, comma.length), coil(s), g);
        if (sign > 0) {
          const c = comma.list[n];
          // Two bodies in one circle, and not one disc: they breathe, flex and
          // keep a seam of black water between them.
          const stir = 0.42 * (0.05 + 0.05 * f.beat) * (0.3 + 5 * s * s) * Math.sin(f.stroke - 4.6 * s),
            drawn = 1 + 0.035 * Math.sin(0.9 * this.time + 0.8 * f.k - 2 * s);
          const cx = face * hand * (c[0] * drawn - c[3] * stir),
            cy = face * (c[1] * drawn + c[2] * stir);
          x = mix(x, cx * turn - cy * lean, sign);
          y = mix(y, cx * lean + cy * turn, sign);
          z = mix(z, -0.44, sign);
          w = mix(w, mix(1.08 * girth(s) * comma.length, c[4], 0.26), sign);
        }
        if (ringed > 0) {
          const to = leap.place(f.k, s, Math.min(long, 5), hand);
          const free = ringed * (1 - f.grow);
          [x, y] = round(this, f.k * knots + n, n, x, y, to, free);
          z = mix(z, to[2], free);
        } else this.swung[f.k * knots + n] = NaN;
        now[o] = x;
        now[o + 1] = y;
        now[o + 2] = z;
        now[o + 3] = w;
        now[o + 7] = g;
      }
      for (let n = 0; n < knots; n++) {
        const a = at + 8 * Math.max(0, n - 1),
          b = at + 8 * Math.min(knots - 1, n + 1),
          o = at + 8 * n;
        let x = now[a] - now[b],
          y = now[a + 1] - now[b + 1],
          z = now[a + 2] - now[b + 2];
        const l = Math.hypot(x, y, z) || 1;
        x /= l;
        y /= l;
        z /= l;
        if (sign > 0) {
          const c = comma.list[n];
          const cx = -face * hand * c[2],
            cy = -face * c[3];
          x = mix(x, cx * turn - cy * lean, sign);
          y = mix(y, cx * lean + cy * turn, sign);
          z *= 1 - sign;
        }
        now[o + 4] = x;
        now[o + 5] = y;
        now[o + 6] = z;
      }
    }
    this.small.forEach((s, i) => {
      const o = spineSize + 8 * i;
      now[o] = s.x;
      now[o + 1] = s.y;
      now[o + 2] = s.z;
      now[o + 3] = s.h;
      now[o + 4] = s.stroke;
    });
    const o = spineSize + frySize,
      c = this.camera;
    now[o] = c.x;
    now[o + 1] = c.y;
    now[o + 2] = c.z;
    now[o + 3] = c.high;
    now[o + 4] = c.tilt;
    now[o + misc.wheel] = this.wheel;
    now[o + misc.sign] = sign;
    now[o + misc.hour] = this.hour;
    now[o + misc.moon] = smooth(0.62, 0.93, this.hour);
    for (const f of this.fish) {
      now[o + misc.fish + f.k] = mix(f.size, comma.length, sign);
      now[o + misc.grow + f.k] = f.grow;
    }
    now[o + misc.ring] = this.ring;
    now[o + misc.glass] = smooth(0, 1, leap.coil);
    now[o + misc.ringed] = ringed;
  }
  // The state between the last two steps.
  read(fraction, spine, small) {
    const { now, last } = this;
    for (let i = 0; i < spineSize; i++) spine[i] = mix(last[i], now[i], fraction);
    for (let i = 0; i < frySize; i++) small[i] = mix(last[spineSize + i], now[spineSize + i], fraction);
    const o = spineSize + frySize;
    const at = (i) => mix(last[o + i], now[o + i], fraction);
    this.clock = this.time + (fraction - 1) / 30;
    return at;
  }
}
