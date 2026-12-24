import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handwrite } from '../src/transport/cast/hand.js';
import { courses, grow, unpackVeins, veins } from '../src/radio/agate-growth.js';

const net = unpackVeins(new Uint8Array(readFileSync('models/growth-agate.bin')));
const pen = handwrite(["Don't Stop Believin' (Live", 'at the Greek Theatre)']);
const finite = (a) => a.every(Number.isFinite);

test('the vein network draws nine finite numbers for every point of a course', () => {
  const course = Array.from({ length: 50 }, (_, i) => [i / 100, Math.sin(i / 6) / 20, i / 50]);
  let k = 0;
  const made = grow(net, course, 3, () => Math.sin(++k * 7.1));
  assert.equal(made.length, 50);
  assert.ok(made.every((v) => v.length === 9 && finite(v)));
});

test('two rows of writing stay inside the near half of the tray', () => {
  for (const { line } of courses(pen, 0.05, [-0.9, -0.66]))
    for (const [x, y] of line) assert.ok(x > -1.72 && x < 0 && y < -0.45 && y > -0.95, `${x} ${y}`);
});

test('the writing comes out as a field and a flow, the same for the same seed', () => {
  const run = () => {
    const making = veins(net, pen, { high: 0.07, at: [0, -0.66], seed: 11 });
    let step;
    do step = making.next();
    while (!step.done);
    return step.value;
  };
  const a = run(),
    b = run();
  assert.equal(a.bands.length, 4 * a.w * a.h);
  assert.ok(finite(a.bands) && finite(a.flow));
  assert.deepEqual(a.flow, b.flow);
  // Some ink, and much more bath than ink.
  let ink = 0;
  for (let i = 0; i < a.w * a.h; i++) ink += a.bands[4 * i] < 0;
  assert.ok(ink > 1000 && ink < 0.2 * a.w * a.h);
  // The bath is pushed nowhere at the edge of what was worked out.
  for (let i = 0; i < a.w; i++) assert.equal(a.flow[4 * i], 0);
});
