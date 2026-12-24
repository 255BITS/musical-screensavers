import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { random } from '../src/random.js';
import { grow } from '../src/radio/mycelium-grow.js';
import { Veins } from '../src/radio/mycelium-veins.js';
import { weights } from '../src/radio/mycelium-weights.js';
import record from '../training/dark/mycelium-veins.json' with { type: 'json' };

const net = new Veins();

test('the veins are the ones that were trained', () => {
  const sum = createHash('sha256').update(Buffer.from(weights, 'base64')).digest('hex');
  assert.equal(sum, record.sha256);
  for (const { row, cue, values } of record.reference) {
    const x = new Float32Array(record.z_dim + record.condition_dim);
    x.set(net.rows.subarray(row * record.z_dim, (row + 1) * record.z_dim));
    x.set(cue, record.z_dim);
    const y = net.run(x);
    values.forEach((v, i) => assert.ok(Math.abs(v - y[8 * i]) < 2e-3, `${row} ${i}: ${v} ${y[8 * i]}`));
  }
});

test('a tile of network is the same for one seed, finite, and reaches everywhere', () => {
  const tile = (seed) => {
    const work = grow({
      long: 1.44,
      wide: 0.5,
      rng: random(seed),
      trunks: 4,
      vein: (w, r) => net.vein(seed % 3, w, r),
    });
    for (;;) {
      const { done, value } = work.next();
      if (done) return value;
    }
  };
  for (const seed of [1, 2, 3, 40, 500]) {
    const { corners, faces, veins } = tile(seed);
    assert.ok(corners.every(Number.isFinite));
    assert.ok(veins > 60 && veins < 9000, `${veins} veins`);
    assert.ok(faces.every((i) => i < corners.length / 8));
    const cells = new Set();
    for (let i = 0; i < corners.length; i += 8)
      cells.add(
        Math.floor((((corners[i] % 1.44) + 1.44) % 1.44) / 0.12) + 12 * Math.floor(corners[i + 1] / 0.125),
      );
    assert.ok(cells.size >= 44, `${cells.size} of 48 places reached`);
    assert.deepEqual(tile(seed).corners, corners);
  }
});
