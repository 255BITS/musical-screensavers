import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animationClock } from '../src/clock.js';

test('early first frame, repeated timestamps and resume cannot rewind or skip the show', () => {
  const sample = animationClock();
  assert.equal(sample(371.77), 0);
  assert.equal(sample(371.76), 0);
  assert.equal(sample(371.77), 0);
  assert.equal(sample(404.77), 0.033);
  assert.ok(Math.abs(sample(238871) - 0.033 - 5 / 30) < 1e-10);
  const restart = animationClock();
  assert.equal(restart(240941), 0);
});

test('normal animation time stays independent of the display refresh rate', () => {
  for (const hz of [24, 30, 50, 60, 90, 120]) {
    const sample = animationClock();
    let time = 0;
    for (let i = 0; i <= hz * 9; i++) time = sample(1038.7 + (1000 * i) / hz);
    assert.ok(Math.abs(time - 9) < 1e-9);
  }
});
