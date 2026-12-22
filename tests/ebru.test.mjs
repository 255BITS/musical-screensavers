import test from 'node:test';
import assert from 'node:assert/strict';
import { random } from '../src/random.js';
import { Marbler, most } from '../src/radio/ebru.js';
import { Skeleton, most as bones, rigs } from '../src/radio/ebru-puppets.js';
import { sheets } from '../src/radio/ebru-sheets.js';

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

const quiet = { attacks: [0], punch: [0], calm: false };
const step = (m, i) => {
  const beat = i % 15 === 0 ? 1 : 0;
  m.step(1 / 30, { ...quiet, attacks: [beat, 0, 0, 0], punch: [beat, 0, 0, 0] });
  assert.ok(m.ops.length <= most);
  assert.ok(m.write().every(Number.isFinite));
};

test('he plays every stage, and takes the strokes of a first try back to the same rings', () => {
  const m = marbler(21),
    seen = new Set();
  let rings = null,
    after = null;
  for (let i = 0; i < 30 * 160; i++) {
    const before = m.stage;
    if (before === 'draw') rings = m.wells.map((op) => op.amount);
    // Somebody jumps in as soon as the tray is ready.
    if (before === 'wait') m.land(m.set);
    step(m, i);
    if (before === 'unmix' && m.stage !== 'unmix') after ??= [rings, m.wells.map((op) => op.amount)];
    seen.add(m.stage);
  }
  for (const stage of ['rake', 'wait', 'sink', 'draw', 'open', 'alive', 'unmix', 'shift', 'lift'])
    assert.ok(seen.has(stage), stage);
  assert.deepEqual(...after);
  assert.ok(m.sheet > 4);
});

test('three animals share the well of the great horse', () => {
  const m = marbler(3);
  let i = 0;
  while (m.stage !== 'wait') step(m, i++);
  m.gather(3);
  for (const set of [0, 1, 2]) m.land(set);
  while (m.stage !== 'rise' && i < 3000) step(m, i++);
  assert.equal(m.stage, 'rise');
  assert.equal(m.name, 'horse');
  const area = m.wells.reduce((sum, op) => sum + op.r ** 2, 0);
  assert.ok(Math.abs(area - m.well[2] ** 2) < 1e-9);
});

test('an animal at rest is as it was printed, and every bone of its gait stays finite', () => {
  const skeleton = new Skeleton();
  for (const [name, rig] of Object.entries(rigs)) {
    assert.ok(sheets[name], name);
    assert.ok(rig.bones.length <= bones);
    skeleton.take(name);
    rig.bones.forEach(({ a }, i) => {
      assert.ok(Math.hypot(skeleton.move[4 * i] - a[0], skeleton.move[4 * i + 1] - a[1]) < 1e-6);
      assert.ok(Math.abs(skeleton.move[4 * i + 2]) < 1e-9);
    });
    for (let p = 0; p < 7; p += 0.3) {
      skeleton.pose(p, 1);
      assert.ok(skeleton.move.every((v) => Number.isFinite(v) && Math.abs(v) < 4));
    }
  }
});
