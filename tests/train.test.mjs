import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trainMotion } from '../src/track.js';
import { railway } from '../src/railway.js';
import { models } from './load.mjs';
import { beat } from '../tools/music.mjs';

function air(t) {
  const { level, beat: pulse } = beat(t);
  return { level, pulse };
}

test('music eases into the train speed without frame-dependent travel or phase jumps', () => {
  const start = 8.109,
    duration = 31;
  const song = trainMotion(start, duration);
  const silent = trainMotion(start, duration);
  assert.equal(song.at(start), 0);
  let last = song.at(start);
  for (let n = 1; n <= 4096; n++) {
    const t = start + n / 120;
    const x = song.at(t);
    const speed = (x - last) * 120;
    assert.ok(speed > 1.02 && speed < 1.32);
    if (n % 4 === 0) {
      song.update(t, air(t));
      assert.ok(Math.abs(song.at(t) - x) < 1e-10);
    }
    last = x;
  }
  assert.ok(song.at(42.25) > silent.at(42.25) + 0.3);
  const delayed = trainMotion(start, duration);
  for (let n = 4; n <= 4096; n += 4) delayed.update(start + n / 120, air(start + n / 120));
  assert.ok(Math.abs(delayed.at(42.25) - song.at(42.25)) < 1e-10);
});

test('rounded browser time never repeats a train, wheel, headlight or snow position', () => {
  globalThis.MIDWINTER_QA = false;
  try {
    const w = railway(models, 713);
    const train = w.scene.getObjectByName('Midwinter Express');
    const wheels = [];
    train.traverse((o) => {
      if (o.name === 'Axle') wheels.push(o);
    });
    assert.equal(wheels.length, 15);
    const headlight = w.uniforms.localPos.value[0];
    const directions = new Set();
    let t = 0;
    for (const hz of [30, 60, 90, 120, 50, 24]) {
      const start = t;
      const duration = 30;
      w.begin(start, duration);
      w.animate(start, 16 / 9);
      const forward = Math.cos(train.rotation.y);
      directions.add(forward);
      const origin = train.position.x;
      let last = origin,
        lastFall = w.uniforms.drift.value.y,
        then = t;
      for (let i = 1; i <= hz * duration; i++) {
        t = start + Math.round((i * 10000) / hz) / 10000;
        w.animate(t, 16 / 9);
        const x = train.position.x;
        const velocity = (forward * (x - last)) / (t - then);
        assert.ok(velocity > 1.05 && velocity < 1.25, `${hz} Hz, frame ${i} at ${velocity}`);
        assert.ok(Math.abs(headlight.x - x - forward * 2.639) < 1e-8);
        for (const axle of wheels) {
          assert.ok(Math.abs(axle.rotation.z * axle.position.y + forward * (x - origin)) < 1e-8);
        }
        const fall = w.uniforms.drift.value.y;
        assert.ok(fall > lastFall && fall - lastFall < 1.3 * (t - then));
        lastFall = fall;
        last = x;
        then = t;
      }
      t += 0.0148;
    }
    assert.equal(directions.size, 2);
  } finally {
    delete globalThis.MIDWINTER_QA;
  }
});
