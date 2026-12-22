// Film a title while its scene changes: the same words pass from one cast to
// the next.
//   PIECES=709,41 KIND=veil TITLE="Night Drive" node tools/cast-crossing.mjs
// Each piece is a seed of the playlist, which chooses both scenes. REDUCED=1
// films with reduced motion. Writes build/crossings/<seed>.jpg.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { launch, open } from './browser.mjs';
import { slot } from './slots.mjs';

const out = process.env.OUT ?? 'build/crossings';
await mkdir(out, { recursive: true });
const title = process.env.TITLE ?? 'Night Drive';
const held = await slot();
delete process.env.FILM;
process.env.MUSIC = '1';
process.env.DATE = '2027-07-09';
delete process.env.SCENE;
const [w, h] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
const browser = await launch();
let bad = 0;
try {
  for (const name of process.env.PIECES.split(',')) {
    process.env.SEED = name;
    const { page, errors } = await open(browser, w, h, process.env.VIEWER, async (page) => {
      if (process.env.REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.install({ time: new Date('2026-12-17T11:58:00') });
      await page.clock.pauseAt(new Date('2026-12-17T12:00:00'));
      await page.clock.setFixedTime(new Date(process.env.DATE + 'T12:00:00'));
    });
    const said = [];
    page.on('console', (m) => ['warning', 'error'].includes(m.type()) && said.push(m.text()));
    await page.evaluate((title) => {
      const song = { id: 't', title, artist: '', output: '', playing: true, position: 23, duration: 64 };
      window.Midwinter.connect({ read: () => song, play() {}, pause() {}, favorite() {}, trash() {} });
    }, title);
    let at = 4,
      crossed = 0,
      cue;
    const shots = [];
    const names = [];
    for (let i = 0; i < 500 && shots.length < 8; i++) {
      cue = await page.evaluate((at) => {
        const c = window.preview.draw(at);
        return { scene: c.scene, transition: c.transition, duration: c.duration };
      }, at);
      await page.clock.fastForward(1000 / 15);
      at += 1 / 15;
      const take = await page.evaluate(() => window.midwinterTake?.() ?? null);
      if (!take && !crossed && i % 10 === 9) await new Promise((done) => setTimeout(done, 60));
      if (!crossed && take?.enter === 1 && take.held > 0.6) {
        await page.evaluate((kind) => {
          if (kind) window.testTransition = kind;
          window.preview.music();
        }, process.env.KIND);
        crossed = at;
        shots.push(await page.screenshot({ type: 'png' }));
        names.push(cue.scene);
      } else if (crossed && at - crossed > shots.length * 0.24) shots.push(await page.screenshot({ type: 'png' }));
    }
    names.push(cue.scene);
    const image = await page.evaluate(
      async ({ shots, w, h }) => {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = 2 * h;
        const c = canvas.getContext('2d');
        for (let i = 0; i < shots.length; i++) {
          const image = new Image();
          image.src = 'data:image/png;base64,' + shots[i];
          await image.decode();
          c.drawImage(image, ((i % 2) * w) / 2, (Math.floor(i / 2) * h) / 2, w / 2, h / 2);
        }
        return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
      },
      { shots: shots.map((s) => s.toString('base64')), w, h }
    );
    await writeFile(`${out}/${name}.jpg`, Buffer.from(image, 'base64'));
    const faults = [...new Set([...errors, ...said])].filter((t) => !/GPU stall|GL Driver Message/.test(t));
    if (faults.length || shots.length < 8) bad++;
    console.log(names.join(' to '), cue.transition ?? '', shots.length, 'frames', faults.join('\n') || 'clean');
    await page.close();
  }
} finally {
  await browser.close();
  await rm(held, { force: true });
}
process.exitCode = bad ? 1 : 0;
