import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { generate } from '../src/particle.js';

const names = readdirSync('models')
  .filter((f) => f.endsWith('.json'))
  .map((n) => n.slice(0, -5));
test('model format is checked', () => {
  assert.throws(() => generate(new Uint8Array(8192)), /Invalid/);
});
for (const name of names)
  test(name + ' matches PyTorch and improves on initialization', () => {
    const bytes = readFileSync('models/' + name + '.pgn');
    const info = JSON.parse(readFileSync('models/' + name + '.json'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), info.sha256);
    assert.equal(info.recipe, 'unified_v20');
    assert.ok(info.gan_prior_shift > 0);
    const [untrained, gan, final] = info.holdout_w1;
    assert.ok(gan < untrained * 0.7);
    if (final) assert.ok(final < gan && final < 0.02);
    const points = generate(bytes);
    const dim = info.out_dim || 2;
    assert.equal(points.length, info.count * dim);
    assert.ok(points.every((x) => Number.isFinite(x) && Math.abs(x) < (info.out_dim ? 2.6 : 1.35)));
    for (const [index, ref] of Object.entries(info.reference)) {
      for (let i = 0; i < dim; i++) assert.ok(Math.abs(points[dim * index + i] - ref[i]) < 1e-5);
    }
  });
