import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { ParticleGAN } from '../../src/transport/network.js';

const read = (name) => readFileSync(name, 'utf8');
const examples = JSON.parse(read(process.argv[2] || 'build/inkstudy.json'));
assert.ok(examples.length > 0);
for (const { views, mask, fine } of examples) {
  assert.equal(Buffer.from(mask, 'base64').length, 288);
  assert.ok(fine ? views.gravity && (views.relief || views.cubic) : views.screen && views.transverse);
  for (const { weights, digest, distinct, rejected, gap, spacing } of Object.values(views)) {
    if (rejected) {
      assert.ok(!weights && Number.isFinite(rejected) && rejected > 0.022);
      continue;
    }
    assert.ok(gap > 0 && spacing > 0);
    const bytes = Buffer.from(weights, 'base64');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), digest);
    const net = new ParticleGAN(bytes);
    assert.deepEqual([net.width, net.latent, net.count, net.outputs, net.conditions], [32, 2, 2048, 2, 0]);
    assert.equal(distinct, 2048);
    assert.ok(net.table().every(Number.isFinite));
  }
}
const traces = examples.find((m) => m.id === 'roman61')?.replays ?? [];
const stages = [
  ...new Set([
    100,
    ...Array.from({ length: 19 }, (_, i) => 400 * (i + 1)),
    ...traces.flatMap((run) => Object.values(run).map((d) => d.selected)),
  ]),
].sort((a, b) => a - b);
for (const run of traces) {
  for (const view of ['relief', 'balance', 'local-balance', 'transverse']) {
    const { weights, frames, device } = run[view];
    assert.equal(device.split(':')[0], run.relief.device.split(':')[0]);
    assert.equal(run[view].torch, run.relief.torch);
    assert.equal(frames.length, 76);
    assert.deepEqual(Object.keys(weights).map(Number), stages);
    assert.equal(
      run[view].selected,
      frames.filter((f) => f.extent < 1.35).sort((a, b) => a.score - b.score)[0].step
    );
    for (const frame of frames) {
      assert.equal(frame.top + frame.bottom + frame.outside, 2048);
      if (!weights[frame.step]) continue;
      const bytes = Buffer.from(weights[frame.step], 'base64');
      assert.equal(createHash('sha256').update(bytes).digest('hex'), frame.sha256);
      const cloud = new ParticleGAN(bytes).table();
      assert.ok(cloud.every(Number.isFinite));
      const counts = [0, 0, 0];
      const [a, b, c, d] = frame.edges;
      for (let j = 0; j < cloud.length; j += 2) {
        const y = cloud[j + 1];
        const strip = Math.abs(cloud[j]) > 0.85 ? 2 : y >= a && y < b ? 0 : y >= c && y < d ? 1 : 2;
        counts[strip]++;
      }
      for (const [i, value] of [frame.top, frame.bottom, frame.outside].entries()) {
        assert.ok(Math.abs(counts[i] - value) <= 1);
      }
    }
  }
}
const result = await build({
  entryPoints: ['tools/ink/inspect.js'],
  write: false,
  bundle: true,
  platform: 'browser',
  target: 'es2020',
  format: 'iife',
  minify: true,
});
const page = read('tools/ink/index.html')
  .replace('/* style */', () => read('tools/ink/style.css'))
  .replace('/* evidence */', () => JSON.stringify(examples).replace(/</g, '\\u003c'))
  .replace('/* script */', () => result.outputFiles[0].text);
writeFileSync('build/ink.html', page);
console.log(
  examples.length,
  'subjects,',
  examples.reduce((n, e) => n + Object.values(e.views).filter((v) => !v.rejected).length, 0),
  'generators,',
  Buffer.byteLength(page),
  'bytes'
);
