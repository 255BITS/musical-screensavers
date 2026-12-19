// Hit both moving scenes with a three-register chord on the frame
// nearest the midpoint of each transition. Use the real playlist for
// both renderers, with normal handoffs and early Y skips.
import assert from 'node:assert/strict';
import { silence } from '../src/audio.js';
import { instruments } from '../src/transitions/direction.js';
import { launch, open } from './browser.mjs';
import { performanceFrames, reversal } from './scene-score.mjs';

delete process.env.FILM;
delete process.env.MUSIC;
delete process.env.SCENE;
process.env.DATE = '2027-07-04';
process.env.SEED ||= '3161';
const canvas = process.argv.includes('--canvas');

function play({ score, kinds, skip, canvas, silence }) {
  const surface = document.querySelector('canvas');
  if (!!surface.getContext('webgl2') === canvas) throw Error('Renderer mismatch');
  const small = document.createElement('canvas');
  const w = (small.width = 192),
    h = (small.height = 108);
  const ctx = small.getContext('2d', { willReadFrequently: true });
  const v = window.preview;
  let t = 0;
  let cue = v.draw(t, silence);
  return kinds.map((kind) => {
    window.testTransition = kind;
    const from = cue.scene;
    // Skip only the unmeasured middle of each solo. In silence the
    // playlist changes at its nominal end. Leave room on both sides
    // to catch a pulse right at the beginning or end of the reveal.
    const start = t + (skip ? 2 : cue.remaining + 0.001);
    const y = [];
    let duration, middle, to;
    let first = Infinity;
    let last = 0;
    for (let i = -21; i <= last; i++) {
      t = start + i / 30;
      if (skip && i === 0) v.music();
      const music = i >= first ? score[i - first] : silence;
      cue = v.draw(t, music);
      if (i === 0) {
        duration = cue.duration;
        if (!(duration > 1 && duration <= 3.16) || cue.scene === from || (skip && duration !== 1.34))
          throw Error('Missed ' + kind);
        last = Math.ceil(duration * 30) + 6;
        to = cue.scene;
        middle = Math.round(15 * duration);
        // Start the roll on the first complete attack after the cut.
        first = 1 + ((middle - 1) % 12);
      }
      if (i < 0 && cue.scene !== from) throw Error('Early ' + kind);
      if (i >= 0 && i < 30 * duration - 1e-5 && (cue.scene !== to || cue.transition !== kind))
        throw Error('Lost ' + kind + ' at frame ' + i);
      if (i === middle && music.packet?.beat !== 1) throw Error('Missed chord');
      if (i < -6) continue;
      ctx.drawImage(surface, 0, 0, w, h);
      const rgb = ctx.getImageData(0, 0, w, h).data;
      let sum = 0;
      for (let p = 0; p < rgb.length; p += 4)
        sum += 0.2126 * rgb[p] + 0.7152 * rgb[p + 1] + 0.0722 * rgb[p + 2];
      y.push(sum / (w * h));
    }
    if (cue.transition || cue.scene !== to) throw Error('Unfinished ' + kind);
    return { from, to, kind, duration, y };
  });
}

const browser = await launch({ disable: canvas });
const results = [];
try {
  const score = performanceFrames(120, null, 0, true);
  for (const skip of [false, true]) {
    const { page, errors } = await open(browser, 768, 432, process.env.VIEWER);
    const cuts = await page.evaluate(play, { score, kinds: instruments, skip, canvas, silence });
    assert.deepEqual(errors, []);
    await page.close();
    for (const { from, to, kind, duration, y } of cuts) {
      const peak = reversal(y, 6);
      results.push(peak);
      console.log(skip ? 'skip' : 'auto', kind, from, to, duration.toFixed(3), peak.toFixed(3));
    }
  }
  results.sort((a, b) => a - b);
  assert.equal(results.length, 24);
  const m = results.length / 2;
  console.log('Median and largest reversal', (results[m - 1] + results[m]) / 2, results.at(-1));
  if (!process.argv.includes('--report')) assert.ok(results.at(-1) < 6, 'Strong pulse during a transition');
} finally {
  await browser.close();
}
