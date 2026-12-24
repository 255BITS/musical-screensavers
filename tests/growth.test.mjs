import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { random } from '../src/random.js';
import { grow, growthNet, resample } from '../src/radio/growth.js';

const data = readFileSync('models/growth-mycelium.bin'),
  info = JSON.parse(readFileSync('models/growth-mycelium.json', 'utf8')),
  net = growthNet(data);

test('the growing tip is the one that was trained', () => {
  assert.equal(info.particlegan, '0.20.0');
  assert.equal(createHash('sha256').update(data).digest('hex'), info.sha256);
  const { particle, cond, output } = info.reference;
  const y = net.run(particle, Float32Array.from(cond));
  output.forEach((v, i) => assert.ok(Math.abs(v - y[i]) < 2e-3, `${i}: ${v} ${y[i]}`));
});

const all = (guides, seed) => {
  const work = grow(net, guides, { step: 1, rng: random(seed) });
  let next = work.next();
  while (!next.done) next = work.next();
  return next.value;
};

test('strands follow their guides, are finite, and are born after their mothers', () => {
  const guide = { points: [[0, 0], [60, 0], [60, 40]], width: 1, forks: 1, depth: 2, born: 2, speed: 10 };
  const strands = all([guide], 5);
  assert.deepEqual(strands, all([guide], 5));
  assert.ok(strands.length > 1, 'something leaves it');
  const { length } = resample(guide.points, 1);
  assert.equal(length, 100);
  for (const [i, s] of strands.entries()) {
    assert.ok([...s.points, ...s.width, ...s.born].every(Number.isFinite));
    assert.ok(s.width.every((w) => w > 0 && w < 6));
    assert.ok(s.born.every((b, k) => !k || b >= s.born[k - 1]));
    assert.ok(s.parent < i);
    if (s.parent >= 0) assert.ok(s.born[0] >= strands[s.parent].born[s.at] - 1e-4);
  }
  // It wanders round the guide without leaving it.
  const [first] = strands;
  for (let i = 0; i < first.width.length; i++) {
    const [x, y] = first.points.subarray(2 * i, 2 * i + 2);
    const off = Math.min(Math.hypot(x - Math.min(60, Math.max(0, x)), y), Math.hypot(x - 60, y - Math.min(40, Math.max(0, y))));
    assert.ok(off < 4, `${i}: ${off}`);
  }
});
