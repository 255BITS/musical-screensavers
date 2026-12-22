import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Winding, change, gone, ribbons, slide, steps } from '../src/radio/silks-wind.js';
import { Butterfly, Dancer, Horse, stream } from '../src/radio/silks-shapes.js';
import { Face } from '../src/radio/silks-face.js';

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

test('a ribbon runs from one figure into the next without a jump or a splinter', () => {
  const s = { t: 4, f: 0, a, press: 0 };
  const dancer = new Winding(),
    horse = new Winding(),
    streams = new Winding(),
    way = new Winding();
  new Dancer(design).draw(dancer, s);
  new Horse(design).draw(horse, s);
  for (let k = 0; k < ribbons; k++) stream(streams, k, s);
  for (const [from, to] of [
    [streams, dancer],
    [dancer, horse],
    [horse, streams],
  ])
    for (let k = 0; k < ribbons; k++) {
      assert.equal(gone(k, ribbons, 0), 0);
      assert.ok(gone(k, ribbons, change) > 0.9999);
      for (const [g, same] of [
        [0, from],
        [1, to],
      ]) {
        slide(from, to, way, k, g);
        for (let o = 3 * k * steps; o < 3 * (k + 1) * steps; o++)
          assert.ok(Math.abs(way.at[o] - same.at[o]) < 1e-3 && Math.abs(way.wide[o] - same.wide[o]) < 1e-3);
      }
      // In between it is still one ribbon: no step is much longer than the others.
      let last = null;
      for (let g = 0; g <= 1; g += 0.05) {
        slide(from, to, way, k, g);
        for (let i = 0, o = 3 * k * steps; i < steps; i++, o += 3) {
          if (i) {
            const long = Math.hypot(...[0, 1, 2].map((j) => way.at[o + j] - way.at[o + j - 3]));
            assert.ok(long < 0.6, `ribbon ${k} at ${g}: ${long}`);
          }
          assert.ok(Math.hypot(...way.wide.subarray(o, o + 3)) < 1);
        }
        last = way.at.slice(3 * k * steps, 3 * k * steps + 3);
        assert.ok(last.every(Number.isFinite));
      }
    }
});
