// Replay the same score twice. The control disables only the unsmoothed
// attack and wave travel. Normal meter, cameras, GANs and animation clock
// remain active. Compare actual RGB frames, including the return to rest.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';
import { silence } from '../src/audio.js';
import { contactPoints } from '../src/radio/soundboard.js';

const dates = {
  wishes: '2026-12-17',
  railway: '2026-12-17',
  hearth: '2026-12-17',
  illumination: '2026-12-17',
  musicbox: '2026-12-25',
  midnight: '2027-01-01',
  woodchuck: '2027-02-02',
  courtship: '2027-02-14',
  equinox: '2027-03-20',
};
const selection = process.argv.includes('--all')
  ? Object.keys(contactPoints)
  : (process.env.SCENES || 'medusa,octopus,julia,eclipse,railway').split(',');
const lanes = (process.env.LANES || 'bass,mid,high').split(',');
delete process.env.FILM;
delete process.env.MUSIC;
process.env.SEED ||= '439';
const canvas = process.argv.includes('--canvas');
const compare = process.argv.indexOf('--against');
const before = compare > 0 && process.argv[compare + 1];
if (compare > 0) assert.ok(before && !before.startsWith('-'), 'Supply the earlier QA viewer after --against');
const paired = { images: 0, pixels: 0, different: 0, largest: 0, worstMean: 0 };
const browser = await launch({ disable: canvas });
async function play(name, muted, file) {
  const { page, errors } = await open(browser, 576, 324, file);
  try {
    const samples = await page.evaluate(
      ({ name, muted, lanes, silence, canvas }) => {
        const viewer = window.preview;
        const picture = document.querySelector('canvas');
        // The reported GPU is a string even when WebGL is unavailable.
        if (Boolean(picture.getContext('webgl2')) === canvas) throw Error('Unexpected renderer');
        const small = document.createElement('canvas');
        const w = (small.width = 96),
          h = (small.height = 54);
        const ctx = small.getContext('2d', { willReadFrequently: true });
        if (muted) window.testMute = ['overtones'];
        const results = [];
        let n = 0;
        for (const lane of lanes) {
          const frames = [];
          for (let i = -4; i <= 26; i++, n++) {
            const v = i < 0 ? 0 : Math.exp(-0.33 * i);
            const hit = {
              ...silence,
              [lane]: 0.91 * v,
              level: 0.71 * v,
              beat: { bass: 0.9, mid: 0.49, high: 0.16 }[lane] * v,
              edge: { bass: 0, mid: 0.45, high: 0.86 }[lane] * v,
            };
            const event = viewer.draw(2 + n / 30, hit);
            if (event.scene !== name) throw Error(name + ' became ' + event.scene);
            if (i < -1 || (i > 12 && i !== 18 && i !== 26)) continue;
            ctx.drawImage(picture, 0, 0, w, h);
            const pixels = ctx.getImageData(0, 0, w, h).data;
            // Avoid returning millions of boxed scalars from the browser.
            frames.push(btoa(String.fromCharCode(...pixels)));
          }
          results.push(frames);
        }
        return results;
      },
      { name, muted, lanes, silence, canvas }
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
      const peak = wave.slice(1, 14).reduce((a, b) => (a.mean > b.mean ? a : b));
      const first = wave.findIndex((s) => s.top >= 1) - 1;
      console.log(
        'response',
        name,
        lane,
        first,
        wave.indexOf(peak) - 1,
        peak.mean.toFixed(3),
        peak.top.toFixed(1),
        peak.fraction.toFixed(3),
        wave.at(-1).mean.toFixed(4)
      );
      assert.ok(wave[0].mean < 0.12, name + ' differed before the note');
      assert.ok(peak.mean > 0.14 && first >= 0 && first <= 7, name + ' ' + lane + ' failed to sound');
      assert.ok(wave.at(-1).mean < 0.12, name + ' stayed on after decay');
    }
  }
  if (before) console.log('Paired RGB replay', JSON.stringify(paired));
} finally {
  await browser.close();
}
