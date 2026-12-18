// Take unedited screenshots of a deterministic QA scene with a player.
// PIECES=octopus,railway,... limits the contact list. No library is queried.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { launch, open } from './browser.mjs';
import { afterimagesClips, crossingClips, reefClips, galleryClips } from './cut.mjs';
import { names } from '../src/radio/catalog.js';
import cards from '../src/transitions/scenes.json' with { type: 'json' };

const dates = {
  musicbox: '2026-12-25',
  midnight: '2027-01-01',
  woodchuck: '2027-02-02',
  courtship: '2027-02-14',
  equinox: '2027-03-20',
};
const clips = [...crossingClips, ...reefClips, ...galleryClips, ...afterimagesClips];
const out = 'build/player';
await mkdir(out, { recursive: true });
delete process.env.FILM;
process.env.MUSIC = '1';
const browser = await launch();
try {
  for (const name of process.env.PIECES?.split(',') ?? Object.keys(cards)) {
    assert.ok(Object.hasOwn(cards, name));
    const clip = clips.find((c) => c.name === name);
    process.env.DATE = dates[name] || (names.includes(name) ? '2027-07-09' : '2026-12-17');
    process.env.SCENE = name;
    process.env.SEED = String(clip?.seed ?? 709);
    const { page, errors } = await open(browser, 1280, 720, 'build/qa/index.html', async (page) => {
      await page.clock.install({ time: new Date('2026-12-17T11:58:00') });
      await page.clock.pauseAt(new Date('2026-12-17T12:00:00'));
      await page.clock.setFixedTime(new Date(process.env.DATE + 'T12:00:00'));
    });
    try {
      const score = afterimagesClips.includes(clip)
        ? 'Afterimages'
        : reefClips.some((c) => c.name === name)
          ? 'Electric Reef'
          : names.includes(name)
            ? 'Night Drive'
            : 'Midwinter Waltz';
      const info = await page.evaluate(
        ({ score, at }) => {
          const song = {
            id: 'track',
            title: score,
            artist: 'Midwinter Express',
            output: 'Soundbar',
            playing: true,
            position: 23,
            duration: 64,
            favorite: score === 'Electric Reef',
          };
          if (!document.querySelector('canvas').getContext('webgl2')) throw Error('Hardware WebGL required');
          window.Midwinter.connect({
            read: () => song,
            play: () => {
              song.playing = true;
            },
            pause: () => {
              song.playing = false;
            },
            favorite: (_, on) => {
              song.favorite = on;
            },
            trash: () => {
              throw Error('Preview');
            },
          });
          for (let i = 6; i > 0; i--) window.preview.draw(at - i / 30);
          return window.preview.draw(at).scene;
        },
        { score, at: Number(process.env.TIME ?? 5.061) }
      );
      assert.equal(info, name);
      const ui = page.locator('.midwinter-player');
      for (let i = 0; i < 47; i++) await page.clock.fastForward(62);
      assert.equal(await ui.locator('h2').textContent(), score);
      assert.equal(await ui.locator('.number,.time,.source,.artist,svg').count(), 0);
      const buttons = await ui.locator('.actions button:visible').count();
      assert.equal(buttons, 3);
      const shot = await page.screenshot({ path: out + '/' + name + '.jpg', quality: 93 });
      assert.ok(shot.length > 24000);
      assert.deepEqual(errors, []);
      console.log(name, buttons, shot.length);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
