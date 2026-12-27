// Compare two QA builds on the same GPU. Different drivers can rasterize
// an edge differently, so shared screenshots are a poor reference here.
import assert from 'node:assert/strict';
import { mkdir, realpath, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { names } from '../src/radio/catalog.js';
import { instruments } from '../src/transitions/direction.js';
import { launch, open } from './browser.mjs';
import { dates } from './scene-score.mjs';

const { values, positionals } = parseArgs({
  options: { all: { type: 'boolean' }, save: { type: 'boolean' } },
  allowPositionals: true,
});
assert.equal(positionals.length, 1, 'Supply a reference QA index.html from the previous build');
const files = await Promise.all([positionals[0], 'build/qa/index.html'].map((file) => realpath(file)));
assert.notEqual(files[0], files[1], 'The reference and current QA page must be different files');
const scenes = values.all ? [...Object.keys(dates), ...names] : ['zoetrope', 'lava'];
const width = Number(process.env.WIDTH || 960);
const seed = Number(process.env.SEED || 713);
assert.ok(Number.isInteger(width) && width > 0, 'Expected a positive integer WIDTH');
assert.ok(Number.isSafeInteger(seed), 'Expected an integer SEED');
const height = Math.round((width * 9) / 16);
const ctx = createCanvas(width, height).getContext('2d');
delete process.env.FILM;
process.env.SEED = String(seed);
process.env.MUSIC = '1'; // Existing synthetic meter readings, no playback.

async function pixels(png) {
  const image = await loadImage(png);
  assert.deepEqual([image.width, image.height], [width, height]);
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, width, height).data;
}

function difference(a, b) {
  let changed = 0,
    error = 0,
    min = Infinity,
    max = 0;
  for (let i = 0; i < a.length; i += 4) {
    const r = Math.abs(a[i] - b[i]);
    const g = Math.abs(a[i + 1] - b[i + 1]);
    const blue = Math.abs(a[i + 2] - b[i + 2]);
    if (Math.max(r, g, blue) > 8) changed++;
    error += r + g + blue;
    const light = b[i] + b[i + 1] + b[i + 2];
    min = Math.min(min, light);
    max = Math.max(max, light);
  }
  return { changed: changed / (a.length / 4), mean: error / (a.length * 0.75), contrast: max - min };
}

for (const canvas of [false, true]) {
  const mode = canvas ? 'canvas' : 'webgl';
  const browser = await launch({ disable: canvas });
  let count = 0,
    worst = 0,
    peak = 0;
  try {
    for (const scene of [...scenes, null]) {
      process.env.DATE = dates[scene] || '2027-07-04';
      if (scene) process.env.SCENE = scene;
      else delete process.env.SCENE;
      const views = await Promise.all(files.map((file) => open(browser, width, height, file)));
      const both = (fn) => Promise.all(views.map(({ page }) => fn(page)));
      let previous;

      async function draw(time, label, start = time) {
        const frames = await both((page) => page.evaluate(({ time, start, canvas }) => {
          // Keep both moving worlds live at 30 Hz between screenshots.
          for (let i = 1; start + i / 30 < time - 1e-6; i++) window.preview.draw(start + i / 30);
          const { scene, transition, duration, layers, route } = window.preview.draw(time);
          const gl = document.querySelector('canvas').getContext('webgl2');
          if (Boolean(gl) === canvas) throw Error('Unexpected renderer: ' + window.preview.gpu);
          if (gl && (gl.isContextLost() || gl.getError())) throw Error('WebGL error');
          return { scene, transition, duration, layers, progress: route?.[0], gpu: window.preview.gpu };
        }, { time, start, canvas }));
        assert.deepEqual(frames[0], frames[1], label || 'Transition cue');
        if (!count) console.log(mode, frames[1].gpu, width, height, 'seed', seed);
        if (label) {
          const [before, after] = await both((page) => page.screenshot());
          const { changed, mean, contrast } = difference(await pixels(before), await pixels(after));
          const moving = !previous?.equals(after);
          previous = after;
          // Allow small differences at geometry edges but reject a broad
          // tint shift, a blank or frozen frame, or a displaced object.
          const ok = changed <= 0.005 && mean <= 0.5 && contrast > 30 && moving;
          const out = 'build/renderer/' + mode + '-' + width + '-' + seed + '-' + label;
          if (!ok || values.save) {
            await mkdir('build/renderer', { recursive: true });
            await writeFile(out + '-before.png', before);
            await writeFile(out + '-after.png', after);
          }
          assert.ok(ok, out + ' ' + JSON.stringify({ changed, mean, contrast, moving }));
          worst = Math.max(worst, changed);
          peak = Math.max(peak, mean);
          count++;
        }
        for (const view of views) assert.deepEqual(view.errors, []);
        return frames[1];
      }

      if (scene) {
        for (const time of [0, 2.836, 8.629]) {
          const frame = await draw(time, scene + '-' + time);
          assert.equal(frame.scene, scene);
        }
      } else {
        let time = 5;
        for (const [i, kind] of instruments.entries()) {
          const current = await draw(time, i === 0 ? 'start' : undefined);
          await both(async (page) => {
            await page.evaluate((kind) => { window.testTransition = kind; }, kind);
            await page.keyboard.press('y');
          });
          const cue = await draw(time);
          assert.equal(cue.transition, kind);
          assert.notEqual(cue.scene, current.scene);
          assert.equal(cue.layers, 2);
          assert.equal(cue.progress, 0);
          let last = time,
            progress = 0;
          for (const quarter of [1, 2, 3]) {
            const at = time + (quarter * cue.duration) / 4;
            const frame = await draw(at, kind + '-' + quarter, last);
            assert.equal(frame.transition, kind);
            assert.equal(frame.scene, cue.scene);
            assert.equal(frame.layers, 2);
            assert.ok(frame.progress > progress && frame.progress < 1);
            progress = frame.progress;
            last = at;
          }
          time += cue.duration + 1 / 30;
          const end = await draw(time, kind + '-end', last);
          assert.equal(end.scene, cue.scene);
          assert.equal(end.transition, undefined);
          assert.equal(end.layers, 1);
          console.log(mode, kind, current.scene, 'to', end.scene);
          time += 3;
        }
      }
      await both((page) => page.close());
    }
    console.log(mode, count, 'pairs, max changed', (worst * 100).toFixed(4) + '%, max mean', peak.toFixed(4));
  } finally {
    await browser.close();
  }
}
