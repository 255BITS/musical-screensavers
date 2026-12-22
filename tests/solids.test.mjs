import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beat } from '../tools/music.mjs';
import { models } from './load.mjs';
import { random } from '../src/random.js';
import { Spectrum } from '../src/radio/meter.js';
import { Band, bed, pads } from '../src/radio/marble-band.js';
import { Liquid, around, rows, rim, samples, vase } from '../src/radio/ferro-shape.js';

const quiet = { attacks: new Float32Array(12), punch: [0, 0, 0, 0], rare: -1, calm: false };
function band(seed) {
  const rng = random(seed);
  const design = Float32Array.from({ length: 12 }, () => 2 * rng() - 1);
  return new Band(
    models.nets,
    design,
    rng,
    Array.from({ length: 5 }, () => Float32Array.from({ length: 8 }, () => 2 * rng() - 1)),
  );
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

test('the marble band draws, dances and gallops, and no ball leaves its place', () => {
  for (const seed of [3, 33]) {
    const it = band(seed);
    it.check = () => {
      it.places.forEach((v) => assert(Number.isFinite(v)));
      for (const p of it.pens) assert(Math.abs(p.x) <= bed.x && Math.abs(p.z) <= bed.z);
      for (const b of it.air) assert(pads[b.from] && pads[b.to]);
    };
    const stages = play(it, 40, seed, (t) => (t > 26 && t < 34 ? t - 26 : -1));
    assert.deepEqual([...stages].sort(), ['draw', 'gallop', 'live', 'wipe']);
  }
  const [a, b] = [band(5), band(5)];
  play(a, 9, 5);
  play(b, 9, 5);
  assert.deepEqual(a.state, b.state);
  assert.deepEqual(a.places, b.places);
});

test('a finished marble picture shows exactly the marbles that belong to it', () => {
  const it = band(8);
  for (let i = 0; it.stage === 'draw' && i < 900; i++) it.step(1 / 30, quiet);
  assert.equal(it.stage, 'live');
  assert(it.done > 0.9);
  const lit = it.goal.reduce((n, g) => n + g, 0);
  assert(lit > 200 && lit < 0.6 * it.goal.length);
});

test('a note strikes a drum at once, and its ball lands on another as the next is due', () => {
  const it = band(4);
  for (let i = 0; i < 30; i++) it.step(1 / 30, quiet);
  assert(it.hits.every((v) => v < 0.05));
  const attacks = new Float32Array(12);
  let landed = 0,
    flights = 0;
  for (let i = 0; i < 300; i++) {
    attacks[0] = i % 15 === 0 ? 1 : 0;
    const before = it.voices[0].turn;
    it.step(1 / 30, { ...quiet, attacks });
    if (attacks[0]) assert(Math.max(...it.hits.slice(0, 4)) > 0.4);
    else assert.equal(it.voices[0].turn, before);
    if (i < 150 || !attacks[0]) continue;
    const thrown = it.voices[0].balls.find((b) => b.u < 0.2);
    if (!thrown) continue;
    flights++;
    const beats = thrown.long / 0.5;
    if (Math.abs(beats - Math.round(beats)) < 0.05) landed++;
  }
  assert(flights >= 8);
  assert.equal(landed, flights);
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
