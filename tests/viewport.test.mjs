import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viewport } from '../src/viewport.js';
import { crisp, rotation } from '../src/radio/catalog.js';
import { Resolution, CrossingResolution, Sharpness } from '../src/radio/resolution.js';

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

test('software playback adapts to a lower floor and upgrades only on a cut', () => {
  const budget = new Resolution(1600, 960);
  assert.equal(budget.limit, 1600);
  for (let i = 0; i < 170; i++) budget.sample(i / 15, budget.limit);
  assert.equal(budget.limit, 960);
  for (let i = 0; i < 550; i++) budget.sample(15 + i / 30, budget.limit);
  assert.equal(budget.limit, 960);
  assert.ok(budget.next());
  assert.equal(budget.limit, 1216);
  for (let visit = 0; visit < 4; visit++) {
    for (let i = 0; i < 550; i++) budget.sample(i / 30, budget.limit);
    budget.next();
  }
  assert.equal(budget.limit, 1600);
});

test('a slow pair changes only the next overlap, with no resize halfway through a transition', () => {
  const budget = new CrossingResolution();
  let t = 0;
  function run(serial, rate, count, width) {
    for (let i = 0; i < count; i++) assert.equal(budget.sample((t += 1 / rate), serial, 2560), width);
  }
  run(0, 12, 75, 2560);
  run(1, 21, 31, 2560);
  run(0, 30, 50, 2560);
  run(2, 16, 28, 2208);
  run(3, 15, 28, 1600);
  run(4, 15, 28, 1152);
  run(5, 15, 28, 896);
  run(6, 15, 28, 896);
  run(0, 30, 1, 2560);
  for (let i = 0; i < 6; i++) run(7 + i, 30, 41, 896);
  run(13, 30, 41, 992);
  run(0, 30, 1, 2560);
});
test('the overlap ignores first uploads, a sleep and one missed frame, even on a cold skip', () => {
  const budget = new CrossingResolution();
  for (let i = 0; i < 41; i++) {
    const t = i / 30 + (i > 0 ? 0.22 : 0) + (i > 13 ? 100 : 0) + (i > 18 ? 0.15 : 0);
    assert.equal(budget.sample(t, 1, 1920), 1920);
  }
  assert.equal(budget.sample(110, 2, 1920), 1920);
  for (let i = 1; i < 12; i++) assert.equal(budget.sample(110 + i / 12, 2, 1920), 1920);
  assert.equal(budget.sample(112, 3, 1920), 1920);
  assert.equal(budget.sample(113, 3, 640), 640);
});

function visit(sharp, name, rate, seconds = 12) {
  const start = (visit.time = (visit.time ?? 0) + 100);
  let dropped = 0;
  for (let i = 0; i <= rate * seconds; i++)
    dropped += Number(sharp.sample(name, start + i / rate, sharp.limit(name)));
  return dropped;
}
test('listed scenes are drawn at 4K under the 30 fps cap, from the first visit', () => {
  const sharp = new Sharpness(crisp);
  for (const name of crisp) {
    assert.ok(rotation.includes(name), name);
    assert.equal(sharp.limit(name), 3840);
    assert.equal(visit(sharp, name, 30), 0);
    assert.equal(sharp.limit(name), 3840);
  }
  for (const name of ['rings', 'mycelium', 'agate', 'prism', 'garden']) {
    assert.equal(sharp.limit(name), 2560);
    assert.equal(visit(sharp, name, 20), 0);
  }
});
test('a scene that falls behind at 4K steps down once and stays there', () => {
  const sharp = new Sharpness(['iris', 'nave']);
  assert.equal(visit(sharp, 'iris', 21), 1);
  assert.equal(sharp.limit('iris'), 2560);
  assert.equal(visit(sharp, 'iris', 30), 0);
  assert.equal(sharp.limit('iris'), 2560);
  assert.equal(sharp.limit('nave'), 3840);
});
test('one stall does not take the detail away', () => {
  const sharp = new Sharpness(['nave']);
  for (let i = 0; i < 300; i++) assert.ok(!sharp.sample('nave', 5000 + i / 30 + (i > 100 ? 0.2 : 0), 3840));
});
