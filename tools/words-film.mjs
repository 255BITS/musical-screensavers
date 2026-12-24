// Film a title through its life, in the set or beside the icon.
//   PIECES=rings TITLE="Night Drive" node tools/words-film.mjs  -> build/shots/words-rings.jpg
// Six full frames: before, arriving, there, later, leaving, after. The frame in
// which it is there is also kept at full size (-full.jpg). SEED, TIME, SIZE and
// ASK=1 (as if a button had been pressed) work. AFTER=40
// lets the scene play that many seconds first, so that a later act is on. Prints how long the title was
// in the set, how readable the scene says it was, and any warnings.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { launch, open } from './browser.mjs';
import { slot } from './slots.mjs';
import { names } from '../src/radio/catalog.js';

const out = process.env.OUT ?? 'build/shots';
const title = process.env.TITLE ?? 'Six Hundred Years of Gears';
const [w, h] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
await mkdir(out, { recursive: true });
const held = await slot();
delete process.env.FILM;
process.env.MUSIC = '1';
process.env.SEED ??= '709';
const browser = await launch();
let bad = 0;
try {
  for (const name of process.env.PIECES.split(',')) {
    process.env.DATE = names.includes(name) ? '2027-07-09' : '2026-12-17';
    process.env.SCENE = name;
    const { page, errors } = await open(browser, w, h, process.env.VIEWER ?? 'build/qa/index.html', async (page) => {
      await page.clock.install({ time: new Date('2026-12-17T11:58:00') });
      await page.clock.pauseAt(new Date('2026-12-17T12:00:00'));
      await page.clock.setFixedTime(new Date(process.env.DATE + 'T12:00:00'));
    });
    const warnings = [];
    page.on('console', (m) => ['warning', 'error'].includes(m.type()) && warnings.push(m.text()));
    try {
      const age = Number(process.env.AFTER ?? 0);
      for (let t = 0; t < age; t += 0.1) {
        await page.evaluate((at) => window.preview.draw(at), Number(process.env.TIME ?? 6) - 0.1 + t);
        await page.clock.fastForward(100);
      }
      await page.evaluate((title) => {
        const song = { id: 't', title, artist: '', output: '', playing: true, position: 23, duration: 64 };
        window.Midwinter.connect({ read: () => song, play() {}, pause() {}, favorite() {}, trash() {} });
      }, title);
      let at = Number(process.env.TIME ?? 6) + age;
      const step = 1 / 15,
        shots = [],
        seen = [];
      let began = 0,
        inSet = 0,
        clear = 0,
        total = 0,
        gone = false;
      const goals = [
        (t) => t && t.enter > 0.02,
        (t) => t && t.enter > 0.45,
        (t) => t && t.enter === 1 && t.held > 1,
        (t) => t && t.held > (t.inSet ? 7 : 3),
        (t) => t && t.exit > 0.45,
        (t) => !t && gone,
      ];
      for (let i = 0; i < 620 && shots.length < 6; i++) {
        if (process.env.ASK && i === 8) await page.keyboard.press('ArrowRight');
        await page.evaluate((at) => window.preview.draw(at), at);
        await page.clock.fastForward(1000 * step);
        at += step;
        const take = await page.evaluate(() => window.midwinterTake?.() ?? null);
        if (!take && !began) {
          if (i % 10 === 9) await new Promise((done) => setTimeout(done, 60));
          continue;
        }
        if (take) {
          began ||= at;
          total++;
          if (take.inSet) inSet++;
          if (take.seen != null) seen.push(take.seen);
          if (take.inSet && take.seen > 0.5 && take.enter === 1 && !take.exit) clear++;
        } else gone = true;
        if (goals[shots.length](take)) shots.push(await page.screenshot({ type: 'jpeg', quality: 93 }));
      }
      if (!shots.length) throw Error('No title appeared');
      const sheet = await page.evaluate(
        async ({ shots, w, h }) => {
          const canvas = document.createElement('canvas');
          canvas.width = 1.5 * w;
          canvas.height = h;
          const c = canvas.getContext('2d');
          for (const [i, data] of shots.entries()) {
            const image = new Image();
            image.src = 'data:image/jpeg;base64,' + data;
            await image.decode();
            c.drawImage(image, ((i % 3) * w) / 2, Math.floor(i / 3) * (h / 2), w / 2, h / 2);
          }
          return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
        },
        { shots: shots.map((s) => s.toString('base64')), w, h }
      );
      const tag = process.env.TAG ? '-' + process.env.TAG : '';
      await writeFile(`${out}/words-${name}${tag}.jpg`, Buffer.from(sheet, 'base64'));
      if (shots[2]) await writeFile(`${out}/words-${name}${tag}-full.jpg`, shots[2]);
      const said = [...new Set([...errors, ...warnings])].filter((t) => !/GPU stall|GL Driver Message/.test(t));
      if (said.length) bad++;
      const mean = seen.length ? (seen.reduce((a, b) => a + b, 0) / seen.length).toFixed(2) : '-';
      console.log(
        `${name}${process.env.TAG ? ' ' + process.env.TAG : ''}: ${shots.length} shots, title ${(total * step).toFixed(1)} s, waited ${(began - Number(process.env.TIME ?? 6) - age).toFixed(1)} s, in the set ${Math.round((100 * inSet) / total)} %, clear for ${(clear * step).toFixed(1)} s, readable ${mean}, least ${seen.length ? Math.min(...seen).toFixed(2) : '-'}; ${said.join(' | ').slice(0, 1500) || 'clean'}`
      );
    } catch (error) {
      bad++;
      console.log(name, 'FAILED', error.message, [...errors, ...warnings].join('\n').slice(0, 1500));
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  await rm(held, { force: true });
}
process.exitCode = bad ? 1 : 0;
