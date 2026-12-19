import { test } from 'node:test';
import assert from 'node:assert/strict';
import { random } from '../src/random.js';
import { displayTicks } from '../training/attacks.mjs';
import { arrangements } from '../training/antiphon.mjs';

test('the same arrangement cannot cross a split with a different clock or meter', () => {
  const plan = arrangements();
  assert.deepEqual(
    plan.map(([part, , pieces]) => [part, pieces.length]),
    [
      ['train', 240],
      ['valid', 48],
      ['holdout', 48],
    ]
  );
  assert.equal(new Set(plan.flatMap(([, , pieces]) => pieces)).size, 336);
  for (const [, , pieces] of plan) {
    const modes = pieces.map((id) => id % 5);
    for (const solo of [0, 1, 2])
      assert.equal(modes.filter((mode) => mode === solo).length, pieces.length / 6);
    assert.equal(modes.filter((mode) => mode >= 3).length, pieces.length / 2);
  }
  // The first collision in the original rehearsal came 203 pieces into
  // training and only three pieces into validation.
  assert.throws(
    () =>
      arrangements([
        ['train', 73000, 240],
        ['valid', 74000, 48],
      ]),
    /Repeated piece 74018 in valid/
  );
});

test('regular rehearsal reads exactly the original complete windows', () => {
  for (const fps of [24, 30, 60]) {
    const observed = [...displayTicks(431, fps, 0.23)];
    const expected = [];
    for (let f = 0; ; f++) {
      const t = (f + 0.23) / fps;
      const k = Math.floor((t * 24000) / 512) - 1;
      if (k >= 431) break;
      if (k >= 0) expected.push({ k, t, dt: 1 / fps });
    }
    assert.deepEqual(observed, expected);
  }
});

test('irregular rehearsal can miss or repeat readings but never sees the future', () => {
  for (const fps of [24, 30, 45, 60, 75]) {
    const play = () => [...displayTicks(1200, fps, 0.8, random(3139))];
    const trace = play();
    assert.deepEqual(play(), trace);
    assert.equal(trace.at(-1).k, 1199);
    for (const [i, { k, t, dt }] of trace.entries()) {
      assert.ok(k >= 0 && k < 1200 && ((k + 1) * 512) / 24000 <= t + 1e-12);
      assert.ok(t - ((k + 1) * 512) / 24000 <= 512 / 24000 + 0.018);
      assert.ok(dt > 0);
      if (i) {
        assert.ok(k >= trace[i - 1].k);
        assert.ok(Math.abs(t - trace[i - 1].t - dt) < 1e-12);
      }
    }
    if (fps >= 60) assert.ok(trace.some(({ k }, i) => k === trace[i - 1]?.k));
    if (fps <= 30) assert.ok(trace.some(({ k }, i) => i && k > trace[i - 1].k + 1));
  }
});
