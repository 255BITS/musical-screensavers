import { packModel } from './weights.mjs';
import { build } from 'esbuild';
import { dirname } from 'node:path';
import { stamps } from '../src/transport/stamps.js';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';

import { radioModels, responseModels } from '../src/radio/catalog.js';
import { passageModels } from '../src/transitions/direction.js';
import { seasonalModels } from '../src/holidays/catalog.js';

const models = {};
for (const name of [
  'crystal',
  'star',
  'fir',
  'bauble',
  'stag',
  'cane',
  'bell',
  'gift',
  'snowman',
  'gingerbread',
  'dove',
  'sleigh',
  'stocking',
  'ribbon',
  'plume',
  'sparks',
  'draft',
  'lace',
  'flight',
  'kindle',
  'cadence',
  'bough',
  'filament',
  'frost',
  'veil',
  'swell',
  'flame',
  'drowse',
  'express',
  'village',
  'overture',
  'vantage',
  'mischief',
  'carillon',
  'verse',
  ...seasonalModels,
  ...radioModels,
  ...responseModels,
  ...passageModels,
  'counterpoint',
  'calligraphy',
]) {
  const path = 'models/' + name;
  const bytes = await readFile(path + '.pgn').catch((e) => {
    if (process.argv.includes('--working') && e.code === 'ENOENT') return null;
    throw e;
  });
  if (!bytes) continue;
  const info = JSON.parse(await readFile(path + '.json', 'utf8'));
  if (
    info.name !== name ||
    info.recipe !== 'unified_v20' ||
    info.holdout_w1?.length !== 2 ||
    Object.keys(info).some((key) => key.includes('refine')) ||
    !info.validation?.some(([step]) => step === info.selected)
  ) {
    throw new Error('Expected a direct ParticleGAN checkpoint for ' + name);
  }
  if (createHash('sha256').update(bytes).digest('hex') !== info.sha256) {
    throw new Error('Invalid digest for ' + name);
  }
  models[name] = packModel(bytes);
}
const qa = process.argv.includes('--qa');
// The paired host can load its own self-contained mark module without
// Three.js. In the single-file edition, reuse the viewer's lossless codec
// and unpack only the symbols that appear on this visit.
const press = JSON.parse(await readFile('models/letterpress/marks.json', 'utf8'));
const markTables = {};
for (const [name, data] of Object.entries(stamps)) {
  const raw = Buffer.from(data, 'base64');
  if (createHash('sha256').update(raw).digest('hex') !== press[name]?.sha256)
    throw new Error('Invalid digest for ' + name);
  markTables[name] = packModel(raw);
}
const result = await build({
  entryPoints: ['src/main.js'],
  plugins: [
    {
      name: 'player-marks',
      setup(builder) {
        builder.onLoad({ filter: /[/\\]transport[/\\]stamps\.js$/ }, ({ path }) => ({
          resolveDir: dirname(path),
          contents: `import { unpackModel } from '../weights.js';
          export const stamps = {};
          for (const [name,model] of Object.entries(${JSON.stringify(markTables)})) {
            Object.defineProperty(stamps, name, {enumerable:true, get:()=>unpackModel(model)});
          }`,
        }));
      },
    },
  ],
  write: false,
  bundle: true,
  format: 'iife',
  target: 'chrome115',
  minify: true,
  legalComments: 'none',
  charset: 'utf8',
  define: {
    MIDWINTER_METER: String(process.argv.includes('--meter')),
    MIDWINTER_WEIGHTS: JSON.stringify(models),
    MIDWINTER_QA: String(qa),
    MIDWINTER_ALPHABET: JSON.stringify(
      qa ? (await readFile('models/letterpress/alphabets.bin')).toString('base64') : ''
    ),
  },
});
const script = result.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script');
const hash = createHash('sha256').update(script).digest('base64');
const licenses = (
  await Promise.all(
    ['three-MIT', 'fflate-MIT', 'ParticleGAN-MIT', 'lettering'].map((f) =>
      readFile('notices/' + f + '.txt', 'utf8')
    )
  )
).join('\n');
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; connect-src 'self'; img-src data: blob:; media-src 'self'">
<meta name="framework-home" content="midwinter-v1">
<meta name="framework-music" content="visuals-v1">
<title>Midwinter Express</title>
<style>
html,body,canvas{display:block;width:100%;height:100%;margin:0;overflow:hidden;cursor:none}
body{background:#030918}
</style>
</head>
<body><canvas aria-label="Music visuals and animated holiday scenes"></canvas>
<script>${script}</script>
<!--
${licenses}
-->
</body></html>\n`;
if (!qa && Buffer.byteLength(html) > 8 * 1024 * 1024)
  throw new Error('Exceeds the Framework Home viewer limit');
const out = qa ? 'build/qa' : 'dist/midwinter-express';
await mkdir(out, { recursive: true });
await writeFile(out + '/index.tmp', html);
await rename(out + '/index.tmp', out + '/index.html');
console.log(out, Buffer.byteLength(html), 'bytes', Object.keys(models));
