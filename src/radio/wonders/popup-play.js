import { clamp, mix, smooth } from '../../random.js';
import { horizon } from '../foresight.js';

const { sin, cos, abs, exp, PI, floor, max, min, hypot } = Math;

// Tremble, swing over, and a small bounce as the page lands. p = 0..1.
export function swing(p) {
  const lift =
    0.2 * smooth(0, 0.3, p) + 0.02 * sin(p * 60) * smooth(0.02, 0.1, p) * (1 - smooth(0.26, 0.34, p));
  const q = clamp((p - 0.27) / 0.6);
  const over = q * q * q * (q * (6 * q - 15) + 10);
  const bounce = p > 0.87 ? 0.09 * abs(sin((p - 0.87) * 30)) * exp(-(p - 0.87) * 22) : 0;
  return mix(lift, PI, over) - bounce;
}

// Which spread lies open, when a page turns, and the two journeys: into the
// little desk on the page, and out of this one to the desk it stands on.
export class Book {
  constructor(order, rng, still) {
    Object.assign(this, { order, rng, still });
    this.now = floor(rng() * order.length);
    this.long = still ? 4.2 : 2.75;
    this.next = null;
    this.trip = null;
    this.from = -9;
    this.landed = -9;
    this.age = 5.4 + 1.2 * rng();
    this.trips = 0;
    this.beats = 0;
    this.beatAt = -9;
    this.fireAt = -9;
    this.hit = this.hitWas = 0;
    this.armed = false;
    this.home = [this.spot(), this.spot()];
    this.flew = -99;
    // The windup: how far the covers stand up, and what will spring out of them.
    this.shut = this.angle = this.popFrom = this.struck = this.shiver = this.strain = 0;
    this.popAt = -99;
    this.plan = { to: 0, grand: false, times: 0, theme: 0 };
    this.planned = false;
    // How much more the lamps blaze for the world that sprang open.
    this.blaze = 0;
    this.seen = new Map();
    this.settle(-9, 0);
    this.was = this.look(0);
  }
  spot() {
    return {
      fox: [2.45 + 0.4 * this.rng(), 1.62 + 0.4 * this.rng()],
      hare: [1.55 + 0.45 * this.rng(), 2.02 + 0.2 * this.rng()],
    };
  }
  get after() {
    return (this.now + 1) % this.order.length;
  }
  sit() {
    const { rng } = this;
    return { side: (0.12 + 0.2 * rng()) * (rng() < 0.5 ? -1 : 1), high: 1.0 * (rng() - 0.65) };
  }
  // next = null means the page with the little desk.
  turn(t, next) {
    this.was = this.look(t);
    this.next = next;
    this.from = t;
    this.home = [this.home[1], this.spot()];
    // Already in the air: stay there.
    this.flew = t - this.flew < 7.5 ? t - 1.6 : t;
  }
  land(t, away = 0) {
    this.settle(t, this.look(t).side);
    this.landed = t - away;
    this.age = 0;
  }
  // Before a big moment the book draws shut and the paper world folds down in
  // it. It holds its breath through a silence, and springs open on the next
  // world: the same passage opens on the same one, a grand one on the dragon.
  brace(dt, t, f) {
    const { order, plan } = this,
      free = !this.trip && this.next === null && !this.still;
    const coming = free && f.until < horizon;
    const calm = f.calm ? 0.3 : 1,
      hold = max(f.pause[0], f.pause[1]);
    let want = 0;
    if (coming)
      want = smooth(0, 0.92, 1 - f.until / horizon) * min(1, f.force) * (f.grand ? 1.16 : 1);
    // A world just opened stays in view: more than a hair and its tall pieces fold.
    if (free) want = calm * max(want, (t - this.popAt < 6 ? 0.06 : 0.7) * hold);
    // A small arrival may end a silence while the great one is still to come.
    const hit = f.struck !== this.struck,
      wake = f.pause[2] > 0.3 && !coming;
    this.struck = f.struck;
    if (free && (hit || wake) && this.shut > 0.3 * calm) {
      this.popFrom = this.angle;
      this.popAt = t;
      this.blaze = 0;
      // Before the plan is renewed: the next moment may already be on the list.
      if (hit && this.planned) {
        const { to, theme, grand, times } = plan;
        this.now = to;
        this.seen.set(theme, to);
        this.blaze = 0.5 + 0.55 * min(2, times) + (grand ? 0.9 : 0);
        if (grand || (times && order[to] === 'dragon')) this.fireAt = t + 0.15;
      }
      this.shut = this.strain = 0;
      this.planned = false;
      this.hit = 1.4;
      this.age = 0;
      this.landed = t;
    } else this.shut += clamp(want - this.shut, (coming ? -0.15 : -1.1) * dt, (hold > 0 ? 1 : 0.45) * dt);
    if (coming) {
      let to = f.times ? this.seen.get(f.theme) : undefined;
      if (to === undefined) {
        to = f.pick('popup', order.length);
        if (to === this.now) to = (to + 1) % order.length;
        if (f.grand) to = order.indexOf('dragon');
      }
      plan.to = to;
      plan.grand = f.grand;
      plan.times = f.times;
      plan.theme = f.theme;
    }
    this.planned = coming;
    // The last two seconds: what is shut in pushes harder, most on the final frame.
    const near = coming ? clamp(1 - f.until / 2) ** 1.5 * min(1, this.shut) : 0;
    this.strain += clamp(near - this.strain, -1.5 * dt, 3 * dt);
    if (this.shut > 0.3 && t - this.flew > 7.5) this.flew = t;
    // The covers shiver near the end, but not while everything holds still.
    this.shiver += dt * 34 * (1 - f.pause[1]);
    const s = t - this.popAt,
      bounce = 0.13 * abs(sin(17 * max(0, s - 0.15))) * exp(-6 * s),
      pop = s < 1.2 ? this.popFrom * (1 - smooth(0, 0.15, s)) + bounce : 0;
    const tremble = (f.calm ? 0 : 0.035 + 0.02 * this.strain) * sin(this.shiver) * smooth(0.45, 0.95, this.shut) * (1 - f.pause[1]);
    // In the last second the covers squeeze tighter. One way only: a big page
    // shaking fast would flicker.
    const squeeze = coming ? 0.09 * calm * smooth(1.3, 0.05, f.until) * this.shut : 0;
    const press = 0.17 * calm * this.strain;
    this.angle = max(pop, min(1.47, 1.14 * this.shut + squeeze + press) + tremble);
  }
  // The lamps of the world that sprang open blaze, more each time it returns.
  flare(t) {
    const s = t - this.popAt;
    if (s < 0 || s > 6) return 0;
    return this.blaze * smooth(0, 0.12, s) * exp(-0.8 * s);
  }
  step(dt, t, air, pose, emphasis, wanted, foresight) {
    this.brace(dt, t, foresight);
    this.hitWas = this.hit;
    this.hit *= exp(-dt * 6.5);
    const { beat = 0, level = 0 } = air.spectrum;
    if (beat < 0.35) this.armed = true;
    const struck = this.armed && beat > 0.6;
    if (struck) {
      this.armed = false;
      this.hit = max(this.hit, 0.6 + 0.4 * level);
      this.beats++;
      this.beatAt = t;
      if (this.beats % 6 === 0) this.fireAt = t;
    }
    this.age += dt;
    const { trip, long } = this;
    if (trip) {
      const s = t - trip.at;
      if (trip.way > 0 && s > long + 8) {
        this.now = this.after;
        this.land(t, 9);
        this.trip = null;
      } else if (trip.way < 0) {
        if (this.next === null && s > 8) this.turn(t, this.after);
        if (this.next !== null && t > this.from + long) {
          this.now = this.next;
          this.land(t);
          this.next = this.trip = null;
        }
      }
      return;
    }
    if (this.next !== null) {
      if (t > this.from + long) {
        this.now = this.next;
        this.land(t);
        this.next = null;
      }
      return;
    }
    const wait = 9 - 1.4 * pose[8] - 1.6 * clamp(emphasis - 0.5);
    // No page turns into a moment that is about to come.
    if (foresight.until < horizon + long || this.shut > 0.05) return;
    if (wanted > this.trips && !this.still && this.age > 2.5 && (struck || this.age > 4)) {
      this.trips = wanted;
      const way = this.trips % 2 ? 1 : -1;
      if (way > 0) this.turn(t, null);
      else this.was = this.look(t);
      this.trip = { way, at: t };
    } else if (this.age > wait && (struck || this.age > wait + 1.6)) this.turn(t, this.after);
  }
  // Where to look from: { side, near, high }. After a page has landed we go
  // round to a new seat and lean in; before the next one moves we sit back.
  look(t) {
    const { trip, seat, was } = this;
    if (trip) {
      const k = 1 - smooth(0, 2.2, t - trip.at);
      return { side: was.side * k, near: was.near * k, high: seat.high };
    }
    const k = smooth(0, 6.5, t - this.settled);
    return {
      side: mix(this.sideWas, seat.side, k),
      near: this.next === null ? k : was.near * (1 - smooth(0, 0.42 * this.long, t - this.from)),
      high: seat.high,
    };
  }
  settle(t, side) {
    this.sideWas = side;
    this.settled = t;
    this.seat = this.sit();
  }
  // What the scene shows at time t.
  view(t) {
    const { trip, long, order } = this;
    const v = {
      p: 0,
      angle: 0,
      turning: false,
      closing: order[this.now],
      opening: null,
      inner: null,
      zoom: 0,
      lamp: 0,
    };
    const s = trip ? t - trip.at : 0;
    if (trip?.way > 0) {
      v.inner = order[this.after];
      v.lamp = smooth(long + 0.7, long + 1.1, s);
      v.zoom = smooth(0, 1, (s - long - 1.7) / 6.2);
      v.turning = s < long;
      if (!v.turning) v.closing = null;
      v.opening = v.turning ? '' : null;
    } else if (trip) {
      v.inner = order[this.now];
      v.closing = null;
      v.zoom = 1 - smooth(0, 1, (s - 0.2) / 6.2);
      v.lamp = 1 - smooth(5.6, 6.6, s);
      if (this.next !== null) {
        v.turning = true;
        v.opening = order[this.next];
      }
    } else if (this.next !== null) {
      v.turning = true;
      v.opening = order[this.next];
    }
    if (v.turning) {
      v.p = clamp((t - this.from) / long);
      v.angle = swing(v.p);
    }
    return v;
  }
}

// The fox and the hare see the page rise under them, crouch, and jump round its
// edge onto the next one. The bird leaves her page and comes back later.
export function perform(act, book, view, t, breath) {
  const { p, angle, turning } = view;
  const { hit } = act;
  const leap = (who, from, long, high, spins) => {
    const me = act[who],
      [a, b] = [book.home[0][who], book.home[1][who]];
    const q = turning ? clamp((p - from) / long) : 1;
    const x = mix(a[0], b[0], smooth(0, 1, q)),
      rest = mix(a[1], b[1], smooth(0, 1, q));
    const page = q <= 0 ? angle : q >= 1 ? (turning ? 0 : breath) : 0;
    const fly = 4 * q * (1 - q),
      launch = q > 0 ? x * sin(swing(from)) * (1 - q) ** 2 : 0;
    const crouch = turning
      ? smooth(from - 0.14, from - 0.05, p) * (1 - smooth(from - 0.01, from + 0.04, p))
      : 0;
    const land = turning
      ? smooth(from + long - 0.01, from + long + 0.02, p) *
        (1 - smooth(from + long + 0.02, from + long + 0.13, p))
      : 0;
    const hop = q >= 1 ? hit * (who === 'hare' ? 0.13 : 0.03) : 0;
    me.at = [x * cos(page), x * sin(page) + 0.012 + high * fly + launch + hop, rest + 1.25 * sin(PI * q)];
    me.up = [-sin(page), cos(page), 0];
    me.roll = spins * 2 * PI * smooth(0.1, 0.9, q) * (turning ? 1 : 0) + 0.25 * fly * (1 - spins);
    me.squash = 1 - 0.24 * crouch - 0.3 * land + 0.14 * fly - 0.03 * hit;
    me.stride = (q > 0 && q < 1 ? 0.9 * sin(PI * q) : 0) + 0.05 * hit;
    me.tuck = 0.5 * sin(PI * q) * (q < 1 ? 1 : 0);
    me.pace = 1.2;
    me.brush = 0.7 * crouch - 0.6 * fly;
    // Up goes the nose at the first tremble.
    me.nod = turning
      ? -0.42 * smooth(0, 0.05, p) * (1 - smooth(from, from + 0.1, p))
      : -0.06 + 0.05 * sin(0.9 * act.time);
  };
  leap('hare', 0.17, 0.4, 1.25, 0);
  leap('fox', 0.22, 0.42, 1.35, 1);

  const flight = (s) => {
    const since = s - book.flew,
      up = smooth(0, 1.8, since) * (1 - smooth(6.4, 8.4, since));
    const a = -0.9 - 0.62 * since;
    const path = [4.4 * sin(a), 2.35 + 0.55 * sin(1.7 * since), 0.7 + 2.9 * cos(a)];
    const nest = [-2.95, 0.16, 1.75];
    return [nest.map((v, i) => mix(v, path[i], up)), up];
  };
  const [at, up] = flight(t),
    [ahead] = flight(t + 0.05);
  const move = ahead.map((v, i) => v - at[i]);
  const speed = hypot(...move);
  const lean = min(1, speed * 14);
  act.bird.at = at;
  act.bird.way = [
    mix(0.9, move[0] / (speed || 1), lean),
    mix(0.02, move[1] / (speed || 1), lean),
    mix(0.45, move[2] / (speed || 1), lean),
  ];
  act.bird.bank = -0.45 * up;
  act.bird.beat = mix(1.05 + 0.12 * hit, 0.2 + 0.62 * sin(t * 9.5), up);

  // The moon in the pond has a pupil. Once in a while it forgets to hide it.
  const moon = !turning && view.closing === 'forest';
  const peek = moon ? smooth(4.2, 4.5, book.age) * (1 - smooth(5.5, 5.7, book.age)) : 0;
  const waking = view.opening === 'dragon' ? smooth(0.0, 0.14, p) : 0;
  act.pupil = view.closing === 'forest' ? max(peek, waking) : 1;
  act.look = 0.55 * sin(0.7 * act.time) + (moon ? 0.4 : 0);
  const wink = (0.31 * act.time) % 1;
  act.lid =
    view.closing === 'forest'
      ? 0.45 * smooth(0.45, 0.7, p)
      : 0.45 + 0.5 * smooth(0, 0.02, wink) * (1 - smooth(0.05, 0.075, wink));
  act.alarm = turning ? smooth(0, 0.1, p) : max(peek, min(1, 1.5 * book.shut));
  act.moon = view.closing === 'forest' ? 1 - smooth(0.3, 0.42, p) : 0;
  const burn = t - book.fireAt;
  act.fire =
    view.closing === 'dragon' && !turning ? smooth(0, 0.16, burn) * (1 - smooth(0.7, 1.35, burn)) : 0;
  act.roar = clamp(max(0.75 * hit, 1.2 * act.fire));
}
