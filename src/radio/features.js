import { clamp } from '../random.js';

// Shared by the player and the score encoder. Two differences distinguish
// the front of a note from a sustained tone with the same amplitude.
export class Features {
  constructor() {
    this.input = new Float32Array(16);
    this.low = this.high = 0;
  }
  read(dt, music) {
    const x = this.input;
    let lo = 0,
      hi = 0;
    for (let i = 0; i < 12; i++) {
      const level = clamp(music.detail?.[i] ?? (i < 3 ? music.bass : i < 8 ? music.mid : music.high));
      x[i] = 2 * level - 1;
      if (i < 3) lo += level / 3;
      if (i >= 8) hi += level / 4;
    }
    const k = -Math.expm1(-dt * 1.31);
    this.low += (lo - this.low) * k;
    this.high += (hi - this.high) * k;
    x[12] = 2 * clamp(music.beat) - 1;
    x[13] = 2 * clamp(music.edge) - 1;
    x[14] = Math.tanh(5 * (lo - this.low));
    x[15] = Math.tanh(5 * (hi - this.high));
    return x;
  }
}
