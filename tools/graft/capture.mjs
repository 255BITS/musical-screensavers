// Photograph each scene for the graft trainer. No player, no song name.
// A scene picks its palette and layout from a seed. Eight arrangements are for
// learning, and the trainer opens the last two only for its final measurement.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { launch, open } from '../browser.mjs';
import { slot } from '../slots.mjs';
import { names } from '../../src/radio/catalog.js';
import cards from '../../src/transitions/scenes.json' with { type: 'json' };

const dates = {
  musicbox: '2026-12-25',
  midnight: '2027-01-01',
  woodchuck: '2027-02-02',
  courtship: '2027-02-14',
  equinox: '2027-03-20',
};
// A scene with several subjects needs more arrangements, or a subject could
// turn up only among the two that stay sealed.
const more = JSON.parse(await readFile(new URL('more.json', import.meta.url), 'utf8'));
const seeds = [709, 2411, 131, 877, 1453, 3301, 4099, 6011, 5077, 7307];
const times = [4.1, 13.7, 26.3];
const out = process.env.OUT ?? 'build/graft/frames';
await mkdir(out, { recursive: true });
delete process.env.FILM;
process.env.MUSIC = '1';
const done = new Set(await readdir(out));
const held = await slot();
const browser = await launch();
try {
  for (const name of process.env.PIECES?.split(',') ?? Object.keys(cards)) {
    process.env.DATE = dates[name] || (names.includes(name) ? '2027-07-09' : '2026-12-17');
    process.env.SCENE = name;
    for (const seed of [...seeds, ...(more[name] ?? [])]) {
      // A capture that was cut short continues where it stopped.
      if (times.every((at) => done.has(`${name}-${seed}-${at}.jpg`))) continue;
      process.env.SEED = String(seed);
      const { page } = await open(browser, 1280, 720, process.env.VIEWER ?? 'build/qa/index.html', async (page) => {
        await page.clock.install({ time: new Date('2026-12-17T11:58:00') });
        await page.clock.pauseAt(new Date('2026-12-17T12:00:00'));
        await page.clock.setFixedTime(new Date(process.env.DATE + 'T12:00:00'));
      });
      try {
        for (const at of times) {
          const shot = await page.evaluate((at) => {
            for (let i = 5; i > 0; i--) window.preview.draw(at - i / 30);
            window.preview.draw(at);
            return document.querySelector('canvas').toDataURL('image/jpeg', 0.93);
          }, at);
          await writeFile(`${out}/${name}-${seed}-${at}.jpg`, Buffer.from(shot.split(',')[1], 'base64'));
        }
      } finally {
        await page.close();
      }
    }
    console.log('captured', name);
  }
} finally {
  await browser.close();
  await rm(held, { force: true });
}
