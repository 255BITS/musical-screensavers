import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { models } from './load.mjs';
import { programFor, menu } from '../src/program.js';
import { random } from '../src/random.js';
import { quiet } from '../src/score.js';
import { beat } from '../tools/music.mjs';
import { catalog, seasonalModels } from '../src/holidays/catalog.js';
import { calendar, clockHands, greetingFor } from '../src/holidays/calendar.js';
import { Movement, musicalPose } from '../src/holidays/direction.js';
import { card, destinations, greeting } from '../src/greetings.js';

process.env.TZ = 'America/Denver';
const dates = [
  [11, 25],
  [0, 1],
  [1, 2],
  [1, 14],
  [2, 20],
].map(([m, d]) => calendar(new Date(2027, m, d)));
const { nets } = models;

test('every production owns five distinct networks, including its own score and figure', () => {
  assert.deepEqual(
    dates.map((d) => d.name),
    Object.keys(catalog)
  );
  const digests = seasonalModels.map((name) => JSON.parse(readFileSync('models/' + name + '.json')).sha256);
  assert.equal(new Set(digests).size, 25);
  for (const [name, { fields, motif }] of Object.entries(catalog)) {
    assert.equal(nets[name].outputs, 12);
    assert.equal(nets[name].context.length, 1536 * 12);
    assert.equal(fields.length, 3);
    for (const f of fields) assert.equal(nets[f].outputs, 8);
    assert.equal(nets[motif].outputs, 2);
    assert.equal(nets[motif].count, 2048);
  }
});

test('every holiday opens on its own scene and Christmas Day keeps all five in rotation', () => {
  const winter = calendar(new Date(2026, 11, 24, 23, 59, 59));
  const original = menu.map((e) => e[0]);
  const orders = new Set();
  for (let seed = 72; seed < 104; seed++) {
    assert.deepEqual(
      programFor(winter, seed, null, nets).entries.map((e) => e.name),
      original
    );
    for (const event of dates) {
      const p = programFor(event, seed, null, nets);
      assert.equal(p.current.name, event.name);
      if (event.name !== 'musicbox') {
        assert.equal(p.director, nets[event.name]);
        assert.equal(p.advance(75, beat(75)), false);
        assert.equal(p.advance(1200), false);
        continue;
      }
      const seen = [p.current.name];
      for (let t = 1; t <= 1230; t++) {
        if (!p.advance(t, beat(t))) continue;
        assert.ok(!seen.slice(-2).includes(p.current.name));
        seen.push(p.current.name);
      }
      assert.deepEqual(new Set(seen.slice(0, 5)), new Set([...original, 'musicbox']));
      orders.add(seen.slice(1, 5).join());
      assert.ok(p.entries.every((e) => e.visits > 2));
    }
  }
  assert.ok(orders.size >= 6);
});

for (const name of Object.keys(catalog)) {
  test(name + ' directs fresh poses in silence and distinguishes bass and treble at equal volume', () => {
    const data = nets[name];
    const sample = (sound) => {
      const rng = random(468);
      const seen = new Set();
      const mean = new Float64Array(12);
      for (let j = 0; j < 128; j++) {
        const row = musicalPose(data, rng, sound);
        seen.add(row.slice(4).join());
        row.forEach((x, i) => (mean[i] += x / 128));
      }
      assert.ok(seen.size > 125);
      return mean;
    };
    const still = sample(quiet);
    const bass = sample([0.51, -0.928, 0.627, 0.12]);
    const high = sample([0.51, 0.928, 0.627, 0.12]);
    assert.ok(still[0] < 0 && bass[0] > 0 && high[0] > 0);
    assert.ok(high[1] - bass[1] > 0.9);
    // The music channels steer the other eight outputs too.
    assert.ok(bass.some((x, k) => k >= 4 && Math.abs(x - high[k]) > 0.075));
  });

  test(name + ' keeps motion smooth through an early change of song and fresh cues', () => {
    const net = nets[name],
      dt = 1 / 30;
    const motion = new Movement(net, 317);
    const air = { phrase: { sound: quiet }, level: 0, accent: { body: 0, fresh: false } };
    const before = net.evaluations;
    const actions = new Set();
    let cue = motion.cue.slice();
    let step = 0;
    const previous = motion.pose.slice();
    for (let i = 0; i < 30 * 180; i++) {
      if (i === 18) air.phrase.sound = [0.554, 0.742, -0.377, 0.135];
      if (i % 120 === 0) air.level = i % 240 === 0 ? 0.743 : 0.214;
      air.accent.fresh = i % 19 === 12;
      air.accent.body = air.accent.fresh ? 0.81 : air.accent.body * 0.693;
      const tempo = motion.tempo;
      motion.step(dt, air);
      assert.ok(motion.tempo > tempo && motion.lift >= 0 && motion.lift < 0.81);
      if (i === 36) assert.equal(net.evaluations, before + 1);
      if (motion.index !== step) {
        assert.equal(step + 1, motion.index);
        step++;
        cue = motion.cue.slice();
        actions.add(cue.slice(4).join());
      }
      for (let k = 0; k < 12; k++) {
        assert.ok(Math.abs(motion.pose[k]) <= 1);
        assert.ok(Math.abs(motion.pose[k] - previous[k]) < 0.025);
        assert.equal(motion.cue[k], cue[k]);
      }
      previous.set(motion.pose);
    }
    assert.ok(step >= 10 && actions.size === step);
    assert.equal(net.evaluations, before + 1 + step);
  });
}

test('all five holiday seals and their lettering are painted inside the title area', () => {
  globalThis.Path2D = Path2D;
  try {
    const ctx = createCanvas(1600, 1000).getContext('2d');
    for (const event of dates) {
      const emblem = nets[catalog[event.name].motif].table();
      const targets = new Float32Array(2048 * 3);
      card(ctx.canvas, greetingFor(event), emblem);
      destinations(ctx.canvas, targets, random(91));
      const rows = [0, 0, 0, 0];
      for (let i = 0; i < targets.length; i += 3) {
        const x = targets[i],
          y = 1 - targets[i + 1];
        assert.ok(x > 0.02 && x < 0.98 && y > 0.01 && y < 0.978);
        rows[y < 0.307 ? 0 : y < 0.502 ? 1 : y < 0.838 ? 2 : 3]++;
      }
      assert.ok(
        rows.every((n) => n > 20),
        event.name + ' ' + rows
      );
    }
  } finally {
    delete globalThis.Path2D;
  }
});

test('a special gesture greets a short visit, then the full cast takes turns', () => {
  const actions = ['a', 'b', 'c', 'd', 'e'];
  for (const name of ['woodchuck', 'courtship']) {
    const air = { accent: { fresh: true, body: 0.08 }, level: 0.66, phrase: { sound: quiet } };
    const choices = new Set();
    for (let seed = 0; seed < 20; seed++) {
      const motion = new Movement(nets[name], seed);
      motion.perform(actions);
      choices.add(motion.action);
      motion.perform(actions, 'e');
      assert.equal(motion.action, 'e');
      const played = [motion.action];
      for (let i = 0; i < 80; i++) {
        const last = motion.action;
        while (motion.index === i) {
          assert.equal(motion.action, last);
          motion.step(1 / 30, air);
        }
        assert.ok(!played.slice(-2).includes(motion.action));
        played.push(motion.action);
        if (played.length >= 8) assert.equal(new Set(played.slice(-8)).size, 5);
      }
      assert.equal(new Set(played.slice(0, 5)).size, 5);
    }
    assert.ok(choices.size >= 3);
  }
});
test('the next second and its particles wait for the clock, even across a skipped second', () => {
  globalThis.Path2D = Path2D;
  let sheets = 0;
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      sheets++;
      return createCanvas(1, 1);
    },
  };
  try {
    const seal = nets.dial.table();
    const stamp = (n) => greetingFor(dates[1], n);
    let time = 0,
      seconds = 12;
    const art = greeting(() => stamp(seconds), seal);
    const points = new Float32Array(2048 * 3);
    const expected = new Float32Array(points.length);
    const frame = () => art.update((time += 1 / 30), points, 729, seconds > 1 ? stamp(seconds - 1) : null);
    let ink;
    const verify = () => {
      const reference = card(createCanvas(1, 1), stamp(seconds), seal);
      const mask = destinations(reference, expected, random(729));
      assert.deepEqual(ink, mask);
      assert.deepEqual(points, expected);
      assert.deepEqual(
        art.canvas.getContext('2d').getImageData(0, 0, 1600, 1000).data,
        reference.getContext('2d').getImageData(0, 0, 1600, 1000).data
      );
    };
    ink = frame();
    const initial = art.canvas;
    for (const s of [11, 10, 4, 2, 1]) {
      assert.equal(frame(), false);
      // Sometimes there is only time to paint before the next tick.
      if (s !== 10) assert.equal(frame(), false);
      verify();
      seconds = s;
      ink = frame();
      if (s === 11) assert.notEqual(art.canvas, initial);
    }
    verify();
    assert.equal(sheets, 2);
  } finally {
    delete globalThis.Path2D;
    delete globalThis.document;
  }
});

test('words that nobody can see yet are painted over a few frames, and at once when they show', () => {
  globalThis.Path2D = Path2D;
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    let words = greetingFor(dates[1]);
    const expected = new Float32Array(2048 * 3),
      points = new Float32Array(2048 * 3);
    const wanted = () => destinations(card(createCanvas(1, 1), words), expected, random(5));
    const art = greeting(() => words);
    let time = 0,
      ink,
      frames = 0;
    const frame = (early) => art.update((time += 1 / 30), points, 5, null, early);
    while (!(ink = frame(true))) assert.ok(++frames < 200);
    assert.ok(frames > 1);
    assert.deepEqual(ink, wanted());
    assert.deepEqual(points, expected);
    // Shown before the card is done, and then with other words than were begun.
    for (const other of [null, { heading: 'All is', script: 'Bright' }]) {
      time += 1;
      words = { heading: 'Peace on', script: 'Earth' };
      assert.equal(frame(true), false);
      words = other ?? words;
      time += 1;
      assert.deepEqual(frame(false), wanted());
      assert.deepEqual(points, expected);
      words = { heading: 'Silent', script: 'Night' };
      time += 1;
      frame(false);
    }
  } finally {
    delete globalThis.Path2D;
    delete globalThis.document;
  }
});

test('the hands of the clock turn with wall time and meet at midnight', () => {
  const turns = clockHands(new Date(2026, 11, 31, 15, 30, 30, 500)).map((x) => x / (Math.PI * 2));
  assert.ok(Math.abs(turns[2] - 30.5 / 60) < 1e-9);
  assert.ok(Math.abs(turns[1] - (30 + turns[2]) / 60) < 1e-9);
  assert.ok(Math.abs(turns[0] - (3 + turns[1]) / 12) < 1e-9);
  assert.deepEqual(clockHands(new Date(2027, 0, 1)), [0, 0, 0]);
});
