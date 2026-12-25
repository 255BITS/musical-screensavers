import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Gaits } from '../src/radio/gaits.js';
import { strokes } from '../src/radio/medusa-stroke.js';
import { BELL_ROWS, BELLS, COLUMNS, COURSES, FINE, STROKES, WIDE } from '../src/radio/medusa-small.js';

const files = Object.fromEntries(
  ['jelly', 'blubber', 'bout'].map((name) => [
    name,
    {
      bytes: new Uint8Array(readFileSync(`models/gait/${name}.pgn`)),
      record: JSON.parse(readFileSync(`models/gait/${name}.json`)),
    },
  ]),
);
const tables = [709, 3, 58].map((seed) => strokes(new Gaits(files, seed)).map.image.data);
const at = (data, row, column, k) => data[4 * (row * WIDE + column) + k];

test('a small bell shuts to a ball and opens flat again', () => {
  for (const data of tables)
    for (let b = 0; b < BELLS; b++) {
      const read = (k, i, c) => at(data, (b % 4) * 32 + k, 16 * (1 + (b >> 2)) + i, c),
        margin = Array.from({ length: 32 }, (_, k) => read(k, 11, 0)),
        deep = Array.from({ length: 32 }, (_, k) => read(k, 11, 1));
      assert.ok(Math.min(...margin) < 0.75 * Math.max(...margin), `bell ${b} hardly shuts`);
      assert.ok(Math.max(...deep) > 1.12 * Math.min(...deep), `bell ${b} grows no taller`);
      assert.ok(margin.indexOf(Math.min(...margin)) < 16, `bell ${b} shuts late`);
    }
});

test('every course closes, gets on by its strokes and never leaps', () => {
  for (const data of tables)
    for (let c = 0; c < COURSES; c++) {
      const row = BELL_ROWS + 2 * c,
        v = Array.from({ length: COLUMNS }, (_, j) => (at(data, row, j + 1, 1) - at(data, row, j, 1)) * FINE);
      const done = at(data, row, COLUMNS, 0);
      assert.ok(
        Math.abs(done - Math.round(done)) < 1e-3 && done >= 3 && done <= STROKES,
        `course ${c}: ${done}`,
      );
      assert.ok(Math.abs(at(data, row, COLUMNS, 2)) < 1e-3, `course ${c} ends to a side`);
      assert.ok(at(data, row, COLUMNS, 1) > 5, `course ${c} gets nowhere`);
      assert.ok(
        Math.min(...v) > -0.5 && Math.max(...v) < 16,
        `course ${c}: ${Math.min(...v)} to ${Math.max(...v)}`,
      );
      const jump = Math.max(...v.map((x, j) => Math.abs(x - v[(j + 1) % COLUMNS])));
      assert.ok(jump < 4, `course ${c} jerks by ${jump}`);
      // it is thrown and it glides
      assert.ok(Math.max(...v) > 2.5 * Math.max(0.1, Math.min(...v)), `course ${c} slides along`);
    }
});

test('held in a picture, a bell is thrown up once a stroke and sinks back', () => {
  for (const data of tables)
    for (let b = 0; b < BELLS; b++) {
      const hop = Array.from({ length: 32 }, (_, k) => at(data, (b % 4) * 32 + k, 16 * (1 + (b >> 2)), 3)),
        step = hop.map((v, k) => hop[(k + 1) % 32] - v),
        reach = Math.max(...hop) - Math.min(...hop),
        up = step.filter((v) => v > 0).length;
      assert.ok(reach > 0.7 && reach < 1.5, `bell ${b} hops ${reach}`);
      assert.ok(up > 9 && up < 19, `bell ${b} rises for ${up} of 32 steps`);
      assert.ok(Math.max(...step) < 0.2, `bell ${b} jerks`);
    }
});

test('neighbours do not swim alike', () => {
  for (const data of tables) {
    const ways = Array.from({ length: COURSES }, (_, c) =>
      at(data, BELL_ROWS + 2 * c, COLUMNS, 1).toFixed(2),
    );
    assert.ok(new Set(ways).size > COURSES - 3);
  }
});
