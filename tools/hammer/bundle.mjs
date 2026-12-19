// Only generator, prior and held-out measurements enter the instrument.
// Rebuild normally from the frozen experiments or capture all 24 trials.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { measure } from './measure.mjs';
import { checkTrial } from '../replicate-attacks.mjs';

const source = 'training/hammer.bin.gz';
const report = 'training/hammer.json';
const text = (path) => readFileSync(path, 'utf8');
const digest = (x, encoding = 'hex') => createHash('sha256').update(x).digest(encoding);
function voice(dir, name = 'hammer', trial) {
  const data = readFileSync(join(dir, name + '.pgn'));
  const h = JSON.parse(text(join(dir, name + '.json')));
  assert.equal(h.sha256, digest(data));
  assert.equal(h.name, name);
  if (trial) checkTrial(h, ...trial, dir);
  const { sha256, condition_scale: scale, seed, selected, steps, recipe, interface: input = 'joint' } = h;
  return {
    sha256,
    scale,
    seed,
    selected,
    steps,
    recipe,
    input,
    curve: trial ? h.validation.map(([, value]) => value) : undefined,
    validation: h.validation.find(([step]) => step === selected)[1],
    w1: h.holdout.w1,
    raw: data.toString('base64'),
  };
}
const runs = ['v20', 'v21', 'long'];
const recording = process.argv[2] === '--record';
const trials = recording
  ? Object.fromEntries(
      runs.map((k) => [
        k,
        Array.from({ length: 8 }, (_, i) =>
          voice(join(process.argv[3], k + '-' + (i + 1)), 'hammer', [
            k === 'v20' ? 20 : 21,
            i + 1,
            k === 'long' ? 19600 : 4900,
          ])
        ),
      ])
    )
  : JSON.parse(gunzipSync(readFileSync(source)));
const seen = new Set();
for (const id of runs) {
  assert.equal(trials[id].length, 8);
  for (const [i, row] of trials[id].entries()) {
    const bytes = Buffer.from(row.raw, 'base64');
    assert.equal(bytes.length, 17452);
    assert.equal(digest(bytes), row.sha256);
    assert.equal(row.input, 'both');
    assert.equal(row.recipe, id === 'v20' ? 'unified_v20' : 'unified_v21');
    assert.equal(row.steps, id === 'long' ? 19600 : 4900);
    assert.equal(row.seed, i + 1);
    assert.equal(row.scale, 0.73);
    assert.ok(row.selected > 0 && row.selected <= row.steps && row.w1 > 0 && row.validation > 0);
    assert.equal(row.curve.length, row.steps / 100);
    assert.equal(Math.min(...row.curve), row.validation);
    assert.equal((row.curve.indexOf(row.validation) + 1) * 100, row.selected);
    if (id === 'long') assert.deepEqual(row.curve.slice(0, 49), trials.v21[i].curve);
    // An extended run can keep its early checkpoint. Only that case
    // can legitimately repeat a generator across trials.
    if (id === 'long' && row.selected <= 4900) {
      const earlier = trials.v21[i];
      for (const field of ['sha256', 'selected', 'w1']) assert.equal(row[field], earlier[field]);
    } else {
      assert.ok(!seen.has(row.sha256), 'Unexpected duplicate generator');
    }
    seen.add(row.sha256);
  }
}
const models = { ...trials, player: voice('models'), felt: voice('models', 'felt') };
if (recording) {
  const scores = measure(models);
  writeFileSync(source, gzipSync(JSON.stringify(trials), { level: 9 }));
  writeFileSync(report, JSON.stringify(scores, null, 2) + '\n');
}
const scores = JSON.parse(text(report));
assert.equal(scores.felt, models.felt.sha256);
assert.deepEqual(
  scores.weights,
  [models.player, ...runs.flatMap((id) => trials[id])].map((v) => v.sha256)
);
if (process.argv[2] === '--verify') {
  assert.deepEqual(measure(models), scores);
  console.log('All 4,800 phrase replays reproduce the archived counts and paired comparisons.');
}
const result = await build({
  entryPoints: ['tools/hammer/listen.js'],
  format: 'iife',
  bundle: true,
  write: false,
  target: 'chrome115',
  minify: true,
  legalComments: 'none',
  charset: 'utf8',
  define: { LISTENERS: JSON.stringify({ ...models, scores }) },
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const style = text('tools/hammer/style.css');
const html = text('tools/hammer/index.html')
  .replace('JS_HASH', digest(js, 'base64'))
  .replace('CSS_HASH', digest(style, 'base64'))
  // Keep template indentation outside both CSP-hashed elements.
  .replace(/<style>\s*\/\* css \*\/\s*<\/style>/, () => '<style>' + style + '</style>')
  .replace(/<script>\s*\/\* js \*\/\s*<\/script>/, () => '<script>' + js + '</script>')
  .replace('<!-- license -->', () => text('notices/ParticleGAN-MIT.txt'));
mkdirSync('build', { recursive: true });
writeFileSync('build/hammer.html', html);
console.log(
  'Hammer & Felt,',
  seen.size,
  'challengers plus two player networks,',
  Buffer.byteLength(html),
  'bytes'
);
