// Record the signals that actually arrive on the three trained strings.
// Store pairs across time or space. Sampling the same phrase
// with different musical styles is part of the training distribution.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { Overtones } from '../src/radio/overtones.js';
import { random } from '../src/random.js';
import { models } from '../tests/load.mjs';
import { phrase, record, displayTicks } from './attacks.mjs';
import { pickups, writePair } from './pickups.mjs';

// The album is already a timed meter capture. Replay its exact video
// frame indices. A fresh waveform has to wait for each window to close.
function* album(count) {
  for (let tick = 0; ; tick++) {
    const t = tick / 30;
    const k = Math.floor((t * 24000) / 512);
    if (k >= count) return;
    yield { k, t };
  }
}

const capture = process.argv.includes('--frozen')
  ? gunzipSync(readFileSync(new URL('./meters.json.gz', import.meta.url)))
  : null;
if (capture) {
  assert.ok(!process.argv.includes('--recorded'), 'Use one source of sound');
  assert.equal(
    createHash('sha256').update(capture).digest('hex'),
    '693e53fedf3767f11afe323845fc1a0e0c81ea05571a0409d48247e828bb5d1d'
  );
}
const frozen = capture && JSON.parse(capture);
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
  // One independent stream for adjacent pickups, so matched trials
  // see the same notes, sampled times and absolute positions.
  const across = name === 'train' && process.argv.includes('--across') ? random(953816) : null;
  const rng = random(seed),
    pairs = [];
  const play = (frames, ticks = album(frames.length)) => {
    const sound = new Overtones(models.nets, Math.floor(1e6 * rng()));
    let last = silence;
    for (const { k, t } of ticks) {
      sound.step(t, record(frames[k], true));
      const current = sound.readout() ?? silence;
      const j = Math.floor(9 * rng());
      const pos = pickups(j);
      const power = Math.max(...pos.map((k) => Math.max(last[k], current[k])));
      if (power > 8 || rng() < 0.11) writePair(pairs, j, current, last, across);
      last = current;
    }
  };
  for (let j = 0; j < n; j++) {
    const { frames } = phrase(seed + j);
    play(frames, displayTicks(frames.length, 30, 0));
  }
  for (const tune of tracks) {
    const path = process.argv.includes('--recorded') && tune !== 'waltz' ? 'build/recorded/' : 'build/';
    play(frozen ? frozen[tune] : JSON.parse(readFileSync(path + tune + '.json')));
  }
  if (name === 'train' && process.argv.includes('--delivery')) {
    // Append an independent bank. No change to validation or to any
    // held-out song, nor to rows used in the regular-clock comparison.
    const clock = random(99124);
    for (let j = 0; j < 48; j++) {
      const { frames } = phrase(61210 + j);
      play(frames, displayTicks(frames.length, [24, 30, 60][j % 3], clock(), clock));
    }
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
