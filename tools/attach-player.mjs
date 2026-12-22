// Make a separate player from the prebuilt viewer and a trusted script.
// Keep the Steam file intact, with no new server or remote script permission.
import { quills } from '../src/transport/quills.js';
import { extraPens } from '../src/transport/materials.js';
import { musicMeter } from '../examples/meter.mjs';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const digest = (source) => createHash('sha256').update(source).digest('base64');
// The adapter calls connect() as it loads, which needs the synchronous edition.
const viewer = new URL('../dist/midwinter-express/standalone.html', import.meta.url);

function webHost(value) {
  const url = new URL(value);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.href !== url.origin + '/' ||
    url.hostname === 'uioverride-midwinter-express.steamscreensavers.host'
  ) {
    throw Error('Supply one HTTP or HTTPS origin without credentials, path, query or fragment.');
  }
  return url.origin;
}

export async function withPlayer(source, { calendar = false, media = false, origin } = {}) {
  const host = origin === undefined ? null : webHost(origin);
  const html = await readFile(viewer, 'utf8');
  const original = html.match(/<script>([\s\S]+)<\/script>/)?.[1];
  if (!original || !html.includes("'sha256-" + digest(original) + "'")) throw Error('Check the viewer build');
  const allowed = host
    ? 'window.top===window && location.origin===' + JSON.stringify(host)
    : "location.protocol==='file:'";
  const start = calendar ? '' : 'if(' + allowed + "&&!location.hash)location.hash='music';\n";
  // The learned alphabet, the typefaces and what each picture lends to a title.
  const archives = { Alphabet: 'letterpress/alphabets', Faces: 'faces/faces', Grafts: 'grafts/grafts' };
  let lettering = '';
  for (const [key, path] of Object.entries(archives)) {
    const data = await readFile(new URL('../models/' + path + '.bin', import.meta.url));
    lettering += 'if(' + allowed + ')window.midwinter' + key + '="' + data.toString('base64') + '";\n';
  }
  const motions = Object.fromEntries(extraPens.map((name) => [name, quills[name]]));
  const script =
    start +
    lettering +
    'if(' +
    allowed +
    ')window.midwinterQuills=' +
    JSON.stringify(motions) +
    ';\n' +
    original +
    '\n;if(' +
    allowed +
    ' && window.Midwinter){\n' +
    (media ? 'window.Midwinter.musicMeter=' + musicMeter.toString() + ';\n' : '') +
    source.replaceAll(/\r\n?/g, '\n').replaceAll(/<\/script/gi, '<\\/script') +
    '\n}\n';
  return html
    .replace('sha256-' + digest(original), 'sha256-' + digest(script))
    .replace("media-src 'self'", media ? "media-src 'self' blob: data:" : "media-src 'self'")
    .replace('<meta name="framework-home" content="midwinter-v1">', '')
    .replace('<meta name="framework-music" content="visuals-v1">', '')
    .replace('<script>', host ? '<script data-player-origin="' + host + '">' : '<script>')
    .replace(original, () => script);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [input, output, ...options] = process.argv.slice(2);
  const hosts = options.filter((key) => key.startsWith('--origin='));
  if (
    !output ||
    hosts.length > 1 ||
    options.some((key) => !['--calendar', '--media', ...hosts].includes(key))
  ) {
    throw Error(
      'Usage: node tools/attach-player.mjs adapter.js destination.html [--calendar] [--media] [--origin=https://player.example]'
    );
  }
  const script = await readFile(input, 'utf8');
  const html = await withPlayer(script, {
    calendar: options.includes('--calendar'),
    media: options.includes('--media'),
    origin: hosts[0]?.slice('--origin='.length),
  });
  await writeFile(resolve(output), html, { flag: 'wx' });
  console.log('Created', resolve(output));
}
