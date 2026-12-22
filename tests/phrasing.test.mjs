import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { readScene } from '../src/transport/art.js';
import { Exposure } from '../src/transport/exposure.js';
import { drawLine } from '../src/transport/lightwriting.js';
import { stageSize } from '../src/transport/setting.js';
import { performanceForTitle, scoreLines } from '../src/transport/phrase.js';
import { installAlphabet, letter, prepareType } from '../src/transport/press.js';
import { sceneCues } from '../src/transport/cue.js';
import { models } from './load.mjs';
import { beat } from '../tools/music.mjs';
import cards from '../src/transitions/scenes.json' with { type: 'json' };

const book = new Uint8Array(readFileSync('models/letterpress/alphabets.bin'));
const quiet = { flash: 0, bass: 0, level: 0, air: 0 };
const attack = { flash: 1, bass: 0.69, level: 0.86, air: 0.7 };
const title = 'Electric Reef';
const blank = new Float32Array(72);
function run() {
  const singer = performanceForTitle();
  const state = { title, serial: 1, recall: 0, playing: true };
  function step(n = 1, sound = quiet, script = blank, width = 820, reduced = false) {
    let take;
    for (let i = 0; i < n; i++) take = singer.step(1 / 30, state, script, sound, width, width < 280, reduced);
    return take;
  }
  return { singer, state, step };
}

const stage = Object.assign(stageSize(980, 504, false), { density: 1 });
function render(take, clock, script = blank) {
  const c = createCanvas(980, 504).getContext('2d');
  const plate = new Exposure(createCanvas(1, 1));
  const frame = readScene({ type: 'midwinter-scene', phase: 1, from: 'medusa', to: 'medusa' });
  drawLine(
    c,
    take,
    stage,
    frame,
    {
      clock,
      script,
      dt: 0,
      crossing: () => 1,
      voice: new Float32Array(8),
      memory: new Float32Array(16),
      ...quiet,
    },
    plate
  );
  return c.getImageData(0, 0, 980, 504).data.filter((_, i) => i % 4 === 3);
}
const bright = (alpha) => alpha.reduce((n, v) => n + Number(v > 95), 0);
const delta = (a, b) => a.reduce((d, v, i) => d + Math.abs(v - b[i]), 0);

test('a late archive never changes the face of the next song in an already-open viewer', () => {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    const { step, singer, state } = run();
    assert.equal(step(12), null);
    const first = step(35);
    assert.equal(singer.book, false);
    assert.ok(first.line.spans.every((x) => x.mark.shaped));
    installAlphabet(book);
    state.serial++;
    state.title = 'Electric Night';
    const second = step(45);
    assert.equal(singer.book, false);
    assert.ok(second.line.spans.every((x) => x.mark.shaped));
    assert.deepEqual(first.line.spans[0].mark, second.line.spans[0].mark);
    prepareType(title, true, Infinity);
    const next = run();
    assert.equal(next.step(50).line.spans[0].mark, letter('E', true));
    assert.equal(next.singer.book, true);
  } finally {
    delete globalThis.document;
  }
});

test('one Roman em and the same exported point coordinates for songs of different lengths', () => {
  installAlphabet(book);
  const long = 'Electric Reef for One Very Small Octopus';
  prepareType(long, true, Infinity);
  for (const [width, compact, em] of [
    [490, false, 48],
    [210, true, 32],
  ]) {
    for (const text of [title, long, 'Electric' + 'e'.repeat(48)]) {
      const lines = scoreLines(text, width, compact);
      const marks = lines.flatMap((l) => l.spans.map((x) => x.mark));
      assert.deepEqual(
        marks,
        Array.from(text.replaceAll(' ', ''), (c) => letter(c, true))
      );
      assert.ok(lines.every((line) => line.em === em && line.width <= width));
      if (text === long) {
        assert.ok(lines.length > 1);
        assert.ok(lines[0].spans.length >= 'Electric'.length);
      }
    }
  }
  const { step, state } = run();
  const first = step(92);
  const { em, dots, spans } = first.line;
  const { xy, dims } = letter('E', true);
  assert.equal(spans[0].mark, letter('E', true));
  for (let i = 0; i < 30; i++) {
    assert.equal(dots[i * 4], Math.fround(em * (dims[1] + dims[3] * xy[i * 2])));
    assert.equal(dots[i * 4 + 1], Math.fround(em * (0.338 + dims[2] + dims[4] * xy[i * 2 + 1])));
  }
  state.serial++;
  state.title = long;
  const next = step(65);
  assert.equal(next.line.em, em);
  assert.equal(next.line.spans[0].mark, spans[0].mark);
  assert.deepEqual(next.line.dots.slice(0, 120), dots.slice(0, 120));
});

test('Latin titles retain the learned letters around an accent, curly quote or emoji', () => {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    const spans = scoreLines('L’été 🎵', 820, false)[0].spans;
    assert.equal(spans[0].mark, letter('L', true));
    assert.equal(spans[1].mark, letter('’', true));
    assert.equal(spans[2].mark, letter('é', true));
    assert.equal(spans[4].mark, spans[2].mark);
    assert.equal(spans[3].mark, letter('t', true));
    assert.ok(spans.at(-1).mark.shaped);
    assert.equal(scoreLines('نشيد المساء', 820, false)[0].spans.length, 1);
  } finally {
    delete globalThis.document;
  }
});

test('the 65 actual directors choose all three entrances and retain a single face', () => {
  // One seed for each scene says little about the rarest entrance. Ask twelve.
  const seeds = 12,
    distribution = [0, 0, 0];
  for (const [i, name] of Array(seeds).fill(Object.keys(cards)).flat().entries()) {
    let frame;
    const send = sceneCues((m) => (frame = m), models.nets, 1201 + 161 * i);
    const { step } = run();
    const script = new Float32Array(72);
    let active;
    for (let j = 0; j < 45; j++) {
      send(j / 30, name, null, beat(j / 30), 16 / 9);
      for (let k = 0; k < 72; k++)
        script[k] += (frame.script[k] / 128 - script[k]) * -Math.expm1(-(k % 8 === 6 ? 18 : 6.9) / 30);
      active = step(
        1,
        { flash: frame.strike, bass: frame.bass, level: frame.level, air: frame.sparkle },
        script
      );
      if (active) break;
    }
    assert.ok(active, name);
    assert.equal(active.line.spans[0].mark, letter('E', true));
    distribution[active.figure]++;
  }
  assert.ok(
    distribution.every((n) => n >= 5 * seeds),
    distribution.join(' / ')
  );
});

test('the title is absent most of the time, comes back on a beat and can be recalled', () => {
  const { step, state } = run();
  const entries = [];
  let last,
    visible = 0;
  for (let i = 0; i < 180 * 30; i++) {
    const take = step(1, i % 30 === 12 ? attack : quiet);
    if (take) visible++;
    if (take && !last) entries.push([i, take.figure]);
    last = take;
  }
  assert.ok(visible < 180 * 30 * 0.32, visible);
  assert.ok(entries.length >= 4 && entries.length <= 6, entries);
  for (let i = 1; i < entries.length; i++) {
    assert.equal(entries[i][0] % 30, 12);
    assert.notEqual(entries[i][1], entries[i - 1][1]);
  }
  state.playing = false;
  assert.ok(step(48));
  assert.equal(step(300), null);
  for (let i = 0; i < 80; i++) assert.equal(step(30, attack), null);
  state.recall++;
  assert.ok(step(1));
  assert.equal(step(38).enter, 1);
});

test('a learned accent lifts one traveling crest. A steady level cannot reset it', () => {
  const { step } = run();
  const take = step(90);
  const calm = render(take, 3);
  const moved = render(take, 4.2);
  assert.equal(take.enter, 1);
  assert.equal(take.exit, 0);
  assert.ok(bright(calm) > 2850);
  assert.ok(delta(calm, moved) > 150000);
  assert.equal(take.force, 0);
  step(1, attack);
  const next = take.next;
  step(14, attack);
  assert.ok(take.wave > 0.38 && take.wave < 0.6);
  assert.ok(delta(calm, render(take, 3)) > 50000);
  step(42, attack);
  assert.equal(take.wave, 0);
  assert.equal(take.next, next);
  // The coda also waits briefly for the next onset.
  step(50);
  assert.equal(take.drop, undefined);
  step(1, attack);
  assert.ok(take.drop > 0);
});

test('a mid-stroke skip keeps the existing grains in place and never assembles a stale title', () => {
  for (const bias of [-1, 0, 1]) {
    const script = blank.slice();
    script[3] = bias;
    const { step, state } = run();
    const old = step(34, quiet, script),
      enter = old.enter;
    const before = render(old, 1, script);
    assert.ok(enter > 0 && enter < 0.8 && bright(before) > 25);
    state.serial++;
    const cut = step(1, quiet, script);
    assert.equal(cut, old);
    assert.equal(delta(before, render(cut, 1, script)), 0);
    for (let j = 0; j < 15; j++) {
      state.title = 'Skip ' + j;
      state.serial++;
      assert.equal(step(1, quiet, script).enter, enter);
    }
    assert.ok(bright(render(cut, 1, script)) < 10);
    state.serial++;
    state.title = 'Arrival';
    prepareType(state.title, true, Infinity);
    const replacement = step(36, quiet, script);
    assert.equal(replacement.sheet.name, 'Arrival');
    assert.notEqual(replacement.figure, old.figure);
    state.prompt = true;
    assert.equal(step(31), null);
    assert.equal(step(450), null);
  }
});

test('continued pages reach the last word, and reduced motion bypasses the flight', () => {
  const { step, state } = run();
  state.title = 'Electric Reef for One Very Small Octopus';
  prepareType(state.title, true, Infinity);
  const lines = scoreLines(state.title, 315, false);
  let last,
    marks = [],
    seen = 0,
    rest = 0;
  for (let i = 0; i < 30 * 200; i++) {
    const take = step(1, quiet, blank, 315);
    if (take && !last) {
      if (seen === 2) assert.ok(rest > 30 * 18);
      marks.push(...take.line.spans.map((x) => x.mark));
      rest = 0;
      if (++seen === lines.length) break;
    }
    if (!take) rest++;
    last = take;
  }
  assert.deepEqual(
    marks,
    lines.flatMap((l) => l.spans.map((x) => x.mark))
  );
  const reduced = run();
  const still = reduced.step(50, attack, blank, 730, true);
  const a = render(still, 4),
    b = render(still, 9.3, new Float32Array(72).fill(0.99));
  assert.ok(bright(a) > 2500);
  assert.equal(delta(a, b), 0);
});
