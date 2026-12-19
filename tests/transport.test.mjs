import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readScene, revealAt, sceneFeed } from '../src/transport/art.js';
import { sceneCues, localSpectrum } from '../src/transport/cue.js';
import { createCanvas } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';
import { habitat, vessel } from '../src/transport/vessels.js';
import { fraction } from '../src/transport/controls.js';
import { Crossings, instruments } from '../src/transitions/direction.js';
import cards from '../src/transitions/scenes.json' with { type: 'json' };
import { models } from './load.mjs';
import { beat } from '../tools/music.mjs';
import { silence } from '../src/audio.js';

const { nets } = models;
const scenes = Object.keys(cards);
const message = (to) => ({ type: 'midwinter-scene', from: 'illumination', to, phase: 0.42 });

test('all 53 scenes have a local instrument with a distinct tuning', () => {
  assert.equal(scenes.length, 53);
  const designs = scenes.map((name) => readScene(message(name)).b);
  assert.equal(new Set(designs.map(({ shape, tone, flare, n }) => [shape, tone, flare, n].join())).size, 53);
  assert.ok(new Set(designs.map((x) => x.shape)).size >= 8);
  assert.equal(new Set(designs.map(habitat)).size, 53);
  const byName = (name) => habitat(readScene(message(name)).b);
  for (const [name, design] of Object.entries({
    railway: 'train',
    octopus: 'arms',
    medusa: 'tide',
    hearth: 'fire',
    stardust: 'stardust',
  }))
    assert.equal(byName(name), design);
});

test('each control has its own silhouette even without the scene palette', () => {
  const canvas = createCanvas(208, 208);
  const c = canvas.getContext('2d');
  const shapes = new Set();
  function render(name, t, direction = new Float32Array(12)) {
    c.resetTransform();
    c.clearRect(0, 0, 208, 208);
    c.translate(104, 104);
    const score = readScene(message(name)).b;
    vessel(c, { ...score, n: 5 }, t, '#eeeeee', '#999999', 0.42, 0.48, 0, 1, new Float32Array(8), direction);
    const image = c.getImageData(0, 0, 208, 208).data;
    let visible = 0;
    for (let i = 3; i < image.length; i += 4) if (image[i] > 126) visible++;
    assert.ok(visible > 650 && visible < 18500, name + ' appearance');
    return createHash('sha256').update(image).digest('hex');
  }
  for (const name of scenes) {
    const first = render(name, 0.79);
    assert.ok(!shapes.has(first), name);
    shapes.add(first);
    assert.notEqual(first, render(name, 2.24), name + ' is motionless');
    assert.notEqual(first, render(name, 0.79, new Float32Array(12).fill(0.71)), name + ' lost its director');
  }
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
    veil: new Uint8Array(641),
    script: new Int8Array(71),
    direction: new Float32Array(12),
    strike: NaN,
    sparkle: 42,
  });
  assert.equal(valid.reveal, null);
  assert.equal(valid.veil, null);
  assert.equal(valid.script, null);
  assert.equal(valid.direction, null);
  assert.equal(valid.strike, 0);
  assert.equal(valid.sparkle, 1);
  assert.equal(valid.level, 0);
  assert.equal(valid.high, 1);
  assert.equal(valid.mix, 1);
  assert.ok(!('action' in valid) && !('confirm' in valid));
});

const pulse = (i, to = 'koi') => ({
  ...message(to),
  reveal: new Uint8Array(128).fill(i * 5),
  veil: new Uint8Array(640).fill(i * 3),
  phase: i / 50,
  strike: (50 - i) / 50,
  notes: new Int8Array(72).fill(i),
});

test('bunched scene messages replay their masks while music stays live', () => {
  const feed = sceneFeed();
  feed.scene(pulse(0));
  assert.equal(feed.sample().mix, 0);
  for (let i = 1; i <= 12; i++) feed.scene(pulse(i));
  let prev = 0;
  for (let t = 12; t <= 19; t++) {
    if (t > 12) feed.scene(pulse(t));
    const frame = feed.sample();
    const i = Math.round(frame.mix * 50);
    assert.ok(i > prev && i <= prev + 3);
    assert.equal(frame.reveal[52], 5 * i);
    assert.equal(frame.veil[332], 3 * i);
    assert.equal(frame.strike, (50 - t) / 50);
    assert.equal(frame.notes[0], t);
    prev = i;
  }
  assert.equal(prev, 19);
  for (let i = 20; i <= 44; i++) {
    feed.scene(pulse(i));
    assert.equal(feed.sample().mix, i / 50);
  }
});

test('a sharp learned edge takes several paints to change the controls', () => {
  const feed = sceneFeed();
  const start = pulse(25);
  start.reveal.fill(0);
  feed.scene(start);
  let previous = feed.sample();
  const complete = pulse(25);
  complete.reveal.fill(255);
  feed.scene(complete);
  for (let n = 0; n < 5; n++) {
    const current = feed.sample();
    assert.equal(current.mix, 0.5);
    for (const rail of [false, true]) {
      const change = revealAt(current, 0.33, rail) - revealAt(previous, 0.33, rail);
      assert.ok(change >= 0 && change < 0.23);
    }
    previous = current;
  }
  assert.deepEqual(previous, readScene(complete));
  assert.ok(start.reveal.every((x) => x === 0) && complete.reveal.every((x) => x === 255));
  feed.scene(start);
  assert.deepEqual(feed.sample(true), readScene(start));
});

test('a late batch leaves the last edge room to land without delaying the strings', () => {
  // Last column of the ribbon during a 1.34 s Comet skip. The browser
  // misses eight paints just as the transition clock accelerates.
  const clock = [
    0.616, 0.632, 0.649, 0.666, 0.685, 0.706, 0.729, 0.756, 0.788, 0.827, 0.871, 0.935, 0.982, 1, 1,
  ];
  const feed = sceneFeed();
  let last = 0;
  for (const [i, phase] of clock.entries()) {
    const signal = new Uint8Array(108).fill(i);
    const row = i === clock.length - 1 ? { ...message('koi'), from: 'koi' } : pulse(i);
    if (row.reveal) row.reveal.fill(i < 10 ? 0 : i === 10 ? 15 : i === 11 ? 229 : 255);
    feed.scene({ ...row, phase, strings: signal });
    if (i > 0 && i <= 8) continue;
    const frame = feed.sample();
    assert.equal(frame.strings, signal);
    const shown = revealAt(frame, 1, true);
    assert.ok(shown >= last && shown - last < 0.27, 'edge moved by ' + (shown - last));
    last = shown;
  }
  assert.equal(last, 1);
});

test('stale and unrelated masks cannot leak into the following design', () => {
  const feed = sceneFeed();
  const fill = () => {
    for (let i = 1; i <= 30; i++) feed.scene(pulse(i));
  };
  fill();
  assert.ok(feed.sample().mix >= 19 / 50);
  assert.equal(feed.sample(true).mix, 30 / 50);
  assert.equal(feed.sample().mix, 30 / 50);
  for (const next of [pulse(1), pulse(2, 'vault'), { ...message('koi'), from: 'koi', phase: 1 }]) {
    fill();
    feed.scene(next);
    feed.scene({ ...pulse(3), type: 'invalid' });
    assert.deepEqual(feed.sample(), readScene(next));
  }
});

test('the progress ribbon follows twelve different learned reveals at the bottom of the frame', () => {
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
    assert.ok(queue.length >= 14 && queue.length <= 25);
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
    for (const { veil, reveal } of queue.slice(0, -1)) {
      assert.equal(veil.length, 640);
      assert.deepEqual(veil.subarray(512), reveal);
    }
    assert.equal(queue.at(-1).veil, null);
    assert.equal(queue.at(-1).reveal, null);
    assert.equal(queue.at(-1).from, 'keys');
    assert.equal(queue.at(-1).phase, 1);
    let last = 0;
    const pattern = [];
    for (const row of queue) {
      assert.ok(row.phase >= last && row.phase <= 1);
      last = row.phase;
      const frame = readScene(row);
      assert.ok(frame.script instanceof Int8Array && frame.script.length === 72);
      assert.notDeepEqual(frame.script, frame.notes);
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

test('the pose on the controls follows the actual director on either side of a crossing', () => {
  const frames = [];
  const send = sceneCues((m) => frames.push(readScene(m)), nets, 93);
  const pose = new Float32Array(12).fill(-0.8);
  send(0, 'manta', null, silence, 16 / 9, pose);
  pose.fill(0.8);
  const movie = new Crossings(nets, 24);
  movie.listen(0, silence);
  movie.begin('manta', 'octopus', 3, { kind: 'wave', aspect: 16 / 9 });
  for (let i = 0; i <= 90; i++) {
    movie.listen(i / 30, silence);
    send(i / 30, 'octopus', movie.sample(), silence, 16 / 9, pose);
  }
  assert.equal(frames[0].direction[5], -102);
  assert.equal(frames.at(-1).direction[5], 102);
  for (const frame of frames.slice(1)) {
    assert.ok(Math.abs(frame.direction[5] - (frame.mix - 0.5) * 204) < 2);
  }
});

test('an onset wakes up the player on the next analysis tick, a sustained tone keeps the lower rate', () => {
  const frames = [];
  const send = sceneCues((msg) => frames.push(msg), nets, 82);
  const play = (k, sound) => send(k / 30, 'moonbell', null, sound, 16 / 9);
  for (let i = 0; i <= 30; i++) play(i, silence);
  assert.equal(frames.length, 16);
  const hit = { bass: 0.99, mid: 0.82, high: 0.95, level: 1, beat: 0.97, edge: 0.93 };
  play(31, hit);
  assert.equal(frames.length, 17);
  assert.ok(frames.at(-1).strike > 0.55 && frames.at(-1).sparkle > 0.55);
  play(31.5, hit);
  assert.equal(frames.length, 17);
  for (let i = 32; i <= 61; i++) play(i, hit);
  assert.ok(frames.length >= 32 && frames.length <= 34);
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

test('the travelling light follows elapsed seconds and has no position for live radio', () => {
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

for (const [name, channel] of [
  ['counterpoint', 'notes'],
  ['calligraphy', 'script'],
])
  test(name + ' performs nine live anchors using one evolving prior', () => {
    function play(scene, music, seed = 77) {
      const frames = [];
      const before = nets[name].evaluations;
      let last,
        sent = 0;
      const signal = sceneCues(
        (m) => {
          last = m[channel];
          sent++;
        },
        nets,
        seed
      );
      // A new attack can send an extra record. Compare scores on a common
      // display clock, including the ticks on which the last cue is held.
      for (let i = 0; i < 720; i++) {
        signal(i / 30, scene, null, music(i / 30), 16 / 9);
        frames.push(last);
      }
      assert.equal(nets[name].evaluations - before, sent * 9);
      assert.ok(sent >= 345 && frames.every((a) => a instanceof Int8Array && a.length === 72));
      return frames;
    }
    const scored = play('stardust', beat);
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
        (frame) =>
          new Set(Array.from({ length: 9 }, (_, j) => frame.slice(8 * j, 8 * j + 8).join())).size === 9
      )
    );
  });

test('each seasonal or Afterimages seal uses a bounded point cloud, with no HTML or actions', () => {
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
  assert.equal(patterns.size, 15);
});
