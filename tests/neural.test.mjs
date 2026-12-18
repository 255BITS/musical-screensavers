import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pack, Latents, NeuralAtlas } from '../src/neural.js';
import { models } from './load.mjs';
import { readFileSync } from 'node:fs';
import { ParticleGAN } from '../src/transport/network.js';

test('GPU upload accepts only unconditional fields and preserves shader order', () => {
  assert.throws(() => pack(models.nets.star), /PGN2/);
  for (const net of Object.values(models.nets)) {
    if (net.conditions) assert.throws(() => pack(net), /PGN2/);
  }
  for (const name of Object.keys(models.nets).filter(
    (k) => models.nets[k].outputs === 8 && !models.nets[k].conditions
  )) {
    const net = models.nets[name],
      data = pack(net);
    let j = net.prior.length,
      block = 0;
    assert.equal(data.length, 49 * 26 * 4);
    for (const [n, m] of [
      [net.latent, 48],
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

for (const name of ['bough', 'carousel', 'gilt', 'skyline'])
  test(name + ' evolves continuously through new latent destinations', () => {
    const net = models.nets[name];
    const field = new Latents(net, 8192, 1827);
    for (let i = 0; i < 12; i++) {
      const t = field.ends[i],
        chord = [0, 0.037, 0, -0.09];
      const before = field.reference(i, t, chord);
      const saved = field.data.slice(i * 20 + 8, i * 20 + 16);
      field.renew(i, t, 0.61);
      assert.deepEqual(field.data.slice(i * 20, i * 20 + 8), saved);
      assert.ok(
        saved.slice(net.latent).every((x) => x === 0),
        'padding should stay at zero'
      );
      assert.ok(saved.slice(0, net.latent).every((x) => Number.isFinite(x) && x !== 0));
      const after = field.reference(i, t, chord);
      const next = field.reference(i, t + 3, chord);
      assert.ok(after.every((x, k) => Math.abs(x - before[k]) < 1e-6));
      assert.notDeepEqual(after, next);
    }
  });

test('parallel generator rows retain their own parameters after latent renewals', () => {
  const rows = {
    fins: 8,
    village: 2,
    gilt: 16,
    quartz: 16,
    flame: 16,
    carousel: 16,
    frost: 48,
    skyline: 16,
    veil: 8,
    express: 2,
  };
  const atlas = new NeuralAtlas(models.nets, rows, 184);
  let offset = 0;
  for (const [block, { name, latents, offset: row }] of atlas.blocks.entries()) {
    assert.equal(row, offset);
    assert.equal(atlas.uniforms[name + 'Row'].value, offset);
    assert.equal(latents.count, rows[name] * 128);
    const span = 49 * 26 * 4;
    assert.deepEqual(
      atlas.params.image.data.slice(block * span, (block + 1) * span),
      pack(models.nets[name])
    );
    latents.step(50, 0.81);
    for (let i = 0; i < latents.count; i++)
      assert.equal(
        atlas.inputs.image.data[20 * (offset * 128 + i) + 19],
        block * 26 + (latents.net.bounded ? 0.5 : 0)
      );
    offset += rows[name];
  }
  assert.equal(atlas.output.height, offset);
  assert.equal(atlas.output.textures.length, 2);
  atlas.dispose();
});

test('Undertow changes all three input clouds before the shared atlas draws', () => {
  const atlas = new NeuralAtlas(models.nets, { fins: 16, tendril: 8, interference: 8 }, 43);
  let rendered = 0;
  const renderer = {
    setRenderTarget(output) {
      assert.equal(output, atlas.output);
    },
    render() {
      rendered++;
    },
  };
  const w = {
    uniforms: { clock: { value: 2 } },
    air: { wind: 0, swell: 0, shine: 0, level: 0.4, response: new Float32Array(12) },
  };
  const take = (voice) => {
    w.movement = { response: voice };
    atlas.compute(renderer, w);
    const chord = atlas.chord.toArray();
    return atlas.blocks.map(({ latents }) => latents.reference(40, 2, chord));
  };
  const x = new Float32Array([0.66, -0.53, 0.48, -0.28]),
    zero = new Float32Array(4);
  const baseline = take(null);
  assert.deepEqual(take({ tideIn: zero, tideOut: zero }), baseline);
  const crest = take({ tideIn: x, tideOut: zero });
  const returnFlow = take({ tideIn: zero, tideOut: x });
  for (let i = 0; i < 3; i++) {
    assert.notDeepEqual(baseline[i], crest[i]);
    assert.notDeepEqual(baseline[i], returnFlow[i]);
    assert.notDeepEqual(crest[i], returnFlow[i]);
  }
  assert.equal(rendered, 4);
  atlas.dispose();
});

test('PGN4 applies its learned output activation to the field and director, also between prior rows', () => {
  for (const name of ['tesla', 'fins']) {
    const data = readFileSync('models/' + name + '.pgn');
    const net = models.nets[name];
    assert.equal(data.subarray(0, 4).toString(), 'PGN4');
    assert.equal(net.bounded, true);
    // Strip just the activation flag in a memory copy. PGN2 has identical
    // biases, kernels and latent storage. A clamp would not match this test.
    data[3] = 50;
    const affine = new ParticleGAN(data);
    for (const mix of [0, 0.41, 1]) {
      const y = net.between(19, 137, mix, new Float32Array(net.outputs));
      const x = affine.between(19, 137, mix, new Float32Array(net.outputs));
      assert.ok(y.every((v, i) => Math.abs(v - Math.tanh(x[i])) < 1e-6));
      assert.ok(y.some((v, i) => Math.abs(v - x[i]) > 0.01));
    }
  }
});
