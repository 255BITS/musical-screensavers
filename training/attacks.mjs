// Real 24 kHz mixes through the player meter. The validation and test
// clips use different arrangements, pitches, levels and placements.
// For every frame retain the live/held pair and the previous live cue.
import { readFileSync, writeFileSync } from 'node:fs';
import { Attacks } from '../src/radio/attack.js';
import { phrase, record } from './ear-training.mjs';
export { phrase, record };

const rate = 24000;

// Display times do not line up with the 512-sample hops of the mixer.
// A slow frame may skip a packet. A fast frame may see one twice. Keep
// the regular stream exactly reproducible when there is no jitter source.
export function* displayTicks(count, fps, phase, jitter) {
  const hop = 512 / rate;
  if (!jitter) {
    for (let f = 0; ; f++) {
      const t = (f + phase) / fps;
      const k = Math.floor((t * rate) / 512) - 1;
      if (k < 0) continue;
      if (k >= count) break;
      yield { k, t, dt: 1 / fps };
    }
    return;
  }
  let k = -1,
    t = phase / fps,
    previous = t - 1 / fps;
  // The jitter range is shorter than one hop, so delivery stays in order.
  let arrival = hop + 0.018 * jitter();
  while (k < count - 1) {
    while (k + 1 < count && t >= arrival) {
      k++;
      arrival = (k + 2) * hop + 0.018 * jitter();
    }
    if (k >= 0) yield { k, t, dt: t - previous };
    previous = t;
    t += (0.62 + 0.76 * jitter() + (jitter() < 0.028 ? 1 : 0)) / fps;
  }
}

export function readings(frames, fps, quantize = true) {
  const readings = [];
  for (let j = 0; ; j++) {
    const i = Math.floor((j * rate) / (512 * fps));
    if (i >= frames.length) break;
    readings.push(record(frames[i], quantize));
  }
  return readings;
}

function save(split, tracks, seed, count) {
  const all = [];
  const take = (frames, fps, quantize) => {
    const detect = new Attacks();
    let prev;
    for (const sample of readings(frames, fps, quantize)) {
      const now = detect.read(1 / fps, sample);
      all.push(...now, ...detect.held, ...(prev ?? now));
      prev = now.slice();
    }
  };
  for (let j = 0; j < count; j++) {
    const { frames } = phrase(seed + j);
    take(frames, 30, true);
    take(frames, j % 2 ? 24 : 60, false);
  }
  for (const name of tracks) {
    const folder = process.argv.includes('--recorded') && name !== 'waltz' ? 'build/recorded/' : 'build/';
    const frames = JSON.parse(readFileSync(folder + name + '.json'));
    for (const fps of [30, 60]) take(frames, fps, fps === 30);
  }
  const vector = Float32Array.from(all);
  if (!vector.every((x) => Math.abs(x) <= 1)) throw Error('Non-finite or unscaled attack');
  writeFileSync('build/attacks-' + split + '.bin', new Uint8Array(vector.buffer));
  console.log(split, all.length / 48, 'three-way attacks');
}
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  save('train', ['night-drive', 'waltz', 'crossings'], 8500, 24);
  save('valid', [], 5000, 8);
  save('holdout', [], 1000, 8);
  for (const name of ['gravity', 'lightwriting', 'afterimages', 'electric-reef'])
    save(name === 'electric-reef' ? 'reef' : name, [name], 0, 0);
}
