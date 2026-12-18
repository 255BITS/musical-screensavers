// Encoder for the separate body movement model. Adjacent frames remain
// together throughout the split, including each copy with the meter filter.
import { readFileSync, writeFileSync } from 'node:fs';
import { Features } from '../src/radio/features.js';
import { Phrase } from '../src/score.js';
import { Memory } from '../src/radio/memory.js';
import { follow } from '../src/audio.js';
import { random, clamp } from '../src/random.js';

// A released player contains the exact gallery meters, including both
// independent evaluation songs. The Christmas waltz has its own score.
function levels(name) {
  const recorded = process.argv.includes('--recorded') && name !== 'waltz';
  const folder = recorded ? 'build/recorded/' : 'build/';
  return JSON.parse(readFileSync(folder + name + '.json'));
}

const parts = { train: [], valid: [], holdout: [], reef: [] };
const phrases = { train: [], valid: [], holdout: [], reef: [] };
function encode(frames, filtered, part) {
  const phrase = new Phrase();
  const history = new Memory(),
    features = new Features();
  const current = new Float64Array(18);
  const dt = 1 / 30;
  let prev;
  for (let i = 0; ; i++) {
    const j = Math.floor((i * dt * 24000) / 512);
    if (j >= frames.length) break;
    const row = frames[j];
    for (let k = 0; k < 18; k++) {
      const value = filtered && k >= 6 ? Math.round(255 * row[k]) / 255 : row[k];
      current[k] = filtered ? follow(current[k], value, dt, k >= 6, k === 3) : value;
    }
    const [bass, mid, high, beat, level, edge, ...detail] = current;
    const x = features.read(dt, { bass, mid, high, beat, level, edge, detail });
    const now = Array.from(history.read(dt, x));
    const slot =
      part ||
      (j < Math.floor(frames.length * 0.75)
        ? 'train'
        : j < Math.floor(frames.length * 0.875)
          ? 'valid'
          : 'holdout');
    phrase.advance(dt, { bass, mid, high, beat, level, edge });
    phrases[slot].push(...phrase.sound);
    parts[slot].push(...now, ...(prev || now));
    prev = now;
  }
}
for (const score of ['night-drive', 'waltz', 'electric-reef']) {
  const frames = levels(score);
  for (const filter of [false, true]) encode(frames, filter, score === 'electric-reef' ? 'reef' : null);
}
// Add isolated tones, musical rests, stops, starts and held chords in
// training. None of them enters the reported score measurements.
const rng = random(601);
for (let k = 0; k < 9; k++) {
  const hz = 0.8 + 1.86 * rng(),
    lock = k % 3;
  const frames = Array.from({ length: 605 }, (_, j) => {
    const t = (j * 512) / 24000,
      p = t * hz;
    const d = p % 1,
      gain = t < 1 || t > 11.75 || Math.floor(p) % 11 === 7 ? 0 : 0.21 + 0.78 * Math.sin(t * 0.67) ** 2;
    const beat = gain * Math.exp(-13 * d),
      edge = gain * Math.exp(-11 * ((d + 0.5) % 1));
    const strength = [0, 1, 2].map(
      (i) => gain * (i === lock ? 1 : 0.19) * (0.72 + 0.27 * Math.cos(t * (i + 1)))
    );
    const detail = Array.from({ length: 12 }, (_, i) =>
      clamp(strength[i < 3 ? 0 : i < 8 ? 1 : 2] + (i < 3 ? beat : i > 7 ? edge : 0.11 * beat))
    );
    return [...strength, beat, gain, edge, ...detail];
  });
  encode(frames, k % 2 === 0, 'train');
}
// Optional external check. Keep this recording in its own files so
// adding a score cannot change any rows used to train or select a fit.
for (const name of ['afterimages', 'lightwriting']) {
  if (!process.argv.includes('--' + name)) continue;
  parts[name] = [];
  phrases[name] = [];
  const frames = levels(name);
  for (const filter of [false, true]) encode(frames, filter, name);
}
for (const [key, rows] of Object.entries(parts)) {
  const data = new Float32Array(rows);
  writeFileSync('build/sound-' + key + '.bin', new Float32Array(phrases[key]));
  writeFileSync('build/memory-' + key + '.bin', data);
  console.log(key, rows.length / 32, 'pairs');
}
