// Does the graphics card paint what PyTorch painted?   node training/dark/nave/check.mjs
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { launch } from '../../../tools/browser.mjs';

const contents = `
import * as T from 'three';
import { Glass, unpackGlass } from './src/radio/nave-glass.js';
window.paint = (text, row) => {
  const net = unpackGlass(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
  const renderer = new T.WebGLRenderer(), glass = new Glass(net, () => 0.5, () => 0), px = new Uint16Array(4 * 64 * 128);
  for (const t of glass.tiles) Object.assign(t, { from: row, to: row, k: 0 });
  glass.render(renderer, 0.1);
  renderer.readRenderTargetPixels(glass.fresh, 128, 0, 64, 128, px);
  const out = [];
  for (let c = 0; c < 4; c++) for (let i = 0; i < 64 * 128; i++) out.push(T.DataUtils.fromHalfFloat(px[4 * i + c]));
  return out.filter((_, i) => i % 1171 === 0);
};`;
const { outputFiles } = await build({
  stdin: { contents, resolveDir: process.cwd() },
  bundle: true,
  write: false,
  format: 'iife',
});
const info = JSON.parse(readFileSync('models/nave-glass.json')),
  text = readFileSync('models/nave-glass.bin').toString('base64');
const browser = await launch(),
  page = await browser.newPage();
await page.addScriptTag({ content: outputFiles[0].text });
for (const { row, values } of info.reference) {
  const made = await page.evaluate(([text, row]) => window.paint(text, row), [text, row]);
  const off = Math.max(...made.map((v, i) => Math.abs(v - values[i])));
  console.log('particle', row, 'largest difference', off.toFixed(4));
  if (!(off < 0.01)) process.exitCode = 1;
}
await browser.close();
