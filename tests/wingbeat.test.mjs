import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Flights, KINDS, STEPS, Wingbeats, angles, wingAxes } from '../src/radio/wingbeat.js';

const load = (path) => ({
  bytes: new Uint8Array(readFileSync(path + '.pgn')),
  record: JSON.parse(readFileSync(path + '.json')),
});
const model = load('models/gait/wings'),
  wings = new Wingbeats(model.bytes, model.record);
const seeds = [1, 2, 3, 11, 439];
const each = (fn) => {
  for (const kind of KINDS) for (const seed of seeds) fn(kind, wings.beat(kind, { seed }), seed);
};
const curve = (beat) => Array.from({ length: STEPS }, (_, k) => Array.from(beat.read(k / STEPS)));
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

test('the weights are small, recorded and run as in training', () => {
  for (const { bytes, record } of [
    model,
    load('models/flight/trick-flight-swift'),
    load('models/flight/trick-flight-insect'),
  ]) {
    assert.ok(bytes.length < 1.5e6);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256);
    assert.ok(record.sources.every((s) => s.licence && s.url));
  }
  const { row, cue, codes } = model.record.reference;
  const got = wings.net.run(row, row, 0, cue);
  codes.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-3, `code ${i}`));
});

test('the same seed gives the same beat and another seed another', () => {
  const other = new Wingbeats(model.bytes, model.record);
  each((kind, beat, seed) => assert.deepEqual(other.beat(kind, { seed }).block, beat.block));
  assert.notDeepEqual(wings.beat('dove', { seed: 1 }).block, wings.beat('dove', { seed: 2 }).block);
});

test('span and chord are unit vectors at right angles', () => {
  each((kind, beat) => {
    for (const row of curve(beat)) {
      const s = row.slice(0, 3),
        c = row.slice(3, 6);
      assert.ok(Math.abs(Math.hypot(...s) - 1) < 0.08 && Math.abs(Math.hypot(...c) - 1) < 0.08, kind);
      assert.ok(Math.abs(dot(s, c)) < 0.12, `${kind} ${dot(s, c)}`);
    }
  });
});

// What the recordings do, individual by individual (training/wings.md).
test('the downstroke goes down, and forward for a hummingbird', () => {
  for (const kind of KINDS) {
    const axis = kind === 'hummingbird' ? 0 : 2,
      way = kind === 'hummingbird' ? 1 : -1;
    const travel = seeds.map((seed) => {
      const beat = wings.beat(kind, { seed });
      return way * (beat.read(beat.share)[axis] - beat.read(0)[axis]);
    });
    assert.ok(Math.min(...travel) > 0.1 && mean(travel) > 0.5, `${kind} ${travel}`);
  }
});

test('the body is pushed up on the downstroke and falls on the upstroke', () => {
  for (const kind of KINDS) {
    const push = seeds.map((seed) => {
      const beat = wings.beat(kind, { seed }),
        rise = curve(beat).map((row) => row[7]),
        at = (k) => rise[(k + STEPS) % STEPS],
        acc = rise.map((_, k) => at(k + 1) - 2 * at(k) + at(k - 1)),
        s = Math.round(beat.share * STEPS);
      return mean(acc.slice(1, s)) - mean(acc.slice(s + 1, STEPS - 1));
    });
    assert.ok(mean(push) > 0, `${kind} ${mean(push)}`);
  }
});

test('the leading edge turns up on the upstroke', () => {
  for (const kind of KINDS) {
    const turned = seeds.map((seed) => {
      const beat = wings.beat(kind, { seed }),
        up = curve(beat).map((row) => row[5]),
        s = Math.round(beat.share * STEPS);
      return mean(up.slice(s)) - mean(up.slice(0, s));
    });
    // a hummingbird turns its wing over, so both strokes can show the same side
    assert.ok(mean(turned) > 0.05, `${kind} ${turned}`);
  }
});

test('doves and songbirds fold the wrist on the upstroke, insects have none', () => {
  each((kind, beat) => {
    const fold = curve(beat).map((row) => row[6]),
      s = Math.round(beat.share * STEPS);
    if (kind === 'dove' || kind === 'songbird')
      assert.ok(mean(fold.slice(1, s)) - mean(fold.slice(s)) > 0.05, kind);
    if (kind.endsWith('moth') || kind === 'butterfly') assert.ok(Math.min(...fold) > 0.97, kind);
  });
});

test('the angles turn a flat wing into the span and chord', () => {
  each((kind, beat) => {
    for (const k of [0, 7, 13, 22]) {
      const row = beat.read(k / STEPS),
        span = [row[0], row[1], row[2]],
        chord = [row[3], row[4], row[5]],
        { stroke, sweep, twist } = angles(span, chord);
      // turn the flat wing back: twist about y, then sweep, then stroke about x
      const about = ([x, y, z], t, s, a) => {
        const flat = [x * Math.cos(t) - z * Math.sin(t), y, x * Math.sin(t) + z * Math.cos(t)],
          swept = [
            flat[0] * Math.cos(s) + flat[1] * Math.sin(s),
            -flat[0] * Math.sin(s) + flat[1] * Math.cos(s),
            flat[2],
          ];
        return [
          swept[0],
          swept[1] * Math.cos(a) - swept[2] * Math.sin(a),
          swept[1] * Math.sin(a) + swept[2] * Math.cos(a),
        ];
      };
      const s = about([0, 1, 0], twist, sweep, stroke),
        c = about([1, 0, 0], twist, sweep, stroke);
      for (let i = 0; i < 3; i++) {
        assert.ok(Math.abs(s[i] - span[i]) < 0.02, `${kind} ${k} span ${s} ${span}`);
        assert.ok(Math.abs(c[i] - chord[i]) < 0.02, `${kind} ${k} chord ${c} ${chord}`);
      }
    }
  });
});

test('the two wings are mirror images in scene axes', () => {
  const pose = wings.flier({ kind: 'dove', seed: 4 }).pose(),
    right = wingAxes(pose, 1),
    left = wingAxes(pose, -1);
  for (const key of ['span', 'chord', 'normal']) {
    assert.ok(Math.abs(right[key][0] - left[key][0]) < 1e-9);
    assert.ok(Math.abs(right[key][1] - left[key][1]) < 1e-9);
    assert.ok(Math.abs(right[key][2] + left[key][2]) < 1e-9);
  }
  // a wing lying out to the right, leading edge ahead, faces up on both sides
  const flat = { span: [0, 1, 0], chord: [1, 0, 0] };
  assert.equal(wingAxes(flat, 1).normal[1], 1);
  assert.equal(wingAxes(flat, -1).normal[1], 1);
});

test('small wings beat faster, and no faster than a screen can show', () => {
  const dove = wings.beat('dove', { seed: 2 });
  assert.ok(wings.hz(dove) > 6 && wings.hz(dove) < 13, `${wings.hz(dove)}`);
  assert.ok(wings.hz(dove, 0.4) < wings.hz(dove, 0.2));
  assert.ok(wings.hz(wings.beat('hummingbird', { seed: 2 })) > 2.5 * wings.hz(dove));
  assert.equal(wings.flier({ kind: 'hummingbird' }).hz, 9);
  assert.equal(wings.flier({ kind: 'hummingbird', most: 100 }).hz > 20, true);
});

test('a flier beats at its rate, glides with spread wings and beats on without a jump', () => {
  for (const kind of KINDS) {
    const bird = wings.flier({ kind, seed: 5, phase: 0 }),
      dt = 1 / 60;
    let before = bird.pose(),
      beats = 0,
      steady = 0;
    for (let i = 0; i < 600; i++) {
      const glide = i > 200 && i < 400;
      if (i % 90 === 0) bird.fly(2, i % 3);
      const phase = bird.phase;
      bird.advance(dt, { glide });
      if (bird.phase < phase - 0.5) beats++;
      const now = bird.pose();
      const turn = Math.hypot(...now.span.map((v, k) => v - before.span[k]));
      assert.ok(Math.abs(now.rise - before.rise) < 0.2, `${kind} rise ${now.rise - before.rise}`);
      // a beat started or ended by a glide moves no faster than beating does
      if (i > 190 && i < 440) assert.ok(turn <= steady + 0.25, `${kind} ${turn} at ${i}`);
      else steady = Math.max(steady, turn);
      if (i > 330 && i < 400) {
        assert.equal(now.gliding, 1);
        assert.ok(Math.abs(now.stroke) < 0.6 && now.fold > 0.8, `${kind} ${now.stroke} ${now.fold}`);
        assert.equal(Math.abs(now.rise), 0);
      }
      before = now;
    }
    assert.ok(beats >= 40, `${kind} ${beats}`);
  }
});

test('a climbing bird beats harder, and there is no beat that was not recorded', () => {
  const dove = () => wings.flier({ kind: 'dove', seed: 1, most: 100 }),
    level = dove().fly(5, 0),
    climbing = dove().fly(5, 5),
    falling = dove().fly(5, -5);
  assert.ok(climbing.hz > level.hz * 1.1);
  assert.equal(falling.hz, level.hz);
  assert.throws(() => wings.beat('pterodactyl'));
});

test('a table for shaders holds the same beats', () => {
  const table = wings.table('dove', 8, { seed: 20 });
  assert.equal(table.data.length, STEPS * 24 * 4);
  assert.ok(table.data.every(Number.isFinite));
  const beat = wings.beat('dove', { seed: 23 }),
    row = beat.read(5 / STEPS),
    at = 4 * (STEPS * (3 * 3) + 5);
  assert.ok(Math.abs(table.data[at + 2] - row[2]) < 0.05);
  assert.equal(table.data[at + 3], Math.fround(row[6]));
});

test('a route goes on without jumps, the same for the same seed', () => {
  for (const name of ['swift', 'insect']) {
    const { bytes, record } = load('models/flight/trick-flight-' + name),
      air = new Flights(bytes, record);
    const route = air.route({ seed: 9, heading: 1, z: 30 }),
      twin = air.route({ seed: 9, heading: 1, z: 30 });
    const start = route.pose();
    assert.ok(Math.hypot(start.x, start.y) < 1e-6 && Math.abs(start.z - 30) < 1e-6);
    let before = start,
      banked = 0;
    for (let i = 0; i < 60 * 45; i++) {
      route.advance(1 / 60);
      twin.advance(1 / 60);
      const now = route.pose();
      const step = Math.hypot(now.x - before.x, now.y - before.y, now.z - before.z);
      assert.ok(step <= (Math.max(now.speed, before.speed) + 1) / 45, `${name} step ${step} at ${i}`);
      assert.ok(Math.abs(now.bank - before.bank) < 0.15, `${name} bank at ${i}`);
      assert.ok(Object.values(now).every(Number.isFinite));
      banked = Math.max(banked, Math.abs(now.bank));
      before = now;
    }
    assert.deepEqual(route.pose(), twin.pose());
    if (name === 'swift') assert.ok(banked > 0.2, `${banked}`);
  }
});
