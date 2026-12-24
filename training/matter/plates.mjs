// The real title plates of three titles, as a scene gets them, for matter.py to
// look at and measure.
//   node tools/build.mjs --qa && PIECES=agate node training/matter/plates.mjs  -> build/shots/plates.json
import { mkdir, writeFile } from 'node:fs/promises';
import { launch, open } from '../../tools/browser.mjs';

const titles = ['Six Hundred Years of Gears', 'Rain', "Don't Stop Believin' (Live at the Greek Theatre)"];
process.env.MUSIC = '1';
process.env.SEED ??= '709';
process.env.SCENE = process.env.PIECES ?? 'agate';
process.env.DATE = '2027-07-09';
await mkdir('build/shots', { recursive: true });
const browser = await launch();
const out = [];
try {
  for (const title of titles) {
    const { page } = await open(browser, 960, 540, 'build/qa/index.html', async (page) => {
      // words.js keeps each page of words in a Map; watch it go by.
      await page.addInitScript(() => {
        const set = Map.prototype.set;
        Map.prototype.set = function (key, value) {
          if (value?.type === 'midwinter-words') window.plateSeen = value;
          return set.call(this, key, value);
        };
      });
      await page.clock.install({ time: new Date('2027-07-09T11:58:00') });
      await page.clock.pauseAt(new Date('2027-07-09T12:00:00'));
    });
    await page.evaluate((title) => {
      const song = { id: 't', title, artist: '', output: '', playing: true, position: 23, duration: 64 };
      window.Midwinter.connect({ read: () => song, play() {}, pause() {}, favorite() {}, trash() {} });
    }, title);
    let plate = null;
    for (let i = 0; i < 400 && !plate; i++) {
      await page.evaluate((at) => window.preview.draw(at), 6 + i / 15);
      await page.clock.fastForward(67);
      if (i % 10 === 9) await new Promise((done) => setTimeout(done, 60));
      plate = await page.evaluate(() => {
        const p = window.plateSeen;
        if (!p) return null;
        let text = '';
        for (let i = 0; i < p.data.length; i += 8192)
          text += String.fromCharCode(...p.data.subarray(i, i + 8192));
        return { w: p.w, h: p.h, width: p.width, high: p.high, rows: p.rows, data: btoa(text) };
      });
    }
    if (!plate) throw Error('No plate for ' + title);
    console.log(title, plate.w, plate.h, plate.rows);
    out.push({ title, ...plate });
    await page.close();
  }
} finally {
  await browser.close();
}
await writeFile('build/shots/plates.json', JSON.stringify(out));
