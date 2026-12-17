import { test } from 'node:test';
import assert from 'node:assert/strict';
import { models } from './load.mjs';
import { Response, controls } from '../src/radio/response.js';
import { Features } from '../src/radio/features.js';
import { responseModels } from '../src/radio/catalog.js';
import { beat } from '../tools/music.mjs';
import { silence } from '../src/audio.js';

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
