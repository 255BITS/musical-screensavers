import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { scoreExcerpt } from './score.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import cards from '../../src/transitions/scenes.json' with { type: 'json' };
import { passageModels } from '../../src/transitions/direction.js';
import { tuning } from '../../src/radio/overtones.js';
import { packModel } from '../weights.mjs';

const text = (file) => readFileSync(file, 'utf8');
const hash = (data) => createHash('sha256').update(data).digest('base64');
const names = Object.keys(cards);
const images = Object.fromEntries(
  names.map((name) => [
    name,
    'data:image/webp;base64,' + readFileSync('build/lab/' + name + '.webp').toString('base64'),
  ])
);
const models = Object.fromEntries(
  [
    ...passageModels,
    ...Object.keys(tuning),
    'downbeat',
    'afterglow',
    'legato',
    'undertow',
    'calligraphy',
    'counterpoint',
  ].map((name) => [name, packModel(readFileSync('models/' + name + '.pgn'))])
);
// Each extract includes four seconds of prior levels to warm the meter.
// Audio begins precisely at the cue, with a short ramp at either edge.
const scores = {
  gravity: JSON.parse(text('build/gravity.json')),
  overtones: JSON.parse(text('build/overtones.json')),
  crossings: JSON.parse(text('build/crossings.json')),
  afterimages: JSON.parse(text('build/afterimages.json')),
  lightwriting: JSON.parse(text('build/lightwriting.json')),
};
const clips = [
  ['Bass drop', 22.5],
  ['Glass & strings', 34],
  ['Offbeat', 8],
  ['Quiet', null],
  ['Afterimages', 27.5, 'afterimages'],
  ['Lightwriting', 20, 'lightwriting'],
  ['Gravity', 38.4, 'gravity'],
  // Let the break decay before the kick starts a new phrase at 30 s.
  ['Overtones', 28.75, 'overtones'],
].map(([name, start, song = 'crossings']) => scoreExcerpt(scores[song], name, start, song));
const result = await build({
  entryPoints: ['tools/lab/player.js'],
  format: 'iife',
  target: 'chrome115',
  minify: true,
  bundle: true,
  write: false,
  legalComments: 'none',
  charset: 'utf8',
  define: {
    MIDWINTER_QA: 'false',
    MIDWINTER_METER: 'false',
    STILLS: JSON.stringify(images),
    TITLE_BOOK: JSON.stringify(readFileSync('models/letterpress/alphabets.bin').toString('base64')),
    LAB_MODELS: JSON.stringify(models),
    EXCERPTS: JSON.stringify(clips),
  },
});
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const style = text('tools/lab/style.css');
const notices = ['ParticleGAN-MIT', 'three-MIT', 'fflate-MIT', 'lettering']
  .map((name) => text('notices/' + name + '.txt'))
  .join('\n');
const resultHTML = text('tools/lab/index.html')
  .replace('SCRIPT_HASH', hash(script))
  .replace('STYLE_HASH', hash(style))
  .replace('BUNDLE_STYLE', () => style)
  .replace('BUNDLE_JS', () => script)
  .replace('NOTICES', () => notices);
writeFileSync('build/crossings-lab.html', resultHTML);
console.log('Standalone transition lab', Buffer.byteLength(resultHTML), 'bytes', names.length, 'scenes');
