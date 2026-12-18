import { clamp, mix, random, smooth, wrap } from './random.js';

// The first four outputs of each 12-D score model describe the sound for
// which the other eight are a response. Sample from the compatible part
// of its learned prior. Racing exponential clocks weights each candidate
// by exp(-distance²/temperature), without always choosing the same row.
export function listen(net, rng, sound, out = new Float32Array(12), temperature = 0.276) {
  const rows = net.context;
  let first = Infinity,
    second = Infinity,
    a = 0,
    b = 0;
  for (let i = 0; i < net.count; i++) {
    const p = i * 12;
    const distance =
      (rows[p] - sound[0]) ** 2 +
      (rows[p + 1] - sound[1]) ** 2 +
      (rows[p + 2] - sound[2]) ** 2 +
      (rows[p + 3] - sound[3]) ** 2;
    const score = distance + temperature * Math.log(-Math.log(rng() || 1e-12));
    if (score < first) {
      second = first;
      first = score;
      b = a;
      a = i;
    } else if (score < second) {
      second = score;
      b = i;
    }
  }
  net.between(a, b, 0.024 + 0.127 * rng(), out);
  for (let i = 0; i < out.length; i++) out[i] = clamp(out[i], -1, 1);
  return out;
}

// The hand channel alone is tightly clustered near two values. Read
// direction and color from the same joint sample so both ends of a
// vocabulary stay reachable, even during an entire quiet evening.
export function verseIndex(v, count) {
  // The same gesture can span the end of the list. Wrap it back into the
  // vocabulary so a big flourish doesn't always choose the last shape.
  const turn = 0.5 + 0.52 * v[4] + 0.27 * v[7] - 0.23 * v[8];
  return Math.floor(wrap(turn, 1) * count);
}

export const quiet = [-0.72, 0, -0.65, 0];

// Use relative dynamics as well as absolute level: mastered tracks often
// spend almost the whole song at the top of the level meter.
export class Phrase {
  constructor() {
    this.sound = new Float32Array(quiet);
    this.energy = this.baseline = this.color = this.hits = 0;
  }
  advance(dt, music) {
    const short = -Math.expm1(-dt / 1.17);
    const long = -Math.expm1(-dt / 6.42);
    const { bass, mid, high, beat, level, edge } = music;
    const power = (bass + mid + high) / 3;
    const energy = 0.23 * level + 0.77 * power;
    this.energy = mix(this.energy, energy, short);
    this.baseline = mix(this.baseline, energy, long);
    this.color = mix(this.color, (high - bass) / (power + 0.18), short);
    this.hits = mix(this.hits, Math.max(beat, edge * 0.78), short);
    this.sound[0] = Math.tanh(3.43 * this.energy - 0.91 + 1.23 * (this.energy - this.baseline));
    this.sound[1] = Math.tanh(this.color * 1.46);
    this.sound[2] = Math.tanh(5.39 * this.hits - 0.775);
    this.sound[3] = Math.tanh(4.8 * (this.energy - this.baseline));
  }
}

// A new take samples an opening, a destination and a lettering gesture.
// Subsequent camera moves end on fresh samples of the evolving phrase.
export class Take {
  constructor(models, seed) {
    this.nets = models.nets;
    this.rng = random(seed ^ 0x8cc571);
    this.shot = new Float32Array(12);
    this.from = new Float32Array(12);
    this.to = new Float32Array(12);
    this.begin(0);
  }
  begin(start, sound = quiet, score) {
    this.start = start;
    this.sound = sound;
    this.score = score || listen(this.nets.overture, this.rng, sound);
    this.verse = listen(this.nets.verse, this.rng, sound);
    listen(this.nets.vantage, this.rng, sound, this.shot);
    this.next(start, sound);
  }
  next(at, sound) {
    this.at = at;
    this.from.set(this.shot);
    listen(this.nets.vantage, this.rng, sound, this.to);
    this.span = 10.15 - 3.57 * this.to[11] + 1.1 * this.score[8];
  }
  advance(t, air) {
    const q = smooth(0, this.span, t - this.at);
    for (let i = 0; i < 12; i++) this.shot[i] = mix(this.from[i], this.to[i], q);
    if (q === 1) this.next(t, air.phrase.sound);
  }
}

// Run the small attack generator only on a new transient. Phase carries a
// crest across actual geometry. The decay never changes the whole screen.
export class Accent {
  constructor(net, rng) {
    this.net = net;
    this.rng = rng;
    this.code = new Float32Array(12);
    this.sound = new Float32Array(4);
    this.age = 2;
    this.body = this.glint = this.peak = this.strength = this.low = this.high = 0;
    this.phase = 2;
    this.count = 0;
  }
  advance(dt, m) {
    const c = this.code;
    this.age += dt;
    const bass = clamp((m.bass - this.low) * 2.65);
    const high = clamp((m.high - this.high) * 2.18);
    const hit = Math.max(m.beat, 0.91 * m.edge, bass, high);
    this.low = mix(this.low, m.bass, -Math.expm1(-dt * 4.8));
    this.high = mix(this.high, m.high, -Math.expm1(-dt * 6.33));
    this.fresh = m.level > 0.012 && this.age > 0.224 && hit > 0.235 && hit > this.peak + 0.055;
    if (this.fresh) {
      this.sound[0] = 2 * m.bass - 1;
      this.sound[1] = 2 * m.mid - 1;
      this.sound[2] = 2 * m.high - 1;
      this.sound[3] = 2 * hit - 1;
      listen(this.net, this.rng, this.sound, c);
      this.age = 0;
      this.count++;
      this.strength = clamp(1.48 * hit);
      this.body = this.strength * (0.66 + 0.34 * c[4]);
      this.glint = this.strength * (0.65 + 0.35 * c[5]);
    } else {
      this.body *= Math.exp(-dt * (5.31 - 1.62 * c[11]));
      this.glint *= Math.exp(-dt * (7.55 - 1.74 * c[11]));
    }
    this.peak = Math.max(hit, this.peak * Math.exp(-dt * 6.1));
    this.phase = Math.min(2, this.age * (1.5 + 0.54 * c[6]));
  }
}
