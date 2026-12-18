// Replay the final score in real time steps, without images or wall-clock
// timing. Compare the bass response just before and after each scored kick.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { follow } from '../src/audio.js';
import { Movement } from '../src/holidays/direction.js';
import { Spectrum } from '../src/radio/meter.js';
import { Motion } from '../src/radio/motion.js';
import { Currents } from '../src/weather-code.js';
import { random } from '../src/random.js';
import { models } from '../tests/load.mjs';

const track = JSON.parse(readFileSync('build/electric-reef.json'));
assert.equal(track.length, 3000);
const mean = (values) => values.reduce((x, y) => x + y, 0) / values.length;
const meanAt = (rows, start, end) => mean(rows.slice(start, end));
for (const filtered of [false, true]) {
  const trials = [];
  const dt = 1 / 30;
  for (let seed = 1; seed <= 16; seed++) {
    const meter = new Spectrum(models.nets, seed);
    const action = new Movement(models.nets.iris, seed);
    const motion = new Motion('iris', action, meter);
    const air = new Currents(models, random(seed));
    const current = new Float64Array(18);
    const low = [],
      body = [];
    for (let i = 0; i < 1920; i++) {
      const row = track[Math.floor((i * dt * 24000) / 512)];
      for (let j = 0; j < 18; j++) {
        const value = filtered && j >= 6 ? Math.round(row[j] * 255) / 255 : row[j];
        current[j] = filtered ? follow(current[j], value, dt, j >= 6, j === 3) : value;
      }
      const [bass, mid, high, beat, level, edge, ...detail] = current;
      motion.capture();
      air.advance(dt, { bass, mid, high, beat, level, edge, detail });
      meter.step(dt, air);
      action.step(dt, air);
      motion.read(0);
      low.push(meter.response.punch[0]);
      body.push(motion.response.punch[0]);
    }
    const onsets = [],
      before = [],
      lift = [];
    // These bars have a kick every half second. Compare four consecutive
    // 30 Hz ticks on each side and leave out the ticks nearest the hit.
    for (const [begin, end] of [
      [24, 40],
      [48, 60],
    ]) {
      for (let i = begin * 30; i < end * 30; i += 15) {
        onsets.push(meanAt(low, i + 1, i + 5));
        before.push(meanAt(low, i - 5, i - 1));
        // Larger forms keep the attack but lag the tiny glints by a tick.
        lift.push(meanAt(body, i + 2, i + 6) - meanAt(body, i - 4, i));
      }
    }
    const risen = onsets.filter((x, i) => x > before[i]).length;
    assert.equal(onsets.length, 56);
    assert.ok(mean(onsets) > mean(before) + 0.26, 'bass response too weak at seed ' + seed);
    assert.ok(risen === 56, 'missed too many scored attacks at seed ' + seed);
    const movement = lift.filter((v) => v > 0).length;
    const peak = (rows) => Math.max(...rows.slice(1).map((v, i) => Math.abs(v - rows[i])));
    const rate = peak(body) / peak(low);
    assert.ok(
      movement >= 55 && mean(lift) > (filtered ? 0.095 : 0.14),
      'body stopped responding at seed ' + seed
    );
    assert.ok(rate < 0.28, 'large shapes snapped as hard as a small light at seed ' + seed);
    assert.ok(meter.response.accents <= 2, 'too many large accents during a steady score');
    trials.push([mean(before), mean(onsets), risen, movement, mean(lift), rate, meter.response.accents]);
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
    fewestBodyResponses: Math.min(...trials.map((x) => x[3])),
    meanBodyLift: mean(trials.map((x) => x[4])),
    smallestBodyLift: Math.min(...trials.map((x) => x[4])),
    largestMotionRatio: Math.max(...trials.map((x) => x[5])),
    strongestAccents: Math.max(...trials.map((x) => x[6])),
  });
}
