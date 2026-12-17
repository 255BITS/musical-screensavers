import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { catalog, seasonalModels } from '../src/holidays/catalog.js';
import { radioModels, fields } from '../src/radio/catalog.js';
import { generate } from '../src/particle.js';

const names = readdirSync('models')
  .filter((f) => f.endsWith('.json'))
  .map((n) => n.slice(0, -5));
test('all screen generators have matching weights and training records', () => {
  const files = readdirSync('models')
    .filter((f) => f.endsWith('.pgn'))
    .map((f) => f.slice(0, -4));
  assert.equal(names.length, 93);
  assert.equal(new Set(seasonalModels).size, 25);
  assert.equal(new Set(radioModels).size, 33);
  for (const name of [...seasonalModels, ...radioModels]) assert.ok(names.includes(name), name);
  assert.deepEqual(files.sort(), [...names].sort());
  assert.equal(
    names.filter((name) => JSON.parse(readFileSync('models/' + name + '.json')).out_dim).length,
    72
  );
});
test('the 33 music models match the paired training results', () => {
  const rows = readFileSync('training/music-widths.txt', 'utf8').trim().split('\n').slice(1);
  const tested = [];
  for (const row of rows) {
    const [name, ...columns] = row.split(/\s+/);
    const [width, ...stats] = columns.map(Number);
    assert.ok(radioModels.includes(name) && [6, 8].includes(width), name);
    assert.ok(stats.length === 8 && stats.every((n) => Number.isFinite(n) && n > 0), name);
    const meta = JSON.parse(readFileSync('models/' + name + '.json'));
    assert.equal(meta.z_dim, width, name);
    assert.ok(Math.abs(meta.holdout_w1[1] - stats[width === 6 ? 0 : 4]) < 0.0000051, name);
    tested.push(name);
  }
  assert.deepEqual(tested.sort(), [...radioModels].sort());
});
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
    assert.equal(info.name, name);
    assert.equal(info.particlegan, '03ab6ad137bbc519f9ebe3217d55690718a15888');
    assert.equal(info.holdout_w1.length, 2);
    assert.ok(!Object.keys(info).some((key) => key.includes('refine')));
    const [untrained, gan] = info.holdout_w1;
    assert.ok(gan > 0 && gan < untrained * 0.7);
    assert.ok(info.validation.some(([step]) => step === info.selected));
    assert.equal(info.validation.at(-1)[0], info.steps);
    assert.equal(info.batch, 64);
    assert.equal(info.count, info.out_dim ? 1536 : 2048);
    assert.equal(info.hidden, info.out_dim ? 48 : 32);
    if (!info.out_dim) {
      assert.equal(info.prior_sigma, 0);
      assert.ok(gan <= 0.022);
      assert.equal(info.sampling, 'stratified');
      if (
        ['crystal', 'ribbon', 'sparks', 'dove', 'sleigh', 'stocking', 'carol', 'sunrise', 'heart'].includes(
          name
        )
      )
        assert.equal(info.recipe_options.rhbi_thermal_tau, 0.021);
      if (['dial', 'butterfly'].includes(name)) assert.equal(info.recipe_options.rhbi_thermal_tau, 0.00525);
    } else {
      assert.ok([8, 12].includes(info.out_dim));
      if (radioModels.includes(name)) {
        const director = !fields.includes(name);
        assert.equal(info.sampling, 'latin-hypercube');
        assert.equal(info.out_dim, director ? 12 : 8);
        assert.equal(info.steps, director ? 3800 : 3200);
        assert.ok([6, 8].includes(info.z_dim));
      } else if (seasonalModels.includes(name)) {
        const director = Object.hasOwn(catalog, name);
        assert.equal(info.sampling, 'latin-hypercube');
        assert.equal(info.out_dim, director ? 12 : 8);
        assert.equal(info.steps, director ? 4200 : 3200);
        assert.equal(info.z_dim, ['carousel', 'plumage'].includes(name) ? 6 : 8);
      } else assert.equal(info.z_dim, ['overture', 'mischief', 'verse'].includes(name) ? 8 : 6);
    }
    const points = generate(bytes);
    const dim = info.out_dim || 2;
    assert.equal(points.length, info.count * dim);
    assert.ok(points.every((x) => Number.isFinite(x) && Math.abs(x) < (info.out_dim ? 2.6 : 1.35)));
    for (const [index, ref] of Object.entries(info.reference)) {
      for (let i = 0; i < dim; i++) assert.ok(Math.abs(points[dim * index + i] - ref[i]) < 1e-5);
    }
  });
