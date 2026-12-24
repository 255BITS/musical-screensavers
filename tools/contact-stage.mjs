// QA only: a plain stage to judge whether contacts have weight. Falling solids,
// water, two bodies meeting, a creature that lands. Writes a contact sheet of
// each act to build/shots, and for each contact a strip of 30 fps frames from
// just before it, cut out round its place. Checks contactGLSL against touched()
// in WebGL2.
//
//   node tools/contact-stage.mjs
//   SEED=n, ACTS=drops,water,meeting,creature
//   EVERY=n: every nth frame in the strips, to see further
import { build } from 'esbuild';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { launch, open } from './browser.mjs';

const models = {};
for (const file of await readdir('models/contact'))
  if (file.endsWith('.pgn'))
    models[file.slice(0, -4)] = (await readFile('models/contact/' + file)).toString('base64');
const bundle = await build({
  entryPoints: ['tools/contact-stage-page.js'],
  bundle: true,
  write: false,
  format: 'iife',
  define: { CONTACT_MODELS: JSON.stringify(models), MIDWINTER_QA: 'true' },
});
await mkdir('build/contact-stage', { recursive: true });
await mkdir('build/shots', { recursive: true });
await writeFile(
  'build/contact-stage/index.html',
  `<!doctype html><meta charset="utf-8"><body style="margin:0"><script>window.seed=${Number(process.env.SEED ?? 709)}</script><script>${bundle.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script')}</script>`
);
const browser = await launch();
const { page, errors } = await open(browser, 960, 540, 'build/contact-stage/index.html');
console.log('GLSL against touched()', JSON.stringify(await page.evaluate(() => window.check())));
for (const name of (process.env.ACTS ?? 'drops,water,meeting,creature').split(',')) {
  const jpg = await page.evaluate(
    (name) => {
      const { span, title } = window.begin(name);
      const c = document.querySelector('canvas'),
        sheet = document.createElement('canvas'),
        W = 480,
        H = 270;
      sheet.width = 4 * W;
      sheet.height = 6 * H + 30;
      const pen = sheet.getContext('2d');
      pen.fillStyle = '#000';
      pen.fillRect(0, 0, sheet.width, sheet.height);
      pen.font = '18px monospace';
      pen.fillStyle = '#fff';
      pen.fillText(`${title}   seed ${window.seed}`, 8, 21);
      for (let i = 0; i < 24; i++) {
        const t = span[0] + ((span[1] - span[0]) * i) / 23;
        window.draw(t);
        const x = (i % 4) * W,
          y = 30 + Math.floor(i / 4) * H;
        pen.drawImage(c, x, y, W, H);
        pen.fillStyle = '#fff';
        pen.fillText(t.toFixed(2), x + 6, y + 20);
      }
      return sheet.toDataURL('image/jpeg', 0.9).split(',')[1];
    },
    name
  );
  await writeFile(`build/shots/contact-stage-${name}.jpg`, Buffer.from(jpg, 'base64'));
  console.log(`build/shots/contact-stage-${name}.jpg`);
  const strips = await page.evaluate(
    ([name, every]) =>
      window.begin(name).hits.map(([what, hit, at]) => {
        window.begin(name);
        const c = document.querySelector('canvas'),
          sheet = document.createElement('canvas'),
          W = 320,
          H = 240;
        sheet.width = 6 * W;
        sheet.height = 6 * H + 30;
        const pen = sheet.getContext('2d');
        pen.font = '18px monospace';
        pen.fillStyle = '#000';
        pen.fillRect(0, 0, sheet.width, sheet.height);
        pen.fillStyle = '#fff';
        pen.fillText(`${what}: contact at ${hit.toFixed(2)} s, every ${every} of 30 fps   seed ${window.seed}`, 8, 21);
        const [px, py] = window.pixel(at),
          first = Math.round(hit * 30) - 5;
        for (let i = 0; i < 36; i++) {
          const t = (first + i * every) / 30;
          window.draw(t);
          const x = (i % 6) * W,
            y = 30 + Math.floor(i / 6) * H;
          pen.drawImage(c, px - W / 2, py - H / 2, W, H, x, y, W, H);
          pen.fillStyle = '#fff';
          pen.fillText(t.toFixed(2), x + 6, y + 20);
        }
        return [what, sheet.toDataURL('image/jpeg', 0.9).split(',')[1]];
      }),
    [name, Number(process.env.EVERY ?? 1)]
  );
  for (const [what, strip] of strips) {
    await writeFile(`build/shots/contact-strip-${name}-${what}.jpg`, Buffer.from(strip, 'base64'));
    console.log(`build/shots/contact-strip-${name}-${what}.jpg`);
  }
}
await browser.close();
if (errors.length) throw Error(errors.join('\n'));
