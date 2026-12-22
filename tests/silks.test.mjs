import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Winding, change, ribbons, steps, tie } from '../src/radio/silks-wind.js';
import { Butterfly, Dancer, Face, Horse, stream, whirl } from '../src/radio/silks-shapes.js';

const design = Float32Array.from({ length: 12 }, (_, i) => Math.sin(3 * i));
const a = Array.from({ length: ribbons }, (_, k) => [0, 1, 2, 3].map((i) => Math.sin(k + 2 * i)));
const mood = { hit: 0.5, energy: 0.6, calm: false };

test('every figure uses all forty ribbons and stays on the stage', () => {
  for (const Figure of [Dancer, Horse, Butterfly, Face]) {
    const figure = new Figure(design),
      silk = new Winding();
    for (let i = 0; i < 600; i++) {
      figure.step(1 / 30, { ...mood, beat: i % 14 === 0 });
      if (i % 40) continue;
      silk.at.fill(NaN);
      silk.wide.fill(NaN);
      const { centre, radius } = figure.draw(silk, { t: i / 30, f: 0.4, a, press: 0.7 });
      assert.ok([...centre, radius].every(Number.isFinite));
      for (let k = 0; k < ribbons; k++) {
        const reach = silk.part[k] ? 11 : 14;
        for (let o = 3 * k * steps; o < 3 * (k + 1) * steps; o += 3) {
          assert.ok(Math.hypot(...silk.at.subarray(o, o + 3)) < reach, `${Figure.name} ribbon ${k}`);
          assert.ok(Math.hypot(...silk.wide.subarray(o, o + 3)) < 1, `${Figure.name} ribbon ${k}`);
        }
      }
    }
  }
});

test('a ribbon leaves one figure and arrives in the next without a jump', () => {
  const s = { t: 4, f: 0, a, press: 0 };
  const from = new Winding(),
    by = new Winding(),
    goal = new Winding(),
    to = new Winding();
  const horse = new Horse(design);
  for (let k = 0; k < ribbons; k++) {
    stream(from, k, s);
    whirl(by, k, s);
    for (const [age, same] of [
      [0, from],
      [change + 0.9, goal],
    ]) {
      horse.draw(to, s);
      horse.draw(goal, s);
      tie(from, by, to, k, age);
      for (let o = 3 * k * steps; o < 3 * (k + 1) * steps; o++)
        assert.ok(Math.abs(to.at[o] - same.at[o]) < 1e-5 && Math.abs(to.wide[o] - same.wide[o]) < 1e-5);
    }
  }
});
