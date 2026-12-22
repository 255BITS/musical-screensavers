import { clamp, mix, smooth } from '../../random.js';
import { places } from './carving.js';

// The motor of a zoetrope and its strobe. The drum turns by one place for
// each pulse of light, and that is what makes the figures move. Nothing here
// fakes it: the drum has an angle, the strobe has a phase, and a picture is
// taken of the drum at the very moment the phase passes a whole number.
const kept = 32;

// One round, in seconds: the figures stand; the drum runs up until nobody can
// see them; the flashes grow short and they are alive; and it runs down again.
const round = {
  up: 1.3,
  fast: 4.4,
  flash: 5.3,
  alive: 7.3,
  wide: 13,
  near: 27,
  open: 30,
  slow: 31.2,
  stop: 34,
};
const whole = 35.2;

export class Drive {
  constructor(rng, design, still) {
    this.still = still;
    this.history = Array.from({ length: kept }, () => [0, 0]);
    this.angle = places * rng();
    this.phase = 0;
    this.time = 0;
    this.clock = still ? round.wide + 4 : 0;
    this.rounds = design[7] > 0.55 ? 1 : 0;
    this.rate = this.motor = 24;
    this.flow = 0;
    this.kick = 0;
    this.hush = 0;
    this.sinceBeat = 0;
    this.wander = 0.012 + 0.006 * design[5];
    this.turn = design[9] * 3;
    this.push();
  }
  push() {
    this.history.unshift(this.history.pop());
    this.history[0][0] = this.phase;
    this.history[0][1] = this.angle;
  }
  // Time for something larger: all is alive, and all of it is in view.
  get open() {
    return !this.still && this.clock > round.wide && this.clock < round.near - 3;
  }
  // How short the flash is: 0 is an open lamp, 1 stops everything.
  get flash() {
    return smooth(round.flash, round.alive, this.clock) * (1 - smooth(round.open, round.slow, this.clock));
  }
  // How close the camera stands.
  get visit() {
    return (
      1 - smooth(round.alive + 1.2, round.wide, this.clock) * (1 - smooth(round.near, round.open, this.clock))
    );
  }
  // Which ring it visits, the horses or the birds.
  get ring() {
    return (this.rounds + (this.clock > round.wide ? 1 : 0)) % 2;
  }
  step(dt, air, busy) {
    this.time += dt;
    if (this.still) {
      this.push();
      return;
    }
    this.follow(dt, air);
    this.hush = air.level < 0.045 ? this.hush + dt : 0;
    const quiet = this.hush > 1.3;
    // Without music it runs down, and stands until there is some.
    if (quiet && this.clock > round.alive && this.clock < round.near) this.clock = round.near;
    if (!(quiet && this.clock < 0.5) && !busy) this.clock += dt;
    if (this.clock > whole) {
      this.clock -= whole;
      this.rounds++;
    }
    const power = smooth(round.up, round.fast, this.clock) * (1 - smooth(round.slow, round.stop, this.clock));
    // The heavy drum follows a change of tempo late, and meanwhile the figures
    // slide back or forward a little.
    this.motor += (this.rate - this.motor) * -Math.expm1(-dt * 3);
    this.kick *= Math.exp(-dt * 9);
    const slip = this.wander * Math.sin(0.37 * this.time + this.turn);
    this.phase += dt * this.rate;
    this.flow = this.motor * power;
    this.angle += dt * (this.flow * (1 + slip) + power * this.kick);
    this.push();
  }
  // One round of the strobe, a whole gallop, is one beat of the music.
  follow(dt, air) {
    this.sinceBeat += dt;
    if (!air.justBeat) return;
    let gap = this.sinceBeat;
    this.sinceBeat = 0;
    this.kick = 0.7 + 0.7 * air.pulse;
    if (gap < 0.25 || gap > 1.5) return;
    while (gap > 0.68) gap /= 2;
    while (gap < 0.42) gap *= 2;
    if (gap > 0.68) return;
    const early = this.phase / places - Math.round(this.phase / places);
    this.rate = mix(this.rate, clamp((places / gap) * (1 - 0.12 * early), 19, 30), 0.16);
  }
  // The drum now, or as the last pulse caught it, in places; and how much of
  // a place it covers while the lamp is on.
  read(fraction, out) {
    const h = this.history;
    out.phase = mix(h[1][0], h[0][0], fraction);
    out.pulse = Math.floor(out.phase);
    const flash = this.flash;
    out.width = Math.min(1, this.flow / 13) * (1 - flash);
    if (flash > 0) {
      let i = 0;
      while (i < kept - 2 && h[i + 1][0] > out.pulse) i++;
      const f = clamp((out.pulse - h[i + 1][0]) / Math.max(1e-6, h[i][0] - h[i + 1][0]));
      out.angle = mix(h[i + 1][1], h[i][1], f);
    } else out.angle = mix(h[1][1], h[0][1], fraction);
    // What is left when the turning is taken away: where the places stand.
    out.slid = out.angle - out.pulse;
    return out;
  }
}
