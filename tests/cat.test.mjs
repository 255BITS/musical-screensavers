import { test } from 'node:test';
import assert from 'node:assert/strict';
import { models } from './load.mjs';
import { sleepCycle } from '../src/drowse.js';

test('a tabby wakes, squints at the peak of the yawn, licks its nose and dozes off before a cut', () => {
  const net = models.nets.drowse;
  const before = net.evaluations;
  const a = sleepCycle(net, 602),
    b = sleepCycle(net, 602);
  const times = new Set();
  for (let i = 0; i < 64; i++) {
    const t = 47 * i,
      length = 26 + (i % 18);
    a.begin(t, length);
    b.begin(t, length);
    const sleeping = a.pose(t);
    assert.deepEqual(sleeping, b.pose(t));
    const { start, pace } = sleeping;
    times.add(start - t);
    const at = (s) => a.pose(start + pace * s);
    assert.equal(sleeping.up, 0);
    assert.equal(sleeping.jaw, 0);
    assert.equal(sleeping.eyes, 0);
    assert.ok(at(0.2).ear > 0.74);
    assert.ok(at(1.76).eyes > 0.7 && at(1.76).up > 0.52);
    assert.ok(at(2.92).jaw > 0.804 && at(2.92).eyes === 0 && at(2.92).height > 0.96);
    assert.ok(at(2.92).focus > 0.99);
    assert.equal(at(3.6).jaw, 0);
    assert.ok(at(3.94).lick > 0.98);
    assert.ok(at(4.23).eyes > 0.73);
    const exit = a.pose(t + length - 1.25);
    assert.equal(exit.up + exit.jaw + exit.lick + exit.eyes, 0);
    assert.ok(exit.focus < 0.05);
  }
  assert.ok(times.size > 55);
  assert.equal(net.evaluations - before, 130);
});

test('even the latest, slowest wake returns focus before a musical cut', () => {
  const slow = { sample: () => new Float32Array(8).fill(1) };
  const cycle = sleepCycle(slow, 11);
  for (const length of [26, 30, 43]) {
    cycle.begin(0, length);
    const { start, pace } = cycle.pose(0);
    assert.ok(start >= 5.2);
    assert.equal(cycle.pose(start + pace * 3).focus, 1);
    assert.ok(cycle.pose(length - 1.25).focus < 1e-8);
  }
});
