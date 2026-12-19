// Replay the same score twice. The control disables only the unsmoothed
// attack and wave travel. Normal meter, cameras, GANs and animation clock
// remain active. Compare actual RGB frames, including the return to rest.
// --timing instead plays a phrase with only Antiphon's five timing cues
// silenced in the control. Lock the pose and mute pigment on both sides.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';
import { contactPoints } from '../src/radio/soundboard.js';

import { silence } from '../src/audio.js';
import { dates, attack } from './scene-score.mjs';
const selection = process.argv.includes('--all')
  ? Object.keys(contactPoints)
  : (process.env.SCENES || 'medusa,octopus,julia,eclipse,railway').split(',');
const timing = process.argv.includes('--timing');
const lanes = timing ? ['phrase'] : (process.env.LANES || 'bass,mid,high').split(',');
delete process.env.FILM;
delete process.env.MUSIC;
process.env.SEED ||= '439';
const canvas = process.argv.includes('--canvas');
// The first note has no history, so both pictures must agree. Then
// play three quick runs with different intervals and a final chord.
const run = [
  [0, 'bass'],
  [6, 'bass'],
  [12, 'bass'],
  [17, 'mid'],
  [22, 'mid'],
  [27, 'mid'],
  [31, 'high'],
  [35, 'high'],
  [39, 'high'],
  [45, 'chord'],
];
function phrase(i) {
  const [at, lane] = run.findLast(([t]) => t <= i) ?? run[0];
  return { ...silence, packet: attack(lane, i - at) };
}
const hits = timing
  ? { phrase: Array.from({ length: 76 }, (_, i) => phrase(i - 4)) }
  : Object.fromEntries(
      lanes.map((lane) => [lane, Array.from({ length: 31 }, (_, i) => attack(lane, i - 4))])
    );
const compare = process.argv.indexOf('--against');
const before = compare > 0 && process.argv[compare + 1];
if (compare > 0) assert.ok(before && !before.startsWith('-'), 'Supply the earlier QA viewer after --against');
const paired = { images: 0, pixels: 0, different: 0, largest: 0, worstMean: 0 };
const browser = await launch({ disable: canvas });
async function play(name, muted, file = process.env.VIEWER) {
  const { page, errors } = await open(browser, 576, 324, file);
  try {
    const samples = await page.evaluate(
      ({ name, muted, lanes, hits, canvas, timing }) => {
        const viewer = window.preview;
        const picture = document.querySelector('canvas');
        // The reported GPU is a string even when WebGL is unavailable.
        if (Boolean(picture.getContext('webgl2')) === canvas) throw Error('Unexpected renderer');
        const small = document.createElement('canvas');
        const w = (small.width = 96),
          h = (small.height = 54);
        const ctx = small.getContext('2d', { willReadFrequently: true });
        if (timing) window.testMute = muted ? ['pigment', 'timing'] : ['pigment'];
        else if (muted) window.testMute = ['overtones'];
        const results = [];
        let n = 0;
        for (const lane of lanes) {
          const frames = [];
          for (let i = -4; i < hits[lane].length - 4; i++, n++) {
            const t = 2 + n / 30;
            const event = timing
              ? viewer.draw(3.125, hits[lane][i + 4], t)
              : viewer.draw(t, hits[lane][i + 4]);
            if (event.scene !== name) throw Error(name + ' became ' + event.scene);
            if (i < -1 || (!timing && i > 12 && i !== 18 && i !== 26)) continue;
            ctx.drawImage(picture, 0, 0, w, h);
            const pixels = ctx.getImageData(0, 0, w, h).data;
            // Avoid returning millions of boxed scalars from the browser.
            frames.push(btoa(String.fromCharCode(...pixels)));
          }
          results.push(frames);
        }
        return results;
      },
      { name, muted, lanes, hits, canvas, timing }
    );
    assert.deepEqual(errors, []);
    return samples.map((frames) => frames.map((f) => Buffer.from(f, 'base64')));
  } finally {
    await page.close();
  }
}
function difference(a, b) {
  const levels = [];
  let sum = 0,
    n = 0,
    strong = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (Math.max(b[i], b[i + 1], b[i + 2]) < 22) continue;
    const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3;
    if (d >= 8) strong++;
    levels.push(d);
    sum += d;
    n++;
  }
  if (!n) return { mean: 0, top: 0, fraction: 0 };
  levels.sort((x, y) => x - y);
  return { mean: sum / n, top: levels[Math.floor(0.95 * n)], fraction: strong / n };
}
function compareFrames(name, current, earlier) {
  for (const [lane, frames] of current.entries()) {
    assert.equal(frames.length, earlier[lane].length);
    for (const [j, image] of frames.entries()) {
      const old = earlier[lane][j];
      assert.equal(image.length, old.length);
      let total = 0;
      for (let k = 0; k < image.length; k += 4) {
        const r = Math.abs(image[k] - old[k]);
        const g = Math.abs(image[k + 1] - old[k + 1]);
        const b = Math.abs(image[k + 2] - old[k + 2]);
        total += r + g + b;
        paired.different += Number(r + g + b > 0);
        paired.largest = Math.max(paired.largest, r, g, b);
      }
      paired.images++;
      paired.pixels += image.length / 4;
      const mean = (4 * total) / (3 * image.length);
      paired.worstMean = Math.max(paired.worstMean, mean);
      assert.ok(mean < 0.05, `${name} ${lanes[lane]} frame ${j} changed by ${mean} levels`);
    }
  }
}

const failures = [];
try {
  console.log('scene lane first_frame peak_frame peak_mean p95 fraction_over_8 rest_mean');
  for (const name of selection) {
    process.env.DATE = dates[name] ?? '2027-07-09';
    process.env.SCENE = name;
    const off = await play(name, true);
    const on = await play(name, false);
    if (before) compareFrames(name, on, await play(name, false, before));
    for (const [i, lane] of lanes.entries()) {
      const wave = on[i].map((p, k) => difference(p, off[i][k]));
      const peak = wave.slice(1, timing ? -1 : 14).reduce((a, b) => (a.mean > b.mean ? a : b));
      // On a repeat, a different choice of fin or thread can occupy
      // less than five percent of the frame. Use the same threshold
      // as the timing check when reporting its first visible difference.
      const first = wave.findIndex((s) => (timing ? s.mean >= 0.1 && s.fraction > 0 : s.top >= 1)) - 1;
      console.log(
        'response',
        name,
        lane,
        first === -2 ? '-' : first,
        wave.indexOf(peak) - 1,
        peak.mean.toFixed(3),
        peak.top.toFixed(1),
        peak.fraction.toFixed(3),
        wave.at(-1).mean.toFixed(4)
      );
      if (timing) {
        if (wave.slice(0, 7).some((f) => f.mean > 0.001)) failures.push(name + ' changed on the first note');
        if (peak.mean < 0.1 || peak.fraction === 0) failures.push(name + ' did not respond to timing');
        if (wave.at(-1).mean > 0.001) failures.push(name + ' did not settle');
        continue;
      }
      if (wave[0].mean >= 0.12) failures.push(name + ' ' + lane + ' differed before the note');
      if (!(peak.mean > 0.14 && first >= 0 && first <= 7))
        failures.push(name + ' ' + lane + ' failed to sound');
      if (wave.at(-1).mean >= 0.12) failures.push(name + ' ' + lane + ' stayed on after decay');
    }
  }
  if (before) console.log('Paired RGB replay', JSON.stringify(paired));
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
