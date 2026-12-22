import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beat } from '../tools/music.mjs';
import { models } from './load.mjs';
import { clamp, random } from '../src/random.js';
import { Spectrum } from '../src/radio/meter.js';
import { animals, trace } from '../src/radio/marble-lines.js';
import { Run } from '../src/radio/marble-run.js';
import { Sculpture, most, seen } from '../src/radio/marble-wire.js';
import { Liquid, around, rows, rim, samples, vase } from '../src/radio/ferro-shape.js';

const quiet = { attacks: new Float32Array(12), punch: [0, 0, 0, 0], rare: -1, calm: false };
function run(seed) {
  const rng = random(seed);
  const design = Float32Array.from({ length: 12 }, () => 2 * rng() - 1);
  return new Run(design, rng, false);
}
function play(it, seconds, seed, rare = () => -1) {
  const meter = new Spectrum(models.nets, seed);
  const stages = new Set();
  for (let i = 0; i < seconds * 30; i++) {
    meter.step(1 / 30, { spectrum: beat(i / 30), accent: { body: 0 }, level: 0.7 });
    it.step(1 / 30, {
      attacks: meter.attacks,
      punch: meter.response.punch,
      bands: meter.resonance,
      voice: meter.mid,
      rare: rare(i / 30),
      calm: false,
    });
    stages.add(it.stage ?? it.act);
    it.check?.();
  }
  return stages;
}

test('a wire is exactly one animal from the front and another from the side', () => {
  const near = ([x, y], lines, reach) =>
    lines.some(([[a, b], [c, d]]) => {
      const [u, v] = [c - a, d - b];
      const t = clamp(((x - a) * u + (y - b) * v) / (u * u + v * v || 1));
      return Math.hypot(a + t * u - x, b + t * v - y) < reach;
    });
  const joined = (line) => line.slice(1).map((p, i) => [line[i], p]);
  animals.forEach((name, n) => {
    const next = animals[(n + 1) % animals.length],
      { points, marks, count } = new Sculpture(name, next);
    assert(count < most);
    [name, next].forEach((animal, side) => {
      const drawn = trace(animal),
        wire = [[]];
      for (let i = 0; i < count; i++) {
        const used = !marks[4 * i + 3] || marks[4 * i + 3] === side + 1;
        if (used && points[4 * i + 3]) wire.at(-1).push(seen(points.subarray(4 * i, 4 * i + 3), side));
        else if (wire.at(-1).length) wire.push([]);
      }
      const [lines, wires] = [drawn, wire].map((list) => list.flatMap(joined));
      for (const p of drawn.flat()) assert(near(p, wires, 0.06), `${animal} has a gap at ${p}`);
      for (const p of wire.flat()) assert(near(p, lines, 0.06), `${animal} has a stray wire at ${p}`);
    });
  });
});

test('the marbles draw an animal, one walks round it, and a parade ends as it should', () => {
  for (const seed of [3, 33]) {
    const it = run(seed);
    it.check = () => {
      for (const { eye, at, fov } of [it.camera(it.now, 1, [0])]) {
        assert([...eye, ...at].every(Number.isFinite));
        assert(fov > 3 && fov < 70);
      }
      assert(it.now.drawn >= 0 && it.now.drawn <= 1);
    };
    const stages = play(it, 90, seed, (t) => (t > 60 && t < 73 ? t - 60 : -1));
    assert.deepEqual([...stages].sort(), ['dance', 'draw', 'fade', 'ride', 'show', 'turn', 'zoo']);
    assert(it.quarter >= 6);
  }
  const [a, b] = [run(5), run(5)];
  play(a, 9, 5);
  play(b, 9, 5);
  assert.deepEqual(a.now, b.now);
  assert.deepEqual(a.balls, b.balls);
});

test('a note strikes a drum at once, and its marble lights the next stroke when it lands', () => {
  const it = run(4);
  for (let i = 0; i < 12; i++) it.step(1 / 30, quiet);
  assert(it.hits.every((v) => v === 0) && it.now.drawn === 0);
  const attacks = new Float32Array(12);
  attacks[2] = 1;
  it.step(1 / 30, { ...quiet, attacks });
  assert(Math.max(...it.hits) > 0.9);
  const ball = it.balls.find((b) => b.u < 1);
  assert(ball.draws && it.now.drawn === 0);
  while (ball.u < 1) it.step(1 / 30, { ...quiet, attacks });
  for (let i = 0; i < 8; i++) it.step(1 / 30, { ...quiet, attacks });
  assert(it.now.drawn > 0.04 && it.now.drawn < 0.1);
});

test('the ferrofluid keeps a whole and finite skin in all of its shapes', () => {
  for (const sign of [-1, 1]) {
    const it = new Liquid(new Float32Array(12).fill(0.5 * sign));
    it.check = () => {
      it.table.forEach((v) => assert(Number.isFinite(v)));
      for (let n = 0; n < samples; n++) assert(it.table[4 * n] >= 0 && it.table[4 * n] <= rim + 1e-5);
      // The last row closes the top. Without it there is a hole.
      if (it.since > 4) assert(it.table[4 * (samples - 1)] < 0.05, it.act);
      assert(it.used <= rows);
    };
    const order = [];
    const check = it.check;
    it.check = () => {
      check();
      if (it.act !== order.at(-1)) order.push(it.act);
    };
    const acts = play(it, 110, 7, (t) => (t > 80 && t < 97 ? t - 80 : -1));
    assert.deepEqual([...acts].sort(), ['ball', 'crown', 'pagoda', 'pool', 'tower', 'vase']);
    // The flat pool is a rest between rounds, not between any two shapes.
    order.forEach((act, i) => act === 'pool' && assert(!order.slice(i + 1, i + 5).includes('pool')));
  }
  assert.equal(around % 6, 0);
});

test('the faces beside the vase part their lips when the voice sings', () => {
  const [shut, open] = [vase(0, 0), vase(1, 0)];
  const wide = (line, low, high) => {
    let r = 0;
    for (let k = 0; k < line.length; k += 2)
      if (line[k + 1] > low && line[k + 1] < high) r = Math.max(r, line[k]);
    return r;
  };
  assert(wide(open, 1.6, 1.85) > wide(shut, 1.6, 1.85) + 0.15);
  assert(Math.abs(wide(open, 2.2, 2.6) - wide(shut, 2.2, 2.6)) < 0.03);
});
