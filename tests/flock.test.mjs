import { test } from 'node:test';
import assert from 'node:assert/strict';
import { random } from '../src/random.js';
import { models } from './load.mjs';
import { Swarm, arrange, dances } from '../src/swarm.js';
import { Currents } from '../src/weather-code.js';
import { pose, motifs } from '../src/sculptures.js';
import { silence } from '../src/audio.js';

function play(seed, musical, seconds = 36, size = 256) {
  const air = new Currents(models, random(seed));
  const flock = new Swarm(models, seed ^ 801, size);
  const log = [],
    path = [],
    times = [];
  for (let i = 0; i < seconds * 30; i++) {
    const hit = Math.exp(-(i % 15) * 0.37);
    const music = musical
      ? {
          bass: hit,
          mid: 0.51 + Math.sin(i * 0.12) * 0.29,
          high: 0.72 - hit * 0.49,
          beat: hit,
          edge: hit * 0.63,
          level: 0.58,
        }
      : silence;
    air.advance(1 / 30, music);
    flock.step(1 / 30, air);
    if (flock.count > log.length) {
      const motif = flock.target.name,
        move = flock.mode;
      assert.ok(!log.slice(-2).some(([n, d]) => n === motif || d === move));
      assert.ok(dances.includes(move));
      log.push([motif, move]);
      times.push(i);
    }
    if (i % 10 === 0) {
      path.push(...flock.pos.subarray(0, 3));
      assert.ok(flock.pos.every((x) => Number.isFinite(x) && Math.abs(x) < 10));
      assert.ok(flock.speed <= 4.60001);
      for (let j = 0; j < flock.velocity.length; j += 3) {
        const v = flock.velocity;
        assert.ok(v[j] * v[j] + v[j + 1] * v[j + 1] + v[j + 2] * v[j + 2] <= 4.60001 ** 2);
      }
    }
  }
  return { log, path, times, beats: air.beats, gusts: air.gusts };
}
test('a seed can replay the physics for QA, a fresh seed changes paths and releases', () => {
  const a = play(771, false),
    b = play(771, false),
    c = play(416, false);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.log, c.log);
  assert.notDeepEqual(a.path, c.path);
  assert.notDeepEqual(a.times, c.times);
  assert.equal(a.beats, 0);
  assert.ok(a.gusts > 12);
});
test('music changes actual positions and transition times with the seed held fixed', () => {
  const before = models.nets.cadence.evaluations;
  const a = play(601, false);
  assert.equal(models.nets.cadence.evaluations, before);
  const b = play(601, true);
  assert.ok(models.nets.cadence.evaluations > before + 90);
  assert.ok(b.beats >= 70 && b.beats <= 74);
  assert.notDeepEqual(a.times, b.times);
  assert.notDeepEqual(a.path.slice(0, 9), b.path.slice(0, 9));
  assert.notDeepEqual(a.path.slice(-9), b.path.slice(-9));
});
test('fresh sculptures remain within the viewing volume and vary between visits', () => {
  const rng = random(6);
  for (const name of motifs) {
    if (!models.nets[name] && !['helix', 'lace'].includes(name)) continue;
    const a = pose(models, name, rng, 2048),
      b = pose(models, name, rng, 2048);
    assert.equal(a.xyz.length, 6144);
    assert.notDeepEqual(a.xyz, b.xyz);
    assert.ok(
      a.xyz.every((v) => Number.isFinite(v) && Math.abs(v) < 1.36),
      name
    );
  }
});
test('full flock remains bounded with changing music and no immediate repeats', () => {
  const a = play(219, true, 90, 2048);
  assert.ok(a.log.length >= 9);
  assert.ok(new Set(a.log.map((v) => v[1])).size >= 4);
});

test('neighboring lights keep every generated destination and take shorter routes', () => {
  const n = 2048;
  const rng = random(147);
  const from = pose(models, 'stag', rng, n).xyz;
  const to = pose(models, 'star', rng, n).xyz;
  const previous = from.slice(),
    target = to.slice();
  const arranged = arrange(from, to);
  assert.deepEqual(from, previous);
  assert.deepEqual(to, target);
  const positions = (points) =>
    Array.from({ length: n }, (_, i) => points.subarray(i * 3, i * 3 + 3).join(',')).sort();
  assert.deepEqual(positions(arranged), positions(target));
  const cost = (points) => points.reduce((sum, p, i) => sum + (p - from[i]) ** 2, 0);
  assert.ok(cost(arranged) < cost(target) * 0.5);
});
