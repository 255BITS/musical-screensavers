import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { agate } from '../src/radio/light-sketches.js';
import { Strokes, taps } from '../src/radio/stroke.js';

function stone(cut) {
  const field = (seed) =>
    Array.from({ length: 512 }, (_, i) => [Math.sin(seed + 2.1 * i), Math.cos(seed - 0.93 * i)]);
  const zero = new Float32Array(12);
  const design = zero.slice();
  design[5] = cut;
  const a = field(0.37),
    b = field(1.91),
    d = field(0.019);
  return function draw(width, height, lane) {
    const c = createCanvas(width, height).getContext('2d');
    c.translate(width / 2, height / 2);
    const scale = Math.min(height / 900, width / 1090);
    c.scale(scale, scale);
    const stroke = new Strokes();
    if (lane !== undefined)
      for (let j = 0; j < taps; j++) {
        const k = (lane * taps + j) * 4;
        stroke.pixels[k] = Math.round(177 + 56 * Math.sin(j * 0.24));
        stroke.pixels[k + 2] = 193;
      }
    agate({
      c,
      stroke,
      t: 3.5,
      a,
      b,
      d,
      design,
      wash: zero,
      lightBands: zero,
      lightLevel: zero,
      inflect: zero,
      tideIn: zero,
      mass: zero,
    });
    return c.getImageData(0, 0, width, height).data;
  };
}

test('all three cuts of the stone carry each voice out to an odd-sized Canvas', () => {
  for (const cut of [0, -1, 1]) {
    const draw = stone(cut);
    const width = 337,
      height = 189;
    const quiet = draw(width, height);
    assert.ok(quiet.every((v, j) => j % 4 !== 3 || v === 255));
    for (const lane of [0, 1, 2]) {
      const voice = draw(width, height, lane);
      let reach = 0;
      for (let i = 0; i < voice.length; i++) if (Math.abs(voice[i] - quiet[i]) > 4) reach++;
      assert.ok(reach > width * height * 0.15, [cut, lane, reach]);
    }
    draw(190, 301);
    assert.deepEqual(draw(width, height), quiet);
  }
});

// With the same camera and lattice density, a fine vein at native
// size should stay close to the average of the nine pixels it spans
// on a display with three times the pixel ratio.
test('a seam thinner than a pixel keeps its share of the colour', () => {
  const width = 511,
    height = 287;
  for (const cut of [0, -1, 1]) {
    const draw = stone(cut);
    const fine = draw(width * 3, height * 3, 0);
    const normal = draw(width, height, 0);
    let error = 0,
      wide = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        for (let k = 0; k < 3; k++) {
          let sum = 0;
          for (let j = 0; j < 3; j++)
            for (let i = 0; i < 3; i++) sum += fine[4 * ((3 * y + j) * 3 * width + 3 * x + i) + k];
          const d = Math.abs(sum / 9 - normal[4 * (y * width + x) + k]);
          error += d;
          if (d > 20) wide++;
        }
    assert.ok(error / (3 * height * width) < 3, [cut, error, wide]);
    assert.ok(wide / (3 * height * width) < 0.013, [cut, error, wide]);
  }
});
