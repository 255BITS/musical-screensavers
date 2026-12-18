import cards from '../transitions/scenes.json' with { type: 'json' };
import { clamp, mix, random, smooth } from '../random.js';

// One style across the width of the instrument. Replaying it at nine
// positions lets the network answer a note differently on either side.
// Neither the song's position nor any button state is a network output.
export function counterpoint(net, seed) {
  const rng = random(seed ^ 0x30e4bd17);
  const choose = () => Math.floor(rng() * net.count);
  let from = choose(),
    to = choose(),
    age = 0;
  const period = 8.2 + 3.9 * rng();
  const input = new Float32Array(16);
  const raw = new Float32Array(8);
  const values = new Float32Array(9 * 8);
  return (ticks, scene, pass, memory) => {
    const a = cards[pass?.source ?? scene],
      b = cards[scene];
    const phase = pass?.controls[0] ?? 1;
    age += ticks / 30;
    if (age >= period) {
      from = to;
      to = choose();
      age -= period;
    }
    const style = smooth(0.38 * period, period, age);
    for (let i = 0; i < 6; i++) input[i] = mix(a[i], b[i], phase);
    input.set(memory.subarray(0, 8), 6);
    input[14] = memory[15];
    const body = -Math.expm1(-ticks / 4.5);
    const light = -Math.expm1(-ticks / 1.8);
    const packed = new Int8Array(values.length);
    for (let j = 0; j < 9; j++) {
      input[15] = j * 0.25 - 1;
      net.between(from, to, style, raw, 0, input);
      for (let i = 0; i < 8; i++) {
        const k = j * 8 + i;
        values[k] = mix(values[k], clamp(raw[i], -1, 1), i === 2 || i === 5 ? light : body);
        packed[k] = Math.round(values[k] * 127);
      }
    }
    return packed;
  };
}
