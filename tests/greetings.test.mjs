import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { card, christmas, framing, cue, destinations } from '../src/greetings.js';
import { random } from '../src/random.js';

test('countdown follows civil dates at both sides of Christmas and across leap day', () => {
  const label = (year, month, day, h = 0) => christmas(new Date(year, month - 1, day, h, 59, 59)).heading;
  assert.equal(label(2026, 12, 16, 23), '9 days until');
  assert.equal(label(2026, 12, 24), '1 day until');
  assert.equal(label(2026, 12, 25), 'Merry');
  assert.equal(label(2026, 12, 25, 23), 'Merry');
  assert.equal(label(2026, 12, 26), '364 days until');
  assert.equal(label(2027, 12, 26), '365 days until');
  assert.equal(label(2028, 2, 28, 23), '301 days until');
  for (const [month, day] of [
    [3, 7],
    [3, 8],
    [11, 1],
    [11, 2],
  ]) {
    assert.equal(label(2026, month, day), label(2026, month, day, 23));
    assert.equal(parseInt(label(2026, month, day)) - parseInt(label(2026, month, day + 1)), 1);
  }
});

test('title lights land on the visible glyphs at short and long day counts', () => {
  globalThis.Path2D = Path2D;
  try {
    const canvas = createCanvas(1600, 1000);
    for (const words of [
      christmas(new Date(2026, 11, 24)),
      christmas(new Date(2026, 11, 25)),
      christmas(new Date(2027, 11, 26)),
      { heading: 'An evening on', script: 'The Lake' },
    ]) {
      card(canvas, words);
      const target = new Float32Array(3 * 2048);
      destinations(canvas, target, random(8));
      const data = canvas.getContext('2d').getImageData(0, 0, 1600, 1000).data;
      const groups = new Set();
      for (let i = 0; i < target.length; i += 3) {
        const x = Math.floor(target[i] * 1600),
          y = Math.floor((1 - target[i + 1]) * 1000);
        assert.ok(data[(x + 1600 * y) * 4 + 3] > 0);
        assert.ok(x > 10 && x < 1590 && y > 10 && y < 990);
        groups.add(y < 305 ? 'flake' : y < 500 ? 'heading' : y < 838 ? 'script' : 'flourish');
      }
      assert.equal(groups.size, 4);
    }
  } finally {
    delete globalThis.Path2D;
  }
});

test('the camera makes room before the lettering arrives and recenters after it leaves', () => {
  for (const aspect of [9 / 16, 1, 4 / 3, 16 / 9, 21 / 9, 32 / 9]) {
    for (const side of [-1, 1]) {
      const { x, y, width, height, shiftX, shiftY } = framing(aspect, side);
      assert.ok(x - width * 0.5 >= 0 && x + width * 0.5 <= 1);
      assert.ok(y - height * 0.45 >= 0 && y + height * 0.45 <= 1);
      if (aspect < 1.21) {
        assert.ok(shiftY > 0);
        assert.equal(shiftX, 0);
      } else {
        assert.equal(Math.sign(shiftX), side);
        assert.equal(shiftY, 0);
      }
    }
  }
  assert.equal(cue(0).balance, 0);
  assert.equal(cue(0.37).balance, 1);
  assert.ok(cue(0.4).reveal >= 1.1);
  assert.equal(cue(0.49).fade, 1);
  assert.equal(cue(0.7).fade, 0);
  assert.equal(cue(1).balance, 0);
});
