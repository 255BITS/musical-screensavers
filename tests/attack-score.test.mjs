import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pairedChange } from '../tools/attack-score.mjs';

test('paired attacks resample complete arrangements with the same notes', () => {
  const rows = [
    { id: 53, notes: 12, hit: 10, extra: 3 },
    { id: 54, notes: 4, hit: 4, extra: 1 },
  ];
  assert.deepEqual(pairedChange(rows, rows), [0, 0, 0]);
  const clean = rows.map((r) => ({ ...r, hit: r.notes, extra: 0 }));
  const interval = pairedChange(rows, clean);
  assert.deepEqual(interval, pairedChange(rows, clean));
  const [delta, low, high] = interval;
  assert.equal(delta, 1 - 28 / 34);
  assert.equal(low, 1 - 8 / 9);
  assert.equal(high, 1 - 20 / 25);
  assert.throws(() => pairedChange(rows, rows, 0, 0));
  assert.throws(() => pairedChange(rows, clean.reverse()));
  assert.throws(() => pairedChange(rows, [rows[0], { ...rows[1], hit: 5 }]));
});
