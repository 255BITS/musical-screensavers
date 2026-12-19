import { test } from 'node:test';
import assert from 'node:assert/strict';
import { random } from '../src/random.js';
import { displayTicks } from '../training/attacks.mjs';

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
