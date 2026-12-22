// Measure actual emitted light over black at each control. This catches
// stray halos and bright particles that a DOM visibility assertion misses.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';

delete process.env.FILM;
process.env.MUSIC = '1';
process.env.DATE = '2027-06-16';
process.env.SEED = '8025';

function light(player) {
  const root = player.shadowRoot;
  const canvas = root.querySelector('.deck canvas');
  const rect = canvas.getBoundingClientRect();
  const sx = canvas.width / rect.width,
    sy = canvas.height / rect.height;
  const c = canvas.getContext('2d');
  function read(name, a, b) {
    const r = root.querySelector(name).getBoundingClientRect();
    const x = (r.left - rect.left + r.width * a) * sx;
    const y = (r.top - rect.top + 0.22 * r.height) * sy;
    const w = (b - a) * r.width * sx,
      h = 0.56 * r.height * sy;
    const rgba = c.getImageData(x, y, w, h).data;
    let sum = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      sum += rgba[i + 3] * (rgba[i] + rgba[i + 1] + rgba[i + 2]);
    }
    return (sum * 4) / (rgba.length * 3 * 255);
  }
  // The title lives in the picture. Read the composited layers so an
  // empty score (or a shadow without lettering) cannot pass the test.
  const paper = root.querySelector('.score');
  const glass = root.querySelector('.glass');
  const exposure = document.createElement('canvas');
  // Only the pen in use keeps its canvas at the size of the picture.
  exposure.width = Math.max(paper.width, glass.width);
  exposure.height = Math.max(paper.height, glass.height);
  const film = exposure.getContext('2d');
  film.drawImage(paper, 0, 0);
  film.drawImage(glass, 0, 0);
  const pixels = film.getImageData(0, 0, exposure.width, exposure.height).data;
  let energy = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3] / 255;
    energy += (a * (pixels[i] + pixels[i + 1] + pixels[i + 2])) / 765;
  }
  // Integrated light over a nominal type area, independent of its
  // position in the picture and the current frame's pixel density.
  const type = (energy / (exposure.width * exposure.height)) * 10000;
  return [type, ...['.toggle', '.favorite', '.trash'].map((x) => read(x, 0.2, 0.8))];
}

// Median of the brightest pixel in each column. Integrating the whole
// strip can mistake a wide faint blur for a legible one-pixel line.
// The fixture is at about 42%, so the marker stays outside both cuts.
function railLight(player) {
  const canvas = player.shadowRoot.querySelector('.deck canvas');
  const c = canvas.getContext('2d');
  const w = Math.round(0.16 * canvas.width),
    h = Math.floor(0.175 * canvas.height);
  return [0.18, 0.68].map((start) => {
    const { data } = c.getImageData(start * canvas.width, canvas.height - h, w, h);
    const peaks = new Float32Array(w);
    for (let k = 0; k < data.length; k += 4) {
      const j = (k >> 2) % w;
      const y = 0.25 * data[k] + 0.59 * data[k + 1] + 0.16 * data[k + 2];
      peaks[j] = Math.max(peaks[j], (y * data[k + 3]) / 255);
    }
    return peaks.sort()[Math.floor(w / 2)];
  });
}

const browser = await launch({ disable: process.argv.includes('--canvas') });
try {
  for (const [scene, width, height] of [
    ['julia', 1280, 720],
    ['octopus', 390, 844],
  ]) {
    process.env.SCENE = scene;
    const { page, errors } = await open(browser, width, height, 'build/qa/index.html', async (p) => {
      // Keep a copy strictly for this photometric check. The live
      // renderer is free to discard the image after compositing.
      await p.addInitScript(() => {
        const context = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, options) {
          if (kind === 'webgl2' && this.classList.contains('glass'))
            options = { ...options, preserveDrawingBuffer: true };
          return context.call(this, kind, options);
        };
      });
      await p.clock.install({ time: new Date('2027-06-16T11:58:00') });
      await p.clock.pauseAt(new Date('2027-06-16T12:00:00'));
    });
    try {
      await page.evaluate(() => {
        const s = (window.song = {
          title: 'Electric Reef',
          id: 1,
          playing: true,
          position: 35,
          duration: 84,
        });
        const actions = (window.actions = []);
        window.Midwinter.connect({
          read: () => s,
          play() {
            s.playing = true;
            actions.push('play');
          },
          pause() {
            s.playing = false;
            actions.push('pause');
          },
          favorite(_, on) {
            s.favorite = on;
            actions.push('heart');
          },
          trash() {
            actions.push('trash');
          },
        });
        window.preview.draw(0);
      });
      const ui = page.locator('.midwinter-player');
      const boxes = await ui
        .locator('.actions button')
        .evaluateAll((els) => els.map((x) => x.getBoundingClientRect().toJSON()));
      let frame = 0,
        written = false;
      async function after(seconds) {
        for (let i = 0; i < Math.round(seconds * 20); i++) {
          if (++frame % 4 === 0) await page.evaluate((t) => window.preview.draw(t), frame / 20);
          await page.clock.fastForward(50);
          // The clock of the page is ours, but the GPU compiles in real time.
          if (!written) {
            await new Promise((done) => setTimeout(done, 25));
            written = await page.evaluate(() => !!window.midwinterTake?.());
          }
        }
        return ui.evaluate(light);
      }
      const on = await after(2.95);
      const activeRail = await ui.evaluate(railLight);
      const resting = await after(10.35);
      const idleRail = await ui.evaluate(railLight);
      console.log(
        scene,
        'played / unplayed, awake then at rest',
        activeRail.map(Math.round),
        idleRail.map(Math.round)
      );
      for (const [played, unplayed] of [activeRail, idleRail]) {
        assert.ok(played > 100 && played > 1.55 * unplayed && unplayed > 18);
      }
      assert.ok(idleRail[0] > 0.76 * activeRail[0], 'played rail fell asleep with the controls');
      console.log(
        scene,
        'title light per 10k pixels and mean RGB at pause / heart / trash',
        on.map(Math.round),
        resting.map(Math.round)
      );
      assert.ok(on[0] > 5 && resting[0] < on[0] * 0.05);
      assert.ok(on[1] > 1.7 * Math.max(on[2], on[3]));
      assert.ok(resting.slice(1).every((v, i) => v < on[i + 1] * 0.39));
      assert.equal(await ui.locator('h2').textContent(), 'Electric Reef');
      await page.evaluate(() => {
        window.song.id = 2;
        window.song.title = 'Night Drive';
      });
      const changed = await after(3.05);
      assert.ok(changed[0] > 5);
      assert.ok(
        changed.slice(1).every((v, i) => v < on[i + 1] * 0.42),
        'track change woke the controls'
      );
      await after(8.35);
      await page.mouse.move(13, 29);
      const mouse = await after(0.35);
      assert.ok(mouse[1] > on[1] * 0.75 && mouse[0] < on[0] * 0.07);
      for (let i = 0; i < 6; i++) {
        await page.mouse.move(13 + (i % 2), 28 + (i % 3));
        await after(1);
      }
      const slept = await ui.evaluate(light);
      assert.ok(slept[1] < 0.35 * on[1], 'minor pointer jitter kept the buttons awake');
      await page.keyboard.press('ArrowRight');
      const awake = await after(1.5);
      assert.ok(awake[2] > 1.39 * Math.max(awake[1], awake[3]), JSON.stringify(awake));
      assert.ok(awake[0] > 5);
      await page.keyboard.press('Enter');
      await after(6.2);
      await page.keyboard.press('Space');
      assert.deepEqual(await page.evaluate(() => window.actions), ['heart', 'pause']);
      await after(6.2);
      await ui.locator('.trash').click();
      await after(6.2);
      assert.equal(await ui.locator('.cancel').evaluate((x) => x.matches(':focus')), true);
      assert.ok(await ui.locator('.ask').isVisible());
      const [quiet] = await ui.evaluate(railLight);
      assert.ok(quiet < idleRail[0] * 0.62, 'rail competes with deletion prompt');
      await page.keyboard.press('Escape');
      assert.deepEqual(await page.evaluate(() => window.actions), ['heart', 'pause']);
      assert.deepEqual(
        await ui
          .locator('.actions button')
          .evaluateAll((els) => els.map((x) => x.getBoundingClientRect().toJSON())),
        boxes
      );
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
