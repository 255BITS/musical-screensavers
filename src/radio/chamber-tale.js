import { clamp, mix, smooth } from '../random.js';

// The coil. a runs from 0 at the mouth of the shell to minus infinity at its
// pole. Six chambers to a turn, and each is as much smaller than the last.
export const coil = {
  growth: 0.168,
  mouth: -1.123,
  radius: 2.106,
  wide: 0.5017,
  porch: 1.86,
  step: (2 * Math.PI) / 6,
};
export const tour = 12;
export const middle = (n) => -(coil.porch + (n + 0.5) * coil.step);
export const radiusAt = (a) => coil.radius * Math.exp(coil.growth * a);

// The animal settles a little after the water rises. Jet propulsion adds
// a separate, faster glide to this slow change of buoyancy.
export function ballast(t) {
  const phase = 0.47 * t;
  return { waterline: 0.03 + 0.18 * Math.sin(phase), heave: -0.16 * Math.sin(phase - 0.45) };
}

// The side opens. A musical phrase carries us down the coil through twelve
// pools. The last window looks back at the open sea.
export class Voyage {
  constructor(still) {
    this.still = still;
    this.now = [0, 0, 0, 0, 0, 0];
    this.last = [...this.now];
    this.act = 'sea';
    this.age = 0;
    this.lit = -1;
    this.open = 0;
    this.near = 0;
    this.room = 0;
    this.goal = 0;
    this.speed = 0;
    this.out = 0;
    this.wait = 0;
    this.boat = 0;
    this.sailing = 0;
    this.due = false;
    this.again = false;
  }
  enter(act) {
    this.act = act;
    this.age = 0;
  }
  // Once in a while it is a submarine. While it is one nobody visits.
  step(dt, beat, called, activity = 1) {
    this.last = [...this.now];
    this.age += dt;
    this.wait = Math.min(4, this.wait + dt);
    const playing = activity > 0.5;
    const { act, age } = this;
    if (called && playing) this.due = true;
    if (playing && this.due && (act === 'open' || (act === 'sea' && age > 2.5))) {
      this.due = false;
      this.sailing = 17;
    }
    this.sailing -= dt;
    const boat = this.sailing > 0;
    this.boat = clamp(this.boat + (dt / 2.8) * (boat ? 1 : -1));
    const call = beat || this.wait > 0.9;
    if (act === 'sea') {
      if (age > (this.again ? 2 : 3) && call && this.lit < 40) {
        this.lit += 0.6 + 0.7 * this.wait;
        this.wait = 0;
      }
      if (age > 7 && this.boat === 0) this.enter('open');
    } else if (act === 'open') {
      this.lit = Math.min(40, this.lit + 5 * dt);
      this.open = 40 * smooth(0, 4.2, age) ** 1.4;
      if (boat || (this.still && age > 24)) this.enter('shut');
      else if (playing && !this.still && age > 7) this.enter('dive');
    } else if (act === 'shut') {
      this.open = Math.max(0, this.open - 22 * dt);
      if (this.open === 0) this.enter('sea');
    } else if (act === 'dive') {
      this.open = 40;
      this.near = smooth(0, 3.4, age);
      // On a beat to the next room.
      if (playing && age > 4 && this.wait > 1.9 && (beat || this.wait > 2.35) && this.goal < tour) {
        this.goal++;
        this.wait = 0;
      }
      this.speed += ((this.goal - this.room) * 9 - 6 * this.speed) * dt;
      this.room += this.speed * dt;
      if (this.goal === tour && this.room > tour - 0.02 && this.wait > 1.6) this.enter('leave');
    } else if (act === 'leave') {
      this.out = clamp(age / 4.2);
      if (this.out === 1) {
        // The view from the window is the view.
        this.lit = -1;
        this.open = this.near = this.room = this.goal = this.speed = this.out = 0;
        this.again = true;
        this.enter('sea');
        this.now = [this.lit, 0, 0, 0, 0, this.boat];
        this.last = [...this.now];
        return;
      }
    }
    this.now = [this.lit, this.open, this.near, this.room, this.out, this.boat];
  }
  read(f) {
    return this.now.map((v, i) => mix(this.last[i], v, f));
  }
}
