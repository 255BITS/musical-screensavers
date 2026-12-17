import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viewport } from '../src/viewport.js';
import { Resolution } from '../src/radio/resolution.js';

test('Steam BrowserView can start almost invisible', () => {
  for (const [w, h] of [
    [0, 0],
    [1, 1],
    [30, 870],
  ]) {
    assert.deepEqual(viewport(2560, w, h, 2.56), [2560, 1440]);
  }
});
test('bounds Steam scale and follows real display aspect', () => {
  assert.deepEqual(viewport(2560, 1500, 845, 2.55999994), [2560, 1442]);
  assert.deepEqual(viewport(2560, 1280, 800, 1), [1280, 800]);
  assert.deepEqual(viewport(2560, 3840, 2160, 1), [2560, 1440]);
});
test('the gallery keeps full resolution at 30 Hz and ignores isolated stalls', () => {
  const resolution = new Resolution();
  for (let i = 0; i < 600; i++) {
    const t = i / 30 + (i >= 89 ? 0.15 : 0);
    assert.ok(!resolution.sample(t, 2560));
  }
  assert.ok(!resolution.next());
  assert.equal(resolution.limit, 2560);
});
test('sustained frame loss lowers resolution, with recovery on a later cut only', () => {
  const r = new Resolution();
  function play(rate, seconds, pixels) {
    let changes = 0;
    for (let i = 0; i <= rate * seconds; i++)
      changes += Number(r.sample(i / rate, Math.min(r.limit, pixels)));
    return changes;
  }
  assert.equal(play(23, 3, 1920), 1);
  assert.equal(r.limit, 1536);
  assert.ok(!r.next());
  assert.equal(play(15, 12, 1920), 1);
  assert.equal(r.limit, 1280);
  assert.ok(!r.next());
  assert.equal(play(30, 9, 1920), 0);
  assert.ok(!r.next());
  assert.equal(play(30, 16, 1920), 0);
  assert.equal(r.limit, 1280);
  assert.ok(r.next());
  assert.equal(r.limit, 1600);
  const low = new Resolution();
  for (let i = 0; i < 200; i++) assert.ok(!low.sample(i / 13, 960));
  assert.equal(low.limit, 2560);
});
test('one sleep does not cut the pixel budget, but sustained 15 Hz still does', () => {
  const r = new Resolution();
  for (let i = 0; i <= 60; i++) assert.ok(!r.sample(i / 30, 2560));
  for (let i = 0; i <= 85; i++) assert.ok(!r.sample(2000 + i / 30, 2560));
  assert.equal(r.limit, 2560);
  r.next();
  for (let i = 0; i <= 40; i++) r.sample(2004 + i / 15, Math.min(2560, r.limit));
  assert.equal(r.limit, 1728);
});
