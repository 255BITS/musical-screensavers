import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import { Swells } from '../src/radio/meter.js';
import { Leap, Melts, progress } from '../src/melt.js';

const dt = 1 / 30;
// Whether the camera leapt on each step along a path.
function leaps(path, distance = 6) {
  const leap = new Leap(),
    camera = new PerspectiveCamera(40, 16 / 9);
  return path.flatMap(([x, z, turn = 0, fov = 40], i) => {
    camera.position.set(x, 0, z);
    camera.rotation.y = turn;
    camera.fov = fov;
    return leap.see(camera, distance, i ? dt : 0) ? [i] : [];
  });
}

test('a melt begins and ends without a corner', () => {
  assert.deepEqual([progress(0, 1.1), progress(1.1, 1.1), progress(9, 1.1)], [0, 1, 1]);
  for (let i = 1; i < 33; i++) assert.ok(progress(i / 30, 1.1) - progress((i - 1) / 30, 1.1) < 0.05);
});

test('a cut of the camera is noticed once, and a fast move is not a cut', () => {
  const still = Array.from({ length: 12 }, () => [0, 6]);
  assert.deepEqual(leaps(still), []);
  assert.deepEqual(leaps([...still, ...still.map(() => [4, 3])]), [12]);
  assert.deepEqual(leaps([...still, ...still.map(() => [0, 6, 0.8])]), [12]);
  assert.deepEqual(leaps([...still, ...still.map(() => [0, 6, 0, 70])]), [12]);
  // A dash that gathers speed, however fast it gets.
  assert.deepEqual(leaps(Array.from({ length: 40 }, (_, i) => [0.012 * i * i, 6])), []);
  // The first picture of a scene comes from nowhere.
  assert.deepEqual(leaps([[40, 2]]), []);
});

test('held pictures are given back, all but one', () => {
  const melts = new Melts();
  let alive = 0;
  const make = () => (alive++, { setSize() {}, dispose: () => alive-- });
  const worlds = [{}, {}];
  // Two scenes at once, as in a transition.
  for (const world of worlds) melts.of(world).from = melts.take(16, 9, make);
  assert.equal(alive, 2);
  for (const world of worlds) melts.forget(world);
  assert.equal(alive, 1);
  // The next one allocates nothing.
  melts.of(worlds[0]).from = melts.take(16, 9, make);
  assert.equal(alive, 1);
  melts.forget(worlds[0]);
  melts.dispose();
  assert.equal(alive, 0);
});

test('the light of a hit swells and fades, and a roll does not make it flicker', () => {
  const s = new Swells(1),
    path = [];
  for (let i = 0; i < 90; i++) {
    s.step(dt, [i ? 0 : 1]);
    path.push(s.values[0]);
  }
  const top = Math.max(...path),
    at = path.indexOf(top) * dt;
  assert.ok(top > 0.6 && at >= 0.13 && at <= 0.35, `${top} ${at}`);
  assert.ok(path.every((x, i) => Math.abs(x - (path[i - 1] ?? 0)) < 0.2));
  assert.ok(path[Math.round((at + 0.5) / dt)] > 0.25 * top && path[89] < 0.03);
  // Eight notes a second: the light stays up instead of going on and off.
  let low = 1,
    high = 0;
  for (let i = 0; i < 90; i++) {
    s.step(dt, [i % 4 ? 0 : 1]);
    if (i > 30) [low, high] = [Math.min(low, s.values[0]), Math.max(high, s.values[0])];
  }
  assert.ok(high - low < 0.1, `${low} ${high}`);
});
