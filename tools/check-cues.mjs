// Simulate delayed delivery between the viewer and its paired controls.
// Keep the generated scenes, music and reveal identical across both paths.
import assert from 'node:assert/strict';
import { readScene, revealAt, sceneFeed } from '../src/transport/art.js';
import { sceneCues } from '../src/transport/cue.js';
import { Crossings, instruments } from '../src/transitions/direction.js';
import { models } from '../tests/load.mjs';
import { beat } from './music.mjs';

function record(kind, seed, duration) {
  const rows = [];
  const signal = sceneCues((m) => rows.push(structuredClone(m)), models.nets, 72);
  const motion = new Crossings(models.nets, seed);
  const ratio = 16 / 9;
  for (let i = 0; i <= 30; i++) {
    motion.listen(i / 30, beat(i / 30));
    signal(i / 30, 'medusa', null, beat(i / 30), ratio);
  }
  rows.length = 0;
  motion.begin('medusa', 'keys', duration, { kind, aspect: ratio });
  for (let i = 0; i <= Math.ceil(30 * duration); i++) {
    const t = 1 + i / 30,
      music = beat(t);
    motion.listen(t, music);
    const strings = { active: true, keys: { serial: i }, readout: () => new Uint8Array(108).fill(i) };
    signal(t, 'keys', motion.sample(), music, ratio, null, null, null, null, null, strings);
  }
  assert.equal(rows[0].from, 'medusa');
  assert.equal(rows.at(-1).from, 'keys');
  return rows;
}

// Each mask has 64 samples across the instruments and another 64 on
// the ribbon. Measure the largest change anywhere in a whole crossing.
function measure(rows, hold, missed = 8) {
  const feed = sceneFeed();
  const start = Math.floor(hold * rows.length);
  const values = [new Float64Array(128), new Float64Array(128)];
  const peaks = [0, 0];
  for (const [i, row] of rows.entries()) {
    feed.scene(row);
    if (hold && i >= start && i < start + missed) continue;
    const frames = [readScene(row), feed.sample()];
    assert.equal(frames[0].strike, frames[1].strike);
    assert.equal(frames[1].strings, row.strings);
    assert.deepEqual(frames[0].script, frames[1].script);
    frames.forEach((frame, k) => {
      const prior = values[k];
      for (let j = 0; j < prior.length; j++) {
        const x = revealAt(frame, (j % 64) / 63, j >= 64);
        peaks[k] = Math.max(peaks[k], Math.abs(x - prior[j]));
        prior[j] = x;
      }
    });
  }
  for (const samples of values)
    assert.ok(
      samples.every((x) => x === 1),
      'Controls missed the landing'
    );
  return peaks;
}

function report(duration, delayed, data) {
  const median = (i) => {
    const sorted = data.map((x) => x[i]).sort((a, b) => a - b);
    return (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  };
  const peak = Math.max(...data.map((x) => x[1]));
  const before = median(0),
    after = median(1);
  console.log(
    duration,
    delayed ? 'delayed' : 'regular',
    data.length,
    'crossings, median peak before and after',
    before.toFixed(4),
    after.toFixed(4),
    'worst after',
    peak.toFixed(4)
  );
  assert.ok(after < 0.29 && after < before * 0.72, 'Abrupt change on the controls');
  assert.ok(peak < 0.28, 'Abrupt change in a local control or ribbon blend');
}

const wide = process.argv.includes('--wide');
const seeds = wide
  ? [333, 6841, 1234, 1078, 2026, 987, 201, 7654, 1000, 65, 45, 12]
  : [509, 52, 44119, 19013];
const positions = wide
  ? [0.1, 0.18, 0.25, 0.33, 0.4, 0.5, 0.54, 0.57, 0.6, 0.63, 0.65, 0.68]
  : [0.15, 0.35, 0.5, 0.68];

for (const duration of [1.34, 3]) {
  const regular = [],
    delayed = [];
  for (const kind of instruments) {
    for (const seed of seeds) {
      const rows = record(kind, seed, duration);
      regular.push(measure(rows, 0));
      for (const hold of positions)
        for (const missed of wide ? [5, 8] : [8]) delayed.push(measure(rows, hold, missed));
    }
  }
  report(duration, false, regular);
  report(duration, true, delayed);
}
