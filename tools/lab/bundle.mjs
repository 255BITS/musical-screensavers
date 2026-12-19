import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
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
].map(([name, start, song = 'crossings']) => {
  const score = scores[song];
  const levels = Array.from({ length: 211 }, (_, i) => {
    if (start === null) return Array(18).fill(0);
    const row = score[Math.floor(((start - 4 + i / 30) * 24000) / 512)];
    if (row.length !== 18) throw Error('Expected all twelve bands for ' + name);
    return row;
  });
  const wave =
    start === null
      ? null
      : execFileSync('ffmpeg', [
          '-loglevel',
          'error',
          '-ss',
          String(start),
          '-t',
          '3',
          '-i',
          'build/' + song + '.wav',
          '-af',
          'afade=t=in:d=0.015,afade=t=out:st=2.92:d=0.08',
          '-ac',
          '1',
          '-ar',
          '24000',
          '-acodec',
          'pcm_s16le',
          '-f',
          'wav',
          'pipe:1',
        ]);
  const peaks = Array(91).fill(0);
  if (wave) {
    const offset = wave.indexOf('data') + 8;
    if (offset < 8 || wave.length - offset !== 144000) throw Error('Expected 3 seconds of mono PCM16');
    // Piped WAVs have placeholder lengths. Fix them for seeking in local media elements.
    wave.writeUInt32LE(wave.length - 8, 4);
    wave.writeUInt32LE(wave.length - offset, offset - 4);
    for (let i = 0; i < 72000; i++) {
      const j = Math.round(i / 800);
      peaks[j] = Math.max(peaks[j], Math.abs(wave.readInt16LE(offset + i * 2)));
    }
  }
  return {
    name,
    sound: wave ? 'data:audio/wav;base64,' + wave.toString('base64') : '',
    levels,
    peaks: peaks.map((p) => Math.round((p * 1000) / 32768) / 1000),
  };
});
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
