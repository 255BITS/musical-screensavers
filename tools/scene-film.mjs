// Look at a scene without the player, and measure what it costs.
//   PIECES=koi OMEN=1 node tools/scene-film.mjs   -> build/scenes/koi.jpg
// Nine frames in order, FROM (3) to TO (27) seconds. OMEN=1 calls the scene's
// rare event straight away. Prints the median GPU time of a 1280 x 720 frame.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { launch, open } from './browser.mjs';
import { slot } from './slots.mjs';
import { names } from '../src/radio/catalog.js';
import cards from '../src/transitions/scenes.json' with { type: 'json' };

const dates = {
  musicbox: '2026-12-25',
  midnight: '2027-01-01',
  woodchuck: '2027-02-02',
  courtship: '2027-02-14',
  equinox: '2027-03-20',
};
const out = process.env.OUT ?? 'build/scenes';
const from = Number(process.env.FROM ?? 3),
  to = Number(process.env.TO ?? 27);
await mkdir(out, { recursive: true });
const held = await slot();
delete process.env.FILM;
process.env.MUSIC = '1';
const browser = await launch();
let bad = 0;
try {
  for (const name of process.env.PIECES?.split(',') ?? Object.keys(cards)) {
    process.env.DATE = dates[name] || (names.includes(name) ? '2027-07-09' : '2026-12-17');
    process.env.SCENE = name;
    process.env.SEED = process.env.SEED ?? '709';
    const { page, errors } = await open(browser, 1280, 720, process.env.VIEWER ?? 'build/qa/index.html', async (page) => {
      await page.clock.install({ time: new Date('2026-12-17T11:58:00') });
      await page.clock.pauseAt(new Date('2026-12-17T12:00:00'));
      await page.clock.setFixedTime(new Date(process.env.DATE + 'T12:00:00'));
      if (process.env.OMEN) await page.addInitScript(() => (window.midwinterOmen = true));
    });
    try {
      const result = await page.evaluate(
        ({ from, to }) => {
          const canvas = document.querySelector('canvas');
          const sheet = document.createElement('canvas');
          sheet.width = 1920;
          sheet.height = 1080;
          const c = sheet.getContext('2d');
          let frame = 0;
          const step = 1 / 12;
          for (let t = from; t <= to + 1e-6; t += step) {
            window.preview.draw(t);
            if (frame < 9 && t >= from + ((to - from) * frame) / 8 - 1e-6) {
              c.drawImage(canvas, (frame % 3) * 640, Math.floor(frame / 3) * 360, 640, 360);
              frame++;
            }
          }
          return { jpg: sheet.toDataURL('image/jpeg', 0.92).split(',')[1] };
        },
        { from, to }
      );
      await writeFile(`${out}/${name}.jpg`, Buffer.from(result.jpg, 'base64'));
      // The page clock is fake, so the stopwatch runs out here.
      const times = [];
      for (let i = 0; i < 9; i++) {
        const begun = performance.now();
        await page.evaluate((t) => {
          const gl = document.querySelector('canvas').getContext('webgl2');
          const pixel = new Uint8Array(4);
          for (let i = 0; i < 12; i++) {
            window.preview.draw(t + i / 60);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          }
        }, to + 0.5 + i * 0.25);
        times.push((performance.now() - begun) / 12);
      }
      times.sort((a, b) => a - b);
      const said = errors.filter((t) => !/GPU stall|GL Driver Message/.test(t));
      if (said.length) bad++;
      console.log(name, times[4].toFixed(1), 'ms a frame,', said.join('\n') || 'clean');
    } catch (error) {
      bad++;
      console.log(name, 'FAILED', error.message, errors.join('\n'));
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  await rm(held, { force: true });
}
process.exitCode = bad ? 1 : 0;
