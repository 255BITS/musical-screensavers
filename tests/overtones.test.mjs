import { test } from 'node:test';
import assert from 'node:assert/strict';
import { models } from './load.mjs';
import { silence } from '../src/audio.js';
import { Attacks, Hammers, hammering, performer } from '../src/radio/attack.js';
import { ringType, pressureStep } from '../src/transport/contour.js';
import { contactPoints } from '../src/radio/soundboard.js';
import { readScene } from '../src/transport/art.js';
import { sceneCues } from '../src/transport/cue.js';
import { gestures } from '../src/transport/materials.js';
import { Overtones, makeBoard, tuning, width, height, depth, taps } from '../src/radio/overtones.js';

const play = () => new Overtones(models.nets, 439);
const voices = ['bass', 'mid', 'high'].map((name, i) => ({
  ...silence,
  [name]: 0.91,
  level: 0.71,
  beat: [0.9, 0.49, 0.16][i],
  edge: [0, 0.45, 0.86][i],
}));

test('the control hearing removes instantaneous attacks and preserves colour, contrast and latent style', () => {
  const ears = new Attacks();
  ears.read(1 / 30, silence);
  const cue = ears.read(1 / 30, voices[1]);
  const off = ears.held;
  for (let i = 0; i < cue.length; i++) assert.equal(off[i], i < 3 || i === 12 || i === 13 ? 0 : cue[i]);
  const hear = performer(models.nets.hammer, tuning.hammer);
  const strike = hammering(hear);
  for (let row = 0; row < 384; row += 11) {
    assert.deepEqual([...strike(cue, cue, row).gain], [0, 0, 0]);
    assert.ok(strike(cue, off, row).gain[1] > 0.55);
  }
});

test('each voice speaks on the first frame and reaches the far side later, exactly once', () => {
  for (const [lane, note] of voices.entries()) {
    const performance = play();
    const at = 4 * lane * taps,
      end = at + 4 * taps - 4;
    performance.step(0, silence);
    const initial = performance.pixels.slice();
    // The visual velocity follower has not caught up with the live packet.
    const reading = { ...silence, packet: note };
    assert.equal(performance.step(1 / 30, reading), true);
    assert.ok(performance.pixels[at] > 32);
    assert.equal(performance.pixels[end], 0);
    const first = performance.pixels.slice();
    const curve = performance.notes[lane][0].table.slice();
    performance.step(1 / 30, reading);
    assert.deepEqual(performance.pixels, first);
    let far = 0;
    for (let i = 2; i < 75; i++) {
      performance.step(i / 30, reading);
      far = Math.max(far, performance.pixels[end]);
      if (i === 6) assert.deepEqual(performance.notes[lane][0].table, curve);
    }
    assert.ok(far > 58);
    assert.equal(performance.keys.serial, 1);
    assert.equal(performance.active, false);
    assert.deepEqual(performance.pixels, initial);
  }
});

test('the travelling strings get to the player before its slow envelope changes', () => {
  const rows = [];
  const actual = play();
  const send = sceneCues((m) => rows.push(m), models.nets, 122);
  const tick = (i, packet, reduce = false) => {
    const t = i / 30;
    actual.step(t, packet, reduce);
    send(t, 'koi', null, silence, 16 / 9, null, null, null, null, null, actual);
  };
  tick(0, silence);
  assert.equal(readScene(rows[0]).strings, null);
  tick(1, voices[0]);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].strike, 0);
  const first = rows[1].strings.slice();
  assert.equal(first.length, 108);
  assert.ok(first[0] > 32 && first[32] === 0);
  assert.deepEqual(readScene(rows[1]).strings, first);
  assert.equal(readScene({ ...rows[1], strings: first.subarray(1) }).strings, null);
  assert.equal(readScene({ ...rows[1], strings: [...first] }).strings, null);
  for (let j = 2; j < 10; j++) tick(j, voices[0]);
  assert.deepEqual(rows[1].strings, first);
  assert.ok(rows.some((r) => r.strings?.[32] > 0));
  tick(10, voices[0], true);
  tick(11, voices[0], true);
  assert.equal(rows.at(-1).strings, null);
});

test('overlapping highs and lows keep independent waves through a cut', () => {
  const p = play();
  p.step(0, silence);
  p.step(0.033, voices[0]);
  const curve = p.notes[0][0].table;
  const keep = curve.slice();
  const position = p.notes[0][0].age;
  makeBoard(p.mold, 'medusa', 439);
  makeBoard(p.mold, 'octopus', 44);
  assert.equal(p.notes[0][0].age, position);
  for (let i = 2; i <= 4; i++) p.step(i / 30, silence);
  p.step(5 / 30, voices[2]);
  assert.ok(p.weight[0] > 0.08 && p.weight[2] > 0.01);
  assert.deepEqual(p.notes[0][0].table, keep);
  assert.notEqual(p.notes[0][0].id, p.notes[2][0].id);
});

test('a seek, wake, or reduced motion change cannot strum a held chord', () => {
  const p = play();
  assert.equal(p.step(0, voices[0]), false);
  assert.equal(p.step(12, voices[2]), false);
  assert.equal(p.step(2, voices[1]), false);
  for (let i = 1; i <= 20; i++) p.step(2 + i / 30, silence);
  assert.ok(p.step(2.7, voices[2]));
  assert.equal(p.step(2.7, voices[2], true), false);
  assert.equal(p.step(2.74, voices[2], true), false);
  assert.equal(p.step(2.78, voices[2], false), false);
  assert.ok(p.weight.every((x) => x === 0));
  assert.ok(p.pixels.every((v, i) => v === (i % 4 ? 128 : 0)));
});

test('signals travel out from three distinct instrument positions in every scene', () => {
  const p = play(),
    all = new Set();
  assert.deepEqual(Object.keys(contactPoints).sort(), Object.keys(gestures).sort());
  for (const [scene, sites] of Object.entries(contactPoints)) {
    const { time, tone } = makeBoard(p.mold, scene, 439);
    assert.equal(time.length, 4 * width * height * depth);
    assert.equal(time.length, tone.length);
    all.add(time.slice(120, 240).join());
    const mean = (a) => a.reduce((sum, x) => sum + x, 0) / a.length;
    for (let j = 0; j < 3; j++) {
      const near = [],
        far = [];
      for (let i = 0; i < width * height; i++) {
        const x = ((i % width) + 0.5) / width,
          y = (Math.floor(i / width) + 0.5) / height;
        const d = Math.hypot(x - sites[2 * j] / 100, y - sites[2 * j + 1] / 100);
        const k = 4 * (i + 2 * width * height) + j;
        if (d < 0.1) near.push(time[k]);
        if (d > 0.51) far.push(time[k]);
      }
      assert.ok(mean(far) - mean(near) > 135, scene);
    }
  }
  assert.equal(all.size, Object.keys(gestures).length);
});

test('a plain three-band meter plays each instrument once on every style row', () => {
  const { hammer, felt } = models.nets;
  const hear = performer(hammer, tuning.hammer),
    damp = performer(felt, tuning.felt);
  for (const [i, name] of ['bass', 'mid', 'high'].entries()) {
    for (let row = 0; row < hammer.count; row++) {
      const keys = new Hammers(hear, row, damp);
      const played = [];
      const listen = (lane, key, cue) => {
        if (cue) played.push(lane);
      };
      keys.step(1 / 30, silence, listen);
      const note = { ...silence, [name]: 0.9, level: 0.9 };
      for (let tick = 0; tick < 8; tick++) keys.step(1 / 30, note, listen);
      assert.deepEqual(played, [i], name + ' at ' + row);
    }
  }
});

test('a pulse on the beat or edge tag cannot invent energy in a resting band', () => {
  for (const note of [silence, { ...silence, bass: 0.6, mid: 0.3, high: 0.46, level: 0.5 }]) {
    const keys = play().keys;
    const played = [];
    for (let j = 0; j < 40; j++) {
      keys.step(1 / 30, { ...note, beat: j % 8 === 2 ? 1 : 0, edge: j % 9 === 3 ? 1 : 0 }, (lane) =>
        played.push(lane)
      );
    }
    assert.deepEqual(played, []);
  }
});

test('equal and opposite pressure keeps the attack time without a jump at the reversal', () => {
  for (const fps of [12, 24, 30, 45, 60, 120]) {
    const rise = -Math.expm1(-25 / fps);
    const fall = -Math.expm1(-16 / fps);
    const step = (x, y) => pressureStep(x, y, rise, fall);
    assert.equal(step(0, 1), rise);
    assert.equal(step(1, 0), 1 - fall);
    for (const x of [-1, -0.4, -0.01, 0, 0.01, 0.4, 1]) {
      assert.equal(step(x, x), x);
      for (const y of [-x, 0, x]) {
        const left = step(x, y - 1e-6);
        const right = step(x, y + 1e-6);
        assert.ok(left <= step(x, y) && step(x, y) <= right);
        assert.ok(right - left <= 2.00001e-6 * rise);
      }
    }
  }
});

test('a chord travels through the actual type and leaves no offset after damping', () => {
  const quiet = Uint8Array.from({ length: 108 }, (_, i) => (i % 4 ? 128 : 0));
  function strike(lane, hand = 1) {
    const p = play();
    const spot = { hand, seed: 439 };
    const state = {
      input: new Float32Array(16),
      samples: new Float32Array(108),
      response: new Float32Array(8),
    };
    const read = (packet) => {
      state.samples.fill(0);
      ringType(state, spot, packet, 1, 1, 1 / 30);
      return Array.from({ length: 9 }, (_, j) => Math.hypot(...state.samples.subarray(12 * j, 12 * j + 12)));
    };
    p.step(0, silence);
    p.step(1 / 30, voices[lane]);
    assert.deepEqual(read(quiet), Array(9).fill(0));
    const initial = read(p.readout());
    for (let i = 0; i < 24; i++) read(null);
    assert.equal(state.vibration, null);
    assert.ok(state.samples.every((x) => x === 0));
    return initial;
  }
  const [low, middle, high] = [0, 1, 2].map((i) => strike(i));
  assert.ok(low[0] > 0.01 && low[8] === 0);
  assert.ok(middle[8] > 0.01 && middle[0] === 0);
  assert.ok(high[4] > 0.01 && high[0] === 0 && high[8] === 0);
  assert.deepEqual(low, strike(0, -1).reverse());
});
