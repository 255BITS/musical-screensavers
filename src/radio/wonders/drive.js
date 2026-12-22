import { clamp, mix, smooth } from '../../random.js';

// The motor of a zoetrope and its strobe. The drum carries 24 places; one
// place per pulse of light is what makes the figures move. Nothing here fakes
// that: the drum has an angle, the strobe has a phase, and a picture is taken
// of the drum at the very moment the phase passes a whole number.
export const places = 24;
const golden = 0.3819660113;
const kept = 32;

// speed: places per pulse. bloom: turns of the inner spindle per pulse.
const gaits = {
  play: { speed: 1, bloom: golden, length: 13 },
  // A full turn for every pulse. All of it stands still, at full speed.
  freeze: { speed: places, bloom: 1, length: 4.6 },
  back: { speed: -1, bloom: -golden, length: 6.4 },
  race: { speed: 2, bloom: 2 * golden, length: 5.4 },
  rest: { speed: 1, bloom: golden, length: 5.2 },
};

export class Drive {
  constructor(rng, design) {
    this.rng = rng;
    this.history = Array.from({ length: kept }, () => [0, 0, 0]);
    this.angle = 13 * rng();
    this.spindle = rng();
    this.phase = 0;
    this.time = 0;
    this.throttle = 0;
    this.speed = 1;
    this.bloom = golden;
    this.rate = this.motor = 24;
    this.lock = 0;
    this.kick = 0;
    this.hush = 0;
    this.sinceBeat = 0;
    this.wander = 0.021 + 0.011 * design[5];
    this.turn = design[9] * 3;
    // Every visit goes through the same tricks in another order.
    const tricks = ['freeze', 'back', 'race'];
    if (design[7] + 0.6 * (rng() - 0.5) > 0) tricks.reverse();
    if (rng() > 0.6) tricks.push(tricks.shift());
    this.program = ['play', tricks[0], 'play', 'rest', 'play', tricks[1], 'play', tricks[2], 'play', 'rest'];
    this.part = -1;
    this.gait = 'rest';
    this.left = 2;
    this.push();
  }
  push() {
    this.history.unshift(this.history.pop());
    const h = this.history[0];
    h[0] = this.phase;
    h[1] = this.angle;
    h[2] = this.spindle;
  }
  step(dt, air, peak, steady) {
    this.time += dt;
    this.follow(dt, air);
    this.hush = air.level < 0.045 ? this.hush + dt : 0;
    this.left -= dt * (this.gait === 'play' ? 0.8 + 0.9 * peak : 1);
    if (this.hush > 1.3) {
      this.gait = 'rest';
      this.left = 0.4;
    } else if (this.left <= 0) {
      this.part = (this.part + 1) % this.program.length;
      this.gait = steady ? (this.part % 4 === 3 ? 'rest' : 'play') : this.program[this.part];
      this.left = gaits[this.gait].length * (0.88 + 0.3 * this.rng());
    }
    const gait = gaits[this.gait];
    const running = this.gait !== 'rest';
    this.throttle = clamp(this.throttle + (running ? dt / 2.3 : -dt / 1.9));
    const pull = -Math.expm1(-dt * 2.6);
    this.speed += (gait.speed - this.speed) * pull;
    this.bloom += (gait.bloom - this.bloom) * pull;
    if (Math.abs(this.speed - gait.speed) < 0.012) this.speed = gait.speed;
    if (Math.abs(this.bloom - gait.bloom) < 0.0004) this.bloom = gait.bloom;
    const caught = this.throttle === 1 && Math.abs(this.speed - gait.speed) < 0.15;
    this.lock += ((caught ? 1 : 0) - this.lock) * -Math.expm1(-dt * (caught ? 5 : 9));
    // The heavy drum follows a change of tempo late, and meanwhile the rows
    // slide back or forward. In play it is never tuned quite perfectly.
    this.motor += (this.rate - this.motor) * -Math.expm1(-dt * 0.9);
    const loose = this.gait === 'play' || this.gait === 'rest' ? 1 : 0.12;
    const slip = loose * this.wander * Math.sin(0.37 * this.time + this.turn);
    this.kick *= Math.exp(-dt * 9);
    const power = 0.028 + 0.972 * smooth(0, 1, this.throttle);
    // At a full turn for each pulse the smallest error would show.
    const tuned = loose === 1 ? this.motor / this.rate : 1;
    this.phase += dt * this.rate;
    this.angle += dt * this.rate * power * (this.speed * tuned + slip) + dt * loose * power * this.kick;
    this.spindle += dt * this.rate * power * (this.bloom * (1 + 0.12 * (tuned - 1)) + 0.05 * slip);
    this.flow = this.rate * power * this.speed;
    this.push();
  }
  // One stride of the horses, 13 pulses, is one beat of the music.
  follow(dt, air) {
    this.sinceBeat += dt;
    if (!air.justBeat) return;
    let gap = this.sinceBeat;
    this.sinceBeat = 0;
    this.kick = 2.2 + 2 * air.pulse;
    if (gap < 0.25 || gap > 1.5) return;
    while (gap > 0.68) gap /= 2;
    while (gap < 0.42) gap *= 2;
    if (gap > 0.68) return;
    const early = this.phase / 13 - Math.round(this.phase / 13);
    const goal = clamp((13 / gap) * (1 - 0.12 * early), 18, 30);
    this.rate = mix(this.rate, goal, 0.16);
  }
  // The drum now, and the drum as the last pulse caught it.
  read(fraction, out) {
    const h = this.history;
    const at = (i, f, j) => mix(h[i + 1][j], h[i][j], f);
    out.angle = at(0, fraction, 1);
    out.spindle = at(0, fraction, 2);
    out.phase = at(0, fraction, 0);
    out.pulse = Math.floor(out.phase);
    let i = 0;
    while (i < kept - 2 && h[i + 1][0] > out.pulse) i++;
    const f = clamp((out.pulse - h[i + 1][0]) / Math.max(1e-6, h[i][0] - h[i + 1][0]));
    out.caught = at(i, f, 1);
    out.caughtSpindle = at(i, f, 2);
    out.lock = this.lock;
    out.flow = this.flow;
    return out;
  }
}
