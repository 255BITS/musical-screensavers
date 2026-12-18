// Drain once per batch. Keep shader preparation and initial uploads
// separate from the sustained cost of moving both worlds together.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';
import { excerpt } from './cut.mjs';
import { instruments } from '../src/transitions/direction.js';

delete process.env.FILM;
delete process.env.SCENE;
process.env.DATE = '2027-06-08';
process.env.SEED = '3161';
process.env.MUSIC = '1';
const width = +(process.env.WIDTH || 1920);
const height = Math.round((width * 9) / 16);
const duration = process.env.COLD ? 1.34 : 2.88;
const per = +(process.env.FRAMES || (process.env.COLD ? 8 : 13));
const groups = +(process.env.GROUPS_COUNT || 3);
const scenes = (
  process.env.PIECES ||
  'stardust,medusa,iris,metropolis,octopus,redshift,vitrail,mirage,julia,nautilus,magnetar,vault,koi'
).split(',');
const preload = !process.env.COLD;
const clips = scenes.map((name, i) => ({
  name,
  seed: 7081 + i,
  in: 6 * i,
  fade: duration,
  transition: instruments[(i + instruments.length - 1) % instruments.length],
}));
const file = process.argv[2] || 'build/qa/index.html';
const browser = await launch();
try {
  const { page, errors } = await open(browser, width, height, file, (page) =>
    page.addInitScript({
      content:
        'window.testCut=()=>{const reel=(' +
        excerpt.toString() +
        ')(' +
        JSON.stringify(clips) +
        ');' +
        (preload
          ? `const step=reel.advance;reel.advance=function(t){
       const changed=step.call(this,t);
       this.upcoming=this.entries.find(row=>t<row.in && row.in-t<1);
       return changed;
     };`
          : '') +
        'return reel;};',
    })
  );
  console.log(file, width, height, await page.evaluate(() => window.preview.gpu));
  const values = [];
  for (let i = 1; i < clips.length; i++) {
    const data = await page.evaluate(
      ({ i, clips, per, groups }) => {
        const gl = document.querySelector('canvas').getContext('webgl2');
        if (!gl) throw Error('No hardware renderer');
        const bytes = new Uint8Array(4);
        const drain = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        const draw = (t) => window.preview.draw(t);
        const t = clips[i].in;
        if (i === 1) draw(0);
        draw(t - 1.21);
        drain();
        const warm = [];
        for (const q of [0.98, 0.77, 0.58, 0.3]) {
          const ready = performance.now();
          draw(t - q);
          drain();
          warm.push(performance.now() - ready);
        }
        const start = performance.now();
        const cue = draw(t);
        const cpu = performance.now() - start;
        drain();
        const first = performance.now() - start;
        const next = [];
        for (let j = 1; j <= 4; j++) {
          const before = performance.now();
          draw(t + j / 30);
          drain();
          next.push(performance.now() - before);
        }
        const values = [];
        for (let j = 0; j < groups; j++) {
          const at = clips[i].fade < 2 ? 0.18 + (j * 1.01) / groups : 0.34 + (j * 1.87) / groups;
          if (at + per / 30 >= clips[i].fade) throw Error('Benchmark group exceeds the transition');
          draw(t + at);
          drain();
          const before = performance.now();
          for (let k = 1; k <= per; k++) draw(t + at + k / 30);
          drain();
          values.push((performance.now() - before) / per);
        }
        draw(t + 3.1);
        drain();
        if (gl.getError() || gl.isContextLost()) throw Error('Graphics failure');
        return {
          from: clips[i - 1].name,
          to: cue.scene,
          mode: cue.transition,
          w: gl.drawingBufferWidth,
          warm,
          first,
          cpu,
          next,
          values,
        };
      },
      { i, clips, per, groups }
    );
    assert.deepEqual(errors, []);
    assert.equal(data.to, clips[i].name);
    assert.equal(data.w, width);
    const batch = data.values.toSorted((a, b) => a - b);
    data.median = batch[Math.floor(groups / 2)];
    values.push(data.median);
    console.log(JSON.stringify(data, (key, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
  }
  const ordered = values.toSorted((a, b) => a - b);
  console.log('ms/frame, median per crossing', ordered.map((v) => +v.toFixed(2)).join(' '));
} finally {
  await browser.close();
}
