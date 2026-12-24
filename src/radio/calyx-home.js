import { clamp, mix } from '../random.js';
import { each, flock } from './calyx-tale.js';

// The great flower comes home as a flower closing, not as a crowd: every bird
// drops onto its own spoke from above the rim, the longest petals' row first and
// each row inside the last a moment later, and folds away as it gets there.
// So no two wait in one place. Staging, nothing here is learned.
const first = 1.3,
  apart = 0.38;

export class Homecoming {
  constructor() {
    this.way = Array.from({ length: flock }, () => ({
      on: false,
      age: 0,
      long: 0,
      // Start, two handles and end of a curve.
      p: new Float64Array(12),
    }));
  }
  leave(b) {
    if (b.i < each || b.i >= flock) return;
    const w = this.way[b.i],
      row = Math.floor(b.i / each),
      { p } = w;
    const c = Math.cos(b.seat),
      s = Math.sin(b.seat),
      r = 3.4 - 0.42 * row;
    w.on = true;
    w.age = 0;
    w.long = first + apart * (row - 1) + 0.012 * b.spot;
    p.set(b.at, 0);
    p.set([(r + 0.9) * c, 3.3, (r + 0.9) * s], 6);
    p.set([r * c, 0.45, r * s], 9);
    // It first goes on the way it was going, then over toward its spoke.
    for (let k = 0; k < 3; k++) p[3 + k] = mix(p[k], p[6 + k], 0.3) + 0.3 * b.go[k];
    p[4] += 1.5;
  }
  stop(i) {
    if (i < flock) this.way[i].on = false;
  }
  // Puts the bird on its curve; push gets how hard it turned, for its roll.
  // Returns how far along it is, or -1 if it has no curve.
  move(b, dt, push) {
    const w = this.way[b.i];
    if (!w?.on) return -1;
    w.age += dt;
    const u = clamp(w.age / w.long),
      q = u * u * (3 - 2 * u),
      m = 1 - q,
      { p } = w;
    for (let k = 0; k < 3; k++) {
      const at = m * m * m * p[k] + 3 * m * q * (m * p[3 + k] + q * p[6 + k]) + q * q * q * p[9 + k];
      const go = (at - b.at[k]) / dt;
      push[k] = clamp((go - b.go[k]) / dt, -12, 12);
      b.go[k] = go;
      b.at[k] = at;
    }
    return u;
  }
}
