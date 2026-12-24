// Does the graphics card paint what the reference network computes, and what
// does it cost? Paints a small plate with models/matter-NAME.bin in a browser.
//   node training/matter/card.mjs matter-marbled  (FIREFOX=... for the TV's browser)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { build } from 'esbuild';
import { launch } from '../../tools/browser.mjs';

const name = process.argv[2] ?? 'matter-marbled';
const code = `
import * as T from 'three';
import { Matter, unpackMatter, forward, drifted, EM } from './src/radio/matter.js';
window.check = (base64) => {
  const net = unpackMatter(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
  const renderer = new T.WebGLRenderer();
  const gl = renderer.getContext();
  // Count textures the card itself holds.
  let live = 0;
  const make = gl.createTexture.bind(gl), drop = gl.deleteTexture.bind(gl);
  gl.createTexture = () => { live++; return make(); };
  gl.deleteTexture = (t) => { if (t) live--; drop(t); };
  // A words plate with a ring and a bar in it.
  const run = (width, compare) => {
    const w = Math.ceil((width + 0.7) * 56), h = Math.ceil(1.45 * 56), data = new Uint8Array(4 * w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const ring = Math.abs(Math.hypot(x - 60, y - 40) - 18) < 4, bar = Math.abs(x % 140 - 110) < 4 && y > 16 && y < 64;
        data[4 * (y * w + x)] = ring || bar ? 200 : 60;
      }
    const matter = new Matter(net, 7);
    matter.title({ data, w, h, width, high: 1.45 }, 1);
    const pixel = new Uint8Array(4);
    const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    matter.render(renderer, 0, 0);
    let frames = 1;
    const start = performance.now();
    while (!matter.uniforms.matterBox.value.w) { matter.render(renderer, 0, 0); frames++; }
    renderer.setRenderTarget(matter.made[matter.shown]);
    finish();
    const ms = performance.now() - start;
    const { plate } = matter;
    const out = { wide: plate.w, high: plate.h, frames, ms };
    const got = new Uint8Array(8 * plate.w * plate.h);
    renderer.readRenderTargetPixels(matter.made[matter.shown], 0, 0, 2 * plate.w, plate.h, got);
    if (compare) {
      const want = forward(net, plate.z, plate.cond, drifted(plate.field, 0), plate.grain, plate.w, plate.h);
      let worst = 0, sum = 0, n = 0;
      for (let y = 0; y < plate.h; y++)
        for (let x = 0; x < plate.w; x++) {
          const at = 4 * (y * 2 * plate.w + x), i = y * plate.w + x;
          const pairs = [[got[at], want[0][i]], [got[at + 1], want[1][i]], [got[at + 2], want[2][i]],
            [got[at + 3], want[4][i]], [got[at + 4 * plate.w], want[3][i]]];
          for (const [a, b] of pairs) { const e = Math.abs(a - 255 * b); worst = Math.max(worst, e); sum += e; n++; }
        }
      Object.assign(out, { worstOf255: worst, meanOf255: sum / n });
    }
    const error = gl.getError();
    renderer.setRenderTarget(null);
    matter.dispose();
    Object.assign(out, { glError: error, texturesLeft: live });
    return out;
  };
  return [run(3, true), run(3, false), run(15, false), run(15, false)];
};`;
const made = await build({
  stdin: { contents: code, resolveDir: process.cwd() },
  bundle: true,
  write: false,
  define: { MIDWINTER_QA: 'true' },
});
await mkdir('build/shots', { recursive: true });
await writeFile('build/shots/card.html', `<!doctype html><script>${made.outputFiles[0].text}</script>`);
const browser = await launch();
try {
  const page = await browser.newPage();
  page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
  await page.goto(new URL('../../build/shots/card.html', import.meta.url).href);
  const bytes = await readFile(`models/${name}.bin`);
  console.log(await page.evaluate((b) => window.check(b), bytes.toString('base64')));
} finally {
  await browser.close();
}
