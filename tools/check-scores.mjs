// Compare against the exact 24 kHz PCM fed to audio/meter.py when
// synthesizing the release scores, including quiet interludes and attacks.
import { musicMeter } from '../examples/meter.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { playlist } from './cut.mjs';
import assert from 'node:assert/strict';

// Different FFTW builds can round a few readings differently. The shipped
// player already contains the complete meter tape for each performance.
// Read only that JSON, never execute any part of the supplied HTML.
const { values } = parseArgs({ options: { player: { type: 'string' }, out: { type: 'string' } } });
if (values.out != null && !values.player) throw Error('--out requires --player FILE');
let names = playlist.map(([name]) => name);
let scores;
if (values.player) {
  const html = readFileSync(values.player, 'utf8');
  const marker = '\nglobalThis.exampleTracks=';
  const at = html.indexOf(marker);
  const end = html.indexOf(';\n', at + marker.length);
  assert.ok(at >= 0 && end > at && at === html.lastIndexOf(marker), 'Expected one embedded playlist');
  const tracks = JSON.parse(html.slice(at + marker.length, end));
  // Version 1.12 is also a source of frozen training inputs. Accept
  // exactly its complete sequence or the current complete sequence.
  if (tracks.length === names.length - 1 && tracks[0]?.id === 'gravity') names = names.slice(1);
  assert.deepEqual(
    tracks.map(({ id }) => id),
    names
  );
  scores = new Map(tracks.map(({ id, score }) => [id, score]));
}

for (const name of names) {
  const wave = readFileSync('build/' + name + '.wav');
  const score = scores ? scores.get(name) : JSON.parse(readFileSync('build/' + name + '.json', 'utf8'));
  assert.ok(Array.isArray(score) && score.length > 0, name);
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
    assert.ok(Array.isArray(reference) && reference.every(Number.isFinite), name);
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

// Avoid mixing two sets of measurements if verification fails, and
// leave the caller's original scores intact.
if (values.out != null) {
  mkdirSync(values.out);
  // The score writer in soundtrack.py emits integer levels as 0.0
  // and 1.0. Restore that spelling for direct byte comparisons.
  const decimal = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
  for (const name of names) {
    const rows = scores.get(name).map((values) => '[' + values.map(decimal).join(',') + ']');
    writeFileSync(join(values.out, name + '.json'), '[' + rows.join(',') + ']', { flag: 'wx' });
  }
}
