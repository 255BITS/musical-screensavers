// Compare 30 Hz RGB change in the timing study, including the rendered
// motes, light and refraction. The two scene stills are identical on
// both sides. No renderer hooks, training data or external playback.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { launch } from '../browser.mjs';
import { crossingClips } from '../cut.mjs';
import { instruments } from '../../src/transitions/direction.js';

const browser = await launch({ disable: !!process.env.CANVAS });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 150));
});
const ready = () => page.waitForFunction(() => !document.querySelector('#play').disabled);
const average = (a) => a.reduce((s, v) => s + v, 0) / a.length;
try {
  await page.goto(pathToFileURL('build/crossings-lab.html').href);
  await ready();
  const trials = [];
  for (const [j, cue] of crossingClips.slice(1).entries()) {
    await page.selectOption('#from', crossingClips[j].name);
    await page.selectOption('#to', cue.name);
    await page.selectOption('#style', cue.transition);
    await page.selectOption('#music', String(j % 3));
    await page.click('#take');
    await ready();
    const measured = await page.evaluate(() => {
      const pick = (id) => document.getElementById(id);
      const slider = pick('position');
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 180;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      const stages = ['left', 'right'].map((id) => ({ canvas: pick(id), delta: [], peak: 0, total: 0 }));
      for (let t = 0; t <= 90; t++) {
        slider.value = String(t);
        slider.dispatchEvent(new Event('input'));
        for (const s of stages) {
          ctx.drawImage(s.canvas, 0, 0, c.width, c.height);
          const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
          if (s.prev) {
            let d = 0;
            for (let i = 0; i < pixels.length; i += 4)
              for (let k = i; k < i + 3; k++) d += Math.abs(pixels[k] - s.prev[k]);
            d /= 3 * c.width * c.height;
            s.peak = Math.max(s.peak, d);
            s.total += d;
            s.delta.push(d);
          }
          s.prev = pixels;
        }
      }
      return stages.map((s) => ({ peak: s.peak, travel: s.total, p95: s.delta.sort((a, b) => a - b)[85] }));
    });
    assert.deepEqual(errors, []);
    const [clock, path] = measured;
    assert.ok(clock.travel > 10 && path.travel > 10);
    trials.push({ kind: cue.transition, clock, path });
    console.log(
      cue.transition,
      crossingClips[j].name,
      'to',
      cue.name,
      'peak',
      path.peak.toFixed(3),
      '→',
      clock.peak.toFixed(3)
    );
  }
  assert.equal(new Set(trials.map((t) => t.kind)).size, instruments.length);
  const metrics = {};
  for (const which of ['path', 'clock']) {
    const mean = (key) => +average(trials.map((t) => t[which][key])).toFixed(3);
    metrics[which] = { peak: mean('peak'), p95: mean('p95'), travel: mean('travel') };
    console.log(which, metrics[which]);
  }
  // Require a collection-wide improvement without erasing the movement.
  assert.ok(metrics.clock.peak < metrics.path.peak);
  assert.ok(metrics.clock.p95 < metrics.path.p95);
  assert.ok(metrics.clock.travel > 0.85 * metrics.path.travel);
  console.log(
    'Lower peak in',
    trials.filter((t) => t.clock.peak < t.path.peak).length,
    'of',
    trials.length,
    'transitions'
  );
} finally {
  await browser.close();
}
