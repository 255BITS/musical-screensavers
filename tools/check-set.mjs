// Play the entire set with the music and scene clocks locked together.
// The short exposure tests align a chord with every reveal. This one
// lets the actual directors choose the order, transition and timing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { names } from '../src/radio/catalog.js';
import { instruments } from '../src/transitions/direction.js';
import { playlist } from './cut.mjs';
import { launch, open } from './browser.mjs';
import { performanceFrames, reversal } from './scene-score.mjs';

delete process.env.SCENE;
delete process.env.MUSIC;
delete process.env.FILM;
process.env.DATE = '2027-07-09';
process.env.SEED ||= '20261219';
const canvas = process.argv.includes('--canvas');
const report = process.argv.includes('--report');
const guide = playlist.flatMap(([name]) => JSON.parse(readFileSync('build/' + name + '.json')));
// The playlist holds each scene at most 52.5 s + 1.23 s for the cue.
// Include time to finish the last handoff even in a very slow set.
const score = performanceFrames(30 * (54 * names.length + 5), guide);
const chunk = 240;
function measure({ start, rows, canvas }) {
  const surface = document.querySelector('canvas');
  if (!!surface.getContext('webgl2') === canvas) throw Error('Unexpected renderer');
  const sample = document.createElement('canvas');
  const w = (sample.width = 192),
    h = (sample.height = 108);
  const ctx = sample.getContext('2d', { willReadFrequently: true });
  const player = window.preview;
  return rows.map((row, j) => {
    const cue = player.draw((start + j) / 30, row);
    if (cue.edition !== 'music') throw Error('Unexpected holiday');
    ctx.drawImage(surface, 0, 0, w, h);
    const rgb = ctx.getImageData(0, 0, w, h).data;
    let y = 0;
    for (let p = 0; p < rgb.length; p += 4) y += 0.2126 * rgb[p] + 0.7152 * rgb[p + 1] + 0.0722 * rgb[p + 2];
    return [cue.scene, cue.transition ?? null, y / (w * h)];
  });
}
const browser = await launch({ disable: canvas });
try {
  const { page, errors } = await open(browser, 768, 432, process.env.VIEWER);
  const solos = [],
    crossings = [],
    y = [];
  let current;
  function finish() {
    const peak = reversal(y.slice(current.start), 6);
    const visits = current.kind ? crossings : solos;
    visits.push({ ...current, peak });
    console.log(
      current.kind ? 'handoff' : 'solo',
      current.name,
      current.kind || '-',
      current.start,
      y.length - current.start,
      peak.toFixed(3)
    );
  }
  outer: for (let start = 0; start < score.length; start += chunk) {
    const rows = score.slice(start, start + chunk);
    const block = await page.evaluate(measure, { start, rows, canvas });
    assert.deepEqual(errors, []);
    for (const [name, kind, level] of block) {
      assert.ok(Number.isFinite(level));
      if (!current || kind !== current.kind || name !== current.name) {
        if (current) {
          finish();
          assert.equal(!!kind, !current.kind);
          if (kind) {
            assert.ok(instruments.includes(kind));
            assert.ok(!solos.slice(-6).some((x) => x.name === name));
          } else {
            assert.equal(name, current.name);
            if (crossings.length === names.length) break outer;
          }
        }
        current = { name, kind, start: y.length };
      }
      y.push(level);
    }
  }
  assert.deepEqual(solos.map((x) => x.name).sort(), names.slice().sort());
  assert.equal(crossings.length, names.length);
  const stats = (group) => {
    const a = group.map((x) => x.peak).sort((a, b) => a - b);
    const median = (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2;
    return [median, a.at(-1)].map((v) => v.toFixed(3));
  };
  console.log(
    'Frames',
    y.length,
    'scenes',
    solos.length,
    'handoffs',
    crossings.length,
    'styles',
    new Set(crossings.map((x) => x.kind)).size
  );
  console.log('Median and largest reversal in solos', ...stats(solos), 'in handoffs', ...stats(crossings));
  // A crest can straddle the first or last frame of a transition. Test the
  // uncut trace too, using the same tolerance as check-crossing-light.
  const peak = reversal(y, 6);
  console.log('Largest reversal including boundaries', peak.toFixed(3));
  if (!report) assert.ok(peak < 6, 'Strong pulse during continuous playback');
} finally {
  await browser.close();
}
