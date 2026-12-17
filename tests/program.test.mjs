import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Program } from '../src/program.js';
import { models } from './load.mjs';
import { beat } from '../tools/music.mjs';
const menu = [
  ['wishes', 31, 51, 1.55],
  ['railway', 26, 37, 1.01],
  ['hearth', 26, 43, 0.95],
  ['illumination', 31, 44, 1.17],
];

function tour(seed, music) {
  const p = new Program(seed, menu, null, models.nets.village);
  const order = [p.current.name],
    begins = [0];
  for (let j = 1; j < 42000; j++) {
    const t = j / 5;
    const previous = p.current;
    const before = p.blend;
    const changed = p.advance(t, music ? beat(t) : undefined, j % 31 !== 0);
    if (changed) {
      assert.equal(previous, p.outgoing);
      assert.equal(p.blend, 1);
      assert.ok(previous.age >= previous.min - 1.25);
      assert.ok(previous.age < previous.max + 3.6);
      assert.ok(!order.slice(-2).includes(p.current.name));
      order.push(p.current.name);
      begins.push(j);
      if (order.length === 4) assert.equal(new Set(order).size, 4);
    } else {
      assert.ok(p.blend <= before && p.blend >= 0);
      if (!p.outgoing) assert.equal(p.blend, 0);
    }
    for (const entry of p.entries) assert.ok(entry.misses <= 6);
  }
  assert.ok(p.entries.every((entry) => entry.visits > 22));
  return { order, begins };
}
test('long-running scenes vary, respect their bounds and play fairly', () => {
  const before = models.nets.village.evaluations;
  const a = tour(890, false);
  assert.equal(models.nets.village.evaluations - before, a.order.length);
  assert.deepEqual(a, tour(890, false));
  assert.notDeepEqual(a.order, tour(1273, false).order);
  assert.notDeepEqual(a.begins, tour(890, true).begins);
});
test('a beat can move a transition into the musical window', () => {
  const p = new Program(45, menu, null, models.nets.village);
  const end = p.current.length;
  assert.equal(p.advance(end - 1.5, beat(1)), false);
  assert.equal(p.advance(end - 1.2, beat(1), false), false);
  assert.equal(p.advance(end - 1.1, beat(1)), true);
  assert.equal(p.blend, 1);
  p.advance(end + 1.21);
  assert.equal(p.blend, 0);
  assert.throws(() => p.advance(end), /forward/);
});
