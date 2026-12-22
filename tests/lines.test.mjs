import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Knot, samples, wide } from '../src/radio/knot.js';
import { gallop, points, strides } from '../src/radio/horse.js';
import { intervals, interval } from '../src/radio/harmonograph.js';
import { cast, frames, names, samples as steps, sketchbook } from '../src/radio/harmonograph-figures.js';
import { finish } from '../src/gradual.js';

const still = (x, y, z) => [x, y, z];
const row = (knot, n, i) => [...knot.data.subarray(4 * (samples * n + i), 4 * (samples * n + i) + 4)];
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const longest = (line) => {
  let most = 0;
  const n = line.length / 3;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    most = Math.max(most, apart(line.subarray(3 * i, 3 * i + 3), line.subarray(3 * j, 3 * j + 3)));
  }
  return most;
};

test('the knot is one closed line whose two strands meet along the whole seam', () => {
  const knot = new Knot();
  for (const half of [1, 3, 5]) {
    knot.build({ half, open: 1, wire: 0, turn: still });
    assert.ok(longest(knot.line) < 0.12, `${half} half turns leave a gap`);
    knot.build({ half, open: 0, wire: 0, turn: still });
    assert.ok(longest(knot.line) < 0.12);
    // Zipped, a point and the one a lap later are the two halves of one band.
    for (let i = 0; i < samples / 2; i++) {
      const a = row(knot, 0, i),
        b = row(knot, 0, i + samples / 2);
      assert.ok(Math.abs(apart(a, b) - 2 * wide) < 1e-5);
      const seam = [0, 1, 2].map((k) => (a[k] + b[k]) / 2);
      assert.ok(Math.abs(Math.hypot(seam[0], seam[1]) - 1.78) < 1e-5 && Math.abs(seam[2]) < 1e-5);
    }
  }
});

test('the frame along the knot stays square and never jumps', () => {
  const knot = new Knot();
  knot.build({ half: 3, open: 1, wire: 0, turn: still });
  for (let i = 0; i < samples; i++) {
    const across = row(knot, 1, i),
      normal = row(knot, 2, i);
    const dot = across[0] * normal[0] + across[1] * normal[1] + across[2] * normal[2];
    assert.ok(Math.abs(dot) < 1e-5);
    assert.ok(Math.abs(Math.hypot(...across.slice(0, 3)) - 1) < 1e-5);
    assert.ok(apart(across, row(knot, 1, (i + 1) % samples)) < 0.2);
  }
});

test('the horse is one unbroken line in every phase of its gallop', () => {
  const poses = Array.from({ length: strides }, (_, i) => gallop(i / strides));
  for (const [i, line] of poses.entries()) {
    assert.equal(line.length, 3 * points);
    assert.ok(line.every(Number.isFinite) && longest(line) < 0.12);
    // The last pose runs on into the first.
    const next = poses[(i + 1) % strides];
    for (let k = 0; k < line.length; k++) assert.ok(Math.abs(line[k] - next[k]) < 0.6);
  }
});

test('the pendulums swing in the interval between the two loudest voices', () => {
  const seen = new Set();
  for (let low = 0; low < 12; low++)
    for (let high = low + 2; high < 12; high++) {
      const heard = new Float32Array(12).fill(0.1);
      heard[low] = 0.9;
      heard[high] = 0.7;
      const found = interval(heard);
      assert.equal(found, intervals[(high - low - 2) % intervals.length]);
      heard[low] = 0.7;
      heard[high] = 0.9;
      assert.equal(interval(heard), found);
      seen.add(found);
    }
  assert.equal(seen.size, intervals.length);
  assert.ok(intervals.includes(interval(new Float32Array(12))));
});

test('every figure is drawn with the same strokes in every phase', () => {
  const book = finish(sketchbook());
  assert.equal(book.length, 4 * steps * frames * names.length);
  assert.ok(book.every(Number.isFinite));
  for (const [f, name] of names.entries()) {
    const kinds = cast[name](0).map(([kind]) => kind);
    for (let k = 0; k < frames; k++) {
      assert.deepEqual(
        cast[name](k / frames).map(([kind]) => kind),
        kinds,
      );
      const at = 4 * steps * (f * frames + k),
        next = 4 * steps * (f * frames + ((k + 1) % frames));
      for (let i = 0; i < steps; i++) {
        // It fits its card, and the last picture runs on into the first.
        assert.ok(
          Math.abs(book[at + 4 * i]) < 1.4 && book[at + 4 * i + 1] > -0.3 && book[at + 4 * i + 1] < 1.8,
        );
        assert.ok(
          Math.hypot(book[at + 4 * i] - book[next + 4 * i], book[at + 4 * i + 1] - book[next + 4 * i + 1]) <
            0.5,
        );
        // Two points on one stroke are close together.
        if (i && book[at + 4 * i + 2] && book[at + 4 * i - 2])
          assert.ok(
            Math.hypot(book[at + 4 * i] - book[at + 4 * i - 4], book[at + 4 * i + 1] - book[at + 4 * i - 3]) <
              0.08,
          );
      }
    }
  }
});
