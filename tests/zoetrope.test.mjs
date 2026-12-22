import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Drive } from '../src/radio/wonders/drive.js';
import { places } from '../src/radio/wonders/carving.js';
import { random } from '../src/random.js';

const design = Array.from({ length: 16 }, (_, i) => Math.sin(i * 2.4));
const music = (i) => ({ level: 0.4, pulse: 0.5, justBeat: i % 16 === 0 });

test('the drum turns by one place for each flash while its figures are alive', () => {
  const drive = new Drive(random(5), design, false);
  const now = {};
  let blurred = 0,
    alive = 0,
    before = null;
  for (let i = 0; i < 30 * 70; i++) {
    drive.step(1 / 30, music(i), false);
    drive.read(0.5, now);
    assert.ok(now.width >= 0 && now.width <= 1 && Number.isFinite(now.angle));
    if (now.width > 0.95) blurred++;
    if (drive.flash === 1) {
      alive++;
      // Seen from outside every place stays where it is, give or take a nudge.
      if (before !== null) assert.ok(Math.abs(now.slid - before) < 0.25, `moved ${now.slid - before} places`);
      before = now.slid;
    } else before = null;
  }
  assert.ok(blurred > 30 && alive > 30 * 30);
  assert.equal(places, 13);
});

test('without music it runs down and stands, and it never spins for those who want calm', () => {
  const quiet = { level: 0, pulse: 0, justBeat: false };
  const drive = new Drive(random(5), design, false);
  for (let i = 0; i < 30 * 12; i++) drive.step(1 / 30, music(i), false);
  for (let i = 0; i < 30 * 30; i++) drive.step(1 / 30, quiet, false);
  assert.ok(drive.flow === 0);
  const calm = new Drive(random(5), design, true);
  const { angle } = calm;
  for (let i = 0; i < 300; i++) calm.step(1 / 30, music(i), false);
  assert.ok(calm.angle === angle && calm.open === false && calm.visit === 0);
});
