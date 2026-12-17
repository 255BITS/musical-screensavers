import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { names } from '../../src/radio/catalog.js';
import { launch, open } from '../browser.mjs';
import { crossingClips, reefClips, galleryClips } from '../cut.mjs';

// Hold the two pictures still in the experiment so only timing varies.
// Each image comes from a live, independently seeded scene in the viewer.
const out = 'build/lab';
await mkdir(out, { recursive: true });
delete process.env.FILM;
process.env.DATE = '2027-07-09';
process.env.MUSIC = '1';
const browser = await launch();
const clips = [...crossingClips, ...reefClips, ...galleryClips];
try {
  for (const name of process.env.PIECES?.split(',') ?? names) {
    const cue = clips.find((c) => c.name === name);
    assert.ok(cue && names.includes(name));
    process.env.SEED = String(cue.seed);
    process.env.SCENE = name;
    const { page, errors } = await open(browser, 960, 540);
    try {
      const [scene, data] = await page.evaluate(
        (t) => {
          const shot = window.preview.draw(t);
          const canvas = document.querySelector('canvas');
          if (!canvas.getContext('webgl2')) throw Error('Capture needs hardware WebGL');
          return [shot.scene, canvas.toDataURL('image/webp', 0.91)];
        },
        Number(process.env.TIME || 5.061)
      );
      assert.equal(scene, name);
      assert.deepEqual(errors, []);
      assert.ok(data.startsWith('data:image/webp;base64,'));
      const bytes = Buffer.from(data.split(',')[1], 'base64');
      assert.ok(bytes.length > 2000, name + ' has too little detail');
      await writeFile(out + '/' + name + '.webp', bytes);
      console.log(name, bytes.length);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
