import { deflateRawSync } from 'node:zlib';
import { inflateSync } from 'three/addons/libs/fflate.module.js';
import { decodePairs } from '../src/digits.js';
import { encodePairs, packGroup } from './weights.mjs';
import { groupDecoder } from '../src/weights.js';
import { build } from 'esbuild';
import { dirname, resolve, sep } from 'node:path';
import { quillSource } from './quills.mjs';
import { pens, extraPens } from '../src/transport/materials.js';
import { stamps } from '../src/transport/stamps.js';
import * as handData from '../src/transport/cast/hand-data.js';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile, rename, unlink } from 'node:fs/promises';

import { emblems, painters, radioModels, responseModels } from '../src/radio/catalog.js';
import { tuning } from '../src/radio/overtones.js';
import { passageModels } from '../src/transitions/direction.js';
import { seasonalModels } from '../src/holidays/catalog.js';

const files = {},
  quillFiles = {},
  scales = {};
// Drawn in training/figures, used by scenes through src/radio/dream.js.
const figures = (await readdir('models/figures').catch(() => []))
  .filter((f) => f.endsWith('.pgn'))
  .map((f) => f.slice(0, -4))
  .sort();
// Recorded answers to contact (src/radio/contact.js): models/contact/knock.pgn
// is nets['contact-knock'].
const contact = (await readdir('models/contact').catch(() => []))
  .filter((f) => f.endsWith('.pgn'))
  .map((f) => 'contact-' + f.slice(0, -4))
  .sort();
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
  ...Object.values(emblems),
  ...responseModels,
  ...Object.keys(tuning),
  ...passageModels,
  'counterpoint',
  'calligraphy',
  ...pens,
  ...figures,
  ...contact,
]) {
  if (Object.hasOwn(files, name) || Object.hasOwn(quillFiles, name))
    throw Error('More than one generator uses the name ' + name);
  const short = contact.includes(name) ? name.slice('contact-'.length) : name;
  const path = (contact.includes(name) ? 'models/contact/' : figures.includes(name) ? 'models/figures/' : 'models/') + short;
  const bytes = await readFile(path + '.pgn').catch((e) => {
    if (process.argv.includes('--working') && e.code === 'ENOENT') return null;
    throw e;
  });
  if (!bytes) continue;
  const info = JSON.parse(await readFile(path + '.json', 'utf8'));
  // The contact networks have records of their own: trained with a released
  // ParticleGAN, and saying where their recordings came from.
  if (contact.includes(name)) {
    const said = info.name === name || info.name === short,
      released = info.recipe === 'unified_v20' && /^0\.19\.0\b/.test(info.particlegan),
      sourced = info.sources?.length && info.sources.every((s) => s.url && s.licence);
    if (!said || !released || !sourced) throw Error('Expected a source and licence record for ' + name);
  } else if (
    info.name !== name ||
    !(
      (info.recipe === 'unified_v20' && info.particlegan === '03ab6ad137bbc519f9ebe3217d55690718a15888') ||
      (info.recipe === 'unified_v21' && info.particlegan === 'da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8')
    ) ||
    (name in tuning && info.condition_scale !== tuning[name]) ||
    info.holdout_w1?.length !== 2 ||
    Object.keys(info).some((key) => key.includes('refine')) ||
    !info.validation?.some(([step]) => step === info.selected)
  ) {
    throw new Error('Expected a direct ParticleGAN checkpoint for ' + name);
  }
  if (createHash('sha256').update(bytes).digest('hex') !== info.sha256) {
    throw new Error('Invalid digest for ' + name);
  }
  if (pens.includes(name)) {
    if (!(info.condition_scale > 0 && info.condition_scale <= 1))
      throw Error('Invalid conditioning for ' + name);
    quillFiles[name] = bytes;
    scales[name] = info.condition_scale;
  } else files[name] = bytes;
}
for (const name of painters) {
  const bytes = await readFile(`models/${name}.bin`),
    info = JSON.parse(await readFile(`models/${name}.json`, 'utf8'));
  const recipe = name === 'nave-glass' ? 'unified_v21' : 'unified_v22';
  if (info.recipe !== recipe || createHash('sha256').update(bytes).digest('hex') !== info.sha256)
    throw Error('Invalid digest for ' + name);
  files[name] = bytes;
}
function checkedGroup(table) {
  const packed = packGroup(table);
  const decode = groupDecoder(packed);
  for (const [name, input] of Object.entries(table)) {
    if (!input.equals(decode(name))) throw Error('Lossy weight encoding for ' + name);
  }
  return packed;
}
const models = checkedGroup(files);
// Networks that paint pictures in fragment shaders (training/dark).
const skins = {};
for (const file of await readdir('models/skins')) {
  if (!file.endsWith('.skn')) continue;
  const name = file.slice(0, -4),
    bytes = await readFile('models/skins/' + file),
    info = JSON.parse(await readFile('models/skins/' + name + '.json', 'utf8'));
  if (info.recipe !== 'unified_v21' || createHash('sha256').update(bytes).digest('hex') !== info.sha256)
    throw Error('Invalid digest for ' + file);
  skins[name] = bytes.toString('base64');
}
// Gaits of animals (training/gait.md, src/radio/gaits.js): every pair in the folder.
const gait = {};
for (const file of (await readdir('models/gait')).filter((f) => /\.(pgn|bin)$/.test(f)).sort()) {
  const name = file.slice(0, -4),
    bytes = await readFile('models/gait/' + file),
    { history, holdout, ...record } = JSON.parse(await readFile(`models/gait/${name}.json`, 'utf8'));
  if (gait[name]) throw Error('More than one gait model is called ' + name);
  if (createHash('sha256').update(bytes).digest('hex') !== record.sha256)
    throw Error('Invalid digest for ' + name);
  gait[name] = { data: encodePairs(bytes), record };
}
const qa = process.argv.includes('--qa');
const debug = qa || process.argv.includes('--working') || process.argv.includes('--meter');
// The paired host can load its own self-contained mark module without
// Three.js. In the single-file edition, reuse the viewer's lossless codec
// and unpack only the symbols that appear on this visit.
const press = JSON.parse(await readFile('models/letterpress/marks.json', 'utf8'));
const markFiles = {};
for (const [name, data] of Object.entries(stamps)) {
  const raw = Buffer.from(data, 'base64');
  if (createHash('sha256').update(raw).digest('hex') !== press[name]?.sha256)
    throw new Error('Invalid digest for ' + name);
  markFiles[name] = raw;
}
const markTables = checkedGroup(markFiles);
if (quillSource() !== (await readFile('src/transport/quills.js', 'utf8')))
  throw Error('Stale player weights. Run node tools/quills.mjs');
// Remove kit-only pens *before* choosing lossless delta references.
if (!qa)
  for (const name of extraPens) {
    delete scales[name];
    delete quillFiles[name];
  }
const quillTables = checkedGroup(quillFiles);
// Networks of a single scene in formats of their own, see src/dark.js.
const dark = {};
for (const file of (await readdir('models/dark').catch(() => [])).filter((f) => f.endsWith('.bin')).sort()) {
  const name = file.slice(0, -4),
    bytes = await readFile('models/dark/' + file),
    info = JSON.parse(await readFile(`models/dark/${name}.json`, 'utf8'));
  if (createHash('sha256').update(bytes).digest('hex') !== info.sha256)
    throw Error('Invalid digest for ' + name);
  dark[name] = encodePairs(bytes);
}
// The network that writes titles by hand (training/hand.md).
const hand = { ...handData };
// The player's host installs these in a release. QA carries them inside.
async function sidecar(path) {
  return JSON.stringify(qa ? (await readFile(path)).toString('base64') : '');
}
const result = await build({
  entryPoints: ['src/main.js'],
  // A shader that another file no longer exports would only show up as a broken picture.
  logOverride: { 'import-is-undefined': 'error' },
  plugins: [
    {
      name: 'player-marks',
      setup(builder) {
        builder.onLoad({ filter: /[/\\]transport[/\\]quills\.js$/ }, ({ path }) => ({
          resolveDir: dirname(path),
          contents: `import { groupDecoder } from '../weights.js';
          export const quills = {};
          const decode = groupDecoder(MIDWINTER_QUILLS);
          for(const [name,scale] of Object.entries(${JSON.stringify(scales)})){
            Object.defineProperty(quills,name,{enumerable:true,get:()=>[scale,decode(name)]});
          }
          if (!MIDWINTER_QA && window.midwinterQuills) {
            for (const name of ${JSON.stringify(extraPens)}) {
              if (Object.hasOwn(window.midwinterQuills, name)) quills[name]=window.midwinterQuills[name];
            }
          }`,
        }));
        builder.onLoad({ filter: /[/\\]transport[/\\]stamps\.js$/ }, ({ path }) => ({
          resolveDir: dirname(path),
          contents: `import { groupDecoder } from '../weights.js';
          export const stamps = {};
          const marks = MIDWINTER_MARKS;
          const decode = groupDecoder(marks);
          for (const name of Object.keys(marks)) {
            Object.defineProperty(stamps, name, {enumerable:true, get:()=>decode(name)});
          }`,
        }));
      },
    },
    {
      name: 'player-hand',
      setup(builder) {
        builder.onLoad({ filter: /[/\\]transport[/\\]cast[/\\]hand-data\.js$/ }, ({ path }) => ({
          resolveDir: dirname(path),
          contents: `export const { ${Object.keys(hand)} } = MIDWINTER_HAND;`,
        }));
      },
    },
    {
      name: 'compact-shaders',
      setup(builder) {
        // esbuild minifies JS but treats our embedded GLSL as opaque text.
        // Our multiline literals are shaders and CSS. Strip indentation
        // and whole comment lines, preserving line numbers for shader
        // diagnostics. Leave third party sources and weight tables alone.
        if (qa) return;
        const source = resolve('src') + sep;
        builder.onLoad({ filter: /\.js$/ }, async ({ path }) => {
          if (!path.startsWith(source)) return;
          const code = await readFile(path, 'utf8');
          // And comments that trail a statement, which in a shader reach the player.
          return { contents: code.replace(/^[ \t]*\/\/[ \t]+[^\r\n]*|^[ \t]+|(?<=;)[ \t]+\/\/ [^\r\n`$'"]*$/gm, '') };
        });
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
    MIDWINTER_WEIGHTS: qa ? JSON.stringify(models) : 'tables.models',
    MIDWINTER_SKINS: qa ? JSON.stringify(skins) : 'tables.skins',
    MIDWINTER_QUILLS: qa ? JSON.stringify(quillTables) : 'tables.quills',
    MIDWINTER_MARKS: qa ? JSON.stringify(markTables) : 'tables.marks',
    MIDWINTER_DARK: qa ? JSON.stringify(dark) : 'tables.dark',
    MIDWINTER_HAND: qa ? JSON.stringify(hand) : 'tables.hand',
    MIDWINTER_GAIT: qa ? JSON.stringify(gait) : 'tables.gait',
    MIDWINTER_QA: String(qa),
    MIDWINTER_ALPHABET: await sidecar('models/letterpress/alphabets.bin'),
    MIDWINTER_FACES: await sidecar('models/faces/faces.bin'),
    MIDWINTER_GRAFTS: await sidecar(process.env.GRAFTS || 'models/grafts/grafts.bin'),
  },
});
const digest = (script) => "'sha256-" + createHash('sha256').update(script).digest('base64') + "'";
let script = result.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script');
// Check the clear source before compression hides development hooks.
if (!debug && (script.includes('window.preview') || script.includes('Midwinter performance')))
  throw Error('Debug code in release viewer');
// One compiled viewer serves two editions. The installed one reads its
// tables from a sibling file, the standalone one carries them.
const tables = JSON.stringify({ models, skins, marks: markTables, quills: quillTables, dark, gait, hand });
const weights = 'weights-' + createHash('sha256').update(tables).digest('hex').slice(0, 16) + '.json';
let installed = { script, permissions: [digest(script)] },
  standalone;
if (!qa) {
  // Keep the lazy table lookups and the async Steam startup in this closure.
  const viewer = '((tables)=>{' + script + '})(document.currentScript.tables);';
  const compressed = encodePairs(deflateRawSync(Buffer.from(viewer), { level: 9, memLevel: 7 }));
  if (new TextDecoder().decode(inflateSync(decodePairs(compressed))) !== viewer)
    throw Error('Packed viewer does not match its script digest');
  const starter = async (file) => {
    const boot = await build({
      entryPoints: ['src/start.js'],
      bundle: true,
      write: false,
      minify: true,
      format: 'iife',
      target: 'chrome115',
      legalComments: 'none',
      charset: 'utf8',
      define: {
        MIDWINTER_FILE: JSON.stringify(file),
        MIDWINTER_BYTES: String(Buffer.byteLength(tables)),
      },
    });
    // Substitute outside the minifier to preserve the literal alphabet.
    const code = boot.outputFiles[0].text.replace(/MIDWINTER_(?:TABLES|SOURCE)/g, (name) =>
      name === 'MIDWINTER_TABLES' ? tables : JSON.stringify(compressed),
    );
    if (/<\/script/i.test(code)) throw Error('Invalid packed viewer');
    return { script: code, permissions: [digest(code), digest(viewer)] };
  };
  installed = await starter(weights);
  standalone = await starter('');
}
const licenses = (
  await Promise.all(
    [
      'three-MIT',
      'fflate-MIT',
      'ParticleGAN-MIT',
      'lettering',
      'handwriting',
      'mycelium',
      'dark-scenes',
      'gaits',
      'titles',
      // The licences of the contact recordings, where their data asks for one.
      ...(await readdir('notices')).filter((f) => f.startsWith('contact')).map((f) => f.slice(0, -4)).sort(),
    ].map((f) => readFile('notices/' + f + '.txt', 'utf8'))
  )
).join('\n');
const page = ({ script, permissions }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; script-src ${permissions.join(' ')}; style-src 'unsafe-inline'; connect-src 'self'; img-src data: blob:; media-src 'self'">
<meta name="framework-home" content="midwinter-v1">
<meta name="framework-music" content="visuals-v1">${debug ? '\n<meta name="midwinter-debug" content="1">' : ''}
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
const html = page(installed);
const limit = 8 * 1024 * 1024,
  weightsLimit = 32 * 1024 * 1024;
if (!qa && Buffer.byteLength(html) > limit) throw new Error('Exceeds the Framework Home viewer limit');
if (!qa && Buffer.byteLength(tables) > weightsLimit) throw new Error('Exceeds the weights file limit');
const out =
  process.argv.find((arg) => arg.startsWith('--out='))?.slice('--out='.length) ||
  (qa ? 'build/qa' : 'dist/midwinter-express');
await mkdir(out, { recursive: true });
async function save(name, text) {
  await writeFile(out + '/' + name + '.tmp', text);
  await rename(out + '/' + name + '.tmp', out + '/' + name);
}
// The index goes last so it never names a file which is not there yet.
if (!qa) {
  await save(weights, tables);
  await save('standalone.html', page(standalone));
}
await save('index.html', html);
console.log(out, Buffer.byteLength(html), 'bytes', Object.keys(models));
if (!qa) {
  for (const name of await readdir(out))
    if (/^weights-[0-9a-f]{16}\.json$/.test(name) && name !== weights) await unlink(out + '/' + name);
  for (const [name, size, max] of [
    ['index.html', Buffer.byteLength(html), limit],
    [weights, Buffer.byteLength(tables), weightsLimit],
  ])
    console.log(name, size, 'bytes,', max - size, 'bytes of headroom under', max);
  // No host limits the standalone file. Report it against the old one.
  const size = Buffer.byteLength(page(standalone));
  console.log(
    'standalone.html',
    size,
    'bytes,',
    limit - size,
    'bytes of headroom under',
    limit,
    '(not enforced)',
  );
}
