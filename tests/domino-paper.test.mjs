import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { paper } from '../src/pad.js';
import { domino } from '../src/radio/wonders/paper/domino.js';
import { titles } from '../src/radio/wonders/domino-pictures.js';

test('Canvas opens on a finished rose and never strands a domino halfway down', () => {
  const old = globalThis.document;
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    const c = createCanvas(576, 324).getContext('2d');
    c.translate(288, 162);
    const field = Array.from({ length: 512 }, () => new Float32Array(8));
    const levels = new Float32Array(12);
    const state = {
      ...paper(c), w: 288, h: 162, cache: {}, meter: { activity: 0 }, a: field, b: field, d: field,
      v: levels, m: levels, colors: ['#ffc044', '#ff3e76', '#7ab9ff'],
    };
    const { cache } = state;
    const draw = (clock) => domino({ ...state, clock });
    draw(0);
    assert.deepEqual([...cache.album.keys()], ['rosace']);
    assert.equal(new Set(cache.order).size, titles.length);
    assert.equal(cache.work, undefined);
    const initial = cache.time;
    const image = () => c.getImageData(0, 0, 576, 324).data;
    const first = image();
    assert.ok(first.some((x, i) => i % 4 === 2 && x > 170), 'the window has blue glass');
    draw(30);
    assert.equal(cache.time, initial);
    assert.deepEqual(image(), first);

    // Reuse the rose for the next plate to isolate the wave from drawing time.
    cache.album.set(cache.order[1], cache.album.get('rosace'));
    state.meter.activity = 1;
    for (let k = 1; k <= 12; k++) draw(30 + k / 6);
    assert.ok(cache.time > initial + 1.8);
    state.meter.activity = 0;
    for (let k = 13; k <= 180; k++) draw(30 + k / 6);
    const parked = cache.time;
    assert.ok(parked > 18 && (parked % 18) / 18 >= 0.32 && (parked % 18) / 18 <= 0.53);
    draw(62);
    assert.equal(cache.time, parked);
  } finally {
    if (old === undefined) delete globalThis.document;
    else globalThis.document = old;
  }
});
