import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptWords, HOLD, inscribe, OPEN } from '../src/radio/words.js';
import { bench } from '../src/transport/cue.js';

globalThis.MIDWINTER_QA = false;

const page = (name, serial, more) => ({
  type: 'midwinter-words',
  name,
  serial,
  w: 1,
  h: 1,
  data: new Uint8Array(4),
  homes: new Float32Array(8192),
  rows: 1,
  letters: 4,
  width: 4,
  high: 2,
  ...more,
});
// A scene with its place for words, and a clock of our own.
function scene(t, name, options) {
  let now = 1e5;
  t.mock.method(performance, 'now', () => now);
  const w = { uniforms: {}, updates: [], time: 0 };
  const open = () => {
    const words = inscribe(w, name, { seen: () => 1, ...options });
    const step = () => w.updates.forEach((f) => f());
    return { w, words, step };
  };
  return { open, wait: (ms) => (now += ms) };
}

test('a refused title gets no room at once, and the room again for a moment', (t) => {
  const { open, wait } = scene(t, 'refusing');
  const { w, words, step } = open();
  words.refuse(); // Nothing to refuse yet.
  acceptWords(page('refusing', 1));
  step();
  assert.equal(words.seen(), 1);
  assert.equal(words.due, true);
  assert.equal(bench(w, true).length, 7);
  words.refuse();
  assert.equal(words.seen(), 0);
  assert.equal(words.due, false);
  assert.equal(bench(w, true), null);
  // While another scene shares the picture the room is told, as before.
  assert.equal(bench(w, false)[1], 0);
  wait(HOLD - 1);
  words.refuse(); // Saying it again does not start over.
  assert.equal(bench(w, true), null);
  wait(2);
  assert.equal(bench(w, true)[1], 0);
  wait(OPEN);
  assert.equal(bench(w, true), null);
  step();
  assert.equal(words.due, false);
});

test('another page ends a refusal', (t) => {
  const { open } = scene(t, 'again');
  const { w, words, step } = open();
  acceptWords(page('again', 1));
  step();
  words.refuse();
  acceptWords(page('again', 2));
  step();
  assert.equal(words.seen(), 1);
  assert.equal(words.due, true);
  assert.equal(bench(w, true)[3], 2);
});

test('a scene which meets an old refused page offers its room first', (t) => {
  const { open, wait } = scene(t, 'later');
  acceptWords(page('later', 1));
  wait(60000);
  const { w, words, step } = open();
  step();
  words.refuse();
  assert.equal(bench(w, true)[1], 0);
  wait(OPEN);
  assert.equal(bench(w, true), null);
});

test('a sign the pen lacks is refused without the scene asking', (t) => {
  const { open } = scene(t, 'unsigned', { strokes: true });
  const { w, words, step } = open();
  acceptWords(page('unsigned', 1));
  step();
  assert.equal(words.seen(), 0);
  assert.equal(bench(w, true), null);
  acceptWords(page('unsigned', 2, { pen: { data: Int16Array.of(0, 0, 0, 1), width: 1, rows: 1 } }));
  step();
  assert.equal(words.seen(), 1);
  assert.equal(bench(w, true).length, 7);
});
