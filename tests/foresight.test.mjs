// The preview of the music: decoding it, getting ready, landing on time, and
// letting go when a promise is withdrawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeAhead } from '../src/audio.js';
import { Foresight, Suspense, horizon, windup } from '../src/radio/foresight.js';
import { random } from '../src/random.js';
import { silence } from '../src/audio.js';
import { programFor } from '../src/program.js';
import { music } from '../src/holidays/calendar.js';
import { models } from './load.mjs';

const moment = (at, extra) => ({ at, size: 80, turn: 1, theme: 1, times: 0, ...extra });
// Runs t seconds at 60 fps. `ahead(t)` lists what the player knows then.
function run(f, from, to, ahead, each = () => {}) {
  for (let i = Math.round(from * 60); i < to * 60; i++) {
    const t = i / 60;
    const known = ahead(t)?.map((x) => ({ ...x, until: x.at / 1000 - t }));
    f.step(t, { ahead: known });
    each(t, f);
  }
}

test('only fresh and well formed previews count', () => {
  const now = 1_800_000_000_000,
    row = [now + 4000, 70, 1, 3, 1];
  assert.deepEqual(decodeAhead([now - 900, 4, row], now), [{ at: now + 4000, size: 70, turn: 1, theme: 3, times: 1 }]);
  assert.deepEqual(decodeAhead([now, 4], now), []);
  for (const bad of [
    null,
    {},
    [now],
    [now - 6000, 4, row],
    [now, 4, row.slice(1)],
    [now, 4, [...row.slice(1), 'x']],
    [now, 4, row.map((x, i) => (i ? x : now + 90000))],
  ])
    assert.deepEqual(decodeAhead(bad, now), []);
});

test('without a preview every signal is exactly zero', () => {
  const f = new Foresight(3);
  run(f, 0, 20, () => undefined);
  assert.ok([...f.signal, ...f.manner].every((x) => x === 0));
  assert.equal(f.until, Infinity);
  assert.equal(f.struck, 0);
});

test('it gets ready, strikes once on the moment and rests', () => {
  for (let seed = 1; seed < 60; seed++) {
    const f = new Foresight(seed),
      hits = [];
    let struck = 0,
      steepest = 0,
      was = 0,
      early = 0;
    run(f, 0, 25, () => [moment(12000)], (t) => {
      if (f.struck > struck) hits.push(t);
      struck = f.struck;
      if (t < 12 - horizon) assert.equal(f.signal[0], 0);
      if (t < 11.95) early = Math.max(early, f.signal[1]);
      if (t < 12) steepest = Math.max(steepest, Math.abs(f.signal[0] - was));
      was = f.signal[0];
      if (Math.abs(t - 11.8) < 0.009) assert.ok(f.signal[0] > 0.7, `seed ${seed}: ${f.signal[0]}`);
    });
    assert.equal(hits.length, 1);
    assert.ok(Math.abs(hits[0] - 12) < 0.02);
    assert.equal(early, 0);
    assert.ok(steepest < 0.06, `seed ${seed}: ${steepest}`);
    assert.ok([0, 1, 3].every((i) => f.signal[i] < 0.01));
  }
});

test('a skip withdraws the promise without a stroke', () => {
  const f = new Foresight(5);
  run(f, 0, 14, (t) => (t < 11 ? [moment(12000)] : []));
  assert.equal(f.struck, 0);
  assert.equal(f.signal[1], 0);
  assert.ok(f.signal[0] < 0.02);
});

test('the same music comes back in the same manner, and larger', () => {
  const f = new Foresight(8),
    seen = [];
  const all = [moment(8000), moment(18000, { theme: 2 }), moment(28000, { times: 1 })];
  run(f, 0, 32, () => all, (t) => {
    if (f.struck > seen.length) seen.push({ force: f.force, shape: f.perform.shape, times: f.times });
  });
  assert.equal(seen.length, 3);
  assert.equal(seen[0].shape, seen[2].shape);
  assert.notEqual(seen[0].shape, seen[1].shape);
  assert.ok(seen[2].force > 1.1 * seen[0].force);
});

test('weak moments, silences and crowds are let pass', () => {
  const f = new Foresight(9);
  run(f, 0, 12, () => [moment(6000, { size: 10 }), moment(8000, { turn: -1 })]);
  assert.equal(f.struck, 0);
  run(f, 12, 30, () => [moment(20000), moment(21500), moment(26000)]);
  assert.equal(f.struck, 2);
});

test('every windup stays in bounds', () => {
  const rng = random(1);
  for (let i = 0; i < 2000; i++) {
    const [gather, coil, hush, reach] = windup(rng(), [rng(), 2 * rng() - 1, 1, rng()], 1);
    assert.ok(gather > -0.1 && gather < 1.1 && Math.abs(coil) < 1.1 && hush >= 0 && hush <= 1 && Math.abs(reach) < 1.1);
  }
});

test('a scene is kept from its windup until the moment has landed', () => {
  const s = new Suspense(),
    held = [];
  for (let t = 0; t < 30; t += 0.05) {
    // The player drops a moment from its list soon after it has passed.
    const until = 20 - t;
    if (s.holds(t, until > -1 ? [moment(20000, { until })] : [])) held.push(t);
  }
  assert.ok(Math.abs(held[0] - 13) < 0.1 && Math.abs(held.at(-1) - 23.6) < 0.1);
  assert.equal(held.length, Math.round((held.at(-1) - held[0]) / 0.05) + 1);
  const skipped = new Suspense();
  assert.ok(skipped.holds(1, [moment(5000, { until: 4 })]));
  assert.equal(skipped.holds(1.1, []), false);
  assert.equal(new Suspense().holds(5, undefined), false);
});

test('the set list waits for a moment and goes on after it, or at once when asked', () => {
  const { nets } = models;
  for (const lead of [5, 20]) {
    const list = programFor(music, 4, null, nets),
      suspense = new Suspense(),
      end = list.current.length,
      hit = end + lead;
    let left;
    for (let t = 0; left === undefined && t < end + 40; t += 1 / 30) {
      const ahead = hit - t > -1 ? [moment(hit * 1000, { until: hit - t })] : [];
      const sound = { ...silence, level: 0.5, beat: 0.9, ahead };
      if (list.advance(t, sound, true, suspense.holds(t, ahead))) left = t;
    }
    if (lead === 5) assert.ok(left > hit + 3.5 && left < hit + 4, `${left - hit}`);
    else assert.ok(left < end + 0.1);
  }
  const list = programFor(music, 4, null, nets);
  list.advance(5, silence);
  list.skip();
  assert.ok(list.advance(5.1, silence, true, true));
});
