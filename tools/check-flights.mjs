// At each pose play the same frame with and without deflection of the
// particle flights. --canvas --rim isolates the bevel on the paper instead.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';
import { instruments } from '../src/transitions/direction.js';
import { silence } from '../src/audio.js';
import { attack } from './scene-score.mjs';

delete process.env.FILM;
delete process.env.SCENE;
process.env.SEED ||= '16579';
delete process.env.MUSIC;
process.env.DATE = '2027-07-04';
const canvas = process.argv.includes('--canvas');
const channel = process.argv.includes('--rim') ? 'rim' : 'flight';
if (channel === 'rim' && !canvas) throw Error('Use --canvas for the paper bevel');
const browser = await launch({ disable: canvas });
const score = Object.fromEntries(
  ['bass', 'mid', 'high'].map((lane) => [lane, Array.from({ length: 31 }, (_, i) => attack(lane, i - 3))])
);

function crossing({ kind, score, silence, canvas, channel }) {
  const v = window.preview;
  const screen = document.querySelector('canvas');
  if (!!screen.getContext('webgl2') === canvas) throw Error('Wrong renderer');
  const ref = document.createElement('canvas');
  const w = (ref.width = 480),
    h = (ref.height = 270);
  const c = ref.getContext('2d', { willReadFrequently: true });
  const start = window.next ?? 5;
  window.next = start + 5;
  v.draw(start, silence);
  window.testTransition = kind;
  v.music();
  const opening = v.draw(start, silence);
  const pose = start + 0.51 * opening.duration;
  v.draw(start + 1 / 30, silence);
  const midpoint = v.draw(pose, silence).route[0];
  let next = pose;
  const data = [];
  for (const [lane, frames] of Object.entries(score)) {
    let changed = 0,
      shift = 0,
      rest = 0;
    for (const [i, packet] of frames.entries()) {
      const song = { ...silence, packet };
      const t = next;
      next += 1 / 30;
      const draw = (mute) => {
        window.testMute = mute ? [channel] : [];
        const result = v.draw(pose, song, t);
        if (result.transition !== kind || result.route[0] !== midpoint)
          throw Error('Lost path or pose ' + kind);
        c.drawImage(screen, 0, 0, w, h);
        return c.getImageData(0, 0, w, h).data;
      };
      v.draw(pose, song, t);
      if (i !== 2 && i !== 5 && i !== 7 && i !== 9 && i !== 12 && i !== 30) continue;
      const a = draw(true),
        b = draw(false);
      let n = 0,
        net = 0;
      for (let j = 0; j < a.length; j += 4) {
        const r = b[j] - a[j],
          g = b[j + 1] - a[j + 1],
          blue = b[j + 2] - a[j + 2];
        net += 0.2126 * r + 0.7152 * g + 0.0722 * blue;
        if (Math.abs(r) + Math.abs(g) + Math.abs(blue) > 12) n++;
      }
      changed = Math.max(changed, n);
      shift = Math.max(shift, Math.abs(net) / (w * h));
      if (i === 2 || i === 30) rest = Math.max(rest, n);
    }
    data.push({ lane, changed, shift, rest });
  }
  delete window.testMute;
  v.draw(start + opening.duration + 0.01, silence);
  return data;
}

try {
  const { page, errors } = await open(browser, 768, 432, process.env.VIEWER);
  const results = [];
  for (const kind of instruments) {
    const rows = await page.evaluate(crossing, { kind, score, silence, canvas, channel });
    assert.deepEqual(errors, []);
    console.log(kind, JSON.stringify(rows));
    for (const row of rows) results.push({ kind, ...row });
  }
  assert.equal(results.length, 36);
  for (const r of results) assert.ok(r.changed > 24 && r.rest === 0 && r.shift < 0.5, JSON.stringify(r));
} finally {
  await browser.close();
}
