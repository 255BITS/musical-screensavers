import { clamp, mix } from '../random.js';

// The outer petals of the lily are hummingbirds asleep with their beaks
// together. One after another they wake on a beat, still in the color of the
// flower, and hang around it in the air. The petals that stay lie down, and in
// the heart is a nest. Then they change color, all around the ring, and go
// back to being petals. One of them is always late.
export const each = 8;
export const rings = 5;
export const flock = rings * each;
const order = [0, 3, 6, 1, 4, 7, 2, 5];
export const OPEN = 8,
  ABOVE = 9,
  WORN = 10,
  SEEN = 11,
  SPREAD = 12,
  HATCH = 13;

export class Tale {
  constructor(still) {
    // For each bird, 0 is a petal and 1 is a bird. Then the bud, the view from
    // above, how much of the new color is on, the visit to the nest, the
    // petals that lie down and the eggs.
    this.now = [...Array(each).fill(0), 0.55, 0, 1, 0, 0, 0];
    this.last = [...this.now];
    this.pace = still ? 0.5 : 1;
    this.act = 'bloom';
    this.age = 0;
    this.wait = 0;
    this.up = 0;
    this.dress = 0;
  }
  enter(act) {
    this.act = act;
    this.age = this.wait = 0;
  }
  // Nobody goes home as long as the chicks are flying.
  step(dt, beat, busy) {
    this.last = [...this.now];
    this.age += dt;
    this.wait += dt;
    const { now, act, age, wait, up } = this;
    const call = (beat && wait > 0.42) || wait > 0.8;
    if (act === 'bloom') {
      if (age > 4 && call) {
        this.enter('wake');
        this.up = 1;
      }
    } else if (act === 'wake') {
      // The first one has a look round before the others dare.
      if (call && age > 1.9) {
        this.up++;
        this.wait = 0;
        if (this.up === each) this.enter('fly');
      }
    } else if (act === 'fly') {
      if (age > 16.5 && call && !busy) this.enter('turn');
    } else if (act === 'turn') {
      if (age > 0.6 && this.dress === this.worn) {
        this.dress++;
        now[WORN] = this.last[WORN] = 0;
      }
      if (age > 4.2 && call) this.enter('home');
    } else if (call && (up > 1 || age > 7.5)) {
      this.up--;
      this.wait = 0;
      if (this.up === 0) {
        this.worn = this.dress;
        this.enter('bloom');
      }
    }
    for (let i = 0; i < each; i++) {
      const goal = this.up > i ? 1 : -1;
      now[order[i]] = clamp(now[order[i]] + goal * dt * 0.45 * this.pace);
    }
    const ease = (i, goal, rate) => (now[i] += (goal - now[i]) * -Math.expm1(-dt * rate));
    const home = act === 'home',
      nest = act === 'fly' && age > 5.5;
    ease(OPEN, act === 'bloom' && age < 1.5 && this.dress ? 0.85 : 1, 0.6);
    ease(ABOVE, act === 'fly' || act === 'turn' || (home && this.up > 4) ? 1 : 0, 0.7 * this.pace);
    now[WORN] = clamp(now[WORN] + dt / 3.4);
    ease(SEEN, nest ? 1 : 0, 0.9 * this.pace);
    ease(SPREAD, (act === 'wake' && this.up > 5) || act === 'fly' || act === 'turn' ? 1 : 0, 0.75);
    if (nest && age > 7) now[HATCH] = clamp(now[HATCH] + dt / 4.4);
    else if (act === 'bloom') now[HATCH] = this.last[HATCH] = 0;
  }
  worn = 0;
  read(f) {
    return this.now.map((v, i) => mix(this.last[i], v, f));
  }
}
