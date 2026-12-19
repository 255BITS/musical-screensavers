import { clamp, mix, smooth } from '../random.js';
import { Hammers, performer } from './attack.js';
import { contactPoints, geometry } from './soundboard.js';
import { Strokes, taps } from './stroke.js';
import { Antiphon, restTiming } from './antiphon.js';
import { cadence } from '../transport/inertia.js';

export const tuning = {
  hammer: 0.73,
  felt: 0.69,
  drumhead: 0.42,
  bowed: 0.42,
  brushwire: 0.42,
  soundboard: 0.52,
  antiphon: 0.42,
};
export const strings = ['drumhead', 'bowed', 'brushwire'];
export { taps };
const intervals = 32;
const spread = [0.171, 0.206, 0.112],
  duration = [0.381, 0.325, 0.226];

// One latent row writes an entire response. Pitch, attack and any
// simultaneous notes are captured once. A loud drum cannot redraw a
// half-played cymbal, and a delayed crest travels even across a cut.
function excite(play, row, lane, cue, key, placement) {
  const table = new Float32Array((intervals + 1) * 8);
  for (let i = 0; i <= intervals; i++) {
    cadence(cue, i / intervals);
    play(cue, row, table.subarray(8 * i, 8 * i + 8));
  }
  return {
    id: key.id,
    ...placement,
    table,
    age: 0,
    force: key.force,
    life: duration[lane] * (1 + 0.16 * table[6] - 0.12 * cue[7]),
    travel: spread[lane] * (1 + 0.19 * table[7] + 0.12 * cue[9]),
  };
}

function radiate(note, samples) {
  const { table, age, life, force, travel } = note;
  for (let i = 0; i < taps; i++) {
    const local = age - (travel * i) / (taps - 1);
    if (local <= -0.052 || local >= life) continue;
    const p = clamp(local / life);
    const j = Math.min(intervals - 1, Math.floor(p * intervals));
    const a = p * intervals - j;
    const value = (k) => mix(table[8 * j + k], table[8 * j + k + 8], a);
    const front = value(0),
      flex = value(1),
      echo = value(2),
      hue = value(3);
    const shimmer = value(4),
      turn = value(5),
      damping = value(6),
      air = value(7);
    const attack = smooth(-0.052, 0.024, local);
    const sustain = 1 - smooth(0.07 + 0.05 * damping, 1, p);
    const envelope = attack * sustain * (1 - 0.46 * p) * (0.22 + 0.88 * clamp(force));
    const k = i * 4;
    // Light follows the leading edge. Let the material keep flexing
    // after the glint recedes, so close notes have room to sound.
    const tail = smooth(0.11 + 0.04 * turn, 0.47 + 0.11 * damping, p);
    samples[k] += envelope * (0.68 + 0.47 * front + 0.19 * shimmer) * (1 - 0.73 * tail);
    samples[k + 1] += envelope * (0.76 * flex + 0.41 * turn);
    samples[k + 2] += envelope * (0.67 * echo + 0.26 * air - 0.46 * tail);
    samples[k + 3] += envelope * (0.81 * hue + 0.23 * shimmer);
  }
}

// A single history upstream of both pictures. A frame can use the most
// recent raw packet for articulation while allowing large shapes and
// camera paths to follow the usual slow envelope.
export class Overtones {
  constructor(nets, seed) {
    const model = (name) => performer(nets[name], tuning[name]);
    this.keys = new Hammers(model('hammer'), seed, model('felt'));
    this.strings = strings.map(model);
    this.mold = model('soundboard');
    this.seed = seed;
    this.notes = strings.map(() => []);
    this.samples = strings.map(() => new Float32Array(taps * 4));
    this.pixels = new Uint8Array(3 * taps * 4);
    this.weight = new Float32Array(3);
    this.stroke = new Strokes();
    this.ensemble = new Antiphon(model('antiphon'));
    if (typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA) {
      const play = this.ensemble.play;
      this.ensemble.play = (x, row) => play(window.testMute?.includes?.('timing') ? restTiming(x) : x, row);
    }
    this.time = undefined;
    this.active = false;
    this.encode();
  }
  encode() {
    for (let lane = 0; lane < 3; lane++) {
      const base = lane * 4 * taps;
      const row = this.samples[lane];
      let sum = 0;
      for (let j = 0; j < row.length; j += 4) {
        const power = Math.tanh(row[j] * 1.14);
        sum += power;
        this.pixels[base + j] = Math.round(255 * clamp(power));
        for (let k = 1; k <= 3; k++)
          this.pixels[base + j + k] = 128 + Math.round(127 * Math.tanh(row[j + k]));
      }
      this.weight[lane] = sum / taps;
    }
  }
  // Share the fronts already on screen with the paired player. Nine
  // stops per string match the contour of a line of type. A fresh
  // packet matters when a host uses a reference instead of postMessage.
  get travelling() {
    return this.notes.some((channel) => {
      const note = channel.at(-1);
      return note && note.age <= note.travel;
    });
  }
  readout() {
    if (!this.active) return null;
    const packet = new Uint8Array(108);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j <= 8; j++) {
        const k = 4 * (i * taps + Math.round((j * (taps - 1)) / 8));
        packet.set(this.pixels.subarray(k, k + 4), 36 * i + 4 * j);
      }
    }
    return packet;
  }
  step(t, music, reduced = false) {
    if (t === this.time && this.reduced === reduced) return this.active;
    let dt = t - this.time;
    this.time = t;
    if (reduced && this.reduced) return false;
    const reset = this.reduced || reduced || !(dt > 0 && dt <= 0.28);
    this.reduced = reduced;
    if (reset) {
      for (const list of this.notes) list.length = 0;
      this.keys.reset();
      this.stroke.reset();
      this.ensemble.reset();
      dt = 1 / 30;
    }
    // A seek may land halfway through a loud, sustained chord. Establish
    // its level first and wait for a real leading edge.
    if (!reduced) {
      for (const list of this.notes) {
        for (const note of list) note.age += dt;
        while (list.length && list[0].age > 0.82) list.shift();
      }
      this.keys.step(dt, music.packet ?? music, (lane, key, cue) => {
        const list = this.notes[lane];
        if (cue) {
          const row = (this.seed + Math.imul(key.id, 73) + lane * 131) >>> 0;
          const placement = this.ensemble.place(t, lane, cue, row);
          list.push(excite(this.strings[lane], row, lane, cue, key, placement));
        } else if (list.at(-1)?.id === key.id) list.at(-1).force = key.force;
      });
    }
    const active = this.notes.some((list) => list.length);
    if (active || this.active) {
      for (let i = 0; i < 3; i++) {
        const samples = this.samples[i];
        samples.fill(0);
        for (const note of this.notes[i]) radiate(note, samples);
      }
      this.encode();
      this.stroke.update(this.notes, t);
    }
    this.active = active;
    return active;
  }
}

// A volume instead of a flat timing mask. A new fragment passing through
// a cell sounds at its own brightness. One learned row throughout the
// volume keeps paths continuous. Two RGB sets hold arrival and strength.
export const width = 22,
  height = 13,
  depth = 4;
export function makeBoard(play, name, seed) {
  const sites = contactPoints[name];
  if (!sites) throw Error('Unscored scene ' + name);
  // Store the two volumes back to back. The Canvas reader can still
  // address each independently and WebGL uploads one eight-slice texture.
  const size = width * height * depth * 4;
  const packed = new Uint8Array(2 * size);
  const time = packed.subarray(0, size);
  const tone = packed.subarray(size);
  const x = new Float32Array(16),
    y = new Float32Array(8);
  let j = 0;
  for (let k = 0; k < depth; k++)
    for (let v = 0; v < height; v++)
      for (let u = 0; u < width; u++) {
        geometry(sites, (u + 0.5) / width, (v + 0.5) / height, k / (depth - 1), x);
        play(x, seed, y);
        for (let i = 0; i < 3; i++) {
          time[j + i] = Math.round(255 * clamp(0.49 + 0.72 * y[i]));
          tone[j + i] = Math.round(255 * clamp(0.58 + 0.51 * y[i + 3]));
        }
        time[j + 3] = Math.round(127.5 * (1 + y[6]));
        tone[j + 3] = Math.round(127.5 * (1 + y[7]));
        j += 4;
      }
  return { time, tone, packed };
}
