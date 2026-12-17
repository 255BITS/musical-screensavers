import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Program, menu } from '../src/program.js';
import { models } from './load.mjs';
import { beat } from '../tools/music.mjs';

function tour(seed, music) {
  const p = new Program(seed, menu, null, models.nets.overture);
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
  const before = models.nets.overture.evaluations;
  const a = tour(890, false);
  assert.equal(models.nets.overture.evaluations - before, a.order.length);
  assert.deepEqual(a, tour(890, false));
  assert.notDeepEqual(a.order, tour(1273, false).order);
  const loud = tour(890, true);
  assert.notDeepEqual(a.begins, loud.begins);
  assert.notDeepEqual(a.order.slice(0, 40), loud.order.slice(0, 40));
});
test('a beat can move a transition into the musical window', () => {
  const p = new Program(45, menu, null, models.nets.overture);
  const end = p.current.length;
  assert.equal(p.advance(end - 1.5, beat(1)), false);
  assert.equal(p.advance(end - 1.2, beat(1), false), false);
  assert.equal(p.advance(end - 1.1, beat(1)), true);
  assert.equal(p.blend, 1);
  p.advance(end - 1.1 + p.current.fade + 0.01);
  assert.equal(p.blend, 0);
  assert.throws(() => p.advance(end), /forward/);
});

test('avoid repeating whole passages even if none of the adjacent scenes are the same', () => {
  const p = new Program(71, menu, null, models.nets.overture);
  const cycle = ['wishes', 'railway', 'hearth', 'wishes', 'railway', 'illumination'];
  p.history = [...cycle, ...cycle.slice(0, -1)].reverse();
  assert.equal(p.period('illumination'), 6);
  assert.equal(p.period('hearth'), 3);
  p.history.length = 0;
  assert.equal(p.period('wishes'), Infinity);
});
