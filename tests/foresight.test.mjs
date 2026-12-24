// The preview of the music: decoding it, getting ready, landing on time, and
// letting go when a promise is withdrawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeAhead } from '../src/audio.js';
import { Foresight, Suspense, horizon, staged, windup, early, swell } from '../src/radio/foresight.js';
import { names } from '../src/radio/catalog.js';
import { random } from '../src/random.js';
import { silence } from '../src/audio.js';
import { programFor } from '../src/program.js';
import { music } from '../src/holidays/calendar.js';
import { models } from './load.mjs';

const moment = (at, extra) => ({ at, size: 80, turn: 1, theme: 1, times: 0, ...extra });
const drop = (at, extra) => moment(at, { size: 15, turn: -1, theme: 9, ...extra });
const minor = (at, extra) => moment(at, { size: 15, theme: 8, ...extra });
// Runs t seconds at 60 fps. `ahead(t)` lists what the player knows then.
function run(f, from, to, ahead, each = () => {}) {
  for (let i = Math.round(from * 60); i < to * 60; i++) {
    const t = i / 60;
    const list = ahead(t),
      known = list?.map((x) => ({ ...x, until: x.at / 1000 - t }));
    if (list?.epoch !== undefined) known.epoch = list.epoch;
    f.step(t, { ahead: known });
    each(t, f);
  }
}

test('only fresh and well formed previews count', () => {
  const now = 1_800_000_000_000,
    row = [now + 4000, 70, 1, 3, 1];
  assert.deepEqual(decodeAhead([now - 900, 4, row], now), [{ at: now + 4000, size: 70, turn: 1, theme: 3, times: 1 }]);
  assert.deepEqual(decodeAhead([now, 4], now), []);
  // The number of the stream travels with the list, empty or not.
  assert.equal(decodeAhead([now - 900, 4, row], now).epoch, 4);
  assert.equal(decodeAhead([now, 7], now).epoch, 7);
  assert.equal(decodeAhead([now - 6000, 4, row], now).epoch, undefined);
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

test('it gets ready, swells once into the moment and rests', () => {
  for (let seed = 1; seed < 60; seed++) {
    const f = new Foresight(seed),
      hits = [];
    let struck = 0,
      steepest = 0,
      was = 0,
      before = 0,
      blow = 0,
      top = [0, 0],
      rise = 0;
    run(f, 0, 25, () => [moment(12000)], (t) => {
      if (f.struck > struck) hits.push(t);
      struck = f.struck;
      if (t < 12 - early - horizon) assert.equal(f.signal[0], 0);
      if (t < 12 - early - 0.02) before = Math.max(before, f.signal[1]);
      if (f.signal[1] > top[1]) top = [t, f.signal[1]];
      rise = Math.max(rise, Math.abs(f.signal[1] - blow));
      blow = f.signal[1];
      if (t < 12) steepest = Math.max(steepest, Math.abs(f.signal[0] - was));
      was = f.signal[0];
      if (Math.abs(t - 11.8) < 0.009) assert.ok(f.signal[0] > 0.7, `seed ${seed}: ${f.signal[0]}`);
    });
    assert.equal(hits.length, 1);
    // It begins a little before the beat and is largest a little after it.
    assert.ok(Math.abs(hits[0] - (12 - early)) < 0.02);
    assert.equal(before, 0);
    assert.ok(top[0] > 12.2 && top[0] < 12.4, `seed ${seed}: ${top}`);
    assert.ok(Math.abs(top[1] - f.force) < 0.05 * f.force);
    // No frame of it is a step: a tenth of the whole at most.
    assert.ok(rise < 0.1 * top[1], `seed ${seed}: ${rise}`);
    assert.ok(steepest < 0.06, `seed ${seed}: ${steepest}`);
    assert.ok([0, 1, 3].every((i) => f.signal[i] < 0.01));
  }
});

test('a blow swells for a quarter to half a second, and nowhere jumps', () => {
  let top = 0,
    at = 0;
  for (let i = 0; i <= 300; i++) {
    const age = i / 100;
    if (swell(age) > top) [top, at] = [swell(age), age];
    assert.ok(Math.abs(swell(age + 0.01) - swell(age)) < 0.05);
  }
  assert.equal(swell(0), 0);
  assert.ok(at >= 0.25 && at <= 0.5 && Math.abs(top - 1) < 0.01);
  assert.ok(swell(3) < 0.01);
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

const epoch = (n, list) => Object.assign(list, { epoch: n });

// The largest step between two frames of every level that is not a stroke.
function watch() {
  let was;
  const worst = { value: 0 };
  return {
    worst,
    see(_, f) {
      // The windup lets go within a stroke, fast and on purpose.
      const calm = f.age > 1 ? [f.signal[0], f.signal[2], ...f.manner.slice(0, 3)] : [0, 0, 0, 0, 0];
      const now = [f.pause[0], f.pause[1], f.pause[3], ...calm];
      if (was)
        worst.value = Math.max(worst.value, ...now.map((x, i) => (i > 2 && f.age < 1.02 ? 0 : Math.abs(x - was[i]))));
      was = now;
    },
  };
}

test('a new stream forgets the themes, counts and records of the old one', () => {
  const f = new Foresight(4),
    seen = [];
  const note = (t, f) => {
    if (f.struck > seen.length) seen.push({ shape: f.perform.shape, times: f.times, grand: f.grand });
  };
  run(f, 0, 9, () => epoch(1, [moment(8000, { size: 90 })]), note);
  run(f, 9, 19, () => epoch(1, [moment(18000, { size: 90 })]), note);
  // No number: the same song.
  run(f, 19, 29, () => [moment(28000, { size: 90 })], note);
  run(f, 29, 39, () => epoch(2, [moment(38000, { size: 62 })]), note);
  assert.deepEqual(seen.map((x) => x.times), [0, 1, 2, 0]);
  assert.equal(seen[0].shape, seen[2].shape);
  assert.notEqual(seen[0].shape, seen[3].shape);
  // 62 would be nothing beside 90.
  assert.equal(seen[3].grand, true);
});

test('a new stream withdraws what was promised, without a stroke or a jump', () => {
  const f = new Foresight(4),
    w = watch();
  run(f, 0, 16, (t) => (t < 9 ? epoch(1, [drop(7000), moment(12000)]) : epoch(2, [])), w.see);
  assert.equal(f.struck, 0);
  assert.equal(f.pause[2], 0);
  assert.ok(f.signal[0] < 0.01 && f.pause[1] === 0);
  assert.equal(f.grand, false);
  assert.ok(w.worst.value < 0.09, `${w.worst.value}`);
});

test('a passage always gets the same picture, and its neighbour another', () => {
  for (let seed = 1; seed < 80; seed++)
    for (const n of [2, 3, 7]) {
      const f = new Foresight(seed),
        picks = [];
      assert.equal(f.pick('koi', n), 0);
      const all = [moment(8000), moment(18000, { theme: 2 }), moment(28000, { times: 1 }), moment(38000, { theme: 2 })];
      run(f, 0, 40, () => all, (t, f) => {
        if (f.struck > picks.length) {
          picks.push(f.pick('koi', n));
          assert.equal(f.pick('koi', n), picks.at(-1));
          assert.ok(f.pick('domino', n) < n);
        }
      });
      assert.ok(picks.every((k) => Number.isInteger(k) && k >= 0 && k < n));
      assert.notEqual(picks[0], picks[1], `seed ${seed} n ${n}`);
      assert.deepEqual(picks.slice(2), picks.slice(0, 2));
      assert.equal(f.pick('koi', 1), 0);
    }
});

test('grand is rare: the largest, then only a larger one or its return', () => {
  const f = new Foresight(6),
    seen = [];
  const all = [
    moment(8000, { size: 59, theme: 1 }),
    moment(18000, { size: 70, theme: 2 }),
    moment(28000, { size: 69, theme: 3 }), // close, but new
    moment(38000, { size: 68, theme: 2 }), // the grand one returns
    moment(48000, { size: 60, theme: 2 }), // too far below
    moment(58000, { size: 80, theme: 4 }),
  ];
  run(f, 0, 62, () => all, (t, f) => {
    if (f.struck > seen.length) seen.push([f.grand, f.force]);
  });
  assert.deepEqual(seen.map((x) => x[0]), [false, true, false, true, false, true]);
  for (const [grand, force] of seen) assert.ok(force <= (grand ? 1.5 : 1.2), `${force}`);
  assert.ok(seen[3][1] > 1.2 && seen[5][1] > seen[2][1]);
});

test('a grand moment is announced, and taken back when withdrawn', () => {
  const f = new Foresight(6);
  run(f, 0, 2, () => [moment(9000, { size: 40 }), moment(20000, { size: 90, theme: 2 })]);
  assert.equal(f.grand, false);
  assert.ok(Math.abs(f.grandUntil - 18) < 0.1);
  run(f, 2, 6, () => [moment(9000, { size: 90 })]);
  assert.equal(f.grand, true);
  run(f, 6, 9, () => []);
  assert.equal(f.grand, false);
  assert.equal(f.grandUntil, Infinity);
});

test('a silence is heard coming, stands still and wakes into the drop', () => {
  const f = new Foresight(2),
    w = watch(),
    all = [drop(10000), moment(12500, { theme: 2 })];
  let woke = 0,
    stroke;
  run(f, 0, 20, () => all, (t, f) => {
    w.see(t, f);
    const [ebb, still, wake, nod] = f.pause;
    if (t < 8.4) assert.equal(ebb, 0);
    if (t < 10) assert.ok(still === 0 && Math.abs(f.quiet - (10 - t)) < 0.01);
    else assert.equal(f.quiet, Infinity);
    if (Math.abs(t - 9.5) < 0.009) assert.ok(ebb > 0.6 && ebb < 1, `${ebb}`);
    if (Math.abs(t - 10.25) < 0.009) assert.ok(still > 0.99 && ebb > 0.9);
    if (t > 11.2 && t < 12.49 - early) assert.ok(still === 1 && ebb < 0.01);
    if (t < 12.49 - early) assert.equal(wake, 0);
    if (wake > woke) [woke, stroke] = [wake, t];
    if (t > 13.6) assert.equal(still, 0);
    assert.equal(nod, 0);
  });
  assert.ok(woke > 0.8 && Math.abs(stroke - 12.78) < 0.1, `${woke} ${stroke}`);
  assert.equal(f.held, true);
  assert.ok(f.pause[2] < 0.001);
  assert.ok(w.worst.value < 0.09, `${w.worst.value}`);
});

test('a silence with nothing after it ends after five seconds, without a wake', () => {
  const f = new Foresight(2),
    w = watch();
  // The row of a drop-out leaves the list a second after it has passed.
  run(f, 0, 20, (t) => (t < 9 ? [drop(8000)] : []), (t, f) => {
    w.see(t, f);
    if (t > 8.3 && t < 12.9) assert.equal(f.pause[1], 1);
    if (t > 14.1) assert.equal(f.pause[1], 0);
    assert.equal(f.pause[2], 0);
  });
  assert.ok(w.worst.value < 0.09, `${w.worst.value}`);
});

test('an arrival 15% stronger out of a silence', () => {
  const force = (list) => {
    const f = new Foresight(2);
    let out;
    run(f, 0, 21, () => list, (t, f) => {
      if (f.struck && !out) out = [f.force, f.held];
    });
    return out;
  };
  const plain = force([moment(20000, { size: 50 })]);
  for (const list of [
    [drop(16000), moment(20000, { size: 50 })],
    [drop(17500), minor(18500), moment(20000, { size: 50 })],
  ]) {
    const [much, held] = force(list);
    assert.ok(held && Math.abs(much / plain[0] - 1.15) < 0.001);
  }
  for (const list of [
    [drop(14000), moment(20000, { size: 50 })],
    [drop(16000), minor(17000), moment(20000, { size: 50 })],
  ])
    assert.deepEqual(force(list), plain);
});

test('silences that are taken back relax, and small ones are ignored', () => {
  for (const after of [undefined, [], [drop(70000)]]) {
    const f = new Foresight(2),
      w = watch();
    run(f, 0, 14, (t) => (t < 9.3 ? [drop(10000)] : after), w.see);
    assert.deepEqual([...f.pause], [0, 0, 0, 0]);
    assert.ok(w.worst.value < 0.09, `${w.worst.value}`);
  }
  // Skipped, or switched to a game, in the middle of the stillness.
  for (const after of [undefined, epoch(2, [])]) {
    const f = new Foresight(2),
      w = watch();
    run(f, 0, 13, (t) => (t < 11 ? epoch(1, [drop(10000)]) : after), w.see);
    assert.deepEqual([...f.pause], [0, 0, 0, 0]);
    assert.ok(w.worst.value < 0.09, `${w.worst.value}`);
  }
  const f = new Foresight(2);
  run(f, 0, 14, () => [drop(10000, { size: 11 })], (t, f) => assert.ok(f.pause.every((x) => x === 0)));
});

test('a small arrival gets a small look up', () => {
  const f = new Foresight(2),
    w = watch();
  let most = 0;
  run(f, 0, 14, () => [minor(10000)], (t, f) => {
    w.see(t, f);
    if (t < 8.8) assert.equal(f.pause[3], 0);
    if (t > 10.35) assert.equal(f.pause[3], 0);
    most = Math.max(most, f.pause[3]);
    assert.equal(f.signal[0], 0);
  });
  assert.ok(most > 0.33 && most <= 0.3501, `${most}`);
  assert.ok(w.worst.value < 0.09);
  const skipped = new Foresight(2);
  run(skipped, 0, 12, (t) => (t < 9.6 ? [minor(10000)] : [minor(70000)]), w.see);
  assert.equal(skipped.pause[3], 0);
});

test('without a preview the silences are exactly zero', () => {
  const f = new Foresight(3);
  run(f, 0, 20, () => undefined, (t, f) => assert.ok(f.pause.every((x) => x === 0)));
  run(f, 20, 25, () => [], (t, f) => assert.ok(f.pause.every((x) => x === 0)));
  assert.deepEqual([f.quiet, f.grandUntil, f.held, f.grand, f.pick('a', 5)], [Infinity, Infinity, false, false, 0]);
});

test('every staged scene is in the catalog', () => {
  assert.equal(staged.size, 34);
  for (const name of staged) assert.ok(names.includes(name), name);
});
