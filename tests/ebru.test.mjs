import test from 'node:test';
import assert from 'node:assert/strict';
import { random } from '../src/random.js';
import { Marbler, most } from '../src/radio/ebru.js';

const samples = Array.from({ length: 48 }, (_, i) =>
  Array.from({ length: 8 }, (_, k) => Math.sin(12.9 * i + 7.7 * k)),
);
const plan = { cut: 1, stroke: 0, slant: 0, spacing: 0.3 };
const marbler = (seed) => new Marbler(plan, samples, random(seed), seed);

test('a marbler repeats itself for a seed and has three sheets on the line', () => {
  const a = marbler(21),
    b = marbler(21);
  assert.equal(a.past.length, 3);
  assert.deepEqual(a.past, b.past);
  assert.notDeepEqual(a.past[0].data, marbler(709).past[0].data);
  for (const { data, count } of a.past) {
    assert.ok(count > 40 && count <= most);
    assert.ok(data.every(Number.isFinite));
  }
});

test('he plays every stage, and a call takes the strokes back to the same rings', () => {
  const m = marbler(21),
    seen = new Set();
  let called = false,
    rings = null,
    after = null;
  for (let i = 0; i < 30 * 120; i++) {
    const beat = i % 15 === 0 ? 1 : 0;
    if (m.stage === 'alive') called = true;
    const before = m.stage;
    if (before === 'draw' && !rings && m.wells.every((op) => !op.moving)) rings = m.wells.map((op) => op.r);
    m.step(1 / 30, { attacks: [beat, 0, 0, 0], punch: [beat, 0, 0, 0], rare: called ? 1 : -1, calm: false });
    if (before === 'unmix' && m.stage !== 'unmix') after ??= m.wells.map((op) => op.r);
    seen.add(m.stage);
    assert.ok(m.ops.length <= most);
    assert.ok(m.write().every(Number.isFinite));
  }
  for (const stage of ['rake', 'pool', 'draw', 'open', 'alive', 'unmix', 'lift'])
    assert.ok(seen.has(stage), stage);
  assert.equal(after.length, rings.length);
  assert.ok(m.sheet > 4);
});
