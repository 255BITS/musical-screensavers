import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Steps } from '../src/radio/dancer.js';
import { world } from '../src/world.js';
import { models } from './load.mjs';

const bytes = new Uint8Array(readFileSync('models/gait/step.pgn')),
  record = JSON.parse(readFileSync('models/gait/step.json')),
  steps = new Steps(bytes, record);
const LEG = 1.1;
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Paths a scene might take, 1/60 s apart: forward, backward, sideways, a turn
// on the spot and a waltz (turning partners going round a circle).
const paths = {
  forward: (t) => [0, 0.8 * t, 0],
  backward: (t) => [0, -0.6 * t, 0],
  sideways: (t) => [0.5 * t, 0, 0],
  spin: (t) => [0, 0, 1.5 * t],
  waltz: (t) => [
    3 * Math.cos(0.15 * t) + 0.35 * Math.cos(1.8 * t),
    3 * Math.sin(0.15 * t) + 0.35 * Math.sin(1.8 * t),
    -1.8 * t,
  ],
};

function walk(name, style, seed, frames, see) {
  const dancer = steps.dancer({ leg: LEG, style, seed });
  for (let k = 0; k < frames; k++) {
    const [x, z, h] = paths[name](k / 60);
    dancer.move(x, z, h);
    see(dancer.pose(), k, dancer);
  }
}
const each = (fn) => {
  for (const style of Object.keys(record.styles)) for (const name of Object.keys(paths)) fn(name, style);
};

test('the step weights are small, recorded and run as in training', () => {
  assert.ok(bytes.length < 1.5e6);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256);
  assert.ok(record.sources.every((s) => s.licence && s.url && s.changes));
  const { row, cue, codes } = record.reference;
  const got = steps.net.run(row, row, 0, cue);
  codes.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-3, `code ${i}`));
});

test('a planted foot does not move and the legs keep their length', () => {
  const { thigh, shin } = record.body;
  each((name, style) => {
    let before = null,
      planted = 0,
      changes = 0;
    walk(name, style, 7, 900, (pose, k) => {
      pose.legs.forEach((leg, i) => {
        for (const point of [leg.hip, leg.knee, leg.ankle, leg.toe]) assert.ok(point.every(Number.isFinite));
        assert.ok(leg.toe[1] >= -1e-9 && leg.ankle[1] >= -1e-9, `${style} ${name} under the floor at ${k}`);
        assert.ok(Math.abs(apart(leg.hip, leg.knee) - thigh * LEG) < 1e-6);
        assert.ok(apart(leg.knee, leg.ankle) < (shin + 0.12) * LEG, `${style} ${name} stretched at ${k}`);
        const was = before?.legs[i];
        if (was && leg.down && was.down) {
          const middle = (l) => [(l.ankle[0] + l.toe[0]) / 2, 0, (l.ankle[2] + l.toe[2]) / 2];
          assert.ok(apart(middle(leg), middle(was)) < 1e-6, `${style} ${name} foot ${i} slid at ${k}`);
          planted++;
        }
      });
      if (before && before.swing !== pose.swing) changes++;
      before = pose;
    });
    assert.ok(changes > 6, `${style} ${name}: ${changes} steps`);
    assert.ok(planted > 400, `${style} ${name}: ${planted}`);
  });
});

test('nothing jumps from one frame to the next', () => {
  each((name, style) => {
    let before = null;
    walk(name, style, 3, 900, (pose, k) => {
      const now = pose.legs.flatMap((l) => [l.knee, l.ankle, l.toe]);
      if (before)
        now.forEach((p, i) =>
          assert.ok(
            apart(p, before[i]) < 0.14 * LEG,
            `${style} ${name} point ${i} at ${k}: ${apart(p, before[i])}`,
          ),
        );
      before = now;
    });
  });
});

test('a dancer who stands does not step', () => {
  const dancer = steps.dancer({ leg: LEG });
  dancer.move(1, 2, 0.5);
  const first = dancer.pose();
  for (let k = 0; k < 100; k++) dancer.move(1, 2, 0.5);
  assert.deepEqual(dancer.pose(), first);
  dancer.move(9, 2, 0.5); // carried off: set down again, feet together
  assert.ok(dancer.pose().legs.every((l) => l.down && Math.abs(l.ankle[0] - 9) < LEG));
});

test('a world offers dancers', () => {
  const w = world(models, { seed: 3 }),
    dancer = w.gaits.dancer({ leg: 2, style: 'toes' });
  dancer.move(0, 0, 0).move(0, 0.3, 0);
  assert.ok(dancer.pose().pelvis.y > 1.5);
  assert.throws(() => w.gaits.dancer({ style: 'tango' }), /No recorded steps/);
});

// Shin to shin, sampled along both.
function nearest(a, b) {
  const along = (leg, u) => leg.knee.map((v, k) => v + (leg.ankle[k] - v) * u);
  let least = Infinity;
  for (let i = 0; i <= 6; i++)
    for (let j = 0; j <= 6; j++) least = Math.min(least, apart(along(a, i / 6), along(b, j / 6)));
  return least;
}

test('the shins hardly ever pass through each other', () => {
  each((name, style) => {
    let touching = 0;
    walk(name, style, 7, 900, ({ legs }) => (touching += nearest(...legs) < 0.05 * LEG));
    // a shin is about a twentieth of a leg thick on either side of its bone
    assert.ok(touching < 900 * 0.03, `${style} ${name}: ${touching} frames of 900`);
  });
});
