import { clamp, mix, random, smooth } from './random.js';
import { Memory } from './radio/memory.js';
import { Features } from './radio/features.js';
import { audible, tideStep, voice } from './radio/response.js';

// Sample only Undertow here. The existing weather and camera directors
// keep their own clocks and their own streams of random numbers.
export class WinterMusic {
  constructor(nets, seed) {
    this.rng = random(seed ^ 0x4b51c1);
    this.features = new Features();
    this.memory = new Memory();
    this.run = voice(nets.undertow, this.rng, 12.36);
    this.flight = nets.flight;
    this.a = new Float32Array(4);
    this.b = new Float32Array(4);
    this.previous = new Float32Array(4);
    this.wind = new Float32Array(4);
    this.course = new Float32Array(4);
    this.light = new Float32Array(4);
    this.next = 8.6 + 3.19 * clamp(this.flight.sample(this.rng)[5], -1, 1);
    this.progress = this.last = 1;
    this.events = 0;
  }
  step(dt, air, t) {
    const { spectrum: music } = air;
    const x = this.features.read(dt, music);
    const tide = this.run(dt, this.memory.read(dt, x));
    const gate = audible(x, music.level);
    const { a, b } = this;
    this.previous.set(b);
    tideStep(dt, gate, tide, a, b);
    // Between 5 and 12 seconds into the first watch, listen for a beat.
    // A quiet watch gets a softer, unhurried crossing. Once it starts,
    // hold the trajectory and speed even if the sound stops entirely.
    this.last = this.progress;
    if (t >= this.next && ((air.justBeat && a[0] > -0.47) || t - this.next > 4.36)) {
      const f = this.flight.sample(this.rng, 0.18);
      const side = f[9] + 0.43 * b[3] < 0 ? -1 : 1;
      const span = 0.524 + 0.143 * f[7] + 0.068 * b[0];
      this.course.set([
        side * (-0.34 + 0.21 * f[8] + 0.06 * b[2]),
        side * span,
        0.354 + 0.039 * f[4] + 0.022 * b[1],
        0.135 + 0.055 * f[5] + 0.021 * b[0],
      ]);
      this.light[2] = 0.53 + 0.153 * f[10] + 0.21 * gate + 0.116 * a[2];
      this.light[3] = 0.016 + 0.024 * f[11] + 0.014 * a[3];
      this.speed = 0.424 + 0.088 * f[6] + 0.082 * gate + 0.064 * a[0];
      this.next = t + 23.8 + 4.2 * clamp(f[2], -1, 1);
      this.events++;
      this.progress = this.last = 0;
    }
    if (this.progress < 1) this.progress = Math.min(1, this.progress + dt * this.speed);
  }
  read(fraction) {
    const u = mix(this.last, this.progress, fraction);
    this.light[0] = u;
    this.light[1] = smooth(0, 0.149, u) * (1 - smooth(0.69, 1, u));
    for (let k = 0; k < 4; k++) this.wind[k] = mix(this.previous[k], this.b[k], fraction);
  }
}
