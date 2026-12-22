import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beat } from '../tools/music.mjs';
import { models } from './load.mjs';
import { clamp, random } from '../src/random.js';
import { Spectrum } from '../src/radio/meter.js';
import { animals, strangers, trace } from '../src/radio/marble-lines.js';
import { Run } from '../src/radio/marble-run.js';
import { Row, Sculpture, half, middle } from '../src/radio/marble-wire.js';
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

test('one unbroken wire is exactly one animal from the front and another from the side', () => {
  const near = ([x, y], lines, reach) =>
    lines.some(([[a, b], [c, d]]) => {
      const [u, v] = [c - a, d - b];
      const t = clamp(((x - a) * u + (y - b) * v) / (u * u + v * v || 1));
      return Math.hypot(a + t * u - x, b + t * v - y) < reach;
    });
  const joined = (line) => line.slice(1).map((p, i) => [line[i], p]);
  animals.forEach((name, n) => {
    const next = animals.find((other, i) => i > n % 7 && other !== name && !strangers(name, other)),
      { points, count, seats } = new Sculpture(name, next);
    let step = 0;
    for (let i = 1; i < count; i++)
      step = Math.max(step, Math.hypot(...[0, 1, 2].map((j) => points[4 * i + j] - points[4 * i - 4 + j])));
    assert(step < 0.08, `${name} is torn`);
    [name, next].forEach((animal, side) => {
      const drawn = trace(animal).points,
        wire = [];
      for (let i = 0; i < count; i += 3)
        wire.push([(side ? -points[4 * i + 2] : points[4 * i]) / half, (points[4 * i + 1] - middle) / half]);
      const [lines, wires] = [drawn, wire].map(joined);
      for (const p of drawn) assert(near(p, wires, 0.03), `${animal} has a gap at ${p}`);
      for (const p of wire) assert(near(p, lines, 0.03), `${animal} has a stray wire at ${p}`);
      assert(seats[side].every(({ at }) => at >= 0 && at < count));
    });
  });
});

test('no two animals of a tangled pair ever share a wire', () => {
  for (let seed = 1; seed < 40; seed++) {
    const { order } = run(seed);
    assert.deepEqual([...order].sort(), [...animals].sort());
    order.forEach((name, i) => assert(!strangers(name, order[(i + 1) % order.length])));
  }
});

test('a note makes its marble jump at once, and the line goes on', () => {
  const it = run(4);
  for (let i = 0; i < 40; i++) it.step(1 / 30, quiet);
  const band = it.balls.findIndex((b) => b.there === 1 && b.air === 1),
    { goal } = it;
  const attacks = new Float32Array(12);
  attacks[band] = 1;
  it.step(1 / 30, { ...quiet, attacks });
  assert(it.balls[band].air < 0.2 && it.balls[band].flash > 0.8);
  assert(it.stage === 'draw' && it.goal > goal);
});

test('the marbles draw an animal, one walks round it, and a row of them ends as it should', () => {
  for (const seed of [3, 33]) {
    const it = run(seed);
    it.check = () => {
      const { eye, at, fov, far } = it.camera(it.now, 1, 0);
      assert([...eye, ...at].every(Number.isFinite));
      assert(fov > 0.05 && fov < 90 && far > 10);
      for (const { place } of it.balls) assert(place.every(Number.isFinite));
      assert(it.now.drawn >= 0 && it.now.drawn <= 1);
    };
    let begun = -1;
    const stages = play(it, 100, seed, (t) => {
      if (begun < 0 && t > 40 && it.stage === 'show') begun = t;
      return begun >= 0 && t - begun < 17 ? t - begun : -1;
    });
    assert.deepEqual([...stages].sort(), ['dance', 'draw', 'leave', 'pass', 'row', 'show', 'turn']);
    assert(it.index >= 4);
  }
  const [a, b] = [run(5), run(5)];
  play(a, 9, 5);
  play(b, 9, 5);
  assert.deepEqual(a.now, b.now);
  assert.deepEqual(a.balls, b.balls);
});

test('the line that runs on passes every animal of the row', () => {
  const { stops, count, points } = new Row(['cat', 'fox', 'camel']);
  assert(stops.every((stop, i) => !i || (stop.x > stops[i - 1].x && stop.end > stops[i - 1].end)));
  assert(Math.abs(stops.at(-1).end - 1) < 1e-6);
  for (let i = 0; i < 4 * count; i += 4) assert(points[i + 1] > middle - half - 0.05);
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
