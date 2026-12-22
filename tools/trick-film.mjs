// Film one trick between two chosen scenes, and measure what it costs.
//   TRICK=alchemy PAIRS=eclipse-koi,vault-medusa node tools/trick-film.mjs
// Writes build/tricks/<trick>-<from>-<to>.jpg: twelve frames in order, the
// first just before and the last just after. SEED, FRAMES=24 (6 across) and
// SIZE=1280x720 also work. OMEN=1 lets the set pieces play, CALM=1 asks for
// reduced motion, and KIND=wave films an ordinary crossing instead.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { launch, open } from './browser.mjs';
import { slot } from './slots.mjs';
import { tricks } from '../src/transitions/tricks/index.js';

const out = process.env.OUT ?? 'build/tricks';
const { TRICK, KIND } = process.env;
const [w, h] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
const count = Number(process.env.FRAMES ?? 12);
const seed = Number(process.env.SEED ?? 709);
const seconds = TRICK ? tricks[TRICK].seconds : 2.8;
await mkdir(out, { recursive: true });
const held = await slot();
delete process.env.FILM;
delete process.env.SCENE;
process.env.MUSIC = '1';
process.env.DATE = '2027-07-09';
process.env.SEED = String(seed);
const browser = await launch();
let bad = 0;
try {
  for (const pair of (process.env.PAIRS ?? 'eclipse-koi').split(',')) {
    const [from, to] = pair.split('-');
    const { page, errors } = await open(browser, w, h, process.env.VIEWER ?? 'build/qa/index.html', async (page) => {
      if (process.env.CALM === '1') await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.install({ time: new Date('2026-12-17T11:58:00') });
      await page.clock.pauseAt(new Date('2026-12-17T12:00:00'));
      await page.clock.setFixedTime(new Date('2027-07-09T12:00:00'));
      await page.addInitScript(
        ({ from, to, seed, seconds, omen, TRICK, KIND }) => {
          const row = { start: 0, length: 60, elapsed: 0, fade: seconds };
          const entries = [
            { ...row, name: from, seed, in: 0 },
            { ...row, name: to, seed: seed + 17, in: 6, trick: TRICK, transition: KIND },
          ];
          window.midwinterOmen = omen;
          window.testCut = () => ({
            entries,
            time: 0,
            visits: 1,
            blend: 0,
            current: entries[0],
            outgoing: null,
            advance(t) {
              this.time = t;
              const now = entries[t >= 6 ? 1 : 0];
              const changed = this.current !== now;
              this.current = now;
              for (const row of entries) row.elapsed = Math.max(0, t - row.in);
              const q = t >= 6 ? Math.min(1, now.elapsed / now.fade) : 0;
              this.outgoing = t >= 6 && q < 1 ? entries[0] : null;
              this.blend = this.outgoing ? 1 - q * q * (3 - 2 * q) : 0;
              return changed;
            },
            skip() {},
            reject: () => false,
          });
        },
        { from, to, seed, seconds, omen: process.env.OMEN === '1', TRICK, KIND }
      );
    });
    try {
      const { jpg, heroes, seen } = await page.evaluate(
        ({ count, seconds }) => {
          const canvas = document.querySelector('canvas');
          const sheet = document.createElement('canvas');
          const across = count > 12 ? 6 : 3,
            cw = count > 12 ? 480 : 640,
            ch = (cw * canvas.height) / canvas.width;
          sheet.width = across * cw;
          sheet.height = Math.ceil(count / across) * ch;
          const c = sheet.getContext('2d');
          let frame = 0,
            heroes,
            seen;
          const first = 5.95,
            last = 6 + seconds + 0.1;
          for (let t = 2; t <= last + 0.1 && frame < count; t += 1 / 30) {
            const cue = window.preview.draw(t);
            if (cue.trick || cue.transition) {
              heroes ??= cue.heroes;
              seen = cue.trick ?? cue.transition;
            }
            if (t >= first + ((last - first) * frame) / (count - 1) - 1e-6) {
              c.drawImage(canvas, (frame % across) * cw, Math.floor(frame / across) * ch, cw, ch);
              frame++;
            }
          }
          return { jpg: sheet.toDataURL('image/jpeg', 0.9).split(',')[1], heroes, seen };
        },
        { count, seconds }
      );
      await writeFile(`${out}/${TRICK ?? KIND}-${pair}.jpg`, Buffer.from(jpg, 'base64'));
      const said = [...new Set(errors)].filter((t) => !/GPU stall|GL Driver Message/.test(t));
      if (said.length || seen !== (TRICK ?? KIND)) bad++;
      console.log(TRICK ?? KIND, pair, seen ? '' : 'NEVER RAN', 'heroes', JSON.stringify(heroes), said.join('\n') || 'clean');
    } catch (error) {
      bad++;
      console.log(TRICK, pair, 'FAILED', error.message, errors.join('\n'));
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  await rm(held, { force: true });
}
process.exitCode = bad ? 1 : 0;
