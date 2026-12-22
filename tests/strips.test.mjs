import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCanvas } from '@napi-rs/canvas';
import { paper } from '../src/pad.js';

test('a single colour strip follows successive orbits and holds its endpoints through the caps', (t) => {
  let tiles = 0;
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      tiles++;
      return createCanvas(1, 1);
    },
  };
  t.after(() => delete globalThis.document);
  const c = createCanvas(2460, 8).getContext('2d');
  const { gradient, strip } = paper(c);
  c.translate(1230, 0);
  c.imageSmoothingEnabled = false;
  const inks = ['#55d8fa', '#7376ff', '#ffe8be', '#ff6b4d'];
  const gas = strip(960, ...inks);
  const silk = strip(600, ...inks);
  for (const [j, r] of [152, 419, 891, 720].entries()) {
    const w = j === 3 ? 1104 : r + 3;
    c.fillStyle = (j === 3 ? silk : gas)(r);
    c.fillRect(-w, 2 * j, 2 * w, 1);
    c.fillStyle = gradient(-r, 0, r, 0, ...inks);
    c.fillRect(-w, 2 * j + 1, 2 * w, 1);
  }
  assert.equal(tiles, 2);
  for (let j = 0; j < 4; j++) {
    const [a, b] = [0, 1].map((dy) => c.getImageData(0, 2 * j + dy, 2460, 1).data);
    for (let i = 0; i < a.length; i++)
      assert.ok(Math.abs(a[i] - b[i]) <= 2, `Strip ${j} at byte ${i} has ${a[i]} and ${b[i]}`);
  }
});
