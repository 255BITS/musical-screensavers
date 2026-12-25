import { CIRCLES } from './epicycle-math.js';

// The second machine unfolds from its hub: the great circles one at a time, the
// small ones after them in a rush, each thrown out by the same spring as a circle
// that a beat adds. It folds away in the reverse order.
export class Unfolding {
  constructor() {
    this.weight = new Float32Array(CIRCLES);
    this.speed = new Float32Array(CIRCLES);
  }
  step(dt, share) {
    const out = share * 20.5;
    for (let i = 0; i < CIRCLES; i++) {
      const goal = out > (i < 12 ? i : 12 + (8 * (i - 12)) / (CIRCLES - 12)) ? 1 : 0;
      // Folding away is gentler than springing out.
      this.speed[i] += dt * ((goal - this.weight[i]) * (goal ? 190 : 55) - this.speed[i] * (goal ? 17 : 13));
      this.weight[i] = Math.max(0, this.weight[i] + dt * this.speed[i]);
      if (!goal && this.weight[i] < 0.004) this.weight[i] = this.speed[i] = 0;
    }
  }
}
