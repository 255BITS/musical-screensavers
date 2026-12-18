import { test } from 'node:test';
import assert from 'node:assert/strict';
import { models } from './load.mjs';
import { random } from '../src/random.js';
import { silence } from '../src/audio.js';
import { Accent, listen, Phrase, quiet, Take, verseIndex } from '../src/score.js';
import { tabbyPerformance, gestures } from '../src/tabby.js';
import { outlines } from '../src/visitors.js';
import { pose, motifs } from '../src/sculptures.js';
import { passage, procession } from '../src/procession.js';

const bass = { ...silence, bass: 1, high: 0.03, mid: 0.2, level: 0.65, beat: 1 };
const treble = { ...bass, bass: 0.03, high: 1 };

test('a phrase distinguishes tone at equal level and measures rises relative to a held note', () => {
  const a = new Phrase(),
    b = new Phrase();
  a.advance(2, bass);
  b.advance(2, treble);
  assert.equal(a.sound[0], b.sound[0]);
  assert.ok(a.sound[1] < -0.7 && b.sound[1] > 0.7);
  assert.ok(a.sound[3] > 0.62);
  a.advance(45, bass);
  assert.ok(Math.abs(a.sound[3]) < 0.01);
  a.advance(2, silence);
  assert.ok(a.sound[3] < -0.62);
  a.advance(45, silence);
  assert.ok(a.sound.every((x, i) => Math.abs(x - quiet[i]) < 0.01));
});

test('equal-amplitude kicks and treble draw different body and sparkle responses', () => {
  function average(sound) {
    const rng = random(4);
    const mean = new Float64Array(12);
    const rows = new Set();
    for (let i = 0; i < 240; i++) {
      const draw = listen(models.nets.carillon, rng, sound);
      assert.ok(draw.every((x) => Math.abs(x) <= 1));
      rows.add(draw.join(','));
      draw.forEach((x, j) => (mean[j] += x / 240));
    }
    assert.ok(rows.size > 230);
    return mean;
  }
  const low = average([1, -0.6, -0.95, 1]);
  const high = average([-0.95, -0.6, 1, 1]);
  assert.ok(low[4] > high[4] + 0.42);
  assert.ok(high[5] > low[5] + 0.42);
  assert.ok(low[8] < 0 && high[8] > 0);
});

test('a held note has one attack, falls away and re-arms without a flash in silence', () => {
  const a = new Accent(models.nets.carillon, random(46));
  const tick = (m, n = 1) => {
    for (let i = 0; i < n; i++) a.advance(1 / 30, m);
  };
  tick(silence, 90);
  assert.equal(a.count, 0);
  tick(bass);
  assert.ok(a.fresh && a.body > 0.3 && a.glint > 0.25);
  assert.equal(a.phase, 0);
  tick(bass, 90);
  assert.equal(a.count, 1);
  assert.ok(!a.fresh && a.body < 0.001 && a.phase === 2);
  tick(silence, 30);
  tick({ ...treble, beat: 0 });
  assert.equal(a.count, 2);
  assert.ok(a.fresh);
  tick(silence, 90);
  assert.ok(a.glint < 0.001 && a.phase === 2);
});

test('camera samples meet at their endpoints and continue to listen after the opening shot', () => {
  const a = new Take(models, 39),
    b = new Take(models, 39);
  const t = a.span;
  const first = a.to.slice();
  a.advance(t - 0.001, { phrase: { sound: quiet } });
  assert.ok(a.shot.every((x, i) => Math.abs(first[i] - x) < 1e-5));
  a.advance(t, { phrase: { sound: quiet } });
  b.advance(t, { phrase: { sound: [0.89, -0.47, 0.82, 0.66] } });
  assert.deepEqual(a.shot, first);
  assert.deepEqual(a.shot, b.shot);
  assert.notDeepEqual(a.to, b.to);
  assert.ok(a.span > 5 && a.span < 15);
});

test('the tabby varies actions with the song, rests between visits and avoids his two previous gestures', () => {
  function visits(sound) {
    const cat = tabbyPerformance(models.nets, 391);
    const actions = [];
    for (let i = 0; i < 120; i++) {
      const t = i * 40;
      cat.begin(t, 34, sound);
      const { action, start, pace } = cat.pose(t);
      assert.ok(!actions.slice(-2).includes(action));
      actions.push(action);
      const peak = { jaw: 0, rub: 0, knead: 0, mote: 0, reach: 0 };
      for (let j = 0; j <= 80; j++) {
        const p = cat.pose(start + (pace * j) / 10);
        assert.ok(Object.values(p).every((v) => v === action || Number.isFinite(v)));
        for (const k in peak) peak[k] = Math.max(peak[k], p[k]);
      }
      const key = { yawn: 'jaw', wash: 'rub', knead: 'knead', bat: 'reach', watch: 'mote' }[action];
      assert.ok(peak[key] > 0.65, action);
      if (action !== 'yawn') assert.equal(peak.jaw, 0);
      if (action === 'watch') assert.equal(peak.reach, 0);
      const last = cat.pose(t + 33);
      for (const k of ['eyes', 'jaw', 'rub', 'reach', 'mote', 'paw', 'up']) assert.equal(last[k], 0, k);
    }
    assert.deepEqual(new Set(actions), new Set(gestures));
    return actions;
  }
  const calm = visits(quiet);
  assert.notDeepEqual(calm, visits([0.75, -0.52, 0.75, 0.3]));
});

test('the tabby can follow and bat each trained light without switching targets in flight', () => {
  const choices = new Set();
  for (let i = 0; i < 320; i++) {
    const cat = tabbyPerformance(models.nets, i);
    const { action, start, pace, toy } = cat.pose(0);
    if (action !== 'watch' && action !== 'bat') continue;
    choices.add(action + toy);
    for (let n = 0; n < 140; n++) {
      const p = cat.pose(start + n * pace * 0.05);
      assert.equal(p.toy, toy);
      assert.ok([p.moteX, p.moteY, p.moteZ, p.flap].every(Number.isFinite));
    }
  }
  assert.deepEqual([...choices].sort(), ['bat0', 'bat1', 'bat2', 'watch0', 'watch1', 'watch2']);
  const geometry = outlines(models.nets);
  try {
    assert.equal(geometry.instanceCount, 512);
    for (const name of ['star', 'butterfly', 'crystal']) {
      const a = geometry.attributes[name],
        net = models.nets[name];
      const table = net.table();
      assert.equal(a.count, 512);
      assert.equal(a.itemSize, 2);
      for (let i = 0; i < 512; i++) {
        const j = 2 * ((i * 673) % net.count);
        assert.equal(a.getX(i), table[j]);
        assert.equal(a.getY(i), table[j + 1]);
      }
    }
  } finally {
    geometry.dispose();
  }
});

test('a twin bell takes two independent samples without increasing the light count', () => {
  const verse = new Float32Array(12);
  verse[10] = 0.86;
  const { xyz, gap } = pose(models, 'bell', random(536), 2047, verse);
  assert.ok(gap > 0.48);
  assert.equal(xyz.length, 2047 * 3);
  assert.ok(xyz.every((x) => Math.abs(x) < 1.36));
  assert.ok(xyz[0] < 0 && xyz[2046 * 3] > 0);
});

test('quiet, bass-heavy and bright music can all reach the entire sculpture and greeting lists', () => {
  for (const sound of [
    quiet,
    [0.75, -0.5, 0.75, 0.3],
    [0.63, 0.79, 0.24, 0.34],
    [0.8, 0.8, 0.9, 0.88],
    [-0.8, -0.8, -0.8, -0.8],
    [-0.76, 0.98, -0.62, 0.2],
  ]) {
    const rng = random(3);
    const words = new Set(),
      shapes = new Uint16Array(motifs.length);
    for (let j = 0; j < 1000; j++) {
      const v = listen(models.nets.verse, rng, sound);
      shapes[verseIndex(v, shapes.length)]++;
      words.add(verseIndex(v, 9));
    }
    assert.equal(words.size, 9);
    assert.ok(
      shapes.every((n) => n >= 10 && n <= 205),
      shapes.join(',')
    );
  }
});

test('flights end before the first letter arrives or begin after the last particle has left', () => {
  for (const duration of [29.75, 35, 46, 51]) {
    for (const bias of [-1, -0.1, 0.39, 1]) {
      const onset = (0.46 + 0.194 * bias) * duration;
      const title = { opensAt: onset - 0.354 * 20.27, endsAt: onset + 0.364 * 20.27 };
      const { at, length } = passage(title, duration);
      assert.ok(at + length <= title.opensAt + 1e-9 || at >= title.endsAt);
      assert.ok(at >= 0 && at + length < duration);
    }
  }
});

test('sleigh and doves take fresh generator samples, reuse one mesh and clear the lettering', () => {
  let mesh;
  const take = { verse: new Float32Array(12) };
  const w = {
    seed: 42,
    models,
    take,
    scene: {
      add(obj) {
        mesh = obj;
      },
    },
  };
  const cross = procession(w);
  const title = { opensAt: 12, endsAt: 25 };
  const old = ['sleigh', 'stag', 'dove'].map((n) => models.nets[n].evaluations);
  const data = mesh.geometry.attributes.figure;
  assert.equal(cross(0, title, 34, 1), 0);
  assert.equal(w.passage.mode, 'sleigh');
  assert.equal(models.nets.sleigh.evaluations - old[0], 1024);
  assert.equal(models.nets.stag.evaluations - old[1], 2048);
  assert.equal(cross(6, title, 34, 1), 1);
  assert.equal(mesh.visible, true);
  assert.equal(cross(14, title, 34, 1), 0);
  assert.equal(mesh.visible, false);
  const initial = data.array.slice();
  take.verse = new Float32Array(12);
  take.verse[8] = 0.91;
  assert.equal(cross(6, title, 34, 1), 1);
  assert.equal(w.passage.mode, 'doves');
  assert.equal(models.nets.dove.evaluations - old[2], 3072);
  assert.equal(mesh.geometry.attributes.figure, data);
  assert.ok(data.array.every(Number.isFinite));
  assert.notDeepEqual(initial, data.array);
  mesh.material.dispose();
  mesh.geometry.dispose();
});
