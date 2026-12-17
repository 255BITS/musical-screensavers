import { clamp, mix, random, smooth } from '../random.js';
import { Features } from './features.js';

// Keep a style for several bars. Music conditions every forward pass,
// while the prior gradually changes the interpretation of a repeated note.
function voice(net, rng, duration) {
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

export const controls = ['punch', 'inflect', 'wash', 'reverb'];

export class Response {
  constructor(nets, seed) {
    this.features = new Features();
    const rng = random(seed ^ 0x7ec5fb28);
    this.downbeat = voice(nets.downbeat, rng, 5.73 + 2.4 * rng());
    this.afterglow = voice(nets.afterglow, rng, 9.8 + 4.2 * rng());
    this.floor = new Float32Array(4);
    for (const key of controls) this[key] = new Float32Array(4);
    this.flow = 0;
  }
  step(dt, music) {
    const input = this.features.read(dt, music);
    const fast = this.downbeat(dt, input);
    const slow = this.afterglow(dt, input);
    let energy = music.level;
    for (let i = 0; i < 12; i++) energy = Math.max(energy, 0.5 + 0.5 * input[i]);
    const gate = smooth(0.008, 0.113, energy);
    for (let i = 0; i < 4; i++) {
      // Preserve the front of a note even in a compressed mix. Only
      // localized details use these four short envelopes.
      const key = clamp(0.51 + 0.56 * fast[i]) * gate;
      this.floor[i] = mix(this.floor[i], key, -Math.expm1(-dt * 1.65));
      const hit = clamp(0.68 * key + 1.21 * (key - this.floor[i]));
      const rate = hit > this.punch[i] ? 40 : i === 2 ? 10.1 : 6.8;
      this.punch[i] = mix(this.punch[i], hit, -Math.expm1(-dt * rate));
      this.inflect[i] = mix(this.inflect[i], clamp(fast[4 + i], -1, 1) * gate, -Math.expm1(-dt * 10.3));
      this.wash[i] = mix(this.wash[i], clamp(slow[i], -1, 1) * gate, -Math.expm1(-dt * 2.61));
      this.reverb[i] = mix(this.reverb[i], clamp(slow[4 + i], -1, 1) * gate, -Math.expm1(-dt * 1.54));
    }
    // Integrate the tempo change so a kick never jumps the camera.
    this.flow += dt * (0.28 * this.punch[3] + 0.16 * this.punch[1] + 0.13 * this.wash[1]);
  }
}
