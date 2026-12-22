import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAU, random } from '../src/random.js';
import { count } from '../src/radio/pendulum-wave.js';
import { Tale } from '../src/radio/pendulum-tale.js';

test('no ball of the caterpillar and its butterfly ever jumps, from one round to the next', () => {
  for (const seed of [1, 2, 3]) {
    const rng = random(seed);
    const tale = new Tale(
      Float32Array.from({ length: 12 }, () => 2 * rng() - 1),
      false,
    );
    const swing = {
      phase: 0,
      spread: 0.4,
      wide: 1.2,
      push: new Float32Array(count).fill(0.4),
      ranks: Float32Array.from({ length: count }, (_, i) => i),
    };
    let last;
    for (let i = 0; i < 130 * 30; i++) {
      swing.phase = (swing.phase + 4.4 / 30) % TAU;
      tale.step(1 / 30, i % 15 ? 0 : 0.9, false);
      tale.read(1, swing);
      const now = tale.balls.flatMap(({ at, size }) => [...at, size]);
      assert(now.every(Number.isFinite));
      if (last) now.forEach((x, k) => assert(Math.abs(x - last[k]) < 0.6, `ball ${k >> 2} at ${tale.time}`));
      last = now;
    }
    assert(tale.round >= 2);
  }
});
