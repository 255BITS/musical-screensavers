import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Antiphon } from '../src/radio/antiphon.js';
import { Strokes, taps } from '../src/radio/stroke.js';
import { Overtones, tuning } from '../src/radio/overtones.js';
import { performer } from '../src/radio/attack.js';
import { attack, repeated, reversal } from '../tools/scene-score.mjs';
import { poseArms } from '../src/radio/octopus.js';
import { Spectrum } from '../src/radio/meter.js';
import { whistle } from '../src/holidays/whistle.js';
import { silence } from '../src/audio.js';
import { beat } from '../tools/music.mjs';
import { models } from './load.mjs';

test('brightness reversals ignore a one-way reveal and count both peaks and dips', () => {
  assert.equal(reversal([1, 3, 6, 6, 10], 2), 0);
  assert.equal(reversal([5, 1, 9, 6], 1), 4);
  assert.equal(reversal([2, 6, 8, 7, 3], 1), 1);
  assert.equal(reversal([2, 6, 8, 7, 3], 2), 5);
  assert.equal(reversal([8, 4, 2, 3, 7], 2), 5);
  assert.throws(() => reversal([1, NaN, 3], 2));
  assert.throws(() => reversal([1, 2, 3], 0));
});

const note = (age, angle = 0) => ({
  angle,
  age,
  force: 0.95,
  life: 0.34,
  travel: 0.17,
  voice: new Float32Array(8),
  table: new Float32Array(33 * 8),
});

test('the exposure check counts recurring pulses per tile even when opposite changes cancel out', () => {
  // Patches flash in opposite directions, fade, move once, or stay still.
  const pattern = Array.from({ length: 8 * 15 + 2 }, (_, i) => {
    const hi = i % 15 === 2,
      lo = i % 15 === 7;
    const hit = hi ? 22 : lo ? -12 : 0;
    return [hit, -hit, hi ? 31 : 0, i < 60 ? hit : 0, 0, i < 90 ? hit : 0];
  });
  assert.deepEqual(repeated(pattern, 15), { count: 8, patches: 6, over6: 3, p95: 12, peak: 12 });
  assert.throws(() => repeated(pattern.slice(0, 59), 15), /four complete/);
});

test('a chord takes a single snapshot of history, regardless of emitter order', () => {
  const cue = new Float32Array(16);
  const run = (order) => {
    const history = new Antiphon((x) => x.slice());
    history.place(0.1, 1, cue, 17);
    history.place(0.3, 2, cue, 20);
    for (const i of order) history.place(0.4, i, cue, 30 + i);
    return history.last;
  };
  assert.deepEqual(run([2, 1, 0]), run([0, 1, 2]));
});

test('a run keeps its style, estimates its own timing and hears another lane', () => {
  const seen = [];
  const history = new Antiphon((x, hand) => {
    seen.push([x, hand]);
    return new Float32Array(8);
  });
  const cue = new Float32Array(16);
  history.place(0.2, 0, cue, 17);
  history.place(0.4, 0, cue, 21);
  history.place(0.6, 0, cue, 24);
  cue[7] = 0.65;
  history.place(0.72, 0, cue, 25);
  history.place(0.8, 2, cue, 36);
  history.place(3.1, 0, cue, 39);
  assert.deepEqual(
    seen.map(([, row]) => row),
    [17, 17, 17, 17, 36, 39]
  );
  assert.equal(seen[0][0][9], -1);
  assert.ok(seen[2][0][9] > 0.99);
  assert.ok(seen[3][0][2] > 0.64 && seen[3][0][10] > 0.5);
  assert.ok(seen[4][0][7] > 0.5);
  assert.equal(seen[5][0][2], 0);
  history.reset();
  history.place(0.2, 2, cue, 55);
  assert.deepEqual([...seen[6][0].slice(6, 10)], [-1, -1, -1, -1]);
});

test('direction is circular, polyphony is bounded and opposite gestures share the load', () => {
  const s = new Strokes();
  const pedal = note(0.102),
    reply = note(0.102, Math.PI);
  s.update([[pedal], [], []], 0.102);
  const peak = s.part(0, 0, 0);
  assert.ok(peak > 0.38);
  assert.ok(s.part(0, 0, 0.5) < peak * 0.05);
  pedal.voice[1] = 1;
  s.update([[pedal], [], []], 0.102);
  assert.equal(s.part(0, 0, 0.5), 0);
  pedal.voice[1] = 0;
  assert.equal(s.part(0, 0, 0), s.part(0, 0, 1));
  assert.equal(s.at(0, 1), 0);
  s.update([[pedal, reply], [], []], 0.102);
  assert.ok(s.part(0, 0, 0) > 0);
  assert.equal(s.part(0, 0, 0), s.part(0, 0, 0.5));
  s.update([Array(16).fill(pedal), [], []], 0.102);
  assert.equal(s.at(0, 0), 1);
  for (let i = -1; i <= taps * 2; i++) {
    const u = i / (taps * 2 - 2);
    assert.equal(s.at(1, u), 0);
    assert.equal(s.at(2, u), 0);
    for (const seat of [0, 0.1, 0.5, 0.8, 1.6]) {
      const p = s.part(0, u, seat);
      assert.ok(p >= 0 && p <= s.at(0, u) + 1e-7);
    }
  }
  s.reset();
  assert.equal(s.at(0, 0), 0);
  assert.equal(s.part(0, 0, 0), 0);
});

test('an onset travels from root to tip, eases in and leaves no tail after the retained window', () => {
  const path = new Strokes();
  const onset = [];
  let last = 0;
  for (let t = 0; t <= 0.86; t += 1 / 120) {
    const tip = note(t);
    tip.voice[6] = 1;
    path.update([[tip], [], []], t);
    for (const [i, d] of [0, 0.5, 1].entries()) if (path.at(0, d) > 0.02) onset[i] ??= t;
    const current = path.at(0, 0.5);
    assert.ok(Math.abs(current - last) < 0.12);
    last = current;
  }
  assert.equal(onset.length, 3);
  assert.ok(onset[0] < 0.03 && onset[1] - onset[0] > 0.08 && onset[2] - onset[1] > 0.08);
  assert.deepEqual(path.pixels, new Strokes().pixels);
});

test('short notes catch on the first frame without concentrating a bend into one redraw', () => {
  for (const [lane, name] of ['bass', 'mid', 'high'].entries()) {
    for (let k = 0; k < 8; k++) {
      const area = [];
      for (const fps of [24, 30, 60, 120]) {
        const sound = new Overtones(models.nets, k * 70017 + 117);
        sound.step(-1 / fps, silence);
        let last = 0,
          peak = 0,
          jump = 0,
          total = 0;
        for (let i = 0; i <= fps; i++) {
          const t = i / fps;
          sound.step(t, attack(name, t * 30));
          const value = sound.stroke.at(lane, 0);
          if (!i) assert.ok(value > 0.024 && value < 0.165);
          jump = Math.max(jump, Math.abs(value - last));
          peak = Math.max(peak, value);
          total += value / fps;
          last = value;
        }
        const id = [name, k, fps, jump, peak].join(' ');
        assert.ok(peak > 0.57 && last === 0, id);
        // A longer frame has proportionally further to travel. Bound
        // both instantaneous speed and the fraction of the full range.
        assert.ok(jump * fps < 19.8 && jump < 0.69, id);
        area.push(total);
      }
      assert.ok(Math.max(...area) < 1.08 * Math.min(...area), name + ' ' + area);
    }
  }
});

test('a cardinal calls before an ear flicks, followed by a small counter-tilt as the hat settles', () => {
  const stroke = new Strokes();
  const zero = whistle(stroke);
  for (const angle of [0, Math.PI]) {
    const frames = [];
    for (let i = 0; i < 67; i++) {
      const treble = { ...note(i / 80, angle), life: 0.226, travel: 0.112 };
      stroke.update([[], [], [treble]], i / 80);
      frames.push(whistle(stroke));
    }
    const first = (part) => frames.findIndex((p) => p[part] > 0.04);
    const side = angle === 0 ? 'right' : 'left';
    const sign = angle === 0 ? 1 : -1;
    assert.ok(first('call') >= 0 && first('call') < first(side));
    assert.ok(frames.some((p) => sign * p.tip > 0.04));
    assert.ok(
      frames.findLastIndex((p) => sign * p.tip < -0.01) > frames.findLastIndex((p) => sign * p.tip > 0.04)
    );
    assert.deepEqual(frames.at(-1), zero);
  }
  stroke.update([[note(0.15)], [note(0.22)], []]);
  assert.deepEqual(whistle(stroke), zero);
});

test('a single glint allowance rejects a solo, a soft chord and a fast roll', () => {
  const s = new Strokes();
  const chord = [[note(0.01)], [note(0.01)], [note(0.01)]];
  const off = [[], [], []];
  s.update([chord[0], chord[1], []], 0);
  s.update([chord[0], chord[1], [{ ...note(0.01), force: 0.4 }]], 0.1);
  s.update([chord[0], chord[1], [note(0.1)]], 0.12);
  assert.equal(s.lastAccent, -Infinity);
  s.update(chord, 0.2);
  assert.equal(s.spark, 0);
  s.update(off, 0.37);
  assert.ok(s.spark > 0.999);
  for (let i = 0; i < 33; i++) {
    s.update(chord, 0.8 + i * 0.15);
    assert.equal(s.spark, 0);
  }
  s.update(chord, 5.8);
  assert.equal(s.lastAccent, 5.8);
  s.reset();
  assert.equal(s.lastAccent, -Infinity);
});

test('phrase lighting moves slowly while the band meter still catches every kick', () => {
  const meter = new Spectrum(models.nets, 71);
  let attacks = 0,
    broad = 0,
    treble = 0;
  for (let i = 0; i < 300; i++) {
    const x = beat(i / 30);
    const prev = meter.values[0];
    const y = meter.lightBands[0],
      high = meter.lightLevel[2];
    meter.step(1 / 30, { spectrum: x, level: x.level });
    if (meter.values[0] - prev > 0.16) attacks++;
    broad = Math.max(broad, Math.abs(meter.lightBands[0] - y));
    treble = Math.max(treble, Math.abs(meter.lightLevel[2] - high));
  }
  assert.ok(attacks >= 19 && meter.lightBands[0] > 0.2);
  assert.ok(broad < 0.033 && treble < 0.033);
  for (let i = 0; i < 300; i++) meter.step(1 / 30, { spectrum: silence, level: 0 });
  assert.ok(meter.lightBands.every((x) => x < 0.001));
  assert.ok(meter.lightLevel.every((x) => x < 0.001));
});

test('a stroke follows the web from arm to arm in every register', () => {
  const stroke = new Strokes();
  const shapes = Array.from({ length: 8 }, () => new Float32Array(8));
  const meter = new Spectrum(models.nets, 45);
  const pose = new Float32Array(12);
  const stride = 97 * 4;
  const draw = () => {
    const data = new Float32Array(16 * stride);
    poseArms(data, shapes, 3.4, pose, meter, null, stroke);
    return data;
  };
  const rest = draw();
  // Follow the same links as the mesh connecting the base of each arm.
  // Measure each arm against itself. Their lengths and curves differ.
  const along = [7, 5, 3, 1, 0, 2, 4, 6];
  for (let lane = 0; lane < 3; lane++) {
    const bend = along.map((_, index) => {
      const parts = [[], [], []];
      parts[lane].push({ ...note(0.14, (index * Math.PI) / 4), travel: 0 });
      stroke.update(parts, index / 10);
      const frame = draw();
      return along.map((arm) => {
        const k = arm * stride * 2;
        let moved = 0;
        for (let j = k; j < k + stride; j++) moved += (frame[j] - rest[j]) ** 2;
        return moved;
      });
    });
    for (let arm = 0; arm < 8; arm++) {
      const turns = bend.map((row) => row[arm]);
      assert.equal(turns.indexOf(Math.max(...turns)), arm);
      assert.ok(turns[arm] > 0.001 && turns[(arm + 4) % 8] < 0.01 * turns[arm], JSON.stringify(turns));
    }
  }
});

test('the fitted generator hears runs and answering notes with pitch and style fixed', () => {
  const choose = performer(models.nets.antiphon, tuning.antiphon);
  const cue = new Float32Array(16);
  cue[6] = 0.42;
  cue[7] = 0.16;
  const compare = (row, preceding) => {
    const player = new Antiphon(choose);
    for (const [time, lane] of preceding) player.place(time, lane, cue, row);
    return player.place(0.6, 0, cue, row).voice;
  };
  let runs = 0,
    replies = 0;
  const turns = new Set();
  for (let style = 0; style < 384; style += 4) {
    const quiet = compare(style, []);
    const sequence = compare(style, [
      [0.2, 0],
      [0.4, 0],
    ]);
    const answer = compare(style, [[0.51, 2]]);
    if (sequence[0] < quiet[0] - 0.14) runs++;
    if (answer[5] > quiet[5] + 0.14) replies++;
    turns.add(Math.round(127 * sequence[3]));
  }
  assert.ok(runs > 80 && replies > 80);
  assert.ok(turns.size > 24);
});

test('only a new strike places a gesture, and the title still receives its own unchanged score', () => {
  let calls = 0;
  const net = models.nets.antiphon;
  const real = new Overtones(
    {
      ...models.nets,
      antiphon: {
        count: net.count,
        between(...args) {
          calls++;
          return net.between(...args);
        },
      },
    },
    221
  );
  const control = new Overtones(models.nets, 221);
  control.ensemble.play = () => new Float32Array(8);
  let altered = 0;
  for (let i = 0; i < 126; i++) {
    const packet = attack(['bass', 'mid', 'high', 'chord'][Math.floor(i / 30) % 4], (i % 30) - 3);
    const t = i / 30;
    real.step(t, packet);
    real.step(t, packet);
    control.step(t, packet);
    assert.equal(calls, real.keys.serial);
    assert.deepEqual(real.readout(), control.readout());
    if (real.stroke.pixels.some((q, k) => q !== control.stroke.pixels[k])) altered++;
  }
  assert.equal(calls, 7);
  assert.ok(altered > 30);
  const idle = new Strokes().pixels;
  assert.notDeepEqual(real.stroke.pixels, idle);
  real.step(6, attack('chord', 0));
  assert.deepEqual(real.stroke.pixels, idle);
  assert.ok(real.ensemble.last.every((v) => v === null));
  real.step(6.1, silence);
  real.step(6.25, attack('chord', 0));
  real.step(6.3, attack('chord', 1));
  assert.notDeepEqual(real.stroke.pixels, idle);
  real.step(6.3, attack('chord', 1), true);
  assert.deepEqual(real.stroke.pixels, idle);
  assert.deepEqual(real.ensemble.last, [null, null, null]);
});
