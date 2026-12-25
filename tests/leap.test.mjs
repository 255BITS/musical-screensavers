import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { EVENTS, Leaps } from '../src/radio/leap.js';
import { Locomotion } from '../src/radio/locomotion.js';
import { world } from '../src/world.js';
import { models } from './load.mjs';

const load = (name) => [
  new Uint8Array(readFileSync(`models/gait/${name}.pgn`)),
  JSON.parse(readFileSync(`models/gait/${name}.json`)),
];
const [bytes, record] = load('leap'),
  leaps = new Leaps(bytes, record),
  horses = new Locomotion(...load('gait'));
const seeds = [1, 2, 439];
const each = (fn) => {
  for (const animal of leaps.animals)
    for (const seed of seeds) fn(leaps.leaper({ animal, seed, withers: 2 }), animal);
};
const many = (n) => Array.from({ length: n + 1 }, (_, k) => k / n);
const poseNumbers = (p) => [
  p.front,
  p.rear,
  p.pitch,
  p.bend,
  ...p.head,
  ...p.legs.flatMap((l) => [l.x, l.y, ...l.knee]),
];

test('the leap weights are small, recorded and run as in training', () => {
  assert.ok(bytes.length < 1.5e6);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256);
  assert.ok(record.sources.every((s) => s.licence && s.url && s.changes));
  const { row, cue, codes } = record.reference;
  const got = leaps.net.run(row, row, 0, cue);
  codes.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-3, `code ${i}`));
});

test('a leap leaves the ground, flies and lands fore feet first', () => {
  each((jump, animal) => {
    const down = (p) => jump.pose(p).legs.map((l) => l.down);
    for (const p of [0, 1])
      assert.ok(down(p).some(Boolean), `${animal} has a paw on the ground at ${p}: ${down(p)}`);
    assert.deepEqual(down(EVENTS.apex), [false, false, false, false], animal);
    const first = [1, 3, 0, 2].map((leg) => {
      for (let p = EVENTS.apex; p <= 1; p += 1 / 62) if (jump.pose(p).legs[leg].down) return p;
      return 2;
    });
    assert.ok(Math.min(first[0], first[1]) < Math.min(first[2], first[3]), `${animal}: ${first}`);
  });
});

test('every part moves without a jump from crouch to recovery, and stays above the ground', () => {
  each((jump, animal) => {
    let before = null;
    for (const p of many(600)) {
      const pose = jump.pose(p),
        now = poseNumbers(pose);
      assert.ok(now.every(Number.isFinite), `${animal} at ${p}`);
      for (const leg of pose.legs) assert.ok(leg.y >= -1e-6, `${animal} paw under ground at ${p}`);
      if (before)
        now.forEach((v, i) =>
          assert.ok(Math.abs(v - before[i]) < 0.16, `${animal} ${i} at ${p}: ${v - before[i]}`),
        );
      before = now;
    }
  });
});

test('a planted paw stays where it is on the ground', () => {
  each((jump, animal) => {
    let planted = 0;
    let before = jump.pose(0);
    for (const p of many(600).slice(1)) {
      const now = jump.pose(p),
        moved = jump.covered(p) / 2 - jump.covered(p - 1 / 600) / 2;
      now.legs.forEach((leg, i) => {
        if (!leg.down || !before.legs[i].down) return;
        assert.ok(Math.abs(before.legs[i].x - leg.x - moved) < 1e-6, `${animal} leg ${i} slid at ${p}`);
        planted++;
      });
      before = now;
    }
    assert.ok(planted > 200, `${animal}: ${planted}`);
  });
});

test('progress goes with the ground covered and never back', () => {
  const jump = leaps.leaper({ animal: 'deer', withers: 1.5, length: 3, height: 0.7 });
  assert.ok(Math.abs(jump.length / 1.5 - 3) < 0.05, `${jump.length}`);
  assert.ok(Math.abs(jump.height / 1.5 - record.animals.deer.height[1]) < 0.1 || jump.height / 1.5 === 0.7);
  let last = 0;
  for (const d of [0.3, 0, -2, NaN, 1, 0.01, 4, 50]) {
    const p = jump.advance(d);
    assert.ok(p >= last && p <= 1);
    last = p;
  }
  assert.equal(last, 1);
  assert.ok(Math.abs(jump.covered(jump.progressAt(jump.total / 2)) - jump.total / 2) < 1e-6);
});

test('a leap joins a stride at both ends', () => {
  const horse = horses.walker({ gait: 'gallop', seed: 4, withers: 2 });
  horse.advance(3.1);
  const from = horse.pose(),
    jump = leaps.leaper({ animal: 'horse', seed: 2, withers: 2 }),
    start = jump.pose(0, { from });
  start.legs.forEach((l, i) =>
    assert.ok(Math.abs(l.x - from.legs[i].x) < 1e-9 && Math.abs(l.y - from.legs[i].y) < 1e-9),
  );
  assert.ok(Math.abs(start.rise - from.rise) < 1e-9);
  jump.handOver(horse);
  horse.advance(jump.covered(1) - jump.covered(0.8));
  const to = horse.pose(),
    end = jump.pose(1, { to });
  end.legs.forEach((l, i) =>
    assert.ok(Math.abs(l.x - to.legs[i].x) < 1e-9 && Math.abs(l.y - to.legs[i].y) < 1e-9),
  );
});

test('a world offers leaps and unknown animals are refused', () => {
  const w = world(models, { seed: 3 });
  assert.equal(w.gaits.leaper({ animal: 'stag', withers: 2 }).pose(0.5).gait, 'leap');
  assert.throws(() => w.gaits.leaper({ animal: 'elephant' }), /No recorded leap/);
});
