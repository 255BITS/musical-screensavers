// Reproduce the slow, four-dimensional training keys using the player's
// own integrators. Only use the training portions of the scores.
import { readFileSync, writeFileSync } from 'node:fs';
import { Features } from '../src/radio/features.js';
import { follow } from '../src/audio.js';
import { Phrase } from '../src/score.js';

const codes = [];
for (const name of ['night-drive', 'waltz']) {
  const rows = JSON.parse(readFileSync('build/' + name + '.json'));
  const phrase = new Phrase();
  for (let i = 0; i < Math.floor(rows.length * 0.75); i++) {
    const [bass, mid, high, beat, level, edge] = rows[i];
    phrase.advance(512 / 24000, { bass, mid, high, beat, level, edge });
    if (i % 10 === 9) codes.push(Array.from(phrase.sound, (x) => Math.round(x * 127)));
  }
}
codes.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
writeFileSync('training/phrases.json', JSON.stringify(codes) + '\n');
// Encode the same moments twice. One pass simulates the live meter's
// attack/decay filter, the other matches a directly scored offline film.
// Split by time before sampling. Paired versions stay in the same split.
const scores = ['night-drive', 'waltz'];
const sets = { train: [], valid: [], holdout: [] };
// The third score was composed after checkpoint selection. It never
// contributes gestures to training, early stopping or the director keys.
if (process.argv.includes('--reef')) {
  scores.push('electric-reef');
  sets.reef = [];
}
for (const name of scores) {
  const frames = JSON.parse(readFileSync('build/' + name + '.json'));
  for (const filtered of [true, false]) {
    const step = 1 / 30;
    const features = new Features();
    const current = new Float64Array(18);
    for (let i = 0; ; i++) {
      const j = Math.floor((i * step * 24000) / 512);
      if (j >= frames.length) break;
      const record = frames[j];
      for (let k = 0; k < record.length; k++) {
        current[k] = filtered ? follow(current[k], record[k], step, k >= 6, k === 3) : record[k];
      }
      const [bass, mid, high, beat, level, edge, ...detail] = current;
      const vector = features.read(step, { bass, mid, high, beat, level, edge, detail });
      const part =
        name === 'electric-reef'
          ? 'reef'
          : j < Math.floor(frames.length * 0.75)
            ? 'train'
            : j < Math.floor(frames.length * 0.875)
              ? 'valid'
              : 'holdout';
      sets[part].push(Array.from(vector, (x) => Math.round((1 + x) * 127.5)));
    }
  }
}
for (const [name, rows] of Object.entries(sets)) {
  writeFileSync('build/spectrum-' + name + '.bin', Uint8Array.from(rows.flat()));
  console.log(name, rows.length, 'observations');
}
