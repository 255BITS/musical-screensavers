import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickups, writePair } from '../training/pickups.mjs';

test('a string comparison can move by one sample in space or one frame in time', () => {
  const current = Uint8Array.from({ length: 108 }, (_, i) => i);
  const previous = Uint8Array.from(current, (i) => i + 108);
  const expected = (data, j) =>
    [j, 9 + 8 - j, 18 + 2 * Math.abs(j - 4)].flatMap((stop) =>
      Array.from(data.slice(stop * 4, stop * 4 + 4))
    );
  assert.deepEqual(pickups(4), [16, 52, 72]);
  for (let j = 0; j < 9; j++) {
    for (const [draws, neighbour] of [
      [null, -1],
      [[0.9], -1],
      [[0.2, 0.3], j === 8 ? 7 : j + 1],
      [[0.3, 0.9], j === 0 ? 1 : j - 1],
    ]) {
      const across = draws && (() => draws.shift());
      const pair = [];
      writePair(pair, j, current, previous, across);
      assert.equal(pair.length, 25);
      assert.equal(pair[0] % 16, j);
      assert.deepEqual(pair.slice(1, 13), expected(current, j));
      const other = Math.floor(pair[0] / 16) - 1;
      assert.equal(other, neighbour);
      if (other < 0) assert.deepEqual(pair.slice(13), expected(previous, j));
      else {
        assert.ok(other >= 0 && other <= 8);
        assert.equal(Math.abs(other - j), 1);
        assert.deepEqual(pair.slice(13), expected(current, other));
      }
    }
  }
});
