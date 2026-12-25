// How the steam animals move, from recorded animals (training/gait.md,
// training/steam.md). Each has a mover: it walks, gathers, runs and leaps by
// the ground it has covered, painted by the gait networks, and the whale swims
// stroke by stroke. steam-bones.js draws them round what a mover says.
import { twoBone } from './radio/locomotion.js';
import { Mouse, Whale } from './steam-guests.js';
import { clamp, mix, smooth } from './random.js';

// tall: units of its drawing to a height of its withers. walk and run: heights of
// the withers a second. They are giants, so a second of the recording takes two
// or three here. leap: the recorded leap it is given, in heights of the withers.
// bounds: how many strides it gallops between two leaps. lift: how much higher
// than recorded a walking foot comes up, or nobody sees it from a sofa. frame:
// where its shoulder and its hip are when it stands, ahead and up.
const kinds = {
  horse: {
    tall: 1.25,
    gait: { gait: 'walk' },
    walk: 0.78,
    run: 2.3,
    leap: { animal: 'horse', length: 1.74, height: 0.29 },
    bounds: 1,
    heave: [2.4, 1.6],
    lift: 2.4,
    frame: { fore: [0.32, 0.69], hind: [-0.4, 0.736] },
  },
  // There is no recording of a deer that walks: the horse lends its walk.
  stag: {
    tall: 1.17,
    gait: { gait: 'walk', animal: 'deer' },
    walk: 0.78,
    run: 2.1,
    leap: { animal: 'deer', length: 2.4, height: 0.42 },
    bounds: 0.6,
    heave: [2.4, 1.3],
    lift: 2.4,
    frame: { fore: [0.28, 0.735], hind: [-0.39, 0.77] },
  },
  elephant: {
    tall: 1.43,
    gait: { gait: 'walk', animal: 'elephant', model: 'amble' },
    walk: 0.8,
    heave: [3, 3],
    lift: 3.4,
    frame: { fore: [0.22, 0.664], hind: [-0.35, 0.664] },
  },
  // Nor of a hare: it goes in the bounds of a cat, higher than the cat's.
  hare: {
    tall: 0.86,
    walk: 0,
    run: 2.7,
    leap: { animal: 'cat', length: 1.6, height: 0.44 },
    bounds: 0,
    heave: [1.3, 1.3],
    // The cat's trunk stretches further than a hare's leg can follow.
    short: 0.8,
    frame: { fore: [0.44, 0.71], hind: [-0.52, 0.79] },
  },
};
// How hard one that means to halt slows down, in withers a second each second.
const brakes = 1.6;
// The ground of its last short steps.
const tail = 0.24;
// A hare does not get up for less than this.
const near = 1.2;
// The order of a pose's legs, and which leg of a drawing is which.
const names = { LH: 0, LF: 1, RH: 2, RF: 3 };

// begin() sets one going, step(dt, room) says how fast it would go now and
// advance(ground) moves it on by the ground its place has covered; `pose` is how
// it is then. room: how far ahead it is to halt, Infinity if it is free. halt()
// is the least room it needs for that, range(seconds) how far it can come. calm:
// from 0 to 1 as it stands.
export function mover(gaits, kind) {
  if (kind === 'whale') return new Whale(gaits);
  if (kind === 'mouse') return new Mouse(gaits);
  return new Runner(gaits, kind);
}

// A leg moved over the ground by dx and up by dy.
const slid = (leg, dx, dy = 0) => ({
  ...leg,
  x: leg.x + dx,
  y: leg.y + dy,
  knee: [leg.knee[0] + dx, leg.knee[1] + dy],
  fetlock: [leg.fetlock[0] + dx, leg.fetlock[1] + dy],
});

// Feet that are down stay where they are on the ground, also while one movement
// hands over to the next. What that puts them off the painted place they lose
// again in the air. `struck` lists the feet that have just come down.
export class Feet {
  constructor() {
    this.off = [0, 0, 0, 0];
    this.last = null;
    this.struck = [];
  }
  put(legs, step) {
    const { off, last } = this;
    const out = legs.map((leg, i) => {
      const was = last?.[i];
      if (was?.down && leg.down) off[i] = was.x - step - leg.x;
      else off[i] *= Math.exp(-step / 0.22);
      if (was && !was.down && leg.down && step > 0) this.struck.push(i);
      return slid(leg, off[i]);
    });
    this.last = out;
    return out;
  }
}

class Runner {
  constructor(gaits, kind) {
    const how = (this.how = kinds[kind]);
    this.tall = how.tall;
    this.walker = how.gait && gaits.walker({ ...how.gait, withers: 1 });
    const leap = () => {
      const made = gaits.leaper({ ...how.leap, withers: 1 });
      made.sink = this.landing(made);
      return made;
    };
    // Two of them, so that no leap is like the last one.
    this.leaps = how.leap ? [leap(), leap()] : [];
  }
  begin() {
    const { how } = this,
      walker = this.walker?.real;
    if (walker) {
      walker.was =
        walker.to =
        walker.now =
          walker.horses.stride('walk', undefined, walker.seed, walker.animal);
      walker.w = 1;
      walker.phase = 0.1;
      walker.feet = [0, 1, 2, 3].map((leg) => ({ ...walker.now.foot(leg, 0.1), offset: 0 }));
    }
    this.feet = new Feet();
    this.mode = 'walk';
    this.asked = false; // to run
    this.hurry = this.slows = false; // on its way to where it is to halt
    this.crept = tail; // how far it has come by its last short steps
    this.speed = 0; // units of its drawing a second
    this.room = Infinity;
    this.since = 0; // ground since the last leap
    this.heave = how.heave[0];
    this.fast = this.lean = 0;
    this.calm = this.sat = 1;
    // How long its steps are, as a part of the recorded ones: what is slow or
    // about to halt steps short, and what stands has its feet under it.
    this.k = how.walk ? 0.15 : how.short;
    this.high = 1;
    if (!how.walk) this.crouch();
    this.advance(0);
  }
  run() {
    if (this.how.run) this.asked = true;
  }
  get running() {
    return this.asked;
  }
  // The rest of the leap it is in, in withers.
  get rest() {
    return this.mode === 'leap' ? (this.leap.total - this.leap.gone) * this.k : 0;
  }
  halt() {
    if (this.sitting) return 0;
    const { how, tall, rest } = this,
      v = rest && how.walk ? how.run : this.speed / tall;
    return tall * (rest + (how.walk ? v ** 2 / 2 / brakes + tail + (this.mode === 'walk' ? 0 : 0.6) : 0));
  }
  range(seconds) {
    return this.tall * (this.how.run ? 0.75 * this.how.run : this.how.walk) * Math.max(0, seconds - 1);
  }
  step(dt, room = Infinity) {
    const { how, tall } = this,
      was = this.speed,
      halts = room < Infinity;
    this.room = Math.max(0, room / tall);
    const slow = this.room - this.rest;
    if (!halts || this.room > near) this.sitting &&= !this.asked && !halts;
    if (!halts || was > 0.3 * tall) this.crept = 0;
    else this.crept += (was / tall) * dt;
    if (!halts) this.hurry = this.slows = false;
    else if (how.walk && this.mode !== 'leap') {
      // It hurries if it is far, and falls into a walk as it begins to brake.
      const need = (was / tall) ** 2 / 2 / brakes;
      if (how.run && !this.slows && this.room > need + 2.4 * how.walk) this.asked = true;
      if (this.asked) this.hurry = true;
      if (this.room < need + tail + 1.4) {
        this.slows = true;
        this.asked = false;
      }
    } else if (halts && !how.walk && this.room > near) this.asked = true;
    // nothing stops in the air
    const aloft = this.mode === 'leap' && this.leap.progress < (how.walk ? 0.86 : 0.72);
    let goal = this.asked || this.hurry ? how.run : how.walk;
    if (this.sitting) goal = 0;
    else if (aloft) goal = how.run;
    else if (halts)
      goal = Math.min(
        goal,
        how.walk
          ? // down to a few short steps that bring its feet under it
            Math.max(
              this.room > 0.01 || this.crept < tail ? 0.17 : 0,
              Math.sqrt(2 * brakes * Math.max(0, this.room - tail)),
            )
          : // the last bound of a hare ends where it means to sit
            slow > near
            ? how.run
            : 0.25 + Math.sqrt(5 * this.rest),
      );
    goal *= tall;
    if (goal > was) this.speed += (goal - was) * -Math.expm1(-dt * (how.walk ? 1.7 : 3.2));
    else if (halts) this.speed = Math.max(goal, was - 4.5 * tall * dt);
    else this.speed += (goal - was) * -Math.expm1(-dt * 3);
    if (goal < 0.02) this.speed = Math.max(0, this.speed - 0.1 * dt);
    const ease = (from, to, rate) => from + (to - from) * -Math.expm1(-rate * dt);
    this.fast = ease(this.fast, this.asked && !(halts && slow < 1) && !this.sitting ? 1 : 0, 1.5);
    const stands = this.speed < 0.08 * tall;
    this.calm = ease(this.calm, stands ? 1 : 0, stands ? 2.5 : 6);
    this.sat = ease(this.sat, this.sitting ? 1 : 0, this.sitting ? 4 : 6);
    // Who brakes sits back on the haunches.
    if (dt > 0) this.lean = ease(this.lean, clamp((was - this.speed) / dt / tall / brakes, 0, 1), 5);
    this.k = ease(this.k, this.pace(), 7);
    this.high = ease(this.high, this.walker?.real.to.gait === 'walk' ? 1 : 0, 6);
    return this.speed;
  }
  pace() {
    const { how, leap } = this,
      landing = leap?.progress > 0.75,
      room = this.room - (landing ? this.rest : 0);
    if (this.mode === 'walk') return clamp(this.speed / this.tall / how.walk, 0.15, 1.2);
    if (how.walk) return 1;
    // As many bounds as it takes, each as long as the others.
    if (room === Infinity || (leap.progress > 0.02 && !landing) || room < near) return Math.max(this.k, 0.3);
    const bounds = room / leap.total / how.short;
    return how.short * clamp(bounds / Math.ceil(bounds - 0.15), 0.3, 1);
  }
  crouch() {
    this.leap = this.leaps[0];
    this.leaps.reverse();
    this.leap.gone = this.leap.progress = 0;
    this.mode = 'leap';
    this.over = false;
    // A hare sits down between its bounds, if it is to stay.
    this.sitting = !this.how.walk && (!this.asked || this.room < near);
  }
  // Go on by `ground`, in units of its drawing: what its place says it covered.
  advance(ground) {
    let left = Math.max(0, ground) / this.tall;
    do {
      const step = Math.min(left, 0.04);
      left -= step;
      this.go(step);
      const pose = this.painted(step);
      pose.legs = this.feet.put(pose.legs, step).map((leg, i) => this.reached(leg, i, pose));
      this.feet.last = pose.legs;
      this.feet.struck = this.feet.struck.filter((i) => pose.legs[i].down);
      this.pose = pose;
    } while (left > 1e-6);
    return this.pose;
  }
  go(step) {
    const { walker, how } = this;
    if (this.sitting) return;
    if (this.mode === 'leap') {
      const p = this.leap.advance(step / this.k);
      if (walker) {
        if (p > 0.2 && walker.real.to.gait !== 'gallop') walker.go('gallop', 0);
        if (p > 0.8 && !this.over) {
          this.leap.handOver(walker, p);
          this.over = true;
        } else walker.advance(step);
        if (p >= 1) {
          this.mode = 'gallop';
          this.since = 0;
        }
      } else if (p >= 1) this.crouch();
      return;
    }
    walker.advance(step / this.k);
    if (!this.asked) {
      if (this.mode === 'gallop') {
        walker.go('walk');
        this.mode = 'walk';
      }
      return;
    }
    this.since += step;
    // The horse gallops first; the stag gathers itself out of its walk.
    if (this.mode === 'walk' && how.bounds >= 1) {
      walker.go('gallop', 0);
      this.mode = 'gallop';
      this.since = 0;
      return;
    }
    // Not without room to land and to halt.
    if (this.room < this.leaps[0].total + how.run ** 2 / 2 / brakes + tail + 0.7) return;
    const { length } = walker.real.now,
      far = this.mode === 'walk' ? 0 : how.bounds * length;
    if (this.since >= far && this.since - far >= this.wait(length)) this.crouch();
  }
  // How much further until the feet stand as they do in the crouch.
  wait(length) {
    if (this.due?.from === this.mode && this.due.count === this.leap) return this.due.wait;
    const stride = this.walker.real.now,
      crouch = this.leaps[0].pose(0).legs;
    let best = 0,
      least = Infinity;
    for (let k = 0; k < 48; k++) {
      const { legs } = stride.pose(this.walker.phase + k / 48),
        d =
          legs.reduce((s, l, i) => s + (l.x - crouch[i].x) ** 2 + 2 * (l.y - crouch[i].y) ** 2, 0) +
          0.004 * k;
      if (d < least) [best, least] = [k / 48, d];
    }
    const wait = best * length;
    this.due = { from: this.mode, count: this.leap, wait };
    return wait;
  }
  // Its walk with the feet lifted to be seen. Short steps are the same steps
  // drawn in to where each foot stands in the middle of its stance.
  walking() {
    const { k, how } = this,
      pose = this.walker.pose();
    const now = this.walker.real.now,
      high = smooth(0.05, 0.4, k) * (1 - this.calm);
    const legs = pose.legs.map((leg, i) => {
      const at = now.on[i] + now.duty[i] / 2,
        foot = now.foot(i, at),
        mid = now.leg(i, at, foot.x, 0, true),
        both = (a, b) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
      const short = {
        ...leg,
        x: mix(mid.x, leg.x, k),
        knee: both(mid.knee, leg.knee),
        fetlock: both(mid.fetlock, leg.fetlock),
      };
      const y = leg.y * mix(1, how.lift, this.high) * high;
      return { ...slid(short, 0, y - k * leg.y), y, down: leg.down || this.calm > 0.95 };
    });
    return { ...pose, legs, rise: pose.rise * Math.min(1, k), pitch: pose.pitch * Math.min(1, k) };
  }
  // How much the trunk must come down for a landing foot to reach the ground, at
  // each step of the leap: the plates have it stand on legs half as long again.
  landing(leap) {
    const n = 64,
      need = Array.from({ length: n + 1 }, (_, j) => {
        const p = j / n;
        if (p < 0.5) return 0;
        const pose = leap.pose(p);
        return Math.max(
          0,
          ...pose.legs.map((leg, i) => {
            const [up, long] = this.stretch(Math.min(0.35, Math.abs(leg.x)), i, pose);
            return leg.down ? up - long : 0;
          }),
        );
      });
    // Nor does it drop from its flight all at once.
    const rise = need.map((_, j) => leap.pose(j / n).rise),
      eased = (j) => {
        let sum = 0,
          all = 0;
        for (let i = -9; i <= 9; i++) {
          const w = 10 - Math.abs(i);
          sum += w * rise[clamp(j + i, 0, n)];
          all += w;
        }
        return rise[j] - sum / all;
      };
    return need.map(
      (_, j) =>
        need.reduce((most, v, i) => {
          const d = (i - j) / n;
          return Math.max(most, v * (1 - smooth(0, d > 0 ? 0.3 : 0.2, Math.abs(d))));
        }, 0) +
        smooth(0.5, 0.62, j / n) * smooth(1, 0.88, j / n) * eased(j),
    );
  }
  // How high the shoulder or hip above a foot is, and how high it may be there.
  stretch(dx, i, { rise, pitch }) {
    const [x, h] = this.how.frame[i % 2 ? 'fore' : 'hind'];
    // the shoulder blade and the pelvis give some of it
    const give = i % 2 ? 1.04 + 0.25 * Math.min(0.4, dx) : 1.08 + 0.35 * Math.min(0.45, dx),
      out = (i % 2 ? 0.8 : 0.9) * dx;
    return [h + rise + x * Math.sin(pitch), Math.sqrt(Math.max(0.01, (give * h) ** 2 - out ** 2)), give * h];
  }
  // A foot further from the trunk than its leg is long comes off the ground and
  // along with it. Until then what is planted stays, and the leg gives a little.
  reached(leg, i, pose) {
    const [up, , long] = this.stretch(Math.abs(leg.x), i, pose),
      dx = (i % 2 ? 0.8 : 0.9) * leg.x,
      dy = leg.y - up,
      over = Math.hypot(dx, dy) - long;
    if (!(over > (leg.down ? 0.04 : 0))) return leg;
    const back = (long + 0.04 * (1 - Math.exp(-over / 0.04))) / (long + over) - 1;
    return { ...slid(leg, dx * back, dy * back), down: false };
  }
  painted(step) {
    const { how, leap, walker, k } = this;
    let pose;
    if (this.mode === 'leap') {
      const p = leap.progress;
      let to = null;
      if (p > 0.8)
        if (walker) to = walker.pose();
        else {
          // The next bound, seen from as far off as it still is.
          to = this.leaps[0].pose(0);
          to = { ...to, legs: to.legs.map((leg) => slid(leg, leap.total - leap.covered(p))) };
        }
      pose = leap.pose(p, { from: walker && p < 0.2 ? this.walking() : null, to });
      // Down onto its legs, and a short bound is a low one.
      const at = p * 64,
        j = Math.min(63, Math.floor(at)),
        sink = mix(leap.sink[j], leap.sink[j + 1], at - j),
        high = how.walk ? 1 : Math.min(1, k / how.short + 0.15),
        // What sits has put its fore feet down.
        sat = how.walk || p > 0.3 ? 0 : this.sat;
      pose = {
        ...pose,
        rise: high * (pose.rise - sink),
        legs: pose.legs.map((leg, i) => {
          const x = k * leg.x,
            y = Math.max(0, high * (leg.y - Math.max(0, sink) * Math.min(1, leg.y / 0.3))),
            to = slid(leg, mix(x, i % 2 ? -0.13 - 0.05 * i : x, sat) - leg.x, y * (1 - sat) - leg.y);
          return { ...to, down: (leg.down && leg.y < 0.03) || sat > 0.97 };
        }),
      };
    } else pose = this.walking();
    // A walk hardly lifts the trunk; from a sofa it has to be seen to.
    const goal = this.mode === 'leap' && how.walk ? 1 : how.heave[this.mode === 'walk' ? 0 : 1];
    this.heave += (goal - this.heave) * -Math.expm1(-step / 0.35);
    pose = {
      ...pose,
      rise: pose.rise * this.heave - 0.03 * this.lean,
      pitch: pose.pitch + 0.09 * this.lean * (how.walk ? 1 : 0),
    };
    return { ...pose, legs: pose.legs.map((leg, i) => this.reached(leg, i, pose)) };
  }
}

// One leg, from the trunk to the ground at y = floor: hock or wrist, fetlock and
// hoof stand where they are painted, and the steam above them gives.
// mid: where the hoof is halfway through its stance. s.hoofs keeps the hoof.
export function stepLeg(s, move, name, { root, mid, floor, upper, radii, back, column }) {
  const i = names[name],
    hind = name[1] === 'H',
    { tall } = move,
    leg = move.pose.legs[i],
    at = ([x, y]) => [mid + tall * x, floor + tall * y],
    knee = at(leg.knee),
    hoof = at([leg.x, leg.y]),
    // The shoulder blade glides after the leg.
    top = [root[0] + (hind ? 0.1 : 0.2) * tall * leg.x, root[1]],
    [a, b] = upper,
    middle = leg.stifle ? at(leg.stifle) : twoBone(top, knee, a, b, hind ? 1 : -1).middle;
  if (!hind) middle[1] = Math.min(middle[1], mix(top[1], knee[1], 0.35));
  s.bone(top, middle, radii[0], radii[1], back);
  s.bone(middle, knee, radii[1], radii[2], back);
  // The foot of a column needs no fetlock.
  if (column) s.bone(knee, hoof, radii[2], radii[4], back);
  else {
    const fetlock = at(leg.fetlock);
    s.bone(knee, fetlock, radii[2], radii[3], back);
    s.bone(fetlock, hoof, radii[3], radii[4], back);
  }
  s.hoofs[i] = [hoof[0], hoof[1] - radii[4], leg.down];
}

// What hangs on an animal comes after it: a point on a spring.
export class Lag {
  constructor() {
    this.points = {};
  }
  at(name, x, y, dt, stiff = 9, damp = 0.55) {
    const p = (this.points[name] ??= { x, y, u: 0, v: 0 });
    const n = Math.max(1, Math.ceil(dt * 120));
    for (let i = 0; i < n; i++) {
      const h = dt / n;
      p.u += h * (stiff * stiff * (x - p.x) - 2 * damp * stiff * p.u);
      p.v += h * (stiff * stiff * (y - p.y) - 2 * damp * stiff * p.v);
      p.x += h * p.u;
      p.y += h * p.v;
    }
    return [p.x, p.y];
  }
}
