// Run after building the QA page. For a matched comparison pass two QA
// file paths on the command line. Same seed, camera motion and music.
// The final one-pixel read drains the graphics queue once per group.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';

delete process.env.FILM;
process.env.DATE = '2027-07-04';
process.env.SEED ||= '713';
process.env.MUSIC = '1';
process.env.SCENE ||= 'stardust';
const width = Number(process.env.WIDTH || 1920);
const height = Math.round((width * 9) / 16);
const frames = Number(process.env.FRAMES || 12);
const groups = Number(process.env.GROUPS_COUNT || 7);
const files = process.argv.slice(2);
if (!files.length) files.push('build/qa/index.html');
const browser = await launch();
const pages = [];
try {
  for (const file of files) {
    const { page, errors } = await open(browser, width, height, file);
    const gpu = await page.evaluate((name) => {
      const gl = document.querySelector('canvas').getContext('webgl2');
      if (!gl) throw Error('Expected an accelerated WebGL2 context');
      const pixel = new Uint8Array(4);
      const sync = () => gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const draw = (t) => {
        if (window.preview.draw(t).scene !== name) throw Error('Unexpected scene');
      };
      window.batch = (start, count) => {
        draw(start - 1 / 30);
        sync();
        const before = performance.now();
        for (let i = 0; i < count; i++) draw(start + i / 30);
        sync();
        const elapsed = performance.now() - before;
        if (gl.getError() || gl.isContextLost()) throw Error('Graphics error');
        return elapsed / count;
      };
      window.batch(0.1, 8);
      return [window.preview.gpu, gl.drawingBufferWidth, gl.drawingBufferHeight];
    }, process.env.SCENE);
    assert.deepEqual(gpu.slice(1), [width, height]);
    assert.deepEqual(errors, []);
    console.log('Measuring', file, process.env.SCENE, process.env.SEED, ...gpu);
    pages.push({ file, page, errors, values: [] });
  }
  for (let i = 0; i < groups; i++) {
    // Alternate first and last to reduce systematic warmup bias.
    for (const target of i % 2 ? [...pages].reverse() : pages) {
      const ms = await target.page.evaluate(([t, n]) => window.batch(t, n), [1 + i * 2.41, frames]);
      assert.deepEqual(target.errors, []);
      target.values.push(ms);
      console.log(i, target.file, ms.toFixed(2), 'ms/frame');
    }
  }
  for (const { file, values } of pages) {
    const sorted = [...values].sort((a, b) => a - b);
    const median = (sorted[Math.floor(groups / 2)] + sorted[Math.ceil(groups / 2) - 1]) / 2;
    console.log(JSON.stringify({ file, scene: process.env.SCENE, width, frames, groups, median, values }));
  }
} finally {
  await browser.close();
}
