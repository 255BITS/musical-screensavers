import { Response } from './response.js';
import { clamp, mix } from '../random.js';

// What a picture sees of a hit. Light that jumps on every note is a flash, so it
// swells for about a sixth of a second and then fades over a whole one. The
// decisions of a scene keep reading the hit itself.
export class Swells {
  constructor(count) {
    this.held = new Float32Array(count);
    this.rising = new Float32Array(count);
    this.values = new Float32Array(count);
  }
  step(dt, hits) {
    const { held, rising, values } = this;
    const k = -Math.expm1(-15 * dt),
      fade = Math.exp(-2.4 * dt);
    for (let i = 0; i < values.length; i++) {
      held[i] = Math.max(hits[i], held[i] * fade);
      rising[i] = mix(rising[i], held[i], k);
      values[i] = mix(values[i], rising[i], k);
    }
  }
}

// Envelope followers per band keep a low kick out of the treble. Two
// rates catch fast attacks and let the shape settle over several frames.
// The rolling strip carries only levels. Its oldest row is 4.27 s old.
export class Spectrum {
  constructor(nets, seed) {
    this.response = nets && new Response(nets, seed);
    this.values = new Float32Array(12);
    this.gesture = new Float32Array(4);
    this.sustain = new Float32Array(4);
    this.lightLevel = new Float32Array(4);
    this.lightBands = new Float32Array(12);
    this.resonance = new Float32Array(12);
    this.peaks = new Float32Array(12);
    this.attacks = new Float32Array(12);
    this.plucks = new Swells(12);
    this.glints = new Swells(4);
    this.history = new Float32Array(128 * 12);
    this.head = 127;
    this.drive = 0;
    this.activity = 0;
    this.hold = 0;
    this.travel = 0;
    this.centroid = 0.5;
    this.low = this.mid = this.high = 0;
  }
  step(dt, air) {
    const music = air.spectrum;
    this.response?.step(dt, music);
    // A short rest between notes belongs to the same phrase. Only the sound
    // input can start a performance. The generated motion also runs at rest.
    if (music.level > 0.025 || (this.hold > 0 && music.level > 0.008)) this.hold = 0.6;
    else this.hold = Math.max(0, this.hold - dt);
    const playing = this.hold > 0;
    this.activity = mix(this.activity, +playing, -Math.expm1(-dt * (playing ? 8 : 2)));
    if (this.activity < 0.001) this.activity = 0;
    if (this.activity > 0.999) this.activity = 1;
    // When changing a whole surface (glass, water, a star), light it
    // from the phrase. Keep the fast, per-note signal for deformation.
    const light = -Math.expm1(-dt * 0.93);
    // The shader receives a separate allowance for glints. For large
    // shapes, emphasize the front of a note relative to the previous 150 ms
    // before easing into it. This retains the beat through a dense passage
    // without snapping the camera on each new spectrum reading.
    if (this.response) {
      const k = -Math.expm1(-6.7 * dt);
      for (let i = 0; i < 4; i++) {
        const hit = this.response.punch[i];
        const energy = mix(this.response.mass[i], hit, 0.3);
        this.lightLevel[i] = mix(this.lightLevel[i], energy, light);
        this.sustain[i] = mix(this.sustain[i], hit, k);
        const aim = clamp(hit + 0.8 * (hit - this.sustain[i]), 0, 1.06);
        const rate = aim > this.gesture[i] ? 29 : 47;
        this.gesture[i] = mix(this.gesture[i], aim, -Math.expm1(-rate * dt));
      }
    }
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
      this.lightBands[i] = mix(this.lightBands[i], v, light);
      this.resonance[i] = mix(this.resonance[i], v, -Math.expm1(-dt * 8.65));
      this.history[this.head * 12 + i] = v;
      sum += v;
      moment += v * i;
    }
    this.plucks.step(dt, this.attacks);
    if (this.response) this.glints.step(dt, this.response.punch);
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
