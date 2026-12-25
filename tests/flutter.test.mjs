import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Approaches } from '../src/radio/approach.js';
import { Flutter } from '../src/radio/flutter.js';

const load = (name) => [
  new Uint8Array(readFileSync(`models/gait/${name}.pgn`)),
  JSON.parse(readFileSync(`models/gait/${name}.json`)),
];
const [bytes, record] = load('flutter'),
  air = new Flutter(bytes, record),
  landing = new Approaches(...load('homing'));
const all = (it) => {
  let step;
  do step = it.next();
  while (!step.done);
  return step.value;
};
const book = all(air.book(160));
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const fly = (options) => air.flight({ book, landing, wing: 0.2, ...options });

test('the weights are small, recorded and run as in training', () => {
  assert.ok(bytes.length < 1.5e6);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256);
  assert.ok(record.sources.every((s) => s.licence === 'CC0 1.0' && s.url));
  const { row, cue, codes } = record.reference,
    got = air.net.run(row, row, 0, cue);
  codes.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-3, `code ${i}`));
});

// What the recorded butterflies do: each downstroke throws them up, and by the
// next top of the wings that is spent.
test('every downstroke throws it up', () => {
  const quarters = [[], [], [], []];
  for (const s of book)
    for (let k = 0; k < s.steps; k++)
      quarters[Math.floor((4 * (k % (2 * s.half))) / (2 * s.half))].push(
        (s.p[3 * k + 5] - s.p[3 * k + 2]) / (s.t[k + 1] - s.t[k]),
      );
  const [first, , third, last] = quarters.map(mean);
  assert.ok(third - first > 0.6, `${first} to ${third}`);
  assert.ok(last < third);
  assert.ok(book.some((s) => s.glides.some(Boolean)) && !book.every((s) => s.glides.some(Boolean)));
});

test('the same seed flies the same way and another seed another', () => {
  const way = (seed) => {
    const f = fly({ seed });
    f.goal = [3, 2, 1];
    for (let i = 0; i < 90; i++) f.advance(1 / 30);
    return f.p;
  };
  assert.deepEqual(way(4), way(4));
  assert.notDeepEqual(way(4), way(5));
});

test('it gets about without a leap, nose first and in bounds', () => {
  for (const seed of [1, 2, 3]) {
    const f = fly({ seed, at: [0, 2, 0], danger: (x, y) => Math.max(0, 0.5 - y) + Math.max(0, y - 4) }),
      goals = [
        [4, 2, 2],
        [-3, 3, 1],
        [1, 1.5, -3],
      ];
    let n = 0,
      last = null;
    const nose = [],
      heights = [];
    f.goal = goals[0];
    for (let i = 0; i < 60 * 60; i++) {
      const p = [...f.p];
      f.advance(1 / 60);
      const v = f.p.map((c, k) => (c - p[k]) * 60),
        speed = Math.hypot(...v);
      assert.ok(speed < 5 * f.unit, `${speed / f.unit} at ${i}`);
      if (last) assert.ok(Math.hypot(...v.map((c, k) => c - last[k])) < 1.6 * f.unit, `jerk at ${i}`);
      last = v;
      if (speed > 0.3) {
        const c = Math.cos(f.pitch);
        nose.push(
          (v[0] * Math.cos(f.yaw) * c + v[1] * Math.sin(f.pitch) - v[2] * Math.sin(f.yaw) * c) / speed,
        );
      }
      heights.push(f.p[1]);
      if (Math.hypot(...f.goal.map((c, k) => c - f.p[k])) < 0.6 * f.unit) f.goal = goals[++n % 3];
    }
    assert.ok(n >= 6, `${n} goals`);
    assert.ok(mean(nose) > 0.7, `nose ${mean(nose)}`);
    assert.ok(Math.min(...heights) > 0 && Math.max(...heights) < 4.7);
  }
});

test('it comes down on its flower, shuts its wings, spreads them and leaves', () => {
  const f = fly({ seed: 9, at: [2, 2, 0] });
  f.sit([0, 0.5, 0], 0);
  let i = 0;
  while (f.sat < 0 && i++ < 60 * 20) f.advance(1 / 60);
  assert.ok(f.sat >= 0, 'never landed');
  assert.deepEqual(f.p, [0, 0.5, 0]);
  let wide = 0;
  for (let k = 0; k < 60 * 5; k++) {
    f.advance(1 / 60);
    if (k > 60) assert.equal(f.phase, 0);
    wide = Math.max(wide, f.open);
  }
  assert.ok(wide > 0.8);
  f.leave([3, 3, 0]);
  for (let k = 0; k < 60 * 4; k++) f.advance(1 / 60);
  assert.ok(f.sat < 0 && f.p[1] > 1);
});

test('it comes in over the flowers around its own', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const f = fly({ seed, at: [2.5, 1.2, 0] });
    f.sit([0, 0.5, 0], 0, 0, 0.4);
    let v = null;
    for (let i = 0; f.sat < 0 && i < 60 * 20; i++) {
      const p = [...f.p],
        landing = Boolean(f.part?.run) && f.t > 0.4;
      f.advance(1 / 60);
      const now = f.p.map((c, k) => (c - p[k]) * 60);
      if (v && f.sat < 0)
        assert.ok(Math.hypot(...now.map((c, k) => c - v[k])) < 1.6 * f.unit, `jerk ${seed} ${i}`);
      v = now;
      const left = Math.hypot(f.p[0], f.p[2]);
      if (landing && f.sat < 0 && left > 0.3) assert.ok(f.p[1] > 0.7, `${f.p[1]} at ${left}`);
    }
    assert.ok(f.sat >= 0, 'never landed');
  }
});

test('thinking ahead spares it the choice, and it still flies on without a leap', () => {
  const f = fly({ seed: 3, at: [0, 2, 0], danger: (x, y) => Math.max(0, 0.5 - y) }),
    choose = f.choose.bind(f);
  let thinking = false,
    late = 0,
    n = 0,
    v = null;
  f.choose = (...a) => ((late += !thinking), choose(...a));
  f.goal = [3, 2.5, 0];
  for (let i = 0; i < 60 * 30; i++) {
    const p = [...f.p];
    f.advance(1 / 60);
    const now = f.p.map((c, k) => (c - p[k]) * 60);
    if (v) assert.ok(Math.hypot(...now.map((c, k) => c - v[k])) < 1.6 * f.unit, `jerk at ${i}`);
    v = now;
    thinking = true;
    if (f.due < 1) assert.ok(f.think());
    thinking = false;
    if (Math.hypot(...f.goal.map((c, k) => c - f.p[k])) < 0.6 * f.unit) f.goal = [++n % 2 ? -3 : 3, 2.5, 0];
  }
  assert.ok(n > 3, `${n} goals`);
  assert.equal(late, 1); // only the very first
});
