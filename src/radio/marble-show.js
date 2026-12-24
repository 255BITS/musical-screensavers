import { clamp, mix, smooth } from '../random.js';
import { pairs } from './marble-lines.js';
import { half } from './marble-wire.js';
import { carry, strike } from './marble-presence.js';

const { sin, cos, abs, PI, max, min, exp } = Math;
export const stage = 1.45; // height of the turntable
const whole = 0.86,
  seat = [0, stage + whole * half + 0.07, 0];
export const large = 1.45; // the shadows beside the wire
export const plinth = 3.1;
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// In the mobile they hang above one another, on the line to the corner of the
// room. So we see them in one column, and the walls to either side are left to
// the animals: at every height the two that this one wire makes.
export const hung = 3;
const spots = [
  [0.2, 3.55, 0.2],
  [4.2, 7.65, 4.2],
  [-2, 11.8, -2],
];
const small = 0.58;

// The show. A spring of brass unwinds into a sculpture that nobody can read,
// but its two shadows are two animals, and they play ball: a ball of light
// that only the shadows have. Either one walks round it, from one lamp to the
// other, or it turns on its table and the animals change walls. Then it winds
// up again. The rare one: three of them in a mobile, six animals.
export class Show {
  constructor(design, rng, still) {
    this.still = still;
    const first = Math.floor(pairs.length * ((((0.35 * (design[8] + 2) + rng()) % 1) + 1) % 1));
    const step = rng() < 0.5 ? 1 : pairs.length - 1;
    this.order = pairs.map((_, i) => (first + i * step) % pairs.length);
    this.index = 0;
    this.act = 'open';
    this.since = 0;
    this.walks = 0;
    this.quarters = 0;
    this.now = {
      bend: 1.02,
      turn: 0,
      walk: 0,
      near: 0,
      mobile: 0,
      hang: 0,
      sway: 0,
      bob: 0,
      lampA: 0, // how closely the light of either lamp is drawn in
      lampB: 0,
      paint: 1, // from the last coat of paint and light to this one
      ball: 0, // whether it lies on a nose or flies between them
      shown: 0, // whether it is in the room at all
      lift: 0, // how far above its place, on its way in or out
      perch: 0, // how much of a spring it is that the ball lies on
      squash: 0, // how flat the ball is pressed
      jar: 0, // the give of the wire and the table under its blows
      toss: 0, // where it is: 0 with the first animal, 1 with the second
      high: 0,
      lean: 0, // how far either one leans toward the other
      lean2: 0,
    };
    this.last = { ...this.now };
    this.holder = 0;
    this.held = 0;
    this.flight = 1;
    this.push = [0, 0];
    this.state = this.fell = this.from = this.liftFrom = this.top = 0;
    this.jarring = this.blow = this.up = this.hopped = 0;
    this.struck = 9;
  }
  slot(i = 0) {
    return this.order[(this.index + i) % this.order.length];
  }
  // Trade places with the pair that should stand here now.
  become(slot) {
    const { order } = this,
      a = this.index % order.length,
      b = order.indexOf(slot);
    order[b] = order[a];
    order[a] = slot;
  }
  enter(act) {
    this.act = act;
    this.since = 0;
  }
  // hold: a moment is coming, so keep both animals there for it. still: the
  // music has stopped, and the ball hangs where it is.
  // titled: the wall is written on, so nobody walks off with the camera.
  // coiled: how much of a spring the wire is; sprung: it has just let go.
  step(dt, { punch, beat, level, rare, hold = false, still = 0, titled = false, coiled = 0, sprung = false }) {
    const { now, last } = this;
    Object.assign(last, now);
    this.since += dt;
    now.sway = last.sway + dt * (1.5 + 1.6 * level) * (this.still ? 0.4 : 1) * (1 - still);
    now.bob += (clamp(punch[0]) - now.bob) * -Math.expm1(-dt * (punch[0] > now.bob ? 9 : 3));
    now.paint = min(1, now.paint + dt / 3.4);
    this.perform(dt, rare, hold, titled);
    // The lamps follow whoever walks up to one, without haste.
    const near = Show.aligned(now.walk);
    now.lampA += ((now.walk < 0 ? near : 0) - now.lampA) * -Math.expm1(-1.6 * dt);
    now.lampB += ((now.walk > 0 ? near : 0) - now.lampB) * -Math.expm1(-1.6 * dt);
    // Whoever has it when a moment comes keeps it, and builds on it.
    this.play(dt * (1 - still), beat && !hold, hold, sprung, coiled);
  }
  // Whoever has the ball waits for the beat and throws it over the corner of
  // the room to the other wall. The other one reaches for it and is pushed back.
  play(dt, beat, hold, sprung, coiled) {
    const { now, last, push, since, act } = this;
    // It never holds up an act: as the table starts to turn or anyone to walk it is tossed out
    // of the picture, and comes back in a later one if there is time to play.
    const there = act === 'live' || act === 'after' || (act === 'open' && now.bend > 1.45);
    carry(this, dt, there && (this.state > 0 || act === 'open' || since < 3), sprung, coiled);
    const lead = (i) => (i ? 'lean2' : 'lean');
    const { holder } = this;
    if (this.flight < 1) {
      this.flight = min(1, this.flight + dt / (this.still ? 1.5 : 0.95));
      now.toss = holder ? this.flight : 1 - this.flight;
      now.high = 4 * this.flight * (1 - this.flight);
      if (this.flight >= 1) {
        this.held = 0;
        strike(this, 0.6);
      }
    } else {
      this.held += dt;
      if (now.ball >= 1 && !hold && ((beat && this.held > 0.35) || this.held > 1.5)) {
        push[holder] += 7;
        this.holder = 1 - holder;
        this.flight = 0;
      }
    }
    if (!now.shown) {
      this.flight = 1;
      this.held = now.high = last.high = 0;
      now.toss = last.toss = this.holder;
    }
    for (const i of [0, 1]) {
      const key = lead(i);
      const reach = this.flight < 1 && i === this.holder ? 1.25 * this.flight : 0;
      push[i] +=
        dt * (52 * (reach + 0.35 * now.mobile * sin(0.9 * now.sway + PI * i) - now[key]) - 6.5 * push[i]);
      now[key] += dt * push[i] * (this.still ? 0.5 : 1);
    }
  }
  perform(dt, rare, hold, titled) {
    const { now, since } = this,
      slow = this.still ? 1.4 : 1;
    const calls = rare >= 0;
    if (calls && ['live', 'spin', 'after', 'walk'].includes(this.act)) {
      this.enter('mobile');
      this.from = { walk: now.walk, turn: now.turn };
    }
    if (this.act === 'open') {
      now.bend = min(2, now.bend + dt * (now.bend < 1.12 ? 0.12 : 0.52 / slow));
      if (now.bend >= 2) this.enter('live');
    } else if (this.act === 'live') {
      if (since > 6.8 && !hold && !titled) this.enter(this.walks++ % 2 ? 'walk' : 'spin');
    } else if (this.act === 'spin') {
      // The table makes a quarter turn, and the animals have changed walls.
      now.turn = this.quarters + ease(since / (4 * slow));
      if (since > 4 * slow) this.enter('after');
    } else if (this.act === 'after') {
      if (since > 6 && !hold && !titled) this.enter('wind');
    } else if (this.act === 'walk') {
      // -1 is where the one lamp stands, 1 where the other does.
      const t = since / slow;
      now.walk = -ease(t / 7) + 2 * ease((t - 8) / 13) - ease((t - 22) / 7);
      if (t > 29.2) this.enter('wind');
    } else if (this.act === 'wind') {
      if (since > 0.4) now.bend = min(3, now.bend + dt / (2.6 * slow));
      now.near = ease(since / 3);
      if (now.bend >= 3) {
        this.index++;
        now.bend = this.last.bend = 1;
        now.turn = this.last.turn = this.quarters = 0;
        now.paint = this.last.paint = 0;
        this.enter('open');
      }
    } else if (this.act === 'mobile') {
      const long = 18,
        t = this.since;
      now.mobile = ease(t / 3.2) * (1 - ease((t - 14.6) / 3.2));
      now.walk = this.from.walk * (1 - ease(t / 2.5));
      now.turn = mix(this.from.turn, Math.round(this.from.turn), ease(t / 1.5));
      now.hang = t;
      if (t > long) {
        now.hang = this.last.hang = 0;
        // What has turned a quarter in the mobile has turned here as well.
        now.turn = this.last.turn = this.quarters = Math.round(this.from.turn) + 1;
        this.enter('live');
        this.walks = 1;
      }
    }
    if (this.act !== 'wind') now.near = max(0, now.near - dt / 2.8);
  }
  read(k) {
    const { now, last } = this;
    const out = {};
    for (const key in now) if (typeof now[key] === 'number') out[key] = mix(last[key], now[key], k);
    return out;
  }
  // Up to three sculptures: place, size, which wire, how it is bent (0 finished, 1
  // a spring, 2 finished again), how far turned and how dim its shadow is: in
  // between two drawings there is nothing to read, so there it is only a breath.
  poses({ bend, turn, mobile, hang }, coiled = 0) {
    const list = [];
    for (let i = 0; i < hung; i++) {
      if (i && mobile <= 0) break;
      const spot = spots[i],
        late = clamp(1.3 * mobile - 0.14 * i),
        up = i ? 14 * (1 - ease(late)) : 0;
      const at = i ? [spot[0], spot[1] + up, spot[2]] : seat.map((x, j) => mix(x, spot[j], mobile));
      const bent = i ? 1 + ease(1.6 * late - 0.6) : mix(bend > 2 ? bend - 2 : bend, 1, coiled);
      // One after the other they turn a quarter.
      const quarters = (i ? 0 : turn) + ease((hang - 7.6 - 0.7 * i) / 1.7);
      const off = abs(quarters - Math.round(quarters)),
        way = bent < 1 ? 1 - bent : bent - 1;
      const dim = max(smooth(0.015, 0.12, off), smooth(0.02, 0.2, way) * smooth(1, 0.86, way));
      list.push({
        at,
        size: i ? small : mix(whole, small, mobile),
        slot: this.slot(i),
        bend: bent,
        turn: quarters * 0.5 * PI,
        dim,
      });
    }
    return list;
  }
  // The lines of the mobile, from and to: what each hangs on, two rods, and what
  // those hang on.
  lines(poses, mobile) {
    if (mobile <= 0) return [];
    const lift = 12 * (1 - ease(1.5 * mobile)),
      low = 10.3 + lift,
      top = 14.5 + lift;
    const on = (d, y) => [d, y, d];
    const [a, b, c] = spots.map((p) => p[0]);
    const arm = (a + b) / 2,
      mid = (arm + c) / 2;
    return [
      ...poses.map(({ at, size }, i) => [
        [at[0], at[1] + half * size - 0.02, at[2]],
        on(spots[i][0], i < 2 ? low : top),
      ]),
      [on(a, low), on(b, low)],
      [on(c, top), on(arm, top)],
      [on(arm, low), on(arm, top)],
      [on(mid, top), on(mid, top + 9)],
    ];
  }
  // How exactly one stands at a lamp: there the wire hides its own shadow.
  static aligned(walk) {
    return smooth(0.4, 0.985, Math.abs(walk));
  }
  camera({ walk, near, mobile, hang }, wide, drift) {
    const a =
        (1 + clamp(walk, -1, 1)) * 0.25 * PI +
        0.05 * drift * (1 - Math.abs(walk)) +
        mobile * (0.012 * hang - 0.1),
      along = Show.aligned(walk);
    // From far away a wire is as flat as a drawing.
    let far = 1 / mix(1 / 38, 1 / 900, along);
    far = mix(mix(far, 15, near), 44, mobile);
    let tall = mix(7.9, 5.1, along);
    tall = mix(mix(tall, 4.7, near), 10.9, mobile) * max(1, wide);
    const rise = mix(mix(mix(0.085, 0, along), -0.06, near), 0.05, mobile);
    const back = mix(mix(3.1, 0, Math.abs(walk)), 0, near) - 3.1 * mobile;
    const at = [-back, mix(mix(5.5, 4.35, along), 4.4, near), -back];
    at[1] = mix(at[1], 10.2, mobile);
    const eye = [at[0] + far * cos(rise) * sin(a), at[1] + far * sin(rise), at[2] + far * cos(rise) * cos(a)];
    return { eye, at, far, fov: (360 / PI) * Math.atan(tall / far) };
  }
}
