// Compare the transition over the scene to its scan line through the
// transport controls. --sections compares which particles answer the
// same note. Both engines get identical, frozen path samples.
import assert from 'node:assert/strict';
import { launch } from './browser.mjs';
import { paperMasks, setupMasks } from '../training/masks.mjs';
import { Crossings, instruments, samplePath } from '../src/transitions/direction.js';
import { random } from '../src/random.js';
import { models } from '../tests/load.mjs';

const sections = process.argv.includes('--sections');
const ratios = [16 / 9, 21 / 9, 9 / 16, 4 / 3, 1];
const rng = random(3020441);
function batch(kind) {
  return Array.from({ length: 20 }, (_, i) => {
    const ratio = ratios[i % ratios.length];
    const player = new Crossings(models.nets, Math.floor(4294967296 * rng()));
    player.phrase.sound.set(Array.from({ length: 4 }, () => rng() * 2 - 1));
    const pass = player.begin('koi', 'polar', 2.75, { kind, aspect: ratio, raw: true });
    const { choice, turn, hand, salt, motif } = pass;
    const controls = Array.from({ length: 9 }, (_, j) => {
      const row = new Float32Array(8);
      samplePath(pass, j / 8, row);
      return Array.from(row);
    });
    return { choice, turn, hand, salt, motif: Array.from(motif), ratio, controls };
  });
}
const browser = await launch();
try {
  const page = await browser.newPage();
  await setupMasks(page, (masks) => masks.map((bytes) => btoa(String.fromCharCode(...bytes))), sections);
  const rows = [];
  for (const kind of instruments) {
    const cases = batch(kind);
    const images = await page.evaluate((input) => window.measure(input), cases);
    let delta = 0,
      hard = 0,
      largest = 0,
      edge = 0,
      count = 0;
    for (const [i, row] of cases.entries()) {
      const software = paperMasks(row, sections);
      for (const [j, part] of images[i].entries()) {
        const pixels = Buffer.from(part, 'base64');
        assert.equal(pixels.length, 80 * 45);
        for (let k = 0; k < pixels.length; k++) {
          const a = pixels[k],
            b = software[j][(44 - Math.floor(k / 80)) * 80 + (k % 80)];
          const raw = Math.abs(a - b);
          const difference = sections ? Math.min(raw, 255 - raw) : raw;
          largest = Math.max(largest, difference);
          if (!sections && (j === 0 || j === 8))
            edge = Math.max(edge, j ? 255 - Math.min(a, b) : Math.max(a, b));
          else {
            delta += difference;
            if (difference > 24) hard++;
            count++;
          }
        }
      }
    }
    rows.push({
      kind,
      frames: 9 * cases.length,
      mean: +(delta / count).toFixed(5),
      hard: +(hard / count).toFixed(6),
      largest,
      edge,
    });
  }
  console.table(rows);
  for (const row of rows) {
    assert.equal(row.edge, 0, row.kind);
    // Allow for native trig precision and a few pixels on exact cell
    // boundaries. A shifted hinge or a second noise field fails by orders
    // of magnitude. The mean is measured in byte values on a 0–255 scale.
    assert.ok(
      row.mean < 0.05 && row.hard < 0.0002,
      row.kind +
        (sections ? ' flights follow different voices' : ' controls cross the wrong part of the image')
    );
  }
} finally {
  await browser.close();
}
