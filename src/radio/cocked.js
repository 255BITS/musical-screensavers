import { horizon } from './foresight.js';
import { clamp, smooth } from '../random.js';

// What a scene needs to stage one moment as a whole: how far it has got ready,
// and, once the stroke has fallen, what it was promised. Without a preview
// everything stays at zero.
export class Cocked {
  constructor() {
    this.amp = 0; // How ready: rises with the windup, drops on the stroke
    this.p = 0; // How far through the five seconds
    this.age = Infinity; // Seconds since the last stroke
    this.power = 0; // and how large that one was, 0 if it came unannounced
    this.lead = this.force = this.times = 0;
    this.grand = false;
    this.struck = undefined;
    this.waits = false;
    this.calm = 1;
    this.dt = 0;
  }
  step(f) {
    // A foresight that was never stepped has no time yet.
    const now = f.time ?? 0,
      dt = clamp(now - (this.time ?? now), 0, 0.1);
    this.time = now;
    this.dt = dt;
    this.age += dt;
    const struck = this.struck !== undefined && f.struck !== this.struck;
    this.struck = f.struck;
    if (struck) {
      this.age = 0;
      // What was cocked at that instant is what goes off.
      this.power = this.lead * this.force;
      this.lead = 0;
    }
    const waits = f.until < horizon;
    if (waits) {
      // A promise that turns up too late is answered small, or not at all.
      if (!this.waits) this.lead = smooth(1, 2.2, f.until);
      this.p = 1 - Math.max(0, f.until) / horizon;
      this.force = f.force;
      this.grand = f.grand;
      this.times = f.times;
    }
    this.waits = waits;
    const want = waits ? this.lead * smooth(0, 0.3, this.p) : 0;
    // It lets go on the stroke, within half a second and without a jerk, and
    // slowly if the promise is withdrawn.
    if (this.age < 0.6 && !waits) this.amp *= Math.exp(-dt * (2 + 12 * smooth(0, 0.3, this.age)));
    else this.amp += (want - this.amp) * -Math.expm1(-dt * (waits ? 7 : 2.6));
    if (this.amp < 0.002 && !waits) this.amp = 0;
    this.calm = f.calm ? 0.3 : 1;
    return struck;
  }
}
