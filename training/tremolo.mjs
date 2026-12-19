// Record the signals that actually arrive on the three trained strings.
// Store pairs at the same position on a title. Sampling the same phrase
// with different musical styles is part of the training distribution.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Overtones } from '../src/radio/overtones.js';
import { random } from '../src/random.js';
import { models } from '../tests/load.mjs';
import { phrase, record } from './attacks.mjs';

const takes = [
  ['train', 23100, 32, ['waltz', 'crossings', 'night-drive']],
  ['valid', 41270, 10, []],
  ['holdout', 39500, 10, []],
  ['reef', 31620, 0, ['electric-reef']],
  ['afterimages', 47111, 0, ['afterimages']],
  ['lightwriting', 56216, 0, ['lightwriting']],
  ['gravity', 80027, 0, ['gravity']],
];
const silence = Uint8Array.from({ length: 108 }, (_, k) => (k % 4 ? 128 : 0));
const records = [];
for (const [name, seed, n, tracks] of takes) {
  const rng = random(seed),
    pairs = [];
  const play = (frames) => {
    const sound = new Overtones(models.nets, Math.floor(1e6 * rng()));
    let last = silence;
    for (let tick = 0; ; tick++) {
      const t = tick / 30;
      const i = Math.floor((t * 24000) / 512);
      if (i >= frames.length) break;
      sound.step(t, record(frames[i], true));
      const current = sound.readout() ?? silence;
      const j = Math.floor(9 * rng());
      const pos = [4 * j, 36 + 4 * (8 - j), 72 + 8 * Math.abs(j - 4)];
      const power = Math.max(...pos.map((k) => Math.max(last[k], current[k])));
      if (power > 8 || rng() < 0.11) {
        pairs.push(j);
        for (const packet of [current, last]) for (const k of pos) pairs.push(...packet.subarray(k, k + 4));
      }
      last = current;
    }
  };
  for (let j = 0; j < n; j++) play(phrase(seed + j).frames);
  for (const tune of tracks) {
    const path = process.argv.includes('--recorded') && tune !== 'waltz' ? 'build/recorded/' : 'build/';
    play(JSON.parse(readFileSync(path + tune + '.json')));
  }
  assert.ok(pairs.length > 0 && pairs.length % 25 === 0);
  console.log(name, pairs.length / 25, 'pairs of wave samples');
  records.push(Buffer.from(pairs));
}
const sizes = Buffer.alloc(4 * records.length);
records.forEach((row, i) => sizes.writeUInt32LE(row.length / 25, i * 4));
writeFileSync(
  process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'build/tremolo.bin.gz',
  gzipSync(Buffer.concat([sizes, ...records]), { level: 9 })
);
