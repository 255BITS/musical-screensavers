import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Approaches } from '../src/radio/approach.js';

const bytes = new Uint8Array(readFileSync('models/gait/homing.pgn')),
  record = JSON.parse(readFileSync('models/gait/homing.json'));
const runs = new Approaches(bytes, record);

test('the weights are small, recorded and run as in training', () => {
  assert.ok(bytes.length < 3e5);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256);
  assert.ok(record.sources.every((s) => s.licence && s.url));
  const { row, cue, codes } = record.reference;
  const got = runs.net.run(row, row, 0, cue);
  codes.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-3, `code ${i}`));
});

test('every run-in leaves its start, ends on the spot, never backs and slows', () => {
  for (let seed = 1; seed < 60; seed++) {
    const run = runs.path(seed);
    assert.deepEqual(run.at(0), [0, 0, 0]);
    assert.ok(Math.hypot(run.at(1)[0] - 1, run.at(1)[1], run.at(1)[2]) < 1e-6);
    let was = 0;
    for (let i = 1; i <= 100; i++) {
      const [along, side, up] = run.at(i / 100);
      assert.ok(along >= was - 1e-9 && Math.hypot(side, up) < 0.4, `seed ${seed} at ${i}`);
      was = along;
    }
    assert.ok(1 - run.at(0.9)[0] < 0.1, `seed ${seed} still coming fast`);
  }
  assert.notDeepEqual(runs.path(1).rows, runs.path(2).rows);
  assert.deepEqual(runs.path(3).rows, runs.path(3).rows);
});
