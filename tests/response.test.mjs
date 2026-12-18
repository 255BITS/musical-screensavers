import { test } from 'node:test';
import assert from 'node:assert/strict';
import { models } from './load.mjs';
import { Response, controls } from '../src/radio/response.js';
import { Features } from '../src/radio/features.js';
import { responseModels } from '../src/radio/catalog.js';
import { beat } from '../tools/music.mjs';
import { silence } from '../src/audio.js';
import { WinterMusic } from '../src/winter-music.js';

const dt = 1 / 30;
function note(bins) {
  return {
    bass: 0.3,
    mid: 0.3,
    high: 0.3,
    edge: 0.5,
    beat: 0.41,
    level: 0.5,
    detail: Array.from({ length: 12 }, (_, i) => (bins.includes(i) ? 0.95 : 0.045)),
  };
}
const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
test('musical conditions carry twelve bands, two detectors and two independent rises', () => {
  const features = new Features();
  const frame = features.read(dt, note([0, 1, 2]));
  assert.equal(frame.length, 16);
  assert.ok(frame[0] > 0.89 && frame[11] < -0.9);
  assert.equal(frame[12], Math.fround(-0.18));
  assert.equal(frame[13], 0);
  assert.ok(frame[14] > 0.98 && frame[15] < 0.24);
  for (let i = 0; i < 160; i++) features.read(dt, note([0, 1, 2]));
  assert.ok(Math.abs(frame[14]) < 0.01);
  features.read(dt, note([8, 9, 10, 11]));
  assert.ok(frame[14] < -0.98 && frame[15] > 0.98);
  features.read(dt, { ...silence, bass: 0.25, mid: 0.5, high: 0.75 });
  assert.deepEqual([...frame.slice(0, 12)], [-0.5, -0.5, -0.5, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5]);
});

for (const name of responseModels) {
  const net = models.nets[name];
  const output = (i, x) => net.between(i, i, 0, new Float32Array(8), 0, x);
  test(name + ' responds to every input with the style held fixed', () => {
    const x = new Float32Array(16);
    const base = output(8, x);
    for (let k = 0; k < x.length; k++) {
      x[k] = 1;
      assert.ok(distance(base, output(8, x)) > 0.065, 'ignored condition ' + k);
      x[k] = 0;
    }
    assert.deepEqual(output(8, x), base);
  });
  test(name + ' varies its answer at a fixed input across the learned prior', () => {
    const x = new Float32Array(16);
    const points = Array.from({ length: 128 }, (_, i) => output(i, x));
    for (let channel = 0; channel < 8; channel++) {
      const y = points.map((row) => row[channel]);
      assert.ok(Math.max(...y) - Math.min(...y) > 0.21, 'collapsed channel ' + channel);
    }
    const target = new Float32Array(11).fill(-7);
    net.between(10, 70, 0.5, target, 2, x);
    assert.deepEqual([target[0], target[1], target[10]], [-7, -7, -7]);
    assert.ok(target.every(Number.isFinite));
    assert.ok(distance(target.slice(2, 10), points[10]) > 0.012);
  });
}

test('isolated notes hit their own envelope on the first tick, then fade to silence', () => {
  const timbres = [];
  for (const [k, bins] of [
    [0, [0, 1, 2]],
    [1, [4, 5, 6]],
    [2, [9, 10, 11]],
  ]) {
    const r = new Response(models.nets, 12345);
    for (let i = 0; i < 96; i++) r.step(dt, silence);
    for (const key of controls) assert.ok(r[key].every((x) => x === 0));
    const data = note(bins);
    r.step(dt, data);
    assert.ok(r.punch[k] > 0.61);
    for (let i = 0; i < 3; i++) if (i !== k) assert.ok(r.punch[i] < 0.4);
    const front = r.punch[k];
    for (let i = 0; i < 29; i++) r.step(dt, data);
    timbres.push([...r.wash]);
    for (let i = 0; i < 7; i++) r.step(dt, silence);
    assert.ok(r.punch[k] < front * 0.4);
    assert.ok(Math.hypot(...r.wash) > 0.21);
    for (let i = 0; i < 133; i++) r.step(dt, silence);
    for (const key of controls) assert.ok(r[key].every((x) => Math.abs(x) < 0.002));
  }
  assert.ok(timbres[0][0] < -0.55 && timbres[2][0] > 0.55);
  assert.ok(timbres[1][1] > 0.61);
});

test('each model evaluates once per tick across style changes, reproducibly and without clock jumps', () => {
  const a = new Response(models.nets, 642),
    b = new Response(models.nets, 642);
  const counts = responseModels.map((name) => models.nets[name].evaluations);
  for (let i = 0; i < 1350; i++) {
    const data = beat(i * dt),
      prev = a.flow;
    a.step(dt, data);
    b.step(dt, data);
    assert.ok(a.flow - prev >= -0.13 * dt - 1e-9 && a.flow - prev <= 0.57 * dt + 1e-9);
    for (const key of controls) {
      assert.deepEqual(a[key], b[key]);
      assert.ok(a[key].every((x) => Math.abs(x) <= 1));
    }
  }
  responseModels.forEach((name, i) => assert.equal(models.nets[name].evaluations - counts[i], 2700));
});
test('a strong new entrance may accelerate the body but a held note cannot retrigger it', () => {
  const full = { bass: 1, mid: 0.94, high: 0.87, level: 1, edge: 0.98, beat: 0.96 };
  const r = new Response(models.nets, 91);
  const steps = (n, voice) => {
    for (let i = 0; i < n; i++) r.step(dt, voice);
  };
  steps(180, silence);
  steps(90, { ...full, beat: 0.59, edge: 0.56 });
  assert.equal(r.accents, 0);
  steps(150, silence);
  steps(5, full);
  assert.equal(r.accents, 1);
  assert.ok(r.emphasis > 0.5);
  steps(65, silence);
  steps(4, full);
  assert.equal(r.accents, 1);
  steps(420, full);
  assert.equal(r.accents, 1);
  assert.ok(r.emphasis < 0.00001);
  steps(120, silence);
  steps(4, full);
  assert.equal(r.accents, 2);
});

test('body movement follows repeated kicks without snapping to their attack strength', () => {
  const voice = new Response(models.nets, 7302);
  let punch = 0,
    mass = 0,
    delta = 0,
    plain = 0,
    calm = 0;
  for (let j = 0; j < 60 * 30; j++) {
    const before = voice.mass.slice(),
      hit = voice.punch.slice();
    voice.step(dt, beat(j * dt));
    for (let i = 0; i < 4; i++) {
      delta = Math.max(delta, Math.abs(voice.mass[i] - before[i]));
      plain += Math.abs(voice.punch[i] - hit[i]);
      calm += Math.abs(voice.mass[i] - before[i]);
    }
    punch = Math.max(punch, voice.punch[0]);
    mass = Math.max(mass, voice.mass[0]);
  }
  assert.ok(punch > 0.76 && mass > 0.4);
  assert.ok(calm < plain * 0.54 && delta < 0.18);
  assert.ok(voice.accents < 5);
});
test('opening over a loud track permits local highlights while the level settles', () => {
  const r = new Response(models.nets, 719);
  const note = { bass: 1, mid: 1, high: 1, level: 1, edge: 1, beat: 1 };
  r.step(dt, note);
  assert.ok(Math.max(...r.punch) > 0.55);
  for (let j = 0; j < 150; j++) r.step(dt, note);
  assert.equal(r.accents, 0);
});

test('Undertow distinguishes rising and falling phrases at equal bands and level', () => {
  function phrase(sign) {
    const r = new Response(models.nets, 373);
    for (let i = 0; i <= 150; i++) {
      // The last ten frames are identical. Only the history differs.
      const level = 0.5 + sign * 0.39 * (Math.min(1, Math.max(0, (i - 100) / 41)) - 1);
      const previous = [...r.tideIn, ...r.tideOut];
      r.step(dt, {
        bass: level,
        mid: level,
        high: level,
        detail: Array(12).fill(level),
        level,
        beat: 0.07,
        edge: 0.08,
      });
      for (const [k, v] of [...r.tideIn, ...r.tideOut].entries()) {
        assert.ok(Math.abs(v - previous[k]) < 0.14, 'Discontinuous tide gesture');
      }
    }
    return r;
  }
  const up = phrase(1),
    down = phrase(-1);
  assert.ok(up.tideIn[1] > down.tideIn[1] + 0.6);
  assert.ok(up.tideOut[0] < down.tideOut[0] - 0.35);
  const net = models.nets.undertow;
  // Compare a matching row under both memories, without any of the
  // response filters. Verify both the front and the return current.
  let front = 0,
    back = 0;
  for (let i = 0; i < net.count; i++) {
    const read = (r) => net.between(i, i, 0, new Float32Array(8), 0, r.memory.data);
    const a = read(up),
      b = read(down);
    if (a[1] - b[1] > 0.28) front++;
    if (b[4] - a[4] > 0.23) back++;
  }
  assert.ok(front > net.count * 0.95 && back > net.count * 0.95);
});

test('winter wind samples the sound history while each shooting star keeps its original course', () => {
  const { nets } = models;
  const left = new WinterMusic(nets, 1171),
    right = new WinterMusic(nets, 1171);
  const low = note([0, 1, 2]),
    high = note([8, 9, 10, 11]);
  for (let i = 0; i < 160; i++) {
    left.step(dt, { spectrum: low }, i * dt);
    right.step(dt, { spectrum: high }, i * dt);
  }
  for (const voice of [left, right]) voice.read(0.75);
  assert.ok(distance(left.wind, right.wind) > 0.05);
  for (let i = 160; i < 480; i++) left.step(dt, { spectrum: silence }, i * dt);
  left.read(0);
  assert.ok(Math.hypot(...left.wind) < 0.00001);

  const spans = new Set();
  for (let seed = 1; seed <= 18; seed++) {
    let start = -30,
      course,
      age = 1;
    const score = new WinterMusic(nets, seed);
    for (let i = 0; i < 1840; i++) {
      const t = i * dt,
        justBeat = i % 15 === 0;
      const last = score.events,
        earliest = score.next;
      score.step(dt, { spectrum: beat(t), justBeat }, t);
      score.read(0.5);
      const [u, visible] = score.light;
      if (last !== score.events) {
        assert.ok(t >= earliest);
        assert.ok(justBeat || t - earliest > 4.36);
        assert.ok(t - start >= 19);
        start = t;
        course = score.course.slice();
        spans.add(Math.sign(course[1]));
        age = 0;
      }
      assert.ok(u >= age && u <= 1);
      if (visible > 0) assert.deepEqual(score.course, course);
      if (u === 0 || u === 1) assert.equal(visible, 0);
      age = u;
    }
    assert.ok(score.events >= 2 && score.events <= 3);
  }
  assert.equal(spans.size, 2);
});
