// Keep the curves next to the precise checkpoint decisions they describe.
// A fresh build uses just the checked-in ledger, history and installed weights.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const { values } = parseArgs({
  options: {
    ledger: { type: 'string', default: 'training/renewal.json' },
    runs: { type: 'string' },
    baseline: { type: 'string', default: 'build/gravity-library' },
    history: { type: 'string', default: 'training/validation.json.gz' },
    record: { type: 'boolean' },
  },
});
const read = (p) => readFileSync(p, 'utf8');
const digest = (raw) => createHash('sha256').update(raw).digest('hex');
const ledger = JSON.parse(read(values.ledger));
const shipped = !values.runs;
const source = shipped ? 'models' : join(values.baseline, 'models');
const marks = JSON.parse(read(join(source, 'letterpress/marks.json')));
const { curves, controls } = shipped
  ? JSON.parse(gunzipSync(readFileSync(values.history)))
  : { curves: {}, controls: {} };
const paired = new Set(
  'star stag snowman crystal affection roman61 roman71 grotesk92 medusa express drowse polar samara billow segue wave afterglow downbeat'.split(
    ' '
  )
);
function validation(meta) {
  return meta.validation.map(([step, score], i) => {
    assert.equal(step, (i + 1) * 100);
    const value = Math.round(score * 1e7);
    assert.equal(value / 1e7, score);
    return value;
  });
}
function receipt(file, group, recipe) {
  const finished = JSON.parse(read(file + '.done'));
  const raw = readFileSync(file + '.json');
  const meta = JSON.parse(raw);
  assert.equal(finished.group, group);
  assert.equal(finished.report, digest(raw));
  assert.equal(finished.sha256, digest(readFileSync(file + '.pgn')));
  assert.equal(finished.sha256, meta.sha256);
  assert.equal(finished.particlegan, meta.particlegan);
  assert.equal(meta.recipe, recipe);
  assert.equal(finished.options.formulation, recipe);
  assert.equal(finished.options.steps, meta.steps);
  return { meta, options: finished.options };
}
// Hold both the budget and the training machine fixed. A primary
// refit on another machine may diverge after a one-bit difference.
// A repeated run here can never displace a winner.
function matched(name, group) {
  const before = receipt(join(values.runs, 'matched', name), group, 'unified_v20');
  const after = receipt(join(values.runs, 'paired', name), group, 'unified_v21');
  const first = receipt(join(values.runs, 'renew', name), group, 'unified_v21');
  assert.deepEqual(after.options, first.options);
  assert.equal(before.meta.name, name);
  assert.deepEqual({ ...before.options, formulation: 'unified_v21' }, after.options);
  const a = before.meta,
    b = after.meta;
  assert.equal(a.particlegan, '03ab6ad137bbc519f9ebe3217d55690718a15888');
  assert.equal(b.particlegan, 'da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8');
  for (const key of [
    'name',
    'batch',
    'torch',
    'numpy',
    'count',
    'hidden',
    'target_sha256',
    'seed',
    'warmup',
    'strata',
    'stream_seed',
    'condition_scale',
    'recipe_options',
  ])
    assert.deepEqual(a[key], b[key], name + ' ' + key);
  return [a, b].map((f) => {
    const line = validation(f);
    return {
      sha256: f.sha256,
      steps: f.steps,
      selected: f.selected,
      valid: line[f.selected / 100 - 1] / 1e7,
      test: f.holdout_w1[1],
      line,
    };
  });
}
function checkLine(points, fit) {
  assert.equal(points.length * 100, fit.steps);
  assert.ok(points.every((v) => Number.isSafeInteger(v) && v > 0));
  assert.equal(points[fit.selected / 100 - 1] / 1e7, fit.valid);
}
const names = Object.keys(ledger);
assert.equal(names.length, 555);
if (shipped) assert.deepEqual(Object.keys(curves).sort(), names.toSorted());
const counts = {};
let games = 0,
  samples = 0,
  steps = 0;
for (const [name, row] of Object.entries(ledger)) {
  assert.match(name, /^[a-z][a-zA-Z0-9]*$/);
  const { group, fits, winner } = row;
  counts[group] = (counts[group] ?? 0) + 1;
  assert.ok(fits.gravity && fits.renew && fits[winner], name);
  steps += fits.renew.steps;
  if (shipped) assert.deepEqual(Object.keys(curves[name]).sort(), Object.keys(fits).sort());
  else curves[name] = {};
  for (const [label, fit] of Object.entries(fits)) {
    assert.match(label, /^[a-z][A-Za-z0-9-]*$/);
    if (!shipped || label === winner) {
      const original = shipped || label === 'gravity';
      const directory = original ? source : join(values.runs, label);
      const ink = original && group === 'marks';
      const meta = ink ? marks[name] : JSON.parse(read(join(directory, name + '.json')));
      if (!ink) assert.equal(digest(readFileSync(join(directory, name + '.pgn'))), fit.sha256);
      for (const field of ['sha256', 'selected', 'steps', 'recipe']) {
        assert.equal(meta[field], fit[field], name + ' ' + label + ' ' + field);
      }
      const line = validation(meta);
      if (shipped) assert.deepEqual(curves[name][label], line);
      else curves[name][label] = line;
    }
    const points = curves[name][label];
    checkLine(points, fit);
    games++;
    samples += points.length;
  }
  if (
    !shipped &&
    paired.has(name) &&
    ['matched', 'paired'].every((folder) => existsSync(join(values.runs, folder, name + '.done')))
  )
    controls[name] = matched(name, group);
  if (controls[name]) {
    assert.equal(controls[name].length, 2);
    for (const [i, fit] of controls[name].entries()) {
      assert.equal(fit.steps, fits.renew.steps, name);
      assert.match(fit.sha256, /^[a-f0-9]{64}$/);
      assert.ok(Number.isFinite(fit.test) && fit.test > 0);
      checkLine(fit.line, fit);
      if (
        i === 1 &&
        fit.sha256 === fits.renew.sha256 &&
        fit.line.every((v, k) => v === curves[name].renew[k])
      )
        continue;
      samples += fit.line.length;
      games++;
    }
  }
}
if (shipped || values.record) assert.deepEqual(Object.keys(controls).sort(), Array.from(paired).sort());
const same = Object.values(controls).filter(([a, b]) => a.sha256 === b.sha256).length;
const distinct = Object.keys(controls).filter((k) => controls[k][1].sha256 !== ledger[k].fits.renew.sha256);
console.log('Same-host repetitions that differ from the initial refit', distinct);
console.log(Object.keys(controls).length, 'matched controls,', same, 'identical generators');
assert.deepEqual(counts, { marks: 322, motion: 106, crossings: 96, points: 29, response: 2 });
assert.equal(steps, 4167300);
if (values.record) {
  assert.ok(values.runs, 'Pass --runs with --record');
  writeFileSync(values.history, gzipSync(JSON.stringify({ curves, controls }), { level: 9 }));
}
const result = await build({
  entryPoints: ['tools/steps/explore.js'],
  write: false,
  bundle: true,
  platform: 'browser',
  format: 'iife',
  minify: true,
  target: 'es2021',
});
const html = read('tools/steps/index.html')
  .replace('/* style */', () => read('tools/steps/style.css'))
  .replace('/* data */', () => JSON.stringify({ ledger, curves, controls }).replaceAll('<', '\\u003c'))
  .replace('/* code */', () => result.outputFiles[0].text);
assert.ok(!html.includes('</script><script src='));
mkdirSync('build', { recursive: true });
writeFileSync('build/steps.html', html);
console.log(games, 'fits', samples, 'validation scores,', Buffer.byteLength(html), 'bytes');
