import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Movement } from '../src/holidays/direction.js';
import { Spectrum } from '../src/radio/meter.js';
import { Motion } from '../src/radio/motion.js';
import { Currents } from '../src/weather-code.js';
import { random } from '../src/random.js';
import { models } from './load.mjs';
import { beat } from '../tools/music.mjs';
import { silence } from '../src/audio.js';

function studio(name) {
  const air = new Currents(models, random(748));
  const action = new Movement(models.nets[name], 61);
  const meter = new Spectrum(models.nets, 61);
  const motion = new Motion(name, action, meter);
  const dt = 1 / 30;
  function advance(music) {
    motion.capture();
    air.advance(dt, music);
    meter.step(dt, air);
    action.step(dt, air);
  }
  function sample(f) {
    motion.read(f);
    return [
      motion.time,
      motion.travel,
      motion.lift,
      motion.centroid,
      motion.drive,
      ...motion.pose,
      ...motion.resonance,
      ...Object.values(motion.response).flatMap((row) => Array.from(row)),
    ];
  }
  return { advance, motion, sample };
}

test('a display refresh crossing a simulation boundary cannot move the camera twice', () => {
  for (const name of ['redshift', 'metropolis', 'vitrail', 'octopus']) {
    const s = studio(name);
    let prior = s.sample(1);
    for (let j = 0; j < 600; j++) {
      s.advance(j < 50 || j > 510 ? silence : beat(j / 30));
      const now = s.sample(0);
      const mid = s.sample(0.5);
      const end = s.sample(1);
      assert.ok(
        now.every((v, i) => Math.abs(prior[i] - v) < 1e-6),
        name + ' stepped at frame ' + j
      );
      assert.ok(end[0] > now[0] && end[0] - now[0] < 0.105);
      assert.ok(Math.abs(mid[0] - (now[0] + end[0]) / 2) < 1e-8);
      assert.deepEqual(s.sample(0.5), mid);
      prior = end;
    }
  }
});
test('one sequence of notes gives the same final pose at different display rates', () => {
  const a = studio('iris'),
    b = studio('iris');
  for (let i = 1; i <= 480; i++) {
    const music = beat(i / 30);
    a.advance(music);
    b.advance(music);
    for (const f of [0, 0.1, 0.333, 0.5, 0.91]) b.sample(f);
    assert.deepEqual(a.sample(0.9999), b.sample(0.9999));
  }
});

test('low, middle and high attacks reach local lights immediately and lift the body over three ticks', () => {
  const bands = [
    [0, 1, 2],
    [4, 5, 6],
    [9, 10, 11],
  ];
  for (const [k, bins] of bands.entries()) {
    const tone = {
      bass: 0.3,
      mid: 0.3,
      high: 0.3,
      edge: 0.5,
      beat: 0.41,
      level: 0.5,
      detail: Array.from({ length: 12 }, (_, i) => (bins.includes(i) ? 0.95 : 0.045)),
    };
    for (let seed = 1; seed <= 16; seed++) {
      const meter = new Spectrum(models.nets, seed);
      const m = new Motion('iris', new Movement(models.nets.iris, seed), meter);
      function tick(spectrum) {
        m.capture();
        meter.step(1 / 30, { spectrum, level: spectrum.level });
        m.read(1);
        return m.response.punch[k];
      }
      for (let j = 0; j < 90; j++) tick(silence);
      const front = tick(tone);
      assert.ok(meter.response.punch[k] > 0.7, 'lost attack on the first tick');
      assert.ok(front > 0.16 && front < 0.31 * meter.response.punch[k], 'body attack');
      for (let j = 0; j < 3; j++) if (j !== k) assert.ok(m.response.punch[j] < front - 0.05);
      const second = tick(tone),
        third = tick(tone);
      assert.ok(second > front && third > second && third > front + 0.1, 'body did not lift');
      for (let j = 0; j < 9; j++) tick(silence);
      assert.ok(m.response.punch[k] < 0.06, 'motion held too long');
    }
  }
});
