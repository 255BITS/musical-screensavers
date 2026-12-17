// Replay the final score in real time steps, without images or wall-clock
// timing. Compare the bass response just before and after each scored kick.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { follow } from '../src/audio.js';
import { Response } from '../src/radio/response.js';
import { models } from '../tests/load.mjs';

const track = JSON.parse(readFileSync('build/electric-reef.json'));
assert.equal(track.length, 3000);
const mean = (values) => values.reduce((x, y) => x + y, 0) / values.length;
const meanAt = (rows, start, end) => mean(rows.slice(start, end));
for (const filtered of [false, true]) {
  const trials = [];
  const dt = 1 / 30;
  for (let seed = 1; seed <= 16; seed++) {
    const r = new Response(models.nets, seed),
      current = new Float64Array(18);
    const low = [];
    for (let i = 0; i < 1920; i++) {
      const row = track[Math.floor((i * dt * 24000) / 512)];
      for (let j = 0; j < 18; j++) {
        const value = filtered && j >= 6 ? Math.round(row[j] * 255) / 255 : row[j];
        current[j] = filtered ? follow(current[j], value, dt, j >= 6, j === 3) : value;
      }
      const [bass, mid, high, beat, level, edge, ...detail] = current;
      r.step(dt, { bass, mid, high, beat, level, edge, detail });
      low.push(r.punch[0]);
    }
    const onsets = [],
      before = [];
    // These bars have a kick every half second. Compare four consecutive
    // 30 Hz ticks on each side and leave out the ticks nearest the hit.
    for (const [begin, end] of [
      [24, 40],
      [48, 60],
    ]) {
      for (let i = begin * 30; i < end * 30; i += 15) {
        onsets.push(meanAt(low, i + 1, i + 5));
        before.push(meanAt(low, i - 5, i - 1));
      }
    }
    const risen = onsets.filter((x, i) => x > before[i]).length;
    assert.equal(onsets.length, 56);
    assert.ok(mean(onsets) > mean(before) + 0.26, 'bass response too weak at seed ' + seed);
    assert.ok(risen >= 51, 'missed too many scored attacks at seed ' + seed);
    trials.push([mean(before), mean(onsets), risen]);
  }
  const ahead = mean(trials.map((x) => x[0]));
  const after = mean(trials.map((x) => x[1]));
  const risen = mean(trials.map((x) => x[2]));
  console.log(filtered ? 'With monitor filter' : 'Offline film', {
    ahead,
    after,
    risen,
    events: 56,
    seeds: trials.length,
  });
}
