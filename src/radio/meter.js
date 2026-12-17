import { Response } from './response.js';
import { clamp, mix } from '../random.js';

// Envelope followers per band keep a low kick out of the treble. Two
// rates catch fast attacks and let the shape settle over several frames.
// The rolling strip carries only levels. Its oldest row is 4.27 s old.
export class Spectrum {
  constructor(nets, seed) {
    this.response = nets && new Response(nets, seed);
    this.values = new Float32Array(12);
    this.resonance = new Float32Array(12);
    this.peaks = new Float32Array(12);
    this.attacks = new Float32Array(12);
    this.history = new Float32Array(128 * 12);
    this.head = 127;
    this.drive = 0;
    this.travel = 0;
    this.centroid = 0.5;
    this.low = this.mid = this.high = 0;
  }
  step(dt, air) {
    const music = air.spectrum;
    this.response?.step(dt, music);
    const values = this.values,
      peaks = this.peaks;
    let sum = 0,
      moment = 0;
    this.head = (this.head + 1) & 127;
    for (let i = 0; i < 12; i++) {
      const x = clamp(music.detail?.[i] ?? (i < 3 ? music.bass : i < 8 ? music.mid : music.high));
      peaks[i] = Math.max(0.24, x, peaks[i] * Math.exp(-dt * 0.392));
      const pressure = x * (0.6 + 0.4 / peaks[i]);
      const diff = pressure - values[i];
      this.attacks[i] = Math.max(diff, Math.exp(-dt * 8.4) * this.attacks[i]);
      const v = (values[i] = mix(values[i], pressure, -Math.expm1(-dt * (diff > 0 ? 36 : 5.95))));
      this.resonance[i] = mix(this.resonance[i], v, -Math.expm1(-dt * 8.65));
      this.history[this.head * 12 + i] = v;
      sum += v;
      moment += v * i;
    }
    this.centroid = mix(this.centroid, (moment + 0.48) / (sum * 11 + 0.96), -Math.expm1(-dt * 3.13));
    this.low = (values[0] + values[1] + values[2]) / 3;
    this.mid = (values[3] + values[4] + values[5] + values[6] + values[7]) / 5;
    this.high = (values[8] + values[9] + values[10] + values[11]) / 4;
    this.drive = mix(this.drive, 0.53 * air.level + (0.47 * sum) / 12, -Math.expm1(-dt * 4.7));
    this.travel +=
      dt * (0.59 * this.drive + 0.28 * this.low + 0.32 * (this.response?.mass[3] ?? air.accent.body));
  }
  ago(band, ticks) {
    return this.history[12 * ((this.head - ticks) & 127) + band];
  }
}
