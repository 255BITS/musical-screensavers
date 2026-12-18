import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readScene, revealAt } from '../src/transport/art.js';
import { sceneCues, localSpectrum } from '../src/transport/cue.js';
import { fraction } from '../src/transport/controls.js';
import { Crossings, instruments } from '../src/transitions/direction.js';
import cards from '../src/transitions/scenes.json' with { type: 'json' };
import { models } from './load.mjs';
import { beat } from '../tools/music.mjs';
import { silence } from '../src/audio.js';

const { nets } = models;
const scenes = Object.keys(cards);
const message = (to) => ({ type: 'midwinter-scene', from: 'illumination', to, phase: 0.42 });

test('all 45 scenes have a local instrument with a distinct tuning', () => {
  assert.equal(scenes.length, 45);
  const designs = scenes.map((name) => readScene(message(name)).b);
  assert.equal(new Set(designs.map(({ shape, tone, flare, n }) => [shape, tone, flare, n].join())).size, 45);
  assert.ok(new Set(designs.map((x) => x.shape)).size >= 8);
});

test('viewer input can address local colors but never player commands', () => {
  for (const to of ['constructor', '__proto__', 'trash', 'favorite', '<svg>', null, [], { id: 'iris' }]) {
    assert.equal(readScene(message(to)), null);
  }
  assert.equal(readScene({ ...message('keys'), phase: NaN }), null);
  assert.equal(readScene({ ...message('keys'), type: 'midwinter-trash' }), null);
  const valid = readScene({
    ...message('iris'),
    action: 'delete',
    confirm: true,
    phase: 12,
    level: -8,
    high: 1e10,
    reveal: new Uint8Array(129),
  });
  assert.equal(valid.reveal, null);
  assert.equal(valid.level, 0);
  assert.equal(valid.high, 1);
  assert.equal(valid.mix, 1);
  assert.ok(!('action' in valid) && !('confirm' in valid));
});

test('the progress ribbon follows eight different learned reveals at the bottom of the frame', () => {
  const signatures = new Set();
  for (const kind of instruments) {
    const queue = [];
    const signal = sceneCues((m) => queue.push(structuredClone(m)), nets, 72);
    const motion = new Crossings(nets, 509);
    const ratio = 16 / 9;
    for (let i = 0; i <= 30; i++) {
      motion.listen(i / 30, beat(i / 30));
      signal(i / 30, 'medusa', null, beat(i / 30), ratio);
    }
    assert.ok(queue.length >= 14 && queue.length <= 16);
    queue.length = 0;
    motion.begin('medusa', 'keys', 3, { kind, aspect: ratio });
    for (let i = 0; i <= 90; i++) {
      const t = 1 + i / 30;
      const music = beat(t);
      motion.listen(t, music);
      signal(t, 'keys', motion.sample(), music, ratio);
    }
    assert.equal(queue.length, 91);
    assert.ok(
      queue[0].reveal.every((x) => x === 0),
      kind
    );
    assert.equal(queue.at(-1).reveal, null);
    assert.equal(queue.at(-1).from, 'keys');
    assert.equal(queue.at(-1).phase, 1);
    let last = 0;
    const pattern = [];
    for (const row of queue) {
      assert.ok(row.phase >= last && row.phase <= 1);
      last = row.phase;
      const frame = readScene(row);
      const samples = Array.from({ length: 20 }, (_, i) => revealAt(frame, i / 19, true));
      assert.ok(samples.every((v) => v >= 0 && v <= 1));
      pattern.push(samples.map((v) => Math.round(v * 10)));
    }
    signatures.add(JSON.stringify(pattern));
    assert.ok(
      pattern.some((row) => Math.max(...row) - Math.min(...row) > 2),
      kind
    );
  }
  assert.equal(signatures.size, instruments.length);
});

test('a continuing musical voice changes ornaments even before a calendar handoff', () => {
  const song = [];
  const signal = sceneCues((v) => song.push(v), nets, 31);
  for (let i = 0; i < 120; i++) signal(i / 30, 'hearth', null, i < 30 ? silence : beat(i / 30), 16 / 9);
  assert.ok(song.slice(0, 12).every((f) => !f.level && !f.bass && !f.high));
  for (const name of ['level', 'bass', 'high', 'wash']) {
    assert.ok(song.every((m) => Number.isFinite(m[name]) && Math.abs(m[name]) <= 1));
    assert.ok(
      song.some((m) => Math.abs(m[name]) > 0.04),
      name
    );
  }
  assert.ok(song.every((m) => m.type === 'midwinter-scene' && !('detail' in m)));
});

test('percent is based on elapsed seconds, and missing timing stays unknown', () => {
  assert.equal(fraction({ position: 12, duration: 60 }), 0.2);
  assert.equal(fraction({ position: -8, duration: 60 }), 0);
  assert.equal(fraction({ position: 68, duration: 60 }), 1);
  for (const duration of [0, undefined, Infinity, -1, '1'])
    assert.equal(fraction({ position: 1, duration }), null);
  assert.equal(fraction({ duration: 78 }), null);
});

test('optional spectrum takes 6 or 18 normalized channels and rejects malformed data', () => {
  assert.equal(
    localSpectrum(() => null, silence),
    silence
  );
  assert.equal(
    localSpectrum(() => [1, 2, 3], silence),
    silence
  );
  assert.equal(
    localSpectrum(() => [1, 2, 3, 4, 5, NaN], silence),
    silence
  );
  const result = localSpectrum(() => [2, -2, 0, 0.3, 0.5, 0.4, ...Array(12).fill(0.6)], silence);
  assert.equal(result.bass, 1);
  assert.equal(result.mid, 0);
  assert.deepEqual(result.detail, Array(12).fill(0.6));
});

test('the instrument performs nine live anchors using one evolving prior', () => {
  function play(name, music, seed = 77) {
    const frames = [];
    const signal = sceneCues((m) => frames.push(m.notes), nets, seed);
    for (let i = 0; i < 720; i++) signal(i / 30, name, null, music(i / 30), 16 / 9);
    assert.ok(frames.length >= 345 && frames.every((a) => a instanceof Int8Array && a.length === 72));
    return frames;
  }
  const before = nets.counterpoint.evaluations;
  const scored = play('stardust', beat);
  assert.equal(nets.counterpoint.evaluations - before, scored.length * 9);
  assert.deepEqual(play('stardust', beat), scored);
  const other = play('octopus', beat),
    quiet = play('stardust', () => silence);
  const difference = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  function meanChange(frames) {
    return scored.reduce((s, frame, i) => s + difference(frame, frames[i]), 0) / scored.length;
  }
  assert.ok(meanChange(quiet) > 10);
  assert.ok(meanChange(other) > 3);
  assert.ok(meanChange(play('stardust', beat, 149)) > 5);
  assert.ok(difference(quiet[25], quiet.at(-1)) > 4);
  const jumps = quiet.slice(26).map((f, i) => difference(f, quiet[i + 25]));
  assert.ok(Math.max(...jumps) < 2, 'no abrupt style changes in silence');
  assert.ok(
    scored.every(
      (frame) => new Set(Array.from({ length: 9 }, (_, j) => frame.slice(8 * j, 8 * j + 8).join())).size === 9
    )
  );
});

test('every seasonal seal uses a bounded point cloud, with no HTML or actions', () => {
  let cue;
  const signal = sceneCues((m) => (cue = m), nets, 81);
  const patterns = new Set();
  for (const [i, name] of scenes.entries()) {
    signal(i / 8, name, null, silence, 1.6);
    const decoded = readScene(cue);
    if (!decoded.motif) continue;
    assert.ok(decoded.motif instanceof Int8Array);
    assert.equal(decoded.motif.length, 1536);
    assert.ok(decoded.motif.some((n) => n < -30) && decoded.motif.some((n) => n > 30));
    patterns.add(decoded.motif.join());
  }
  assert.equal(patterns.size, 7);
});
