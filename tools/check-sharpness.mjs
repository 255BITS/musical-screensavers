// node tools/check-sharpness.mjs <passage.json> [scene...]
// Does a scene look the same at 2560 and at 3840 pixels? Plays it twice from
// one seed. One run changes size on the way, both compare frame by frame.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { launch, open } from './browser.mjs';
import { rotation } from '../src/radio/catalog.js';
const [passage, ...asked] = process.argv.slice(2);
const data = JSON.parse(await readFile(passage, 'utf8'));
process.env.DATE = '2027-07-09';
process.env.SEED ??= '709';
const BEFORE = 6, AFTER = 14;
async function play(scene, grow) {
  process.env.SCENE = scene;
  const browser = await launch();
  try {
    const { page, errors } = await open(browser, 3840, 2160, 'build/qa/index.html', async (page) => {
      await page.addInitScript(({ data }) => {
        window.testLimit = 2560;
        window.midwinterOmen = false;
        window.testMusic = (t) => {
          const e = data.env[Math.max(0, Math.min(data.env.length - 1, Math.floor(t / data.hop + 1e-6)))];
          return { bass: e[0], mid: e[1], high: e[2], beat: e[3], level: e[4], edge: e[5], detail: Float32Array.from(e.slice(6)), ahead: [] };
        };
      }, { data });
    });
    const r = await page.evaluate(async ({ grow, BEFORE, AFTER }) => {
      const c = document.querySelector('canvas'), s = document.createElement('canvas');
      s.width = 384; s.height = 216;
      const g = s.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high';
      const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
      const at = 120, light = [], shots = [];
      window.testLimit = 640;
      for (let i = 0; i < at - 12; i++) window.preview.draw(i / 30);
      window.testLimit = 2560;
      for (let i = at - 12; i < at + AFTER; i++) {
        if (grow && i === at) window.testLimit = 3840;
        window.preview.draw(i / 30);
        if (i < at - BEFORE) continue;
        g.drawImage(c, 0, 0, 384, 216);
        const p = g.getImageData(0, 0, 384, 216).data, cells = new Array(32 * 18).fill(0);
        for (let y = 0, k = 0; y < 216; y++)
          for (let x = 0; x < 384; x++, k += 4)
            cells[Math.floor(y / 12) * 32 + Math.floor(x / 12)] += (0.2126 * lin[p[k]] + 0.7152 * lin[p[k + 1]] + 0.0722 * lin[p[k + 2]]) / 144;
        light.push(cells);
        if (i === at + 1) shots.push(c.toDataURL('image/jpeg', 0.92).split(',')[1]);
      }
      return { light, shots, size: [c.width, c.height] };
    }, { grow, BEFORE, AFTER });
    const bad = errors.filter((e) => !/GPU stall|Driver Message/.test(e));
    if (bad.length) throw Error(bad[0]);
    return r;
  } finally {
    await browser.close();
  }
}
await mkdir('build/shots', { recursive: true });
for (const scene of asked.length ? asked : rotation) {
  try {
    const [a, b] = [await play(scene, false), await play(scene, true)];
    if (a.size[0] !== 2560 || b.size[0] !== 3840) throw Error('sizes ' + a.size + ' ' + b.size);
    const mean = (x) => x.reduce((s, v) => s + v, 0) / x.length;
    const gap = a.light.map((x, i) => x.map((v, k) => b.light[i][k] - v));
    // The eye reads relative light, but not in the last shade above black.
    const cell = (f) => Math.max(...f.map((v, k) => Math.abs(v) / (0.02 + a.light[gap.indexOf(f)][k])));
    const whole = (f, i) => Math.abs(mean(f)) / (0.005 + mean(a.light[i]));
    const noise = Math.max(...gap.slice(0, BEFORE).map(cell));
    const after = gap.slice(BEFORE);
    // How much the busiest patch changes from frame to frame by itself.
    const own = Math.max(...a.light.slice(1).map((x, i) => Math.max(...x.map((v, k) => Math.abs(v - a.light[i][k]) / (0.02 + a.light[i][k])))));
    const pct = (x) => (100 * x).toFixed(1).padStart(5) + '%';
    console.log(scene.padEnd(12), 'repeat', pct(noise), ' whole picture', pct(Math.max(...after.map((f, i) => whole(f, i + BEFORE)))), ' first', pct(whole(after[0], BEFORE)), ' worst patch', pct(Math.max(...after.map(cell))), ' own motion', pct(own));
    for (const [n, r] of [['1440', a], ['2160', b]]) await writeFile(`build/shots/${scene}-${n}.jpg`, Buffer.from(r.shots[0], 'base64'));
  } catch (error) {
    console.log(scene.padEnd(12), 'FAILED', String(error.message).slice(0, 200));
  }
}
