// The painter of titles must compute in JavaScript what it learned in Python.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { condition, drifted, fields, forward, titleMask, unpackMatter } from '../src/radio/matter.js';

const names = readdirSync('models')
  .filter((f) => /^matter-.*\.bin$/.test(f))
  .map((f) => f.slice(0, -4));

test('every matter model is checked and small', () => {
  assert.ok(names.length > 0);
  for (const name of names) {
    const bytes = readFileSync(`models/${name}.bin`),
      info = JSON.parse(readFileSync(`models/${name}.json`, 'utf8'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), info.sha256);
    assert.equal(info.recipe, 'unified_v22');
    assert.equal(info.particlegan, '0.20.0');
    assert.ok(bytes.length < 400_000, `${name} is ${bytes.length} bytes`);
    assert.throws(() => unpackMatter(bytes.subarray(0, bytes.length - 1)), /PGMT/);
    assert.throws(() => unpackMatter(new Uint8Array(64)), /PGMT/);
  }
});

test('condition and painting equal the Python numbers', () => {
  for (const name of names) {
    const net = unpackMatter(readFileSync(`models/${name}.bin`)),
      { reference: r } = JSON.parse(readFileSync(`models/${name}.json`, 'utf8'));
    const mask = Uint8Array.from(r.mask.join(''), (c) => +(c === '#')),
      cond = condition(mask, 48, 32);
    r.condition.forEach((v, i) => assert.ok(Math.abs(cond[37 * i] - v) < 2e-5, `condition ${37 * i}`));
    const z = net.prior.subarray(r.particle * net.z, (r.particle + 1) * net.z);
    const made = forward(net, z, cond, Float32Array.from(r.field), Float32Array.from(r.grain), 48, 32);
    r.output.forEach((v, i) => {
      const at = 41 * i,
        got = made[Math.floor(at / 1536)][at % 1536];
      assert.ok(Math.abs(got - v) < 1e-3, `output ${at}: ${got} and ${v}`);
    });
  }
});

test('the shape of a title keeps its place and the noise keeps its spread', () => {
  // A words plate 4 ems wide with one bar across the middle.
  const w = Math.ceil(4.7 * 56),
    h = Math.ceil(1.45 * 56),
    data = new Uint8Array(4 * w * h);
  for (let y = 40; y < 47; y++) for (let x = 40; x < 200; x++) data[4 * (y * w + x)] = 255;
  const made = titleMask({ data, w, h, width: 4, high: 1.45 });
  assert.equal(made.w % 16, 0);
  assert.equal(made.h % 16, 0);
  const rows = [];
  for (let y = 0; y < made.h; y++) if (made.mask[y * made.w + Math.floor(made.w / 2)]) rows.push(y);
  // 7 texels of 56 to the em are 6 pixels of 48.
  assert.ok(rows.length >= 5 && rows.length <= 7, `${rows.length} rows`);
  const f = fields(3, made.w, made.h);
  for (const angle of [0, 0.7, 2.4]) {
    const v = drifted(f, angle);
    const spread = v.reduce((sum, x) => sum + x * x, 0) / v.length;
    assert.ok(spread > 0.8 && spread < 1.2, `spread ${spread}`);
  }
});
