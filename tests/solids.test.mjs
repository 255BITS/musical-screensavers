import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beat } from '../tools/music.mjs';
import { models } from './load.mjs';
import { clamp, random } from '../src/random.js';
import { Spectrum } from '../src/radio/meter.js';
import { pairs, trace } from '../src/radio/marble-lines.js';
import { Show } from '../src/radio/marble-show.js';
import { Sculpture, half, most } from '../src/radio/marble-wire.js';
import { Liquid, around, rows, rim, samples, vase } from '../src/radio/ferro-shape.js';

const quiet = { attacks: new Float32Array(12), punch: [0, 0, 0, 0], level: 0, rare: -1 };
function run(seed) {
  const rng = random(seed);
  const design = Float32Array.from({ length: 12 }, () => 2 * rng() - 1);
  return new Show(design, rng, false);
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
      level: 0.7,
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
  for (const pair of pairs) {
    const { points, eyes } = new Sculpture(...pair);
    let step = 0;
    for (let i = 1; i < most; i++)
      step = Math.max(step, Math.hypot(...[0, 1, 2].map((j) => points[4 * i + j] - points[4 * i - 4 + j])));
    assert(step < 0.08, `${pair} is torn`);
    pair.forEach((animal, side) => {
      const { points: drawn, eye } = trace(animal, side ? 1 : -1),
        wire = [];
      const seen = (x, y, z) => [(side ? -z : x) / half, y / half];
      for (let i = 0; i < 4 * most; i += 12) wire.push(seen(points[i], points[i + 1], points[i + 2]));
      const [lines, wires] = [drawn, wire].map(joined);
      for (const p of drawn) assert(near(p, wires, 0.03), `${animal} has a gap at ${p}`);
      for (const p of wire) assert(near(p, lines, 0.03), `${animal} has a stray wire at ${p}`);
      const [x, y] = seen(...eyes[side]);
      assert(Math.hypot(x - eye[0], y - eye[1]) < 1e-6);
    });
  }
});

test('the two shadows throw a ball to one another on the beat', () => {
  const it = run(4);
  while (it.act !== 'live' || it.now.ball < 1) it.step(1 / 30, quiet);
  for (let i = 0; i < 12; i++) it.step(1 / 30, quiet);
  const { holder } = it;
  assert.equal(it.now.toss, holder);
  it.step(1 / 30, { ...quiet, beat: true });
  assert.equal(it.holder, 1 - holder);
  for (let i = 0; i < 32; i++) it.step(1 / 30, quiet);
  assert.equal(it.now.toss, 1 - holder);
});

test('the wire unwinds, turns, is walked round, hangs in a mobile, and nothing jumps', () => {
  for (const seed of [3, 33]) {
    const it = run(seed);
    let before;
    it.check = () => {
      const { eye, at, fov, far } = it.camera(it.now, 1, 0);
      assert([...eye, ...at].every(Number.isFinite));
      assert(fov > 0.05 && fov < 90 && far > 10);
      const list = it.poses(it.now);
      for (const { at, size, bend } of list)
        assert(at.every(Number.isFinite) && size > 0 && bend >= 0 && bend <= 2);
      const [{ at: place, slot, turn, bend }] = list;
      if (before && before.slot === slot && before.bend > 0 === bend > 0) {
        assert(
          Math.hypot(...place.map((x, i) => x - before.place[i])) < 0.6,
          `${it.act} ${it.since} ${place} ${before.place}`,
        );
        // A quarter turn shows the same two shadows, so it may count as none.
        const turned = Math.abs(turn - before.turn);
        assert(turned < 0.12, `${it.act} ${it.since} ${turned}`);
      }
      before = { place, slot, turn, bend };
    };
    const acts = play(it, 100, seed, (t) => (t > 50 && t < 68 ? t - 50 : -1));
    assert.deepEqual([...acts].sort(), ['after', 'live', 'mobile', 'open', 'spin', 'walk', 'wind']);
    assert(it.index >= 2);
  }
  const [a, b] = [run(5), run(5)];
  play(a, 9, 5);
  play(b, 9, 5);
  assert.deepEqual(a.now, b.now);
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
