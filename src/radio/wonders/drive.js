import { clamp, mix, smooth } from '../../random.js';
import { places } from './carving.js';

// The motor of a zoetrope and its strobe. The drum turns by one place for
// each pulse of light, and that is what makes the figures move. Nothing here
// fakes it: the drum has an angle, the strobe has a phase, and a picture is
// taken of the drum at the very moment the phase passes a whole number.
const kept = 32;
const settle = 2.2;

// One round, in seconds: the figures stand; the drum runs up, and the flashes
// begin before the eye loses them; they are alive; and it runs down again.
const round = {
  up: 2.4,
  fast: 5.2,
  flash: 3,
  alive: 5.4,
  open: 30.4,
  slow: 32.6,
  stop: 33.6,
};
export const whole = 35;

export class Drive {
  constructor(rng, design, still) {
    this.still = still;
    this.history = Array.from({ length: kept }, () => [0, 0]);
    this.angle = places * rng();
    this.phase = 0;
    this.coat = 0;
    this.time = 0;
    this.clock = still ? 17 : 0;
    this.rounds = design[7] > 0.55 ? 1 : 0;
    this.rate = this.motor = 24;
    this.flow = 0;
    this.kick = 0;
    this.hush = settle;
    this.attention = 0;
    this.loose = 1;
    // A finger on the drum, 0 to 1, and how hard it was let go.
    this.held = this.burst = 0;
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
  // Time for something larger: all is alive, and the drum turns evenly.
  get open() {
    return !this.still && this.clock > 9 && this.clock < 24;
  }
  // How short the flash is: 0 is an open lamp, 1 stops everything.
  get flash() {
    return smooth(round.flash, round.alive, this.clock) * (1 - smooth(round.open, round.slow, this.clock));
  }
  step(dt, air, busy) {
    this.time += dt;
    if (this.still) {
      this.push();
      return;
    }
    this.follow(dt, air);
    this.hush = air.level < 0.045 ? this.hush + dt : 0;
    // Return to the wide shot before skipping to the wind-down. The camera
    // must never cut between two unrelated positions on the tour.
    const quiet = this.hush >= settle;
    this.attention = quiet ? 0 : clamp(this.attention + (this.hush ? -dt : dt) / settle);
    // Without music it runs down, and stands until there is some.
    if (!busy) {
      if (quiet && this.clock > round.alive && this.clock < round.open) this.clock = round.open;
      if (quiet && this.clock < round.up) this.clock = 0;
      else this.clock += dt;
    }
    if (this.clock > whole) {
      this.clock -= whole;
      this.rounds++;
    }
    this.burst *= Math.exp(-dt * 0.9);
    const run = smooth(round.up, round.fast, this.clock) * (1 - smooth(round.slow, round.stop, this.clock));
    const power = Math.max(run, Math.min(1, this.burst)) * (1 - this.held);
    const quick = 1 + 0.9 * this.burst;
    // The heavy drum follows a change of tempo late, and meanwhile the figures
    // slide back or forward a little.
    this.motor += (this.rate - this.motor) * -Math.expm1(-dt * 3);
    this.kick *= Math.exp(-dt * 9);
    // While a pair is away its place must wait for it.
    this.loose += ((busy ? 0 : 1) - this.loose) * -Math.expm1(-dt * 6);
    // Every horse has a coat of its own. While they live, a coat belongs to a
    // place in the room, or the colors would change with every flash.
    if (this.flash > 0) this.coat = Math.floor(this.phase);
    const slip = this.loose * this.wander * Math.sin(0.37 * this.time + this.turn);
    this.phase += dt * this.rate * quick * (1 - this.held);
    this.flow = this.motor * power;
    this.angle +=
      dt * quick * (mix(this.rate * power, this.flow, this.loose) * (1 + slip) + this.loose * power * this.kick);
    // Even before it runs it drifts a little, if there is music.
    if (!quiet) this.angle += dt * 0.35 * (1 - power) * (1 - this.held);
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
    out.coat = flash > 0 ? out.pulse : this.coat;
    // A drum that is held, or was just let go, is seen sharp.
    out.width = Math.min(1, this.flow / 13) * (1 - Math.max(flash, this.held, Math.min(1, 4 * this.burst)));
    // While it is held it moves too little to be caught by the lamp.
    if (flash > 0 && this.held < 0.9) {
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
