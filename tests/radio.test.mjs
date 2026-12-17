import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beat } from '../tools/music.mjs';
import { models } from './load.mjs';
import { random } from '../src/random.js';
import { silence } from '../src/audio.js';
import { infer } from '../src/particle.js';
import { programFor } from '../src/program.js';
import { music } from '../src/holidays/calendar.js';
import { Movement, musicalPose } from '../src/holidays/direction.js';
import { pieces, names, families, fields, radioModels } from '../src/radio/catalog.js';
import { shows } from '../src/radio/index.js';
import { sketches } from '../src/radio/sketches.js';
import { Spectrum } from '../src/radio/meter.js';
import { poseArms } from '../src/radio/octopus.js';
import { Phrase } from '../src/score.js';
import { Table, radius, bumper, width, depth } from '../src/radio/table.js';

const { nets } = models;
const list = (seed) => programFor(music, seed, null, nets);

test('each musical piece has a director and a unique trio of parallel fields on both renderers', () => {
  assert.equal(names.length, 36);
  assert.equal(families.length, 4);
  assert.equal(fields.length, 18);
  assert.equal(new Set(names.map((name) => pieces[name].slice(1).sort().join('/'))).size, names.length);
  for (const map of [shows, sketches]) assert.deepEqual(Object.keys(map).sort(), [...names].sort());
  for (const name of names) assert.equal(new Set(pieces[name].slice(1)).size, 3, name);
  const hashes = new Set();
  for (const name of radioModels) {
    assert.equal(nets[name].outputs, fields.includes(name) ? 8 : 12, name);
    hashes.add(JSON.parse(readFileSync('models/' + name + '.json')).sha256);
  }
  assert.equal(hashes.size, radioModels.length);
});

test('deferred networks decode once on first access, and keep their full context', () => {
  const data = {};
  for (const name of ['orrery', 'orbit'])
    data[name] = readFileSync('models/' + name + '.pgn').toString('base64');
  const { nets: deferred } = infer(data);
  assert.deepEqual(Object.keys(deferred), Object.keys(data));
  const a = deferred.orrery;
  assert.equal(a, deferred.orrery);
  assert.deepEqual(a.context, nets.orrery.context);
  assert.equal(a.evaluations, a.count);
  assert.equal(deferred.orbit.evaluations, 0);
  const one = infer({ frost: readFileSync('models/frost.pgn').toString('base64') });
  assert.equal(one.nets.frost.evaluations, 0);
  assert.equal(one.frost, one.frost);
  assert.equal(one.nets.frost.evaluations, one.nets.frost.count);
  assert.doesNotThrow(() => infer({ unloaded: '' }));
  assert.throws(() => infer({ unloaded: '' }).nets.unloaded);
});

test('brief launches also give every piece a chance to open', () => {
  const count = 4096;
  const hits = new Map(names.map((n) => [n, 0]));
  for (let seed = 1; seed <= count; seed++) {
    const name = list(Math.imul(4201333, seed)).current.name;
    hits.set(name, hits.get(name) + 1);
  }
  for (const [name, total] of hits) {
    const share = total / count;
    assert.ok(share > 0.4 / names.length && share < 1.7 / names.length, name + ' opening share ' + share);
  }
});

test('five complete shuffled cycles never repeat a family or replay a recent visual', () => {
  const openings = new Set(),
    sequences = new Set();
  for (let i = 0; i < 64; i++) {
    const playlist = list(i * 6719 + 544);
    let t = 0;
    const order = [];
    const seeds = new Set();
    for (let cycle = 0; cycle < 5; cycle++) {
      const bag = new Set();
      for (let k = 0; k < names.length; k++) {
        const row = playlist.current;
        assert.ok(!order.slice(-6).includes(row.name), row.name + ' repeated too soon');
        assert.notEqual(pieces[row.name][0], pieces[order.at(-1)]?.[0]);
        assert.ok(row.length >= 27.5 && row.length <= 52.5);
        assert.ok(row.fade >= 2.28 && row.fade <= 3.16);
        assert.ok(!seeds.has(row.seed));
        seeds.add(row.seed);
        bag.add(row.name);
        order.push(row.name);
        assert.equal(playlist.entries.length, 1);
        t += row.length - row.elapsed - 4;
        assert.ok(!playlist.advance(t, i % 2 ? beat(t) : silence));
        assert.equal(playlist.entries.length, 2);
        const pending = playlist.upcoming;
        assert.ok(pending && pending.name !== row.name);
        t += 4.01;
        assert.ok(playlist.advance(t, i % 2 ? beat(0) : silence));
        assert.equal(playlist.current, pending);
        assert.equal(playlist.outgoing, row);
        assert.equal(playlist.blend, 1);
        t += pending.fade / 2;
        assert.ok(!playlist.advance(t));
        assert.ok(Math.abs(playlist.blend - 0.5) < 0.00001);
        t += pending.fade / 2 + 0.01;
        assert.ok(!playlist.advance(t));
        assert.equal(playlist.outgoing, null);
        assert.equal(playlist.blend, 0);
      }
      assert.equal(bag.size, names.length);
    }
    openings.add(order[0]);
    sequences.add(order.join(','));
  }
  assert.ok(openings.size >= 23);
  assert.equal(sequences.size, 64);
});

test('preparation happens once, skips coalesce, and at most two pieces are held', () => {
  const p = list(16),
    first = p.current;
  const t = first.length - 3.83;
  assert.equal(p.advance(t, beat(0)), false);
  const queued = p.upcoming;
  p.skip();
  p.skip();
  assert.equal(p.advance(t + 0.01), true);
  assert.equal(p.current, queued);
  assert.equal(p.current.fade, 1.34);
  assert.equal(p.visits, 2);
  p.skip();
  p.skip();
  assert.equal(p.advance(t + 0.42), false);
  assert.equal(p.advance(t + 1.39), true);
  assert.equal(p.outgoing, queued);
  assert.equal(p.visits, 3);
  assert.ok(!p.entries.includes(first));
  p.advance(t + 2.76);
  assert.equal(p.entries.length, 1);
  assert.throws(() => p.advance(0), /forward/);
});

test('the setlist waits for a beat with an upper bound even for a sustained note', () => {
  const sustained = { ...beat(0.1), beat: 0 };
  const a = list(667),
    b = list(667);
  const t = a.current.length;
  for (const p of [a, b]) {
    assert.ok(!p.advance(t - 2.01, beat(0)));
    assert.ok(!p.advance(t - 0.81, sustained));
  }
  assert.ok(a.advance(t - 0.7, beat(0)));
  assert.ok(!b.advance(t + 0.65, sustained));
  assert.ok(b.advance(t + 1.28, sustained));
  assert.equal(a.current.name, b.current.name);
});

test('equally loud music steers the order and all individual performances', () => {
  const bass = { ...silence, bass: 0.94, high: 0.03, mid: 0.41, level: 0.57, beat: 0.61 };
  const high = { ...bass, high: bass.bass, bass: bass.high };
  const order = (music) => {
    const p = list(9111);
    let t = 0;
    const result = [];
    for (let i = 0; i < names.length; i++) {
      result.push(p.current.name);
      for (let j = 0; j < 8; j++) p.advance(++t, music);
      p.skip();
      p.advance(++t, music);
    }
    return result;
  };
  const order1 = order(bass),
    order2 = order(high);
  assert.deepEqual(order1, order(bass));
  assert.ok(order1.filter((n, i) => n !== order2[i]).length >= names.length / 2);
  for (const name of ['setlist', ...names]) {
    const net = nets[name];
    const average = (tone) => {
      const rng = random(261);
      const acc = new Float64Array(12);
      for (let i = 0; i < 96; i++) {
        const row = musicalPose(net, rng, [0.44, tone, 0.67, 0.15], new Float32Array(12));
        for (let j = 0; j < 12; j++) acc[j] += row[j] / 96;
      }
      return acc;
    };
    const a = average(-0.93),
      b = average(0.93);
    assert.ok(b[1] - a[1] > 0.81, name + ' sound channel collapsed');
    assert.ok(
      a.some((x, i) => i >= 4 && Math.abs(x - b[i]) > 0.1),
      name + ' staging ignored sound'
    );
    const director = new Movement(net, 233);
    const before = director.pose.slice();
    for (let i = 0; i < 660; i++)
      director.step(1 / 30, {
        phrase: { sound: [0.49, 0.71, -0.55, 0.4] },
        level: 0.74,
        accent: { body: 0.22, fresh: i % 41 === 0 },
      });
    assert.ok(director.index > 0 && director.pose.every(Number.isFinite));
    assert.notDeepEqual(director.pose.slice(4), before.slice(4));
  }
});

test('a single band travels through the history and decays without spilling into the others', () => {
  const spectrum = new Spectrum();
  const step = (music) => spectrum.step(1 / 30, { spectrum: music, level: music.level, accent: { body: 0 } });
  const detail = new Float32Array(12);
  detail[10] = 0.79;
  step({ ...silence, level: 0.3, detail });
  assert.equal(spectrum.low, 0);
  assert.equal(spectrum.mid, 0);
  assert.ok(spectrum.high > 0.1);
  assert.ok(spectrum.attacks[10] > 0.7);
  const value = spectrum.values[10];
  assert.equal(spectrum.ago(10, 0), value);
  for (let i = 1; i <= 127; i++) step(silence);
  assert.equal(spectrum.ago(10, 127), value);
  assert.ok(spectrum.values.every((x) => x < 0.0001));
  step(silence);
  assert.ok(spectrum.ago(10, 127) < value);
  for (let i = 0; i < 180; i++) step({ ...silence, bass: 0.89, mid: 0.2 });
  assert.ok(spectrum.low > 0.82 && spectrum.mid < 0.5 && spectrum.high < 0.001);
  assert.ok(spectrum.centroid < 0.38);
});

test('the table stays bounded over a full performance, with actual collisions and musical impulses', () => {
  const make = () => {
    const rng = random(711);
    return new Table((i) => nets[pieces.marbles[1 + i]].sample(rng));
  };
  const a = make(),
    b = make();
  const meter = new Spectrum(),
    quiet = new Spectrum(),
    pose = new Float32Array(12);
  let strikes = 0,
    overlap = 0;
  for (let i = 0; i < 2400; i++) {
    const t = i / 30;
    meter.step(1 / 30, { spectrum: beat(t), accent: { body: 0 }, level: 0.73 });
    a.advance(1 / 30, t, meter, pose);
    b.advance(1 / 30, t, quiet, pose);
    strikes += a.posts.some((p) => p.hit > 0.9);
    for (const ball of a.balls) {
      assert.ok(Math.abs(ball.x) <= width - radius && Math.abs(ball.y) <= depth - radius);
      assert.ok(Math.hypot(ball.u, ball.v) < 10);
      for (const post of a.posts)
        overlap = Math.max(overlap, bumper + radius - Math.hypot(ball.x - post.x, ball.y - post.y));
    }
  }
  assert.ok(strikes >= 40);
  assert.ok(overlap < 0.002);
  assert.notDeepEqual(a.path, b.path);
});
test('eight arms curl independently without stretching the segments or flipping their local frames', () => {
  const knots = 97,
    stride = knots * 4;
  for (const seed of [19, 353, 7107]) {
    const rng = random(seed);
    const arms = Array.from({ length: 8 }, () => nets.tendril.sample(rng, 0.19));
    const data = new Float32Array(16 * stride).fill(NaN);
    const lengths = new Float64Array(8);
    const meter = new Spectrum(nets, seed);
    const director = new Movement(nets.octopus, seed);
    const phrase = new Phrase();
    const reach = new Float32Array(8);
    const swing = new Float32Array(8);
    for (let tick = 0; tick < 480; tick++) {
      const t = tick / 30;
      const spectrum = tick < 90 || tick > 380 ? silence : beat(t);
      phrase.advance(1 / 30, spectrum);
      const air = {
        spectrum,
        phrase,
        level: spectrum.level,
        accent: { body: spectrum.beat, fresh: spectrum.beat > 0.9 },
      };
      meter.step(1 / 30, air);
      director.step(1 / 30, air);
      if (tick % 5) continue;
      poseArms(data, arms, t, director.pose, meter);
      assert.ok(data.every(Number.isFinite));
      for (let arm = 0; arm < 8; arm++) {
        const base = 2 * arm * stride;
        for (let k = 1; k < knots; k++) {
          const i = base + k * 4,
            j = i + stride;
          const d = Math.hypot(data[i] - data[i - 4], data[i + 1] - data[i - 3], data[i + 2] - data[i - 2]);
          if (!tick && k === 1) lengths[arm] = d;
          assert.ok(d > 0.02 && Math.abs(d - lengths[arm]) < 1e-6);
          assert.ok(data[i + 3] > 0 && data[i + 3] < data[i - 1]);
          // The shader crosses this axis with Z to orient the suction cups.
          assert.ok(Math.hypot(data[j], data[j + 1]) > 0.25);
          assert.ok(Math.abs(Math.hypot(data[j], data[j + 1], data[j + 2]) - 1) < 1e-6);
          const dot = data[j] * data[j - 4] + data[j + 1] * data[j - 3] + data[j + 2] * data[j - 2];
          assert.ok(dot > 0.9);
        }
        const tip = base + stride - 4;
        if (!tick) reach[arm] = data[tip];
        swing[arm] = Math.max(swing[arm], Math.abs(data[tip] - reach[arm]));
      }
    }
    assert.equal(new Set(lengths).size, 8);
    assert.ok(swing.every((d) => d > 0.5));
  }
});
test('an unlinked skip never freezes the old world or consumes an extra selection', () => {
  const p = list(119),
    old = p.current;
  p.skip();
  assert.equal(p.advance(2, beat(0), false), false);
  const incoming = p.upcoming;
  for (let tick = 1; tick <= 45; tick++) {
    if (tick % 9 === 0) p.skip();
    assert.equal(p.advance(2 + tick / 30, beat(1), false), false);
    assert.equal(p.current, old);
    assert.equal(p.upcoming, incoming);
    assert.equal(p.entries.length, 2);
    assert.equal(p.blend, 0);
    assert.equal(incoming.elapsed, 0);
  }
  assert.equal(old.elapsed, 3.5);
  assert.equal(p.advance(3.55, beat(0), true), true);
  assert.equal(p.outgoing, old);
  assert.equal(p.current, incoming);
  assert.equal(p.current.fade, 1.34);
  assert.equal(p.advance(3.55, beat(1), true), false);
  assert.equal(p.blend, 1);
  assert.equal(p.advance(5, beat(0), false), false);
  assert.equal(p.upcoming, null);
  assert.equal(p.entries.length, 1);
  assert.equal(p.visits, 2);
});
