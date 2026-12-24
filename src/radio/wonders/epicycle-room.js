import { CIRCLES } from './epicycle-math.js';

// How the things of the chart make room for one another.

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

// How far each train of the clockwork must give way, so that no great wheel of a
// machine passes through it: the left train to the left, the right to the right.
const teeth = (r) => 1.75 * Math.min(0.011 + 0.052 * r ** 0.8, 0.36 * r);
export function makeRoom(gears, spots, data, row, rows, into) {
  into[0] = into[1] = 0;
  for (let m = 0; m < rows; m++)
    for (let i = 0; i < 8; i++) {
      const k = 4 * (2 * m * row + i),
        r = data[k + 2];
      if (r < 0.12) continue;
      for (let j = 0; j < gears.length; j++) {
        const side = 2 * j < gears.length ? 0 : 1;
        const reach = r + teeth(r) + gears[j].r + teeth(gears[j].r) + 0.02;
        const dy = spots[3 * j + 1] - data[k + 1];
        if (Math.abs(dy) >= reach) continue;
        const need = Math.sqrt(reach * reach - dy * dy) - (side ? 1 : -1) * (spots[3 * j] - data[k]);
        if (need > into[side]) into[side] = Math.min(need, 1.6);
      }
    }
  return into;
}

// A train steps aside no farther than keeps it on the screen; for the rest of
// the room it needs, the machine stands closer to its picture. Both ease.
export class GivingWay {
  constructor() {
    this.need = [0, 0];
    this.shift = new Float32Array(2);
    this.give = new Float32Array(2);
  }
  step(dt) {
    for (let s = 0; s < 2; s++) {
      const raw = this.need[s] + this.give[s];
      this.shift[s] += (Math.min(this.need[s], 0.14) - this.shift[s]) * (1 - Math.exp(-5 * dt));
      this.give[s] += (Math.min(Math.max(0, raw - 0.1), 0.9) - this.give[s]) * (1 - Math.exp(-3 * dt));
    }
  }
}
