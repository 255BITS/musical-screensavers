import { mix } from '../random.js';

// Four voices across three time scales. Keep the recent history causal.
// Training and the running viewer both read exactly the same vectors.
export class Memory {
  constructor() {
    this.data = new Float32Array(16);
    this.data.fill(-1, 0, 12);
  }
  read(dt, bands) {
    const v = this.data;
    const low = (bands[0] + bands[1] + bands[2]) / 3;
    const mid = (bands[3] + bands[4] + bands[5] + bands[6] + bands[7]) / 5;
    const high = (bands[8] + bands[9] + bands[10] + bands[11]) / 4;
    const onset = Math.max(bands[12], 0.86 * bands[13] - 0.14);
    const fast = -Math.expm1(-dt / 0.071);
    const body = -Math.expm1(-dt / 0.238);
    const baseline = -Math.expm1(-dt / 1.59);
    for (let i = 0; i < 4; i++) {
      const level = i === 0 ? low : i === 1 ? mid : i === 2 ? high : onset;
      v[i] = mix(v[i], level, fast);
      v[i + 4] = mix(v[i + 4], level, body);
      v[i + 8] = mix(v[i + 8], level, baseline);
    }
    // Retain some shape within each band and the contrast of a new attack.
    v[12] = mix(v[12], 0.5 * (bands[0] - bands[2]), body);
    v[13] = mix(v[13], 0.5 * (bands[6] - bands[3]), body);
    v[14] = mix(v[14], 0.5 * (bands[10] - bands[8]), body);
    v[15] = Math.tanh(0.84 * (v[3] - v[11]) + 0.52 * (v[0] - v[8]) + 0.31 * (v[2] - v[10]));
    return v;
  }
}
