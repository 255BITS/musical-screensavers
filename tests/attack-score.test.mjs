import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pairedChange, replicatedChange } from '../tools/attack-score.mjs';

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

test('paired training seeds and songs are separate sources of uncertainty', () => {
  const clean = [30, 31].map((id) => ({ id, notes: 10, hit: 10, extra: 0 }));
  const weak = clean.map((r) => ({ ...r, hit: 5 }));
  const up = { seed: 1, before: weak, after: clean };
  const down = { seed: 2, before: clean, after: weak };
  const change = 1 - 2 / 3;
  assert.deepEqual(replicatedChange([up, down]), [0, -change, change]);
  assert.deepEqual(replicatedChange([up, { ...up, seed: 2 }]), [change, change, change]);
  assert.throws(() => replicatedChange([up]));
  assert.throws(() => replicatedChange([up, up]));
  assert.throws(() => replicatedChange([up, { ...down, after: [...weak].reverse() }]));
  const other = clean.map((r) => ({ ...r, id: r.id + 7 }));
  assert.throws(() => replicatedChange([up, { seed: 2, before: other, after: other }]));
});

test('the same sampled song is heard by every copy of a seed pair', () => {
  const clean = [18, 19].map((id) => ({ id, notes: 8, hit: 8, extra: 0 }));
  const before = [clean[0], { ...clean[1], hit: 0 }];
  const pairs = Array.from({ length: 16 }, (_, seed) => ({ seed, before, after: clean }));
  const [change, lo, hi] = replicatedChange(pairs);
  assert.ok(Math.abs(change - 1 / 3) < 1e-12);
  assert.equal(lo, 0);
  assert.equal(hi, 1);
});
