// Play the same mark at two adjacent instants of a vibrating wire.
// Use real frozen Stylus, Ripcord and Resonance outputs in every split.
// A stored strike earlier in the track and today's notes may differ.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { random } from '../src/random.js';
import { tension } from '../src/transport/inertia.js';
import { generator } from '../src/transport/nibs.js';
import { pickupCue, strength } from '../src/transport/groove.js';
import { smooth } from '../src/transport/setting.js';

const stylus = generator('stylus'),
  ring = generator('resonance');
const splits = ['train', 'valid', 'holdout', 'reef', 'afterimages', 'lightwriting'];
for (const [index, part] of splits.entries()) {
  const rand = random(3736 + index);
  const read = (kind) => {
    const data = readFileSync('build/' + kind + '-' + part + '.bin');
    assert.equal(data.length % 128, 0);
    return new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4);
  };
  const memory = read('memory'),
    loads = read('loads');
  const position = (data, n = 1) => 32 * Math.floor((data.length / 32 - n + 1) * rand());
  const choose = () => Math.floor(rand() * 384);
  const samples = [];
  const frame = { direction: new Int8Array(12) };
  const dt = 1 / 30;
  for (let run = 0; run < (index === 0 ? 176 : 40); run++) {
    const string = tension();
    const time = rand() * 7;
    frame.direction[7] = Math.floor(rand() * 254) - 127;
    frame.bend = 2 * rand() - 1;
    const row = choose(),
      contact = choose();
    const anchor = rand(),
      force = run % 3 !== 0;
    const m = position(memory, 56);
    const load = position(loads, 56);
    let previous;
    for (let i = 0; i < 56; i++) {
      const at = load + i * 32;
      const cue = loads.subarray(at, at + 16);
      const signal = ring.run(cue, contact, new Float32Array(8));
      const gain = smooth(0.5 + 0.5 * cue[1]);
      for (let j = 0; j < 8; j++) signal[j] *= gain;
      const p = m + i * 32;
      const wire = string(
        time + i * dt,
        dt,
        frame,
        memory.subarray(p, p + 16),
        false,
        true,
        force ? { x: anchor, row: contact, signal } : null
      );
      if (i >= 12) {
        for (let j = 0; j < 2; j++) {
          const n = 1 + Math.floor(12 * rand());
          const start = position(memory, n);
          let ink;
          for (let k = 0; k < n; k++) {
            const step = start + 32 * k;
            const stamp = stylus.run(memory.subarray(step, step + 16), row, new Float32Array(8));
            if (!ink || strength(ink) < strength(stamp)) ink = stamp;
          }
          const x = rand();
          for (const line of [wire, previous]) samples.push(...pickupCue(new Float32Array(16), ink, line, x));
        }
      }
      previous = wire.slice();
    }
  }
  assert.ok(samples.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
  console.log(part, samples.length / 32, 'strikes');
  writeFileSync('build/grooves-' + part + '.bin', new Float32Array(samples));
}
