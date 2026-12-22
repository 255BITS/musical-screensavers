import { clamp, mix } from '../random.js';

// The petals of the lily are hummingbirds asleep, and a light burns in its
// heart. One petal opens an eye, spreads its two halves for wings and backs out
// of the flower; the light falls out through the gap. Then the others go. What
// they were hiding is a nest. They come home in another color, tail first, but
// the visitor has taken the seat of the one that is late.
export const each = 8;
export const rings = 5;
export const flock = rings * each;
export const visitor = flock;
const order = [0, 3, 6, 1, 4, 7, 2, 5];
export const OPEN = 0,
  SPREAD = 1,
  HATCH = 2,
  ABOVE = 3,
  SEEN = 4,
  CLOSE = 5,
  RARE = 6;

export class Tale {
  // hero is the seat of the first one to wake.
  constructor(still, hero = 0) {
    this.pace = still ? 0.6 : 1;
    this.hero = hero;
    this.act = 'bloom';
    this.age = this.wait = 0;
    this.up = 0;
    this.dress = 0;
    this.sat = 0;
    this.rounds = 0;
    // 0 is a petal, 1 is a bird. The visitor comes last.
    this.t = Float32Array.from({ length: flock + 1 }, (_, i) => +(i === visitor));
    this.coat = new Float32Array(flock + 1).fill(1);
    this.awake = Array.from(this.t, Boolean);
    this.now = [0.45, 0, 0, 0, 0, 0, 0];
    this.last = [...this.now];
    this.before = { t: this.t.slice(), coat: this.coat.slice() };
  }
  enter(act) {
    this.act = act;
    this.age = this.wait = 0;
  }
  seat(n) {
    return (this.hero + order[n]) % each;
  }
  // there(i): it hovers before its gap and can back in.
  step(dt, beat, rare = false, there = () => true) {
    const { now, before, awake, t, coat, pace } = this;
    this.last = [...now];
    before.t.set(t);
    before.coat.set(coat);
    this.age += dt * pace;
    this.wait += dt * pace;
    const { act, age, wait } = this;
    const call = (beat && wait > 0.42) || wait > 0.85;
    if (act === 'bloom') {
      if (age > 2.3 && call) {
        this.enter('first');
        awake[this.hero] = true;
        this.up = 1;
      }
    } else if (act === 'first') {
      // All eyes on the first one, and on the gap.
      if (age > 8.2 && call) this.enter('wake');
    } else if (act === 'wake') {
      if (call) {
        this.wait = 0;
        if (this.up < each) awake[this.seat(this.up++)] = true;
        else this.enter('fly');
      }
    } else if (act === 'fly') {
      if (age > 7 && !rare && now[RARE] < 0.02) this.enter('nest');
    } else if (act === 'nest') {
      if (age > 17 && call) {
        this.enter('turn');
        this.dress++;
        coat.fill(0, 0, flock);
        before.coat.fill(0, 0, flock);
      }
    } else if (act === 'turn') {
      if (age > 4.6 && call) this.enter('home');
    } else if (act === 'home') {
      if (call) {
        this.wait = 0;
        if (this.up > 1) awake[this.seat(--this.up)] = false;
        else if (!t.some((v, i) => v > 0.3 && i < flock && i !== this.hero)) this.enter('odd');
      }
    } else if (act === 'odd') {
      // The visitor tries the last gap on for size.
      if (this.sat === 0) {
        awake[visitor] = false;
        if (t[visitor] === 0) this.sat = 1;
        this.wait = 0;
      } else if (this.sat === 1) {
        if (wait > 3.4 && call) {
          awake[visitor] = true;
          this.sat = 2;
        }
      } else if (this.sat === 2) {
        if (t[visitor] > 0.85) {
          awake[this.hero] = false;
          this.sat = 3;
        }
      } else if (t[this.hero] === 0) {
        this.sat = this.up = 0;
        this.rounds++;
        this.next?.();
        this.enter('bloom');
      }
    }
    for (let i = 0; i <= flock; i++) {
      const outer = i < each || i === visitor;
      const goal = outer ? awake[i] : rare && now[RARE] > 0.04 * ((i * 5) % 17);
      const slow = act === 'first' && i === this.hero ? 0.21 : outer ? 0.5 : 0.62;
      if (goal) t[i] = clamp(t[i] + dt * slow * pace);
      else if (t[i] < 1 || there(i)) t[i] = clamp(t[i] - dt * (outer ? 0.55 : 0.7) * pace);
      if (coat[i] < 1 && this.dress) {
        const late = i < each ? 0.12 * order.indexOf(i) : 0.2 * Math.floor(i / each) + 0.05 * (i % each);
        if (act !== 'turn' || age > 0.4 + 2.2 * late) coat[i] = clamp(coat[i] + dt * 0.75);
      }
    }
    const ease = (i, goal, rate) => (now[i] += (goal - now[i]) * -Math.expm1(-dt * rate * pace));
    // The birds clear the stage before we go in.
    const nest = act === 'nest' && age > 2;
    ease(OPEN, 1, 0.8);
    ease(SPREAD, (act === 'wake' && this.up > 5) || ['fly', 'nest', 'turn'].includes(act) ? 1 : 0, 0.85);
    ease(
      ABOVE,
      ['wake', 'fly', 'turn'].includes(act) || (act === 'nest' && age < 6) || (act === 'home' && this.up > 3)
        ? 1
        : 0,
      0.75,
    );
    ease(SEEN, nest ? 1 : 0, 0.95);
    ease(CLOSE, act === 'first' || act === 'odd' ? 1 : 0, act === 'first' ? 1 : 0.8);
    now[RARE] = clamp(now[RARE] + (rare ? dt : -dt) / 1.6);
    if (act === 'nest' && age > 4.4) now[HATCH] = clamp(now[HATCH] + (dt * pace) / 5.2);
    else if (act === 'bloom') now[HATCH] = this.last[HATCH] = 0;
  }
  read(f) {
    return this.now.map((v, i) => mix(this.last[i], v, f));
  }
}
