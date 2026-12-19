// Twelve intact generators, a single music cue and all 1,536 learned rows.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { scoreExcerpt } from '../lab/score.mjs';

const text = (file) => readFileSync(file, 'utf8');
const hash = (bytes, kind = 'hex') => createHash('sha256').update(bytes).digest(kind);
const root = process.argv[2] ?? 'build/study';
const trials = [
  ['gravity', 'v112/models', 'Gravity', '0.18.1'],
  ['blank', 'blank', 'Blank control', '0.19.0'],
  ['intervals', 'intervals', 'Style intervals', '0.19.0'],
  ['proximity', 'proximity', 'Proximity only', '0.19.0'],
  ['correlation', 'correlation', 'Correlation only', '0.19.0'],
  ['renew', 'renew', 'Original critic', '0.19.0'],
];
function results(name) {
  return trials.map(([id, folder, title, version]) => {
    const path = join(root, folder, name);
    const data = readFileSync(path + '.pgn');
    const m = JSON.parse(text(path + '.json'));
    const { split, cues, fits } = JSON.parse(text(join(root, 'diagnostics', id + '.json')));
    const check = fits[name];
    const older = id === 'gravity';
    assert.deepEqual([split, cues, check.count, check.active], ['holdout', 256, 1536, 256]);
    assert.equal(m.sha256, check.sha256);
    assert.equal(hash(data), m.sha256);
    assert.equal(
      m.particlegan,
      older ? '03ab6ad137bbc519f9ebe3217d55690718a15888' : 'da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8'
    );
    assert.deepEqual(
      [
        m.name,
        m.recipe,
        m.count,
        m.z_dim,
        m.hidden,
        m.condition_dim,
        m.out_dim,
        m.pack,
        m.batch,
        m.steps,
        m.style_critic,
      ],
      [
        name,
        older ? 'unified_v20' : 'unified_v21',
        1536,
        6,
        48,
        16,
        8,
        8,
        64,
        older ? 6000 : 12000,
        older || id === 'renew' ? undefined : id,
      ]
    );
    assert.equal(m.selected, m.validation.reduce((a, b) => (b[1] < a[1] ? b : a))[0]);
    assert.equal(m.steps, m.validation.at(-1)[0]);
    assert.ok([check.spacing, check.gap, m.holdout_w1[1]].every((v) => Number.isFinite(v) && v > 0));
    return {
      id,
      title,
      version,
      steps: m.steps,
      selected: m.selected,
      error: m.holdout_w1[1],
      check,
      bytes: data.toString('base64'),
    };
  });
}
const runs = [results('afterglow'), results('downbeat')];
const score = JSON.parse(text('build/overtones.json'));
const phrases = [
  ['Overtones · The break', 28.75],
  ['Overtones · Plucked strings', 12.5],
  ['Overtones · Finale', 52.5],
].map(([label, start]) => scoreExcerpt(score, label, start, 'overtones'));
const result = await build({
  entryPoints: ['tools/afterglow/listen.js'],
  format: 'iife',
  bundle: true,
  minify: true,
  write: false,
  target: 'es2022',
  define: { RUNS: JSON.stringify(runs), PHRASES: JSON.stringify(phrases) },
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = text('tools/afterglow/style.css');
const html = text('tools/afterglow/index.html')
  .replace('SCRIPT_HASH', hash(js, 'base64'))
  .replace('STYLE_HASH', hash(css, 'base64'))
  .replace('INLINE_CSS', () => css)
  .replace('INLINE_JS', () => js);
writeFileSync('build/afterglow.html', html);
console.log('Afterglow & Downbeat', runs.flat().length, 'networks,', Buffer.byteLength(html), 'bytes');
