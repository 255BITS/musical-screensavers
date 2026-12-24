import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handwrite, hands, most, scale, writable } from '../src/transport/cast/hand.js';
import { acceptWords } from '../src/radio/words.js';
import { cut, nib } from '../src/radio/harmonograph-words.js';

const titles = [
  ['Six Hundred Years of Gears'],
  ['Rain'],
  ["Don't Stop Believin'", '(Live at the Greek Theatre)'],
];

test('the pen network writes each title, in bounds and in time order', () => {
  for (const rows of titles)
    for (let hand = 0; hand < hands.length; hand++) {
      const { data, width, rows: count } = handwrite(rows, hand);
      assert.equal(count, rows.length);
      assert.ok(data.length >= 64 && data.length % 4 === 0 && data.length <= 4 * most);
      const letters = rows.join('').replaceAll(' ', '').length;
      assert.ok(width > (0.35 * letters) / rows.length && width < 2.6 * letters, `${rows} ${width}`);
      let time = 0;
      for (let i = 0; i < data.length; i += 4) {
        assert.ok(data[i] >= -scale && data[i] <= (width + 1) * scale);
        assert.ok(data[i + 1] < 3.5 * scale && data[i + 1] > -(3.3 * count + 2) * scale);
        assert.ok(data[i + 2] >= time && (data[i + 3] === 0 || data[i + 3] === 1));
        time = data[i + 2];
      }
    }
});

test('a title is written the same way twice, and another hand writes it otherwise', () => {
  assert.deepEqual(handwrite(['Rain'], 1), handwrite(['Rain'], 1));
  assert.notDeepEqual(handwrite(['Rain'], 1).data, handwrite(['Rain'], 2).data);
});

test('a sign the pen never learned leaves the title to type', () => {
  assert.equal(writable('Rain & Snow'), false);
  assert.equal(handwrite(['Ünder']), null);
  assert.ok(writable('Don’t Stop (Live) – 2!'));
});

test('the scene takes the strokes, and nothing that is not a drawing of them', () => {
  const page = {
    type: 'midwinter-words',
    name: 'harmonograph',
    serial: 1,
    w: 1,
    h: 1,
    data: new Uint8Array(4),
    homes: new Float32Array(8192),
    rows: 1,
    letters: 4,
    width: 3,
    high: 1.5,
  };
  const pen = handwrite(['Rain']);
  assert.ok(acceptWords({ ...page, pen }));
  const back = pen.data.slice();
  back[back.length - 2] = 0;
  assert.equal(acceptWords({ ...page, pen: { ...pen, data: back } }), false);
  const count = cut(pen.data, new Float32Array(4 * most), new Float32Array(4 * most));
  assert.equal(count, pen.data.length / 4);
  const at = nib(pen.data, pen.data[pen.data.length - 2], [0, 0, 0]);
  assert.ok(at.every(Number.isFinite));
});

test('a t is crossed and words stand apart', () => {
  for (let hand = 0; hand < hands.length; hand++) {
    // The stem, then the bar: two strokes, the second the wider for its height.
    const { data } = handwrite(['t'], hand);
    const strokes = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3]) strokes.push([]);
      strokes.at(-1).push([data[i], data[i + 1]]);
    }
    assert.ok(strokes.length >= 2, `hand ${hand} leaves the t bare`);
    // The clear paper between two letters, within a word and between two.
    const gap = (text) => {
      const points = handwrite([text], hand).data;
      const spans = [];
      for (let i = 0; i < points.length; i += 4) {
        if (points[i + 3]) spans.push([points[i], points[i]]);
        const s = spans.at(-1);
        ((s[0] = Math.min(s[0], points[i])), (s[1] = Math.max(s[1], points[i])));
      }
      return (spans.at(-1)[0] - spans[0][1]) / scale;
    };
    assert.ok(gap('o o') > 0.7 && gap('o o') > gap('oo') + 0.25, `hand ${hand}: ${gap('oo')} ${gap('o o')}`);
  }
});

test('the weights of the pen stay small', () => {
  assert.ok(readFileSync('src/transport/cast/hand-data.js').length < 400_000);
});
