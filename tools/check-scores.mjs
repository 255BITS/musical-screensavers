// Compare against the exact 24 kHz PCM fed to audio/meter.py when
// synthesizing the release scores, including quiet interludes and attacks.
import { musicMeter } from '../examples/meter.mjs';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

for (const name of ['gravity', 'lightwriting', 'afterimages', 'crossings', 'night-drive', 'electric-reef']) {
  const wave = readFileSync('build/' + name + '.wav');
  const score = JSON.parse(readFileSync('build/' + name + '.json', 'utf8'));
  assert.equal(wave.toString('ascii', 36, 40), 'data');
  assert.equal(wave.readUInt32LE(24), 48000);
  const channel = (ch) =>
    Float32Array.from(
      { length: (wave.length - 44) / 8 },
      (_, i) => wave.readInt16LE(44 + 8 * i + ch * 2) / 32768
    );
  const left = channel(0),
    right = channel(1);
  const meter = musicMeter();
  assert.equal(score.length, Math.floor(left.length / meter.hop));
  let high = 0,
    total = 0;
  for (const [index, reference] of score.entries()) {
    const row = meter.read(left, right, (index + 1) * meter.hop);
    assert.equal(reference.length, row.length);
    for (const [i, x] of reference.entries()) {
      const delta = Math.abs(x - row[i]);
      total += delta;
      high = Math.max(high, delta);
    }
  }
  console.log(
    name,
    score.length * 18,
    'values. Max delta',
    high.toFixed(7),
    'mean delta',
    (total / (18 * score.length)).toFixed(7)
  );
  assert.ok(high < 0.0001, 'Expected agreement to within one unit of the saved score');
}
