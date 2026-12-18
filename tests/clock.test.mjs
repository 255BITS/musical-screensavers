import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animationClock, frameQueue, paperClock } from '../src/clock.js';

test('early first frame, repeated timestamps and resume cannot rewind or skip the show', () => {
  const sample = animationClock();
  assert.equal(sample(371.77), 0);
  assert.equal(sample(371.76), 0);
  assert.equal(sample(371.77), 0);
  assert.equal(sample(404.77), 0.033);
  assert.ok(Math.abs(sample(238871) - 0.033 - 1 / 30) < 1e-10);
  const restart = animationClock();
  assert.equal(restart(240941), 0);
});

test('normal animation time stays independent of the display refresh rate', () => {
  for (const hz of [24, 30, 50, 60, 90, 120]) {
    const sample = animationClock();
    let time = 0;
    for (let i = 0; i <= hz * 9; i++) time = sample(1038.7 + (1000 * i) / hz);
    assert.ok(Math.abs(time - 9) < 1e-9);
  }
});
test('recovery from a slow draw is bounded and keeps normal cadence afterwards', () => {
  const sample = animationClock();
  assert.equal(sample(0), 0);
  assert.equal(sample(139), 0.05);
  let prev = 0.05;
  for (let i = 1; i <= 60; i++) {
    const t = 139 + (i * 1000) / 30;
    const next = sample(t);
    assert.ok(next - prev > 1 / 30 - 0.000001 && next - prev < 1.101 / 30);
    assert.equal(sample(t), next);
    assert.equal(sample(t - 0.1), next);
    prev = next;
  }
  assert.ok(Math.abs(prev - 2.139) < 1e-9);
  const wake = sample(480000);
  assert.ok(wake - prev < 0.034);
  assert.ok(Math.abs(sample(480020) - wake - 0.02) < 1e-9);
});
test('two pending frames back off without blocking the browser or accumulating fences', () => {
  let create = 0,
    complete = 0,
    waits = 0;
  const freed = [];
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 7,
    TIMEOUT_EXPIRED: 8,
    fenceSync(type, flags) {
      assert.equal(type, 7);
      assert.equal(flags, 0);
      return ++create;
    },
    clientWaitSync(fence, flags, timeout) {
      waits++;
      assert.equal(flags, 0);
      assert.equal(timeout, 0);
      return fence > complete ? 8 : 9;
    },
    deleteSync(fence) {
      freed.push(fence);
    },
  };
  const queue = frameQueue(gl);
  const draw = () => {
    if (queue.ready()) queue.submitted();
  };
  draw();
  draw();
  assert.equal(waits, 0);
  for (let i = 0; i < 40; i++) draw();
  assert.equal(create, 2);
  assert.deepEqual(freed, []);
  for (let i = 0; i < 120; i++) {
    complete++;
    draw();
    draw();
    assert.equal(create - complete, 2);
    assert.equal(freed.at(-1), complete);
  }
  gl.fenceSync = () => null;
  complete += 2;
  draw();
  draw();
  draw();
  assert.equal(freed.length, 122);
  assert.equal(queue.ready(), true);
});

test('paper draws replay every note between captures on a scene-local clock', () => {
  const simulate = (times) => {
    const notes = [];
    const play = paperClock((dt, note, t) => {
      assert.equal(dt, 1 / 30);
      notes.push([Math.round(t * 30), note]);
    });
    for (const t of times) play(t, -1, t + 41, (u) => Math.round(u * 30));
    return notes;
  };
  const dense = simulate(Array.from({ length: 121 }, (_, i) => i / 30));
  assert.deepEqual(simulate([0, 1.45, 1.45, 4]), dense);
  assert.equal(dense.length, 120);
  assert.deepEqual(dense[0], [1, 1231]);
  assert.deepEqual(dense.at(-1), [120, 1350]);
  const notes = [];
  const show = paperClock((_, note) => notes.push(note));
  show(0, 1);
  show(45, 2);
  show(45, 3);
  assert.deepEqual(notes, [2, 2, 2, 2, 2]);
});
