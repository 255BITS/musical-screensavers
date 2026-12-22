// Film the title of a scene from its entrance to its exit.
//   PIECES=koi,metropolis TITLE="Night Drive" node tools/cast-preview.mjs
// SEED, TIME (seconds into the scene), SIZE=1920x1080, OUT and OMEN=1 also work.
// Writes build/casts/<scene>.jpg: one full frame while the title holds, then
// eight crops in order (entrance x3, hold x2 on a beat, exit x3).
// At most three browsers run at once on this machine, across all callers.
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
const out = process.env.OUT ?? 'build/casts';
const html = process.env.VIEWER ?? 'build/qa/index.html';
const title = process.env.TITLE ?? 'Night Drive';
const [w, h] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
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
    const { page, errors } = await open(browser, w, h, html, async (page) => {
      await page.clock.install({ time: new Date('2026-12-17T11:58:00') });
      await page.clock.pauseAt(new Date('2026-12-17T12:00:00'));
      await page.clock.setFixedTime(new Date(process.env.DATE + 'T12:00:00'));
      if (process.env.OMEN) await page.addInitScript(() => (window.midwinterOmen = true));
    });
    const warnings = [];
    page.on('console', (m) => ['warning', 'error'].includes(m.type()) && warnings.push(m.text()));
    try {
      await page.evaluate((title) => {
        const song = { id: 't', title, artist: '', output: '', playing: true, position: 23, duration: 64 };
        window.Midwinter.connect({
          read: () => song,
          play() {},
          pause() {},
          favorite() {},
          trash() {},
        });
      }, title);
      let at = Number(process.env.TIME ?? 4);
      const step = 1 / 15;
      const shots = [];
      // Wait for real shader compilation, then watch the take itself.
      let seen = null,
        begun = 0;
      const want = [0.16, 0.42, 0.8, 'hold', 'beat', 0.22, 0.5, 0.8];
      for (let i = 0; i < 420 && shots.length < want.length; i++) {
        await page.evaluate((at) => window.preview.draw(at), at);
        await page.clock.fastForward(1000 * step);
        at += step;
        const take = await page.evaluate(() => window.midwinterTake?.() ?? null);
        if (!take) {
          if (seen && shots.length) break;
          if (!seen && i % 10 === 9) await new Promise((done) => setTimeout(done, 60));
          continue;
        }
        if (!seen) begun = i;
        seen = take;
        const goal = want[shots.length];
        const due =
          goal === 'hold'
            ? take.enter === 1 && take.held > 0.5
            : goal === 'beat'
              ? take.held > 2.4
              : shots.length < 3
                ? take.enter >= goal
                : take.exit >= goal;
        if (due) shots.push({ take, png: await page.screenshot({ type: 'png' }) });
      }
      if (!shots.length) throw Error('No title appeared: ' + [...errors, ...warnings].join('\n'));
      const image = await page.evaluate(
        async ({ shots, w, h }) => {
          const canvas = document.createElement('canvas');
          const across = 2,
            cw = w / 2;
          const boxes = shots.map(({ take }) => take.box);
          const all = boxes.reduce((a, b) => [
            Math.min(a[0], b[0]),
            Math.min(a[1], b[1]),
            Math.max(a[2], b[2]),
            Math.max(a[3], b[3]),
          ]);
          const cx = (all[0] + all[2]) / 2,
            cy = (all[1] + all[3]) / 2;
          const bw = Math.min(w, Math.max(all[2] - all[0] + 120, w / 2)),
            bh = Math.min(h, Math.max(all[3] - all[1] + 90, bw * 0.3));
          const x = Math.max(0, Math.min(w - bw, cx - bw / 2)),
            y = Math.max(0, Math.min(h - bh, cy - bh / 2));
          const ch = (cw * bh) / bw;
          canvas.width = w;
          canvas.height = h + Math.ceil(shots.length / across) * ch;
          const c = canvas.getContext('2d');
          const pictures = [];
          for (const { png } of shots) {
            const image = new Image();
            image.src = 'data:image/png;base64,' + png;
            await image.decode();
            pictures.push(image);
          }
          c.drawImage(pictures[Math.min(3, pictures.length - 1)], 0, 0);
          pictures.forEach((p, i) =>
            c.drawImage(p, x, y, bw, bh, (i % across) * cw, h + Math.floor(i / across) * ch, cw, ch)
          );
          return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
        },
        { shots: shots.map(({ take, png }) => ({ take, png: png.toString('base64') })), w, h }
      );
      await writeFile(`${out}/${name}.jpg`, Buffer.from(image, 'base64'));
      const said = [...new Set([...errors, ...warnings])].filter((t) => !/GPU stall|GL Driver Message/.test(t));
      if (said.length) bad++;
      console.log(name, shots.length, 'frames, from step', begun, said.join('\n') || 'clean');
    } catch (error) {
      bad++;
      console.log(name, 'FAILED', error.message, errors.join('\n'), warnings.join('\n'));
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  await rm(held, { force: true });
}
process.exitCode = bad ? 1 : 0;
