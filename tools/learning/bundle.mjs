// Package fixed-cue probes with the original weights, entirely offline.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const text = (path) => readFileSync(path, 'utf8');
const hash = (value, kind = 'hex') => createHash('sha256').update(value).digest(kind);
const partial = process.argv.includes('--partial');
const [root, ...files] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const plans = [
  ['extended-old', '0.18.1', 'unified_v20', 'both', '03ab6ad137bbc519f9ebe3217d55690718a15888', '#edb974'],
  ['extended-21', '0.19.0', 'unified_v21', 'both', 'da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8', '#bca6ff'],
  ['deployed-21', '0.19.0', 'unified_v21', 'joint', 'da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8', '#65dbca'],
];
const rows = files.flatMap((file) => {
  const [title, ...lines] = text(file).trim().split(/\r?\n/);
  const header = title.split(',');
  return lines.map((line) => {
    const parts = line.split(',');
    assert.equal(header.length, parts.length);
    return Object.fromEntries(header.map((key, j) => [key, parts[j]]));
  });
});
const budgets = [4300, 8600, 17200, 34400, 68800].filter(
  (n) => !partial || plans.every(([trial]) => rows.some((r) => r.trial === trial && +r.budget === n))
);
assert.ok(budgets.length >= 2);
const binaries = {};
const panels = plans.map(([trial, version, recipe, method, revision, color]) => {
  let prefix = [];
  const runs = budgets.map((n) => {
    const pair = {};
    for (const view of ['best', 'last']) {
      const match = rows.filter(
        (r) => r.trial === trial && r.name === 'samara' && +r.budget === n && r.view === view
      );
      assert.equal(match.length, 1, trial + ' ' + n + ' ' + view);
      const [row] = match;
      const path = join(root, trial, 'curve', String(n), view, 'samara');
      const m = JSON.parse(text(path + '.json'));
      const data = readFileSync(path + '.pgn');
      assert.equal(m.sha256, row.sha256);
      assert.equal(hash(data), row.sha256);
      assert.deepEqual(
        [
          m.recipe,
          m.interface,
          m.particlegan,
          m.phase_critic,
          m.z_dim,
          m.condition_scale,
          m.temporal,
          m.pack,
          m.seed,
          m.budget,
          m.selected,
        ],
        [recipe, method, revision, true, 6, 0.42, 3.2, 4, 0, n, +row.selected]
      );
      assert.deepEqual(m.validation.slice(0, prefix.length), prefix);
      prefix = m.validation;
      assert.deepEqual(
        prefix.find(([i]) => i === m.selected),
        [m.selected, +row.valid]
      );
      assert.equal(m.selected, view === 'best' ? prefix.reduce((a, b) => (b[1] < a[1] ? b : a))[0] : n);
      binaries[row.sha256] = data.toString('base64');
      pair[view] = Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number.isFinite(+v) ? +v : v]));
    }
    return pair;
  });
  return { version, method, color, runs };
});
const src = 'tools/learning/';
const result = await build({
  entryPoints: [src + 'window.js'],
  bundle: true,
  target: 'es2022',
  minify: true,
  write: false,
  format: 'iife',
  define: {
    EXAMPLE: text('build/samara.json'),
    STUDY: JSON.stringify({ panels, budgets, binaries }),
  },
});
const body = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = text(src + 'style.css');
const html = text(src + 'index.html')
  .replace('SCRIPT_HASH', hash(body, 'base64'))
  .replace('STYLE_HASH', hash(css, 'base64'))
  .replace('INLINE_CSS', () => css)
  .replace('INLINE_JS', () => body);
writeFileSync('build/samara.html', html);
console.log(
  'Samara',
  budgets.length,
  'lengths,',
  Object.keys(binaries).length,
  'different checkpoints,',
  Buffer.byteLength(html),
  'bytes'
);
