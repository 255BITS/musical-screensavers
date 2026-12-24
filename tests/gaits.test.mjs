import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { models } from './load.mjs';
import { world } from '../src/world.js';
import { Travel } from '../src/radio/locomotion.js';

const dt = 1 / 30;

test('every pair in models/gait is offered under its name', () => {
  const names = readdirSync('models/gait')
    .filter((f) => /\.(pgn|bin)$/.test(f))
    .map((f) => f.slice(0, -4));
  assert.deepEqual(Object.keys(models.gaits).sort(), names.sort());
  assert.ok(models.gaits.gait.bytes.length > 1000 && models.gaits.gait.record.speeds);
});

test('a world has gaits from the start and paints no creature until asked', () => {
  const w = world(models, { seed: 3 });
  assert.equal(w.gaits.pending, false);
  const horse = w.gaits.walker({ withers: 2 }),
    fish = w.gaits.swimmer({ length: 0.5 }),
    other = w.gaits.walker({ withers: 2 });
  horse.go('trot');
  assert.equal(horse.painted, null);
  assert.equal(horse.pose().gait, 'trot');
  assert.equal(w.gaits.pending, true);
  assert.equal(w.gaits.paint(), true);
  assert.equal(w.gaits.pending, false);
  assert.ok(other.painted && fish.painted);
  assert.notDeepEqual(other.pose().legs, w.gaits.walker({ withers: 2 }).pose().legs);
  fish.advance(0.3);
  assert.ok(Number.isFinite(fish.y(0.9)));
});

// A creature walking round a circle, nose first.
function round(trail, from, frames, way = 1) {
  let walked = 0;
  for (let k = from; k < from + frames; k++) {
    const a = way * k * dt * 0.5;
    trail.move([5 * Math.cos(a), 0.2 * Math.sin(9 * a), 5 * Math.sin(a)], dt);
    walked += trail.distance;
  }
  return walked;
}

test('a speed in scene units picks the gait', () => {
  const w = world(models, { seed: 3 });
  assert.equal(w.gaits.gaitFor(1.6 * 2, 1.36 * 2)[0], 'walk');
  assert.equal(w.gaits.gaitFor(14 * 2, 1.36 * 2)[0], 'gallop');
});

test('travel heads where the place goes and counts the ground covered', () => {
  const trail = new Travel({ size: 1 });
  trail.move([5, 0, 0], dt);
  const walked = round(trail, 1, 300);
  assert.ok(Math.abs(walked / (5 * 0.5 * 300 * dt) - 1) < 0.02, `${walked}`);
  assert.ok(Math.abs(trail.speed - 2.5) < 0.05);
  const a = 300 * dt * 0.5,
    nose = [Math.cos(trail.heading), -Math.sin(trail.heading)];
  assert.ok(nose[0] * -Math.sin(a) + nose[1] * Math.cos(a) > 0.99);
});

test('travel never snaps, on a turn about, a teleport or a respawn', () => {
  const trail = new Travel({ size: 1, turn: 2 });
  let x = 0;
  const step = (to) => {
    const was = trail.heading;
    trail.move([to, 0, 0], dt);
    assert.ok(Math.abs(trail.heading - was) <= 2 * dt + 1e-9, `turned ${trail.heading - was}`);
  };
  trail.move([0, 0, 0], dt);
  for (let k = 0; k < 30; k++) step((x += 0.05));
  for (let k = 0; k < 120; k++) {
    step((x -= 0.05));
    // still facing the old way: no strides for going backward
    if (Math.cos(trail.heading) > 0) assert.equal(trail.distance, 0);
  }
  assert.ok(Math.cos(trail.heading) < -0.99);
  step((x += 400));
  assert.ok(trail.jumped && trail.distance === 0 && trail.speed < 2);
  for (let k = 0; k < 30; k++) step((x += 0.05));
  trail.move([x, 0, 0], 0);
  assert.equal(trail.distance, 0);
});

test('a respawn out of sight may start on a new heading; water has pitch', () => {
  const trail = new Travel({ plane: 'xyz' });
  trail.reset([0, 0, 0], Math.PI);
  trail.move([-0.05, 0.05, 0], dt);
  assert.ok(Math.abs(trail.pitch - 2.5 * dt) < 1e-9 && trail.distance > 0);
  trail.reset([0, 0, 0]);
  trail.move([0, 0, -0.05], dt);
  assert.ok(Math.abs(trail.heading - Math.PI / 2) < 1e-9 && Math.abs(trail.distance - 0.05) < 1e-9);
  const flat = new Travel({ plane: 'xy' });
  flat.move([0, 0], dt);
  flat.move([0, 0.05], dt);
  assert.ok(Math.abs(flat.heading - Math.PI / 2) < 1e-9);
});
