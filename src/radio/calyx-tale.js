import { clamp, mix } from '../random.js';

// The petals of the lily are hummingbirds asleep with their beaks together.
// Ring after ring they wake on a beat, and for a while the flower hangs in
// the air. In its heart is what they were sitting on. Then they come home, in
// other colors.
export const rings = 4;
export const each = 10;
export const flock = rings * each;

export class Tale {
  constructor(still) {
    // Per ring: 0 is a petal, 1 is a bird. Then the bud, the view from
    // above, how much of the new dress is on and the visit to the nest.
    this.now = [0, 0, 0, 0, 0.55, 0, 0, 0];
    this.last = [...this.now];
    this.pace = still ? 0.45 : 1;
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
  // The chicks are not left alone: linger keeps the flock in the air.
  step(dt, beat, linger) {
    this.last = [...this.now];
    this.age += dt;
    this.wait += dt;
    const { now, act, age, wait } = this;
    const call = (beat && wait > 0.9) || wait > 1.5;
    if (act === 'bloom') {
      if (age > 6.5 && call) this.enter('wake');
    } else if (act === 'wake') {
      if (call || this.up === 0) {
        this.up++;
        this.wait = 0;
      }
      if (this.up === rings) this.enter('fly');
    } else if (act === 'fly') {
      if (age > (linger ? 20 : 13.5) && call) {
        this.dress++;
        now[6] = this.last[6] = 0;
        this.enter('home');
      }
    } else if (call) {
      this.up--;
      this.wait = 0;
      if (this.up === 0) this.enter('bloom');
    }
    for (let i = 0; i < rings; i++) {
      // The outer ring goes first and comes back last.
      const goal = this.up > i ? 1 : 0;
      now[i] = clamp(now[i] + (goal * 2 - 1) * dt * 0.42 * this.pace);
    }
    const ease = (i, goal, rate) => (now[i] += (goal - now[i]) * -Math.expm1(-dt * rate));
    ease(4, act === 'bloom' && age > 9 ? 0.8 : 1, 0.45);
    ease(5, this.up === rings || (act === 'home' && this.up > 2) ? 1 : 0, 0.6);
    now[6] = clamp(now[6] + dt / 3);
    ease(7, act === 'fly' && age > 6.5 ? 1 : 0, 0.9);
  }
  read(f) {
    return this.now.map((v, i) => mix(this.last[i], v, f));
  }
}
