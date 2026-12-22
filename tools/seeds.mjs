// Every arrangement of a scene is drawn from a seed, and some branches only
// few seeds take. Draw each scene with many of them and report what fails.
//   PIECES=terrain,koi SEEDS=24 node tools/seeds.mjs    (CANVAS=1 for the paper versions)
import { rm } from 'node:fs/promises';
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
const seeds = Number(process.env.SEEDS ?? 24);
const held = await slot();
delete process.env.FILM;
process.env.MUSIC = '1';
const browser = await launch({ disable: !!process.env.CANVAS });
let bad = 0;
try {
  for (const name of process.env.PIECES?.split(',') ?? Object.keys(cards)) {
    const wrong = new Map();
    for (let i = 0; i < seeds; i++) {
      process.env.DATE = dates[name] || (names.includes(name) ? '2027-07-09' : '2026-12-17');
      process.env.SCENE = name;
      process.env.SEED = String(1 + i * 7919);
      const omen = i % 2 === 1;
      const { page, errors } = await open(browser, 320, 180, 'build/qa/index.html', async (page) => {
        if (omen) await page.addInitScript(() => (window.midwinterOmen = true));
      });
      try {
        await page.evaluate(() => {
          for (const t of [0.1, 3, 9, 16, 24, 40])
            for (let i = 0; i < 4; i++) window.preview.draw(t + i / 30);
        });
      } catch (error) {
        errors.push(error.message);
      } finally {
        await page.close();
      }
      const said = errors.filter((t) => !/GPU stall|GL Driver Message|willReadFrequently/.test(t));
      if (said.length) wrong.set(process.env.SEED, said.join('\n').match(/ERROR:.*|Error.*/)?.[0] ?? said[0]);
    }
    if (wrong.size) bad++;
    const [first] = wrong;
    console.log(
      name,
      wrong.size ? `${wrong.size} of ${seeds} seeds fail, ${first[0]}: ${first[1].slice(0, 200)}` : 'clean',
    );
  }
} finally {
  await browser.close();
  await rm(held, { force: true });
}
process.exitCode = bad ? 1 : 0;
