import { clamp, mix, smooth, TAU } from '../random.js';

// Play a learned impulse as a movement. One tap is one point along the
// object, e.g. the wrist, middle or tip of an arm. Use the same performance
// for the entire gesture, even when another note lands during the release.
export const taps = 64;

function stroke(note, values, offset) {
  const { age, life, table, force, voice } = note;
  // Stretch the release, especially for the drum. Start with a small
  // catch on the first frame and let the weight arrive after it.
  const duration = Math.min(0.54, life * 1.28);
  // A cymbal can reach full travel sooner than a kick. Keep a small
  // first-frame catch even at 24 Hz, then let the larger stroke load
  // over the next two or three frames. No added delay to the detector.
  const onset = -0.016;
  // Antiphon chooses the reach and spread once. Never stretch the
  // trail past the last retained note or speed up a releasing stroke.
  const travel = Math.min(0.82 - duration, note.travel * (1 + 0.24 * voice[6]));
  const power = (0.24 + 0.86 * clamp(force)) * (0.95 + 0.17 * voice[7]);
  const focus = 0.84 + 0.16 * voice[1];
  const end = table.length / 8 - 1;
  for (let j = 0; j < taps; j++) {
    const k = offset + 4 * j;
    const u = j / (taps - 1);
    const local = age - travel * u;
    if (local <= onset || local >= duration) continue;
    const t = clamp(local / duration);
    const p = t * end;
    const i = Math.min(end - 1, Math.floor(p));
    const value = (n) => mix(table[8 * i + n], table[8 * i + 8 + n], p - i);
    const push = value(0),
      flex = value(1),
      rebound = value(2),
      roll = value(5);
    // The end positions belong to the animation. The generator supplies
    // the intervening pressure, curl, overshoot and direction of travel.
    const gate =
      power * smooth(onset, 0.06 + 0.12 * life + 0.008 * value(6), local) * (1 - smooth(0.14, 1, t));
    const weight = gate * (0.67 + 0.39 * push + 0.15 * value(4));
    const sweep = 1.43 * voice[3] * u + 1.17 * voice[4] * t;
    const angle = note.angle + sweep + 0.61 * value(3) + 0.46 * value(7);
    values[k] += weight;
    values[k + 1] += gate * (0.81 * flex + 0.43 * rebound + 0.25 * roll);
    // A circular first moment lets different members of a school,
    // petals or neighbouring keys take turns without switching abruptly.
    values[k + 2] += focus * weight * Math.cos(angle);
    values[k + 3] += focus * weight * Math.sin(angle);
  }
}

export class Strokes {
  constructor() {
    this.values = new Float32Array(12 * taps);
    this.pixels = new Uint8Array(12 * taps);
    this.reset();
  }
  reset() {
    this.values.fill(0);
    this.pixels.fill(128);
    for (let k = 0; k < this.pixels.length; k += 4) this.pixels[k] = 0;
    this.lastAccent = -Infinity;
    this.spark = 0;
  }
  update(notes, t = 0) {
    // A single accent budget for BOTH sides of a transition. Save the
    // polished highlights for a strong chord. A roll can't keep them lit.
    if (
      t - this.lastAccent >= 5.5 &&
      notes.every((list) => {
        const n = list.at(-1);
        return n && n.age < 0.086 && n.force > 0.62;
      })
    )
      this.lastAccent = t;
    const age = t - this.lastAccent;
    this.spark = smooth(0, 0.17, age) * (1 - smooth(0.17, 0.57, age));
    const { values, pixels } = this;
    values.fill(0);
    for (let i = 0; i < 3; i++) {
      for (const note of notes[i]) stroke(note, values, 4 * taps * i);
    }
    // Limit the sum, not each note individually. Keep the circular
    // components inside the resulting radius even for a dense roll.
    for (let k = 0; k < values.length; k += 4) {
      const sum = values[k];
      const value = Math.tanh(sum);
      const scale = sum > 0 ? value / sum : 0;
      pixels[k] = Math.round(255 * value);
      pixels[k + 1] = 128 + Math.round(127 * Math.tanh(values[k + 1]));
      pixels[k + 2] = 128 + Math.round(127 * values[k + 2] * scale);
      pixels[k + 3] = 128 + Math.round(127 * values[k + 3] * scale);
    }
  }
  // Canvas, CPU geometry and GLSL interpolate the same quantized taps.
  at(lane, distance = 0, channel = 0) {
    const p = clamp(distance) * (taps - 1);
    const j = Math.min(taps - 2, Math.floor(p));
    const k = (lane * taps + j) * 4 + channel;
    const q = mix(this.pixels[k], this.pixels[k + 4], p - j);
    return channel ? (q - 128) / 127 : q / 255;
  }
  // A hanging ornament tips away from its hook, then swings back as
  // the weight catches up. Both samples belong to the original note.
  swing(lane) {
    return this.at(lane, 0.21) - 0.81 * this.at(lane, 0.96) + 0.31 * this.at(lane, 0.56, 1);
  }
  part(lane, distance, seat) {
    // Most members are at rest. Avoid two trigonometric calls for each
    // one, especially on the software renderer.
    const p = clamp(distance) * (taps - 1);
    const j = Math.min(taps - 2, Math.floor(p)),
      f = p - j;
    const k = (lane * taps + j) * 4,
      v = this.pixels;
    const weight = mix(v[k], v[k + 4], f) / 255;
    if (!weight) return 0;
    const x = mix(v[k + 2], v[k + 6], f) - 128;
    const y = mix(v[k + 3], v[k + 7], f) - 128;
    const a = TAU * seat;
    const direction = (x * Math.cos(a) + y * Math.sin(a)) / 127;
    const share = clamp(0.49 * weight + 0.51 * direction, 0, weight);
    return share * (0.29 + (0.71 * share) / Math.max(1 / 255, weight));
  }
}
