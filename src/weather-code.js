import { clamp, mix, TAU } from './random.js';
import { silence } from './audio.js';
import { Memory } from './radio/memory.js';
import { Features } from './radio/features.js';
import { Phrase, Accent } from './score.js';

// A cadence sample contains a hypothetical spectrum followed by eight
// motion controls. Search the spectrum end of the learned joint law, mix
// compatible codes, then run G again. No samples of anyone's music are stored.
export function cadence(models, rng, music, out) {
  const net = models.nets.cadence,
    data = models.cadence;
  const low = music.bass * 2 - 1,
    mid = music.mid * 2 - 1,
    high = music.high * 2 - 1;
  const attack = 2 * Math.max(music.beat, music.edge * 0.64) - 1;
  let best = Infinity,
    second = Infinity,
    a = 0,
    b = 0;
  for (let j = 0; j < net.count; j++) {
    const i = j * net.outputs;
    const dist =
      (data[i] - low) ** 2 +
      (data[i + 1] - mid) ** 2 +
      (data[i + 2] - high) ** 2 +
      0.8 * (data[i + 3] - attack) ** 2;
    const score = dist + 0.32 * rng();
    if (score < best) {
      second = best;
      b = a;
      best = score;
      a = j;
    } else if (score < second) {
      second = score;
      b = j;
    }
  }
  net.between(a, b, 0.05 + 0.39 * rng(), out);
  for (let i = 0; i < out.length; i++) out[i] = clamp(out[i], -1.25, 1.25);
}

export class Currents {
  constructor(models, rng) {
    this.rng = rng;
    this.models = models;
    this.controls = new Float32Array(12);
    this.response = new Float32Array(12);
    this.spectrum = silence;
    this.features = new Features();
    this.memory = new Memory();
    this.phrase = new Phrase();
    this.accent = new Accent(models.nets.carillon, rng);
    this.cells = Array.from({ length: 4 }, () => new Float32Array(8));
    this.age = [0, 0, 0, 0];
    this.life = [0, 0, 0, 0];
    this.flow = new Float32Array(8);
    this.t = 0;
    this.delay = 0;
    this.gate = 0;
    this.pulse = this.swell = this.shine = 0;
    this.sparkle = 0;
    this.beats = 0;
    this.gusts = 0;
    this.travel = 0;
    this.fall = 0;
    this.wind = 0;
    this.rotation = 0;
    this.level = 0;
    this.energy = 0;
    this.phase = rng() * TAU;
  }
  advance(dt, a = silence) {
    const nets = this.models.nets;
    this.t += dt;
    this.spectrum = a;
    this.memory.read(dt, this.features.read(dt, a));
    this.phrase.advance(dt, a);
    this.accent.advance(dt, a);
    this.delay -= dt;
    this.gate -= dt;
    this.justBeat = this.gate <= 0 && a.beat > 0.269 && a.level > 0.025;
    if (this.justBeat) {
      this.gate = 0.253;
      this.beats++;
    }
    if (this.delay <= 0 || this.justBeat) {
      if (a.level > 0.008) cadence(this.models, this.rng, a, this.controls);
      else this.controls.fill(0);
      this.delay = 0.13 + this.rng() * 0.086;
    }
    this.level = mix(this.level, a.level, 1 - Math.exp(-dt * 6));
    for (let i = 0; i < 12; i++)
      this.response[i] = mix(this.response[i], this.controls[i], 1 - Math.exp(-dt * 4.8));
    const code = this.response;
    this.pulse = Math.max(a.beat, this.pulse * Math.exp(-dt * 7.5));
    this.sparkle = Math.max(a.edge, a.high * 0.56, this.sparkle * Math.exp(-dt * 5.9));
    if (this.justBeat) this.pulse = Math.max(this.pulse, 0.45 + 0.19 * code[4]);
    // The neural inputs steer whole fields. Preserve the original fast
    // accents for individual lights and ease the motion of the field.
    this.swell = mix(this.swell, this.pulse, -Math.expm1(-dt * 5.25));
    this.shine = mix(this.shine, this.sparkle, -Math.expm1(-dt * 5.85));
    let gust = 0,
      spin = 0,
      speed = 0;
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      this.age[i] += dt;
      if (this.age[i] > this.life[i]) {
        nets.draft.sample(this.rng, 0.39, c);
        for (let j = 0; j < 8; j++) c[j] = clamp(c[j], -1, 1);
        this.life[i] = 3.8 + 1.25 * c[7] + this.rng() * 3.4;
        this.age[i] = this.t < 0.1 ? (this.life[i] * (i + 0.15)) / this.cells.length : 0;
        const side = this.rng() < 0.5 ? 1 : -1;
        c[0] = 1.2 + clamp(0.5 + c[0] * 0.5) * 3;
        c[1] = 0.36 + 0.43 * clamp(c[1] + 0.64);
        c[2] = clamp(c[2], -0.99, 0.99) * 4.2;
        c[3] = clamp(c[3], -0.99, 0.99) * 2.9;
        c[4] = clamp(c[4], -1, 1) * side;
        this.gusts++;
      }
      const q = this.age[i] / this.life[i];
      const amp = Math.sin(Math.PI * q);
      c[2] += c[5] * dt * 0.88;
      c[3] += c[6] * dt * 0.55;
      c[7] = amp * amp * c[1] * (1 + 0.55 * this.pulse);
      gust += c[5] * c[7];
      spin += c[4] * c[7];
      speed += c[7];
    }
    this.wind = mix(this.wind, gust * 0.61 + 0.21 * code[7] * this.level, 1 - Math.exp(-dt * 2.1));
    this.energy = speed * 0.38 + this.level * (0.44 + 0.19 * code[4]) + this.pulse * 0.47;
    this.rotation = mix(this.rotation, spin * 0.74 + 0.43 * code[7] * this.level, 1 - Math.exp(-dt * 3));
    this.travel += dt * (0.17 + this.wind * 0.91 + 0.094 * code[7] * this.level);
    this.fall += dt * (0.93 + 0.061 * this.energy + 0.14 * a.bass);
    this.phase += dt * (0.43 + 0.23 * this.energy + 0.113 * code[10]);
  }
}
