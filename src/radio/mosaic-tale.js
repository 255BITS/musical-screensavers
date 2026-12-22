import { clamp, mix, shuffled, smooth, TAU } from '../random.js';
import { spots } from './mosaic-bug.js';

// What the ladybird and its seven pictures do. We begin so close to one of the
// spots that it is all there is; only then do we draw back.
const { sin, cos, hypot, min, max, floor, PI } = Math;
export const head = 7;
const beside = [
  [1, 6],
  [0, 2],
  [1, 3],
  [2, 4],
  [3, 5],
  [4, 6],
  [5, 0],
];
const scenes = ['near', 'far', 'follow', 'face', 'side', 'near', 'far', 'follow', 'side', 'face'];
const flight = 13;

const unit = (v) => {
  const l = hypot(...v) || 1;
  return v.map((x) => x / l);
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const blend = (a, b, k) => a.map((x, i) => mix(x, b[i], k));
// Upright on the head of the ladybird, facing whoever it faces.
const crown = { at: [0, 3.62, 2.12], X: [-1, 0, 0], Y: [0, 0, 1], n: [0, 1, 0] };
export const place = (i) => (i === head ? crown : spots[i]);

export class Tale {
  constructor(rng, design, still) {
    this.rng = rng;
    this.still = still;
    this.pace = still ? 0.55 : 1;
    this.hand = design[4] > 0 ? 1 : -1;
    this.steep = clamp(0.92 + 0.09 * design[6], 0.8, 1.04);
    this.beasts = shuffled([0, 1, 2, 3, 4, 5, 6], rng).map((spot, i) => ({
      i,
      from: spot,
      to: spot,
      hop: -1,
      spin: 0,
      hit: 0,
      look: 0,
      phase: 20 * rng(),
    }));
    this.turn = 0;
    this.spot = 1 + floor(6 * rng());
    this.t = this.age = this.way = this.beat = 0;
    this.speed = 0.6;
    this.open = this.high = this.lit = 0;
    this.act = this.before = { name: 'near', spot: this.spot };
    this.done = 0;
    this.rest = 0;
    this.waves = Array.from({ length: 4 }, () => [0, 0, 9, 9]);
    this.fresh = true;
  }
  at(spot) {
    return this.beasts.find((b) => b.to === spot);
  }
  jump(beast, to) {
    if (!beast || beast.hop >= 0) return false;
    beast.from = beast.to;
    beast.to = to;
    beast.hop = 0;
    this.rest = 0;
    return true;
  }
  trade(a, b) {
    const one = this.at(a),
      two = this.at(b);
    if (!one || !two || one.hop >= 0 || two.hop >= 0) return false;
    this.jump(one, b);
    this.jump(two, a);
    return true;
  }
  // Everybody moves on by one picture.
  round() {
    if (this.beasts.some((b) => b.hop >= 0 || b.to === head)) return;
    for (const b of this.beasts) this.jump(b, (b.to + (this.hand > 0 ? 1 : 6)) % 7);
  }
  wave(at) {
    const w = this.waves.pop();
    w[0] = at[0];
    w[1] = at[1];
    w[2] = at[2];
    w[3] = 0;
    this.waves.unshift(w);
  }
  enter(name) {
    this.act.end = this.age;
    this.before = this.act;
    if (name === 'near' || name === 'follow') {
      const free = [1, 2, 3, 5, 6, 4].filter((i) => i !== this.spot);
      this.spot = free[floor(free.length * this.rng())];
    }
    this.act = { name, spot: this.spot, side: this.rng() < 0.5 ? -1 : 1 };
    this.age = this.done = 0;
  }
  step(dt, { hit = 0, beat = false, rare = false } = {}) {
    const { act, pace } = this;
    this.t += dt * pace;
    this.age += dt * pace;
    this.rest += dt * pace;
    this.beat = beat ? 0 : this.beat + dt;
    this.speed += (0.55 + 0.5 * smooth(0.4, 0, this.beat) - this.speed) * min(1, 6 * dt);
    const flying = act.name === 'fly',
      age = this.age,
      go = beat || this.rest > 3.4;
    if (rare && !flying) this.enter('fly');
    this.way += dt * pace * (this.speed + (flying ? 13 * smooth(2.2, 4, age) * smooth(11, 9.4, age) : 0));
    this.open = flying ? smooth(1.3, 2.7, age) * smooth(11.6, 10.6, age) : max(0, this.open - dt);
    this.high = flying ? smooth(2, 4.6, age) * smooth(11, 8.9, age) : max(0, this.high - dt);
    if (act.name === 'near') {
      if (!this.done && age > 2.6 && go)
        this.done = +this.trade(this.spot, beside[this.spot][floor(2 * this.rng())]);
      if (age > (this.t < 9 ? 5.6 : 6.8)) this.next();
    } else if (act.name === 'follow') {
      if (this.done < 2 && age > 2.8 + 2.9 * this.done && go) {
        const [a, b] = beside[this.spot],
          to = a === act.last || (b !== act.last && this.rng() < 0.5) ? b : a;
        if (this.trade(this.spot, to)) {
          act.last = this.spot;
          act.moved = this.age;
          act.away = this.spot;
          this.spot = act.spot = to;
          this.done++;
        }
      }
      if (age > 9.6) this.next();
    } else if (act.name === 'far' || act.name === 'side') {
      if (age > 2.4 && this.done < 3 && this.rest > 2.1 && go) {
        this.round();
        this.done++;
      }
      if (age > (act.name === 'far' ? 11 : 9)) this.next();
    } else if (act.name === 'face') {
      const up = this.at(head);
      if (!this.done && age > 2.6 && go) this.done = +this.jump(this.at(0), head);
      if (this.done === 1 && age > 6.8 && go && up) this.done += +this.jump(up, 0);
      if (age > 9.4 && !up) this.next();
    } else {
      const up = this.at(head);
      if (!this.done && age > 0.3 && !up) this.done = +this.jump(this.at(0), head);
      if (age > flight - 1.2 && up) this.jump(up, 0);
      if (age > flight && !up) this.next();
    }
    for (const b of this.beasts) {
      if (b.hop >= 0) {
        b.hop += (dt * pace) / 0.85;
        if (b.hop >= 1) {
          b.hop = -1;
          b.from = b.to;
          b.hit = 1;
          if (b.to !== head) this.wave(place(b.to).at);
        }
      }
      b.hit *= Math.exp(-4 * dt);
      if (beat && b.hop < 0) b.hit = max(b.hit, 0.35 + 0.6 * hit * (0.6 + 0.4 * sin(b.i * 2.4 + this.t)));
      const want = sin(0.55 * this.t + 1.9 * b.i) > 0.2 ? 1 : -0.6;
      b.look += (want - b.look) * min(1, 3 * dt);
    }
    if (beat) this.lit = 0;
    this.lit += dt;
    for (const w of this.waves) w[3] += dt;
  }
  next() {
    this.enter(scenes[++this.turn % scenes.length]);
  }
  // Where the camera stands: what it looks at, from which way, how far, what is up.
  shot(act) {
    const { t, still, hand } = this,
      sway = still ? 0.3 : 1,
      away = act.side ?? hand,
      age = act === this.act ? this.age : act.end + this.age;
    if (act.name === 'near' || act.name === 'follow') {
      let s = place(act.spot);
      if (act.away !== undefined) {
        const from = place(act.away),
          k = smooth(0.05, 1.15, age - act.moved);
        s = {
          at: blend(from.at, s.at, k),
          X: blend(from.X, s.X, k),
          Y: blend(from.Y, s.Y, k),
          n: blend(from.n, s.n, k),
        };
        s.at = s.at.map((x, i) => x + 0.5 * sin(PI * k) * s.n[i]);
      }
      const lean = (this.turn ? 0.2 : 0.1) * sway,
        a = 0.31 * t;
      return {
        T: s.at,
        D: unit(s.n.map((x, i) => x + lean * (cos(a) * s.X[i] + (sin(a) - 0.7) * s.Y[i]))),
        R: (this.turn ? 2.5 : 2.1) + 0.12 * sin(0.4 * t),
        U: s.Y,
      };
    }
    const from = (yaw, up, R, T) => ({
      T,
      D: [sin(yaw) * cos(up), cos(yaw) * cos(up), sin(up)],
      R,
      U: [0, 0, 1],
    });
    if (act.name === 'face') return from(0.34 * hand * sin(0.3 * t), 0.3, 8.6, [0, 3, 1.55]);
    if (act.name === 'side') return from(away * (1.25 + 0.07 * sway * sin(0.3 * t)), 0.42, 12.4, [0, 0.4, 1]);
    if (act.name === 'fly') return from(hand * (0.3 + 0.22 * sin(0.35 * t)), 0.5, 18, [0, 0.8, 1.6]);
    // Slowly round from the side to the front.
    return from(
      away * (1.35 - 0.085 * sway * age),
      this.steep - 0.022 * age,
      12.6 + 0.12 * age,
      [0, 0.35, 0.9],
    );
  }
  camera() {
    const b = this.shot(this.act),
      k = smooth(0, 1, this.age / (this.act.name === 'fly' ? 2 : 2.7));
    if (k >= 1 || this.before === this.act) return b;
    const a = this.shot(this.before);
    return {
      T: blend(a.T, b.T, k),
      D: unit(blend(a.D, b.D, k)),
      R: a.R * (b.R / a.R) ** k + 1.6 * sin(PI * k) * (a.R < 4 && b.R < 4),
      U: unit(blend(a.U, b.U, k)),
    };
  }
  // The place of an animal on the shell or in the air, feet down on the screen.
  stand(b, U, dt) {
    const from = place(b.from),
      to = place(b.to),
      k = b.hop < 0 ? 1 : b.hop * b.hop * (3 - 2 * b.hop);
    let X = unit(blend(from.X, to.X, k));
    const n = unit(blend(from.n, to.n, k));
    let Y = unit(cross(n, X));
    X = cross(Y, n);
    const u = U[0] * X[0] + U[1] * X[1] + U[2] * X[2],
      v = U[0] * Y[0] + U[1] * Y[1] + U[2] * Y[2];
    const goal = b.to === head ? 0 : Math.atan2(-u, v);
    let d = goal - b.spin;
    d -= TAU * Math.round(d / TAU);
    b.spin += this.fresh ? d : clamp(d * 2.4 * dt, -2.6 * dt, 2.6 * dt);
    const c = cos(b.spin),
      s = sin(b.spin),
      lift = b.hop < 0 ? 0 : sin(PI * b.hop);
    const grown = 1 + 0.45 * mix(+(b.from === head), +(b.to === head), k),
      far = hypot(...from.at.map((x, i) => x - to.at[i]));
    return {
      at: blend(from.at, to.at, k),
      X: X.map((x, i) => grown * (c * x + s * Y[i])),
      Y: Y.map((y, i) => grown * (c * y - s * X[i])),
      n,
      lift: lift * (0.55 + 0.32 * far),
      flat:
        b.hop < 0
          ? +(b.to !== head)
          : 1 -
            smooth(0, 0.1, b.hop) * smooth(1, 0.9, b.hop) -
            (b.to === head ? smooth(0.5, 1, b.hop) : 0) -
            (b.from === head ? smooth(0.5, 0, b.hop) : 0),
      spot: b.hop < 0 ? b.to : b.hop < 0.1 ? b.from : b.hop > 0.9 ? b.to : -1,
      go: lift,
    };
  }
}

// Three feet stand while three step. Returns the four points of each limb.
export function legs(out, way, open, t) {
  const stride = 1.35;
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1,
      set = (k, x, y, z) => {
        out[i * 4 + k].set(x, y, z, 0);
      };
    if (i > 5) {
      const w = 0.16 * sin(1.7 * t + i) + 0.1 * sin(4.1 * t + 2 * i);
      set(0, side * 0.45, 4.15, 1.1);
      set(1, side * (0.8 + 0.2 * w), 4.45, 2.3 + 0.3 * w);
      set(2, side * (1.5 + 0.5 * w), 4.9 - 0.7 * open, 3 + 0.3 * w);
      set(3, side * (2.15 + w), 5.4 - 1.4 * open, 2.5 + 0.8 * w);
      continue;
    }
    const row = floor(i / 2),
      y = [2.35, 0.1, -1.75][row],
      phase = way / (2 * stride) + ((row + (side > 0 ? 1 : 0)) % 2) * 0.5,
      f = phase - floor(phase),
      down = f < 0.5,
      k = down ? 2 * f : smooth(0.5, 1, f);
    const foot = (down ? 0.5 - k : k - 0.5) * stride,
      up = down ? 0 : 0.55 * sin(PI * (2 * f - 1)),
      reach = [1.1, 0, -1.25][row];
    const tuck = open;
    const fx = mix(side * 5.15, side * 3.2, tuck),
      fy = mix(y + reach + foot, y - 0.7 + 0.12 * sin(5 * t + i), tuck),
      fz = mix(-0.55 + up, -1.3, tuck);
    set(0, side * 2.5, y * 0.93, 0.1);
    set(1, side * 3.9, mix(y, fy, 0.35), 0.75 + 0.35 * up - 0.5 * tuck);
    set(2, side * 4.6, mix(y, fy, 0.8), 0.35 + 0.8 * up - 1.1 * tuck);
    set(3, fx, fy, fz);
  }
  return out;
}
