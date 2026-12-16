import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pack, Latents } from '../src/neural.js';
import { models } from './load.mjs';

test('GPU upload contains every weight and bias in shader order', () => {
  assert.throws(() => pack(models.nets.star), /PGN2/);
  for (const name of ['bough', 'filament']) {
    const net = models.nets[name],
      data = pack(net);
    let j = net.prior.length,
      block = 0;
    assert.equal(data.length, 49 * 26 * 4);
    for (const [n, m] of [
      [6, 48],
      [48, 48],
      [48, 8],
    ]) {
      for (let i = 0; i < m; i++) {
        const p = (block + Math.floor(i / 4)) * 49 * 4 + (i % 4);
        for (let k = 0; k < n; k++) assert.equal(data[p + k * 4], net.weights[j + i * n + k]);
        assert.equal(data[p + 48 * 4], net.weights[j + n * m + i]);
      }
      j += m * (n + 1);
      block += m / 4;
    }
    assert.equal(j, net.weights.length);
  }
});

test('each group evolves continuously through new latent destinations', () => {
  const field = new Latents(models.nets.bough, 8192, 1827);
  for (let i = 0; i < 12; i++) {
    const t = field.ends[i],
      chord = [0, 0.037, 0, -0.09];
    const before = field.reference(i, t, chord);
    field.renew(i, t, 0.61);
    const after = field.reference(i, t, chord);
    const next = field.reference(i, t + 3, chord);
    assert.ok(after.every((x, k) => Math.abs(x - before[k]) < 1e-6));
    assert.notDeepEqual(after, next);
  }
});
