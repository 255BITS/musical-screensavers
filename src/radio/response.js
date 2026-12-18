import { clamp, mix, random, smooth } from '../random.js';
import { Memory } from './memory.js';
import { Features } from './features.js';

// Keep a style for several bars. Music conditions every forward pass,
// while the prior gradually changes the interpretation of a repeated note.
export function voice(net, rng, duration) {
  const choose = () => Math.floor(rng() * net.count);
  const output = new Float32Array(8);
  let from = choose(),
    to = choose(),
    age = 0;
  return (dt, input) => {
    age += dt;
    if (age > duration) {
      age -= duration;
      from = to;
      to = choose();
    }
    net.between(from, to, smooth(0.41 * duration, duration, age), output, 0, input);
    return output;
  };
}

export const controls = ['punch', 'inflect', 'wash', 'reverb', 'mass', 'lean', 'tideIn', 'tideOut'];

export function audible(input, level) {
  let energy = level;
  for (let i = 0; i < 12; i++) energy = Math.max(energy, 0.5 + 0.5 * input[i]);
  return smooth(0.008, 0.113, energy);
}

export function tideStep(dt, gate, tide, sweep, wake) {
  // Fast sweep and slow wake are learned as a pair. The latter
  // keeps moving when a note ends, even at the same current level.
  const front = -Math.expm1(-3.81 * dt),
    back = -Math.expm1(-1.79 * dt);
  for (let i = 0; i < 4; i++) {
    sweep[i] = mix(sweep[i], clamp(tide[i], -1, 1) * gate, front);
    wake[i] = mix(wake[i], clamp(tide[4 + i], -1, 1) * gate, back);
  }
}

export class Response {
  constructor(nets, seed) {
    this.features = new Features();
    const rng = random(seed ^ 0x7ec5fb28);
    this.downbeat = voice(nets.downbeat, rng, 5.73 + 2.4 * rng());
    this.afterglow = voice(nets.afterglow, rng, 9.8 + 4.2 * rng());
    this.memory = new Memory();
    this.legato = voice(nets.legato, rng, 11 + 3 * rng());
    this.undertow = voice(nets.undertow, rng, 8.4 + 4.2 * rng());
    this.pressure = new Float32Array(4);
    this.floor = new Float32Array(4);
    this.breath = 0;
    // Let the recent level settle if playback was already loud on entry.
    this.wait = 0.91;
    this.armed = false;
    this.attack = 0;
    this.emphasis = 0;
    this.accents = 0;
    for (const key of controls) this[key] = new Float32Array(4);
    this.flow = 0;
  }
  step(dt, music) {
    const input = this.features.read(dt, music);
    const fast = this.downbeat(dt, input);
    const slow = this.afterglow(dt, input);
    const memory = this.memory.read(dt, input);
    const weight = this.legato(dt, memory);
    const tide = this.undertow(dt, memory);
    // A loud held note is not a new accent. Only a real onset that rises
    // well above its own recent history can briefly accelerate large shapes.
    this.wait -= dt;
    this.emphasis *= Math.exp(-dt * 3.45);
    // Arm on a lull, then let the music envelope catch up for two ticks.
    // A sustained high level can never become an onset by aging in place.
    const onset = Math.max(music.beat, music.edge);
    this.attack -= dt;
    if (onset < 0.42) this.armed = true;
    if (this.armed && onset > 0.74) {
      this.armed = false;
      if (this.wait <= 0) this.attack = 0.075;
    }
    if (
      this.wait <= 0 &&
      this.attack > 0 &&
      music.level > 0.28 &&
      memory[15] > 0.72 &&
      memory[3] - memory[11] > 0.72
    ) {
      this.emphasis = 1;
      this.wait = 6.4;
      this.accents++;
    }
    const gate = audible(input, music.level);
    tideStep(dt, gate, tide, this.tideIn, this.tideOut);
    for (let i = 0; i < 4; i++) {
      // Preserve the front of a note even in a compressed mix. Only
      // localized details use these four short envelopes.
      const key = clamp(0.51 + 0.56 * fast[i]) * gate;
      this.floor[i] = mix(this.floor[i], key, -Math.expm1(-dt * 1.65));
      const hit = clamp(0.68 * key + 1.21 * (key - this.floor[i]));
      const rate = hit > this.punch[i] ? 40 : i === 2 ? 10.1 : 6.8;
      this.punch[i] = mix(this.punch[i], hit, -Math.expm1(-dt * rate));
      this.inflect[i] = mix(this.inflect[i], clamp(fast[4 + i], -1, 1) * gate, -Math.expm1(-dt * 6.4));
      this.wash[i] = mix(this.wash[i], clamp(slow[i], -1, 1) * gate, -Math.expm1(-dt * 1.91));
      this.reverb[i] = mix(this.reverb[i], clamp(slow[4 + i], -1, 1) * gate, -Math.expm1(-dt * 1.49));
      const goal = clamp(0.51 + 0.6 * weight[i]) * gate;
      this.pressure[i] = mix(this.pressure[i], goal, -Math.expm1(-dt * (12 + 9 * this.emphasis)));
      this.mass[i] = mix(this.mass[i], this.pressure[i], -Math.expm1(-dt * (8 + 6 * this.emphasis)));
      this.lean[i] = mix(this.lean[i], clamp(weight[i + 4], -1, 1) * gate, -Math.expm1(-dt * 4.03));
    }
    // Integrate the tempo change so a kick never jumps the camera.
    this.breath = mix(
      this.breath,
      0.28 * this.mass[3] + 0.16 * this.mass[1] + 0.13 * this.wash[1],
      -Math.expm1(-dt * 5.3)
    );
    this.flow += dt * this.breath;
  }
}
